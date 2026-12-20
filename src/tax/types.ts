export type FilingStatus = "single" | "mfj" | "hoh";

/** A bracket starts at `from` (inclusive) and is taxed at `rate` until the next bracket. */
export interface Bracket {
  from: number;
  rate: number;
}

export interface SalaryInput {
  /** Federal tax year, e.g. 2027. Defaults to the current year (or the closest year with figures). */
  taxYear?: number;
  /** Annual gross salary in dollars. */
  grossAnnual: number;
  filingStatus: FilingStatus;
  stateCode: string;
  /** Used only when stateCode is "OTHER". Percent, e.g. 5 for 5%. */
  customStateRate: number;
  /** Traditional 401(k), percent of gross. Reduces income tax, not FICA. */
  traditional401kPct: number;
  /** Roth 401(k), percent of gross. After-tax. */
  roth401kPct: number;
  /** Annual HSA payroll contribution. Section 125: reduces income tax and FICA. */
  hsaAnnual: number;
  /** Health/dental/vision premiums per year. Section 125: reduces income tax and FICA. */
  healthPremiumsAnnual: number;
  /** Other post-tax deductions per year (e.g. ESPP, union dues). */
  otherPostTaxAnnual: number;
  /**
   * City/local income tax: a city code from local.ts (e.g. "MI-PONTIAC"),
   * "CUSTOM" to use customLocalRate, or omitted/"NONE" for no local tax.
   */
  localCode?: string;
  /** Whether you live in the city or only work there. Defaults to resident. */
  residency?: "resident" | "nonresident";
  /** Percent, used when localCode is "CUSTOM". */
  customLocalRate?: number;
}

export interface TaxLine {
  key: string;
  label: string;
  amount: number;
}

export interface SalaryResult {
  /** The federal tax year actually used. */
  taxYear: number;
  gross: number;
  preTax: TaxLine[];
  taxes: TaxLine[];
  postTax: TaxLine[];
  totalTaxes: number;
  totalDeductions: number;
  netAnnual: number;
  federalTaxableIncome: number;
  stateTaxableIncome: number;
  localTaxableIncome: number;
  effectiveTaxRate: number;
  marginalFederalRate: number;
  /** Notes about caps or simplifications applied for this input. */
  notes: string[];
}
