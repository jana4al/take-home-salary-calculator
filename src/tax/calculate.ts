import {
  ADDITIONAL_MEDICARE_RATE,
  ADDITIONAL_MEDICARE_THRESHOLD,
  MEDICARE_RATE,
  SOCIAL_SECURITY_RATE,
  getFederalYear,
  marginalRate,
  taxFromBrackets,
} from "./federal";
import { getCity } from "./local";
import { getState } from "./states";
import type { SalaryInput, SalaryResult, TaxLine } from "./types";

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(Number.isFinite(n) ? n : 0, min), max);
const round = (n: number) => Math.round(n * 100) / 100;

export function calculateTakeHome(input: SalaryInput): SalaryResult {
  const notes: string[] = [];
  const gross = Math.max(0, input.grossAnnual || 0);
  const status = input.filingStatus;
  const state = getState(input.stateCode);
  const fed = getFederalYear(input.taxYear);
  const { limit401k: LIMIT_401K, limitHsaFamily: LIMIT_HSA_FAMILY, socialSecurityWageBase: SOCIAL_SECURITY_WAGE_BASE } = fed;

  // ---- Pre-tax deductions ----
  const health = clamp(input.healthPremiumsAnnual, 0, gross);
  let hsa = clamp(input.hsaAnnual, 0, gross - health);
  if (hsa > LIMIT_HSA_FAMILY) {
    hsa = LIMIT_HSA_FAMILY;
    notes.push(`HSA capped at the ${fed.year} family limit of $${LIMIT_HSA_FAMILY.toLocaleString()}.`);
  }
  const roomAfter125 = gross - health - hsa;

  let k401 = (gross * clamp(input.traditional401kPct, 0, 100)) / 100;
  let roth = (gross * clamp(input.roth401kPct, 0, 100)) / 100;
  if (k401 + roth > LIMIT_401K) {
    notes.push(`401(k) contributions capped at the ${fed.year} employee limit of $${LIMIT_401K.toLocaleString()} (traditional first).`);
    k401 = Math.min(k401, LIMIT_401K);
    roth = Math.min(roth, LIMIT_401K - k401);
  }
  k401 = Math.min(k401, roomAfter125);

  // ---- Payroll taxes (FICA): Section 125 items reduce FICA wages, 401(k) does not ----
  const ficaWages = Math.max(0, gross - health - hsa);
  const socialSecurity = Math.min(ficaWages, SOCIAL_SECURITY_WAGE_BASE) * SOCIAL_SECURITY_RATE;
  if (ficaWages > SOCIAL_SECURITY_WAGE_BASE) {
    notes.push(`Social Security stops after $${SOCIAL_SECURITY_WAGE_BASE.toLocaleString()} of wages.`);
  }
  const medicare =
    ficaWages * MEDICARE_RATE +
    Math.max(0, ficaWages - ADDITIONAL_MEDICARE_THRESHOLD[status]) * ADDITIONAL_MEDICARE_RATE;

  // ---- Federal income tax ----
  const federalAgi = Math.max(0, gross - health - hsa - k401);
  const federalTaxableIncome = Math.max(0, federalAgi - fed.standardDeduction[status]);
  const federalTax = taxFromBrackets(federalTaxableIncome, fed.brackets[status]);

  // ---- State income tax ----
  let stateWages = federalAgi + (state.taxesHsa ? hsa : 0);
  let stateTaxableIncome = 0;
  let stateTax = 0;
  if (state.kind === "flat") {
    stateTaxableIncome = stateWages;
    stateTax = stateWages * (state.rate ?? 0);
  } else if (state.kind === "progressive" && state.brackets) {
    stateTaxableIncome = Math.max(0, stateWages - (state.standardDeduction?.[status] ?? 0));
    stateTax = taxFromBrackets(stateTaxableIncome, state.brackets[status]);
  } else if (state.kind === "custom") {
    stateTaxableIncome = stateWages;
    stateTax = (stateWages * clamp(input.customStateRate, 0, 100)) / 100;
  } else {
    stateWages = 0;
  }
  if (state.note) notes.push(`${state.name}: ${state.note}`);

  const statePayroll = state.payroll
    ? Math.min(ficaWages, state.payroll.wageCap ?? Infinity) * state.payroll.rate
    : 0;

  // ---- City / local income tax ----
  // Michigan city tax is on wages after Section 125 items; 401(k) deferrals are NOT deductible.
  const city = input.localCode ? getCity(input.localCode) : undefined;
  const residency = input.residency ?? "resident";
  let localTax = 0;
  let localTaxableIncome = 0;
  let localLabel = "";
  if (city) {
    const exemptions = status === "mfj" ? 2 : 1;
    const ratePct = residency === "resident" ? city.residentRate : city.nonresidentRate;
    localTaxableIncome = Math.max(0, ficaWages - city.exemption * exemptions);
    localTax = (localTaxableIncome * ratePct) / 100;
    localLabel = `${city.name} city tax (${residency} ${ratePct}%)`;
    notes.push(
      `${city.name}: ${city.residentRate}% if you live in the city, ${city.nonresidentRate}% if you only work there. ` +
        `Uses a $${city.exemption} exemption per person; 401(k) contributions are not deductible for city tax. ` +
        `If you live in one taxing city and work in another, you may owe both (with a credit). Confirm with your city.`,
    );
  } else if (input.localCode === "CUSTOM") {
    const ratePct = clamp(input.customLocalRate ?? 0, 0, 100);
    localTaxableIncome = ficaWages;
    localTax = (ficaWages * ratePct) / 100;
    localLabel = `Local income tax (${ratePct}%)`;
  }

  // ---- Assemble ----
  const preTax: TaxLine[] = [
    { key: "k401", label: "Traditional 401(k)", amount: k401 },
    { key: "hsa", label: "HSA", amount: hsa },
    { key: "health", label: "Health insurance premiums", amount: health },
  ].filter((l) => l.amount > 0);

  const taxes: TaxLine[] = [
    { key: "federal", label: "Federal income tax", amount: federalTax },
    { key: "ss", label: "Social Security", amount: socialSecurity },
    { key: "medicare", label: "Medicare", amount: medicare },
    { key: "state", label: `${state.code === "OTHER" ? "State" : state.name} income tax`, amount: stateTax },
    ...(state.payroll ? [{ key: "statePayroll", label: state.payroll.label, amount: statePayroll }] : []),
    { key: "local", label: localLabel, amount: localTax },
  ].filter((l) => l.amount > 0 || l.key === "federal");

  const otherPostTax = clamp(input.otherPostTaxAnnual, 0, gross);
  const postTax: TaxLine[] = [
    { key: "roth", label: "Roth 401(k)", amount: roth },
    { key: "other", label: "Other post-tax deductions", amount: otherPostTax },
  ].filter((l) => l.amount > 0);

  const sum = (ls: TaxLine[]) => ls.reduce((s, l) => s + l.amount, 0);
  const totalTaxes = sum(taxes);
  const totalDeductions = sum(preTax) + sum(postTax);
  const netAnnual = gross - totalTaxes - totalDeductions;

  const r = (ls: TaxLine[]) => ls.map((l) => ({ ...l, amount: round(l.amount) }));
  return {
    taxYear: fed.year,
    gross,
    preTax: r(preTax),
    taxes: r(taxes),
    postTax: r(postTax),
    totalTaxes: round(totalTaxes),
    totalDeductions: round(totalDeductions),
    netAnnual: round(netAnnual),
    federalTaxableIncome: round(federalTaxableIncome),
    stateTaxableIncome: round(stateTaxableIncome),
    localTaxableIncome: round(localTaxableIncome),
    effectiveTaxRate: gross > 0 ? totalTaxes / gross : 0,
    marginalFederalRate: marginalRate(federalTaxableIncome, fed.brackets[status]),
    notes,
  };
}
