import type { Bracket, FilingStatus } from "./types";

/** Tax year these figures apply to. */
export const TAX_YEAR = 2026;

// IRS Rev. Proc. 2025-32 (2026 inflation adjustments, incl. One Big Beautiful Bill Act).
export const FEDERAL_STANDARD_DEDUCTION: Record<FilingStatus, number> = {
  single: 16_100,
  mfj: 32_200,
  hoh: 24_150,
};

export const FEDERAL_BRACKETS: Record<FilingStatus, Bracket[]> = {
  single: [
    { from: 0, rate: 0.1 },
    { from: 12_400, rate: 0.12 },
    { from: 50_400, rate: 0.22 },
    { from: 105_700, rate: 0.24 },
    { from: 201_775, rate: 0.32 },
    { from: 256_225, rate: 0.35 },
    { from: 640_600, rate: 0.37 },
  ],
  mfj: [
    { from: 0, rate: 0.1 },
    { from: 24_800, rate: 0.12 },
    { from: 100_800, rate: 0.22 },
    { from: 211_400, rate: 0.24 },
    { from: 403_550, rate: 0.32 },
    { from: 512_450, rate: 0.35 },
    { from: 768_700, rate: 0.37 },
  ],
  hoh: [
    { from: 0, rate: 0.1 },
    { from: 17_700, rate: 0.12 },
    { from: 67_450, rate: 0.22 },
    { from: 105_700, rate: 0.24 },
    { from: 201_750, rate: 0.32 },
    { from: 256_200, rate: 0.35 },
    { from: 640_600, rate: 0.37 },
  ],
};

// Payroll (FICA) – 2026
export const SOCIAL_SECURITY_RATE = 0.062;
export const SOCIAL_SECURITY_WAGE_BASE = 184_500;
export const MEDICARE_RATE = 0.0145;
export const ADDITIONAL_MEDICARE_RATE = 0.009;
export const ADDITIONAL_MEDICARE_THRESHOLD: Record<FilingStatus, number> = {
  single: 200_000,
  mfj: 250_000,
  hoh: 200_000,
};

// Contribution limits – 2026 (under-50 employee limits)
export const LIMIT_401K = 24_500;
export const LIMIT_HSA_FAMILY = 8_750;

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
