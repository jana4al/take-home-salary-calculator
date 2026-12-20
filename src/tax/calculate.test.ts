import { describe, expect, it } from "vitest";
import { calculateTakeHome } from "./calculate";
import { defaultTaxYear } from "./federal";
import type { SalaryInput } from "./types";

const base: SalaryInput = {
  taxYear: 2026,
  grossAnnual: 100_000,
  filingStatus: "single",
  stateCode: "TX",
  customStateRate: 0,
  traditional401kPct: 0,
  roth401kPct: 0,
  hsaAnnual: 0,
  healthPremiumsAnnual: 0,
  otherPostTaxAnnual: 0,
};
const line = (r: ReturnType<typeof calculateTakeHome>, key: string) =>
  [...r.preTax, ...r.taxes, ...r.postTax].find((l) => l.key === key)?.amount ?? 0;

describe("calculateTakeHome", () => {
  it("single, $100k, Texas (no state tax)", () => {
    const r = calculateTakeHome(base);
    expect(r.federalTaxableIncome).toBe(83_900);
    expect(line(r, "federal")).toBe(13_170);
    expect(line(r, "ss")).toBe(6_200);
    expect(line(r, "medicare")).toBe(1_450);
    expect(r.netAnnual).toBe(79_180);
    expect(r.marginalFederalRate).toBe(0.22);
  });

  it("traditional 401(k) lowers income tax but not FICA", () => {
    const r = calculateTakeHome({ ...base, traditional401kPct: 10 });
    expect(line(r, "k401")).toBe(10_000);
    expect(line(r, "federal")).toBe(10_970);
    expect(line(r, "ss")).toBe(6_200);
    expect(r.netAnnual).toBe(71_380);
  });

  it("HSA and premiums lower FICA wages too", () => {
    const r = calculateTakeHome({ ...base, hsaAnnual: 2_000, healthPremiumsAnnual: 3_000 });
    expect(line(r, "ss")).toBe(95_000 * 0.062);
  });

  it("caps Social Security and adds Additional Medicare", () => {
    const r = calculateTakeHome({ ...base, grossAnnual: 250_000 });
    expect(line(r, "ss")).toBe(11_439);
    expect(line(r, "medicare")).toBe(4_075);
  });

  it("caps 401(k) at the 2026 limit", () => {
    const r = calculateTakeHome({ ...base, grossAnnual: 400_000, traditional401kPct: 10 });
    expect(line(r, "k401")).toBe(24_500);
  });

  it("flat-rate state (Illinois)", () => {
    const r = calculateTakeHome({ ...base, stateCode: "IL" });
    expect(line(r, "state")).toBe(4_950);
  });

  it("progressive state with SDI (California)", () => {
    const r = calculateTakeHome({ ...base, stateCode: "CA" });
    expect(r.stateTaxableIncome).toBe(94_294);
    expect(line(r, "state")).toBeCloseTo(5_207.98, 1);
    expect(line(r, "statePayroll")).toBe(1_300);
  });

  it("custom state rate", () => {
    const r = calculateTakeHome({ ...base, stateCode: "OTHER", customStateRate: 5 });
    expect(line(r, "state")).toBe(5_000);
  });

  it("Michigan city tax: Pontiac nonresident (work there, live elsewhere)", () => {
    const r = calculateTakeHome({
      ...base,
      stateCode: "MI",
      localCode: "MI-PONTIAC",
      residency: "nonresident",
      traditional401kPct: 6,
    });
    // 401(k) is not deductible for city tax: (100,000 - 600) * 0.5%
    expect(r.localTaxableIncome).toBe(99_400);
    expect(line(r, "local")).toBe(497);
  });

  it("Michigan city tax: Detroit resident, married", () => {
    const r = calculateTakeHome({ ...base, filingStatus: "mfj", stateCode: "MI", localCode: "MI-DETROIT" });
    expect(line(r, "local")).toBeCloseTo((100_000 - 1_200) * 0.024, 2);
  });

  it("custom local tax rate", () => {
    const r = calculateTakeHome({ ...base, localCode: "CUSTOM", customLocalRate: 2 });
    expect(line(r, "local")).toBe(2_000);
  });

  it("no local tax by default", () => {
    expect(line(calculateTakeHome(base), "local")).toBe(0);
  });

  describe("2027", () => {
    const y27: SalaryInput = { ...base, taxYear: 2027 };

    it("single, $100k, Texas", () => {
      const r = calculateTakeHome(y27);
      // 100,000 - 16,600 = 83,400 taxable; IRS table: 5,987 + 22% of excess over 52,025
      expect(r.federalTaxableIncome).toBe(83_400);
      expect(line(r, "federal")).toBe(12_889.5);
      expect(r.taxYear).toBe(2027);
    });

    it("$85k single with 6% 401(k) pays less than in 2026", () => {
      const r26 = calculateTakeHome({ ...base, grossAnnual: 85_000, traditional401kPct: 6 });
      const r27 = calculateTakeHome({ ...y27, grossAnnual: 85_000, traditional401kPct: 6 });
      expect(line(r26, "federal")).toBe(8_748);
      expect(line(r27, "federal")).toBe(8_467.5);
    });

    it("married joint and head of household use their 2027 tables", () => {
      // MFJ: 200,000 - 33,200 = 166,800 -> 11,974 + 22% of (166,800 - 104,050)
      expect(line(calculateTakeHome({ ...y27, grossAnnual: 200_000, filingStatus: "mfj" }), "federal")).toBe(25_779);
      // HoH: 80,000 - 24,925 = 55,075 -> 1,825 + 12% of (55,075 - 18,250)
      expect(line(calculateTakeHome({ ...y27, grossAnnual: 80_000, filingStatus: "hoh" }), "federal")).toBe(6_244);
    });

    it("uses the 2027 Social Security cap and 401(k) limit", () => {
      const r = calculateTakeHome({ ...y27, grossAnnual: 400_000, traditional401kPct: 10 });
      expect(line(r, "ss")).toBe(11_922.6);
      expect(line(r, "k401")).toBe(25_500);
    });
  });

  it("defaults to the current year, or the closest year with figures", () => {
    expect(defaultTaxYear(new Date("2026-12-20"))).toBe(2026);
    expect(defaultTaxYear(new Date("2027-03-01"))).toBe(2027);
    expect(defaultTaxYear(new Date("2029-01-01"))).toBe(2027);
    expect(defaultTaxYear(new Date("2024-01-01"))).toBe(2026);
  });

  it("zero salary yields zero", () => {
    const r = calculateTakeHome({ ...base, grossAnnual: 0 });
    expect(r.netAnnual).toBe(0);
    expect(r.totalTaxes).toBe(0);
  });
});
