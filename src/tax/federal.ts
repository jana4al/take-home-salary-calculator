import type { Bracket, FilingStatus } from "./types";

/** Federal figures that change every year. To add a year, add an entry to FEDERAL_YEARS. */
export interface FederalYear {
  year: number;
  /** Where the figures come from. */
  source: string;
  standardDeduction: Record<FilingStatus, number>;
  brackets: Record<FilingStatus, Bracket[]>;
  socialSecurityWageBase: number;
  /** Employee 401(k) deferral limit (under 50). */
  limit401k: number;
  /** HSA family contribution limit. */
  limitHsaFamily: number;
}

const RATES = [0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37];
/** Builds brackets from the six thresholds where the 12%..37% rates begin. */
const brackets = (starts: [number, number, number, number, number, number]): Bracket[] =>
  RATES.map((rate, i) => ({ from: i === 0 ? 0 : starts[i - 1], rate }));

export const FEDERAL_YEARS: Record<number, FederalYear> = {
  2026: {
    year: 2026,
    source: "IRS Rev. Proc. 2025-32",
    standardDeduction: { single: 16_100, mfj: 32_200, hoh: 24_150 },
    brackets: {
      single: brackets([12_400, 50_400, 105_700, 201_775, 256_225, 640_600]),
      mfj: brackets([24_800, 100_800, 211_400, 403_550, 512_450, 768_700]),
      hoh: brackets([17_700, 67_450, 105_700, 201_750, 256_200, 640_600]),
    },
    socialSecurityWageBase: 184_500,
    limit401k: 24_500,
    limitHsaFamily: 8_750,
  },
  2027: {
    year: 2027,
    source: "IRS Rev. Proc. 2026-35",
    standardDeduction: { single: 16_600, mfj: 33_200, hoh: 24_925 },
    brackets: {
      single: brackets([12_800, 52_025, 109_125, 208_325, 264_550, 661_375]),
      mfj: brackets([25_600, 104_050, 218_250, 416_650, 529_100, 793_650]),
      hoh: brackets([18_250, 69_650, 109_100, 208_300, 264_550, 661_350]),
    },
    socialSecurityWageBase: 192_300,
    limit401k: 25_500,
    limitHsaFamily: 9_000,
  },
};

export const TAX_YEARS = Object.keys(FEDERAL_YEARS)
  .map(Number)
  .sort((a, b) => a - b);

/** The current calendar year if we have its figures, otherwise the closest year we do have. */
export function defaultTaxYear(today = new Date()): number {
  const y = today.getFullYear();
  if (FEDERAL_YEARS[y]) return y;
  return y > TAX_YEARS[TAX_YEARS.length - 1] ? TAX_YEARS[TAX_YEARS.length - 1] : TAX_YEARS[0];
}

export function getFederalYear(year: number | undefined): FederalYear {
  return FEDERAL_YEARS[year ?? defaultTaxYear()] ?? FEDERAL_YEARS[defaultTaxYear()];
}

// Payroll (FICA) rates – unchanged across years.
export const SOCIAL_SECURITY_RATE = 0.062;
export const MEDICARE_RATE = 0.0145;
export const ADDITIONAL_MEDICARE_RATE = 0.009;
export const ADDITIONAL_MEDICARE_THRESHOLD: Record<FilingStatus, number> = {
  single: 200_000,
  mfj: 250_000,
  hoh: 200_000,
};

export function taxFromBrackets(income: number, brackets: Bracket[]): number {
  if (income <= 0) return 0;
  let tax = 0;
  for (let i = 0; i < brackets.length; i++) {
    const { from, rate } = brackets[i];
    const to = brackets[i + 1]?.from ?? Infinity;
    if (income <= from) break;
    tax += (Math.min(income, to) - from) * rate;
  }
  return tax;
}

export function marginalRate(income: number, brackets: Bracket[]): number {
  let rate = 0;
  for (const b of brackets) if (income > b.from) rate = b.rate;
  return rate;
}
