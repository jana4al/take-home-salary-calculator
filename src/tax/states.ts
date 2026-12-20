import type { Bracket, FilingStatus } from "./types";

export interface StateInfo {
  code: string;
  name: string;
  kind: "none" | "flat" | "progressive" | "custom";
  /** Flat rate as a decimal (flat states). */
  rate?: number;
  /** Progressive brackets by filing status. */
  brackets?: Record<FilingStatus, Bracket[]>;
  standardDeduction?: Record<FilingStatus, number>;
  /** Whether HSA payroll contributions are taxable for this state's income tax. */
  taxesHsa?: boolean;
  /** Extra state payroll tax on wages (e.g. CA SDI). */
  payroll?: { label: string; rate: number; wageCap?: number };
  note?: string;
}

const doubled = (b: Bracket[]): Bracket[] => b.map((x) => ({ from: x.from * 2, rate: x.rate }));

// California – 2025 tax-year schedules (latest published), SDI 2026.
const CA_SINGLE: Bracket[] = [
  { from: 0, rate: 0.01 },
  { from: 11_079, rate: 0.02 },
  { from: 26_264, rate: 0.04 },
  { from: 41_452, rate: 0.06 },
  { from: 57_542, rate: 0.08 },
  { from: 72_724, rate: 0.093 },
  { from: 371_479, rate: 0.103 },
  { from: 445_771, rate: 0.113 },
  { from: 742_953, rate: 0.123 },
  // 1% Mental Health Services Tax over $1M (applies to all filing statuses at $1M).
  { from: 1_000_000, rate: 0.133 },
];
const CA_HOH: Bracket[] = [
  { from: 0, rate: 0.01 },
  { from: 22_173, rate: 0.02 },
  { from: 52_530, rate: 0.04 },
  { from: 67_716, rate: 0.06 },
  { from: 83_805, rate: 0.08 },
  { from: 98_990, rate: 0.093 },
  { from: 505_208, rate: 0.103 },
  { from: 606_251, rate: 0.113 },
  { from: 1_000_000, rate: 0.123 },
  { from: 1_010_417, rate: 0.133 },
];
const CA_MFJ: Bracket[] = [
  // Joint brackets are the single brackets doubled, up through the 11.3% bracket.
  ...doubled(CA_SINGLE.slice(0, 8)),
  // Mental Health Services Tax (+1%) starts at $1M; 12.3% starts at $1,485,906.
  { from: 1_000_000, rate: 0.123 },
  { from: 1_485_906, rate: 0.133 },
];

// New York – 2025 tax-year rates.
const NY_SINGLE: Bracket[] = [
  { from: 0, rate: 0.04 },
  { from: 8_500, rate: 0.045 },
  { from: 11_700, rate: 0.0525 },
  { from: 13_900, rate: 0.055 },
  { from: 80_650, rate: 0.06 },
  { from: 215_400, rate: 0.0685 },
  { from: 1_077_550, rate: 0.0965 },
  { from: 5_000_000, rate: 0.103 },
  { from: 25_000_000, rate: 0.109 },
];
const NY_MFJ: Bracket[] = [
  { from: 0, rate: 0.04 },
  { from: 17_150, rate: 0.045 },
  { from: 23_600, rate: 0.0525 },
  { from: 27_900, rate: 0.055 },
  { from: 161_550, rate: 0.06 },
  { from: 323_200, rate: 0.0685 },
  { from: 2_155_350, rate: 0.0965 },
  { from: 5_000_000, rate: 0.103 },
  { from: 25_000_000, rate: 0.109 },
];
const NY_HOH: Bracket[] = [
  { from: 0, rate: 0.04 },
  { from: 12_800, rate: 0.045 },
  { from: 17_650, rate: 0.0525 },
  { from: 20_900, rate: 0.055 },
  { from: 107_650, rate: 0.06 },
  { from: 269_300, rate: 0.0685 },
  { from: 1_616_450, rate: 0.0965 },
  { from: 5_000_000, rate: 0.103 },
  { from: 25_000_000, rate: 0.109 },
];

const none = (code: string, name: string, note?: string): StateInfo => ({ code, name, kind: "none", note });
const flat = (code: string, name: string, pct: number, extra: Partial<StateInfo> = {}): StateInfo => ({
  code,
  name,
  kind: "flat",
  rate: pct / 100,
  ...extra,
});

const STATE_LIST: StateInfo[] = [
  none("AK", "Alaska"),
  flat("AZ", "Arizona", 2.5),
  {
    code: "CA",
    name: "California",
    kind: "progressive",
    brackets: { single: CA_SINGLE, mfj: CA_MFJ, hoh: CA_HOH },
    standardDeduction: { single: 5_706, mfj: 11_412, hoh: 11_412 },
    taxesHsa: true,
    payroll: { label: "CA SDI", rate: 0.013 },
    note: "2025 CA brackets (latest published); SDI 1.3% with no wage cap. CA does not exempt HSA contributions.",
  },
  flat("CO", "Colorado", 4.4),
  flat("GA", "Georgia", 5.19),
  flat("ID", "Idaho", 5.3),
  flat("IL", "Illinois", 4.95),
  flat("IN", "Indiana", 2.95, { note: "Excludes county income tax." }),
  flat("IA", "Iowa", 3.8),
  flat("KY", "Kentucky", 3.5, { note: "Excludes local occupational taxes." }),
  flat("MA", "Massachusetts", 5.0, { note: "Excludes the 4% surtax on income over ~$1M." }),
  flat("MI", "Michigan", 4.25, { note: "Add city income tax (e.g. Detroit, Pontiac) under City / local income tax." }),
  flat("MS", "Mississippi", 4.0),
  none("NV", "Nevada"),
  none("NH", "New Hampshire"),
  {
    code: "NY",
    name: "New York",
    kind: "progressive",
    brackets: { single: NY_SINGLE, mfj: NY_MFJ, hoh: NY_HOH },
    standardDeduction: { single: 8_000, mfj: 16_050, hoh: 11_200 },
    note: "2025 NY brackets. Excludes NYC/Yonkers local tax, SDI/PFL, and high-income benefit recapture.",
  },
  flat("NC", "North Carolina", 3.99),
  flat("PA", "Pennsylvania", 3.07, { note: "Excludes local earned income tax." }),
  none("SD", "South Dakota"),
  none("TN", "Tennessee"),
  none("TX", "Texas"),
  flat("UT", "Utah", 4.5),
  none("WA", "Washington", "No wage income tax. WA Cares (0.58%) and PFML premiums not included."),
  none("WY", "Wyoming"),
  none("FL", "Florida"),
  { code: "OTHER", name: "Other state (enter a rate)", kind: "custom" },
];

export const STATES: StateInfo[] = STATE_LIST.sort((a, b) => (a.code === "OTHER" ? 1 : b.code === "OTHER" ? -1 : a.name.localeCompare(b.name)));

export function getState(code: string): StateInfo {
  return STATES.find((s) => s.code === code) ?? STATES.find((s) => s.code === "TX")!;
}
