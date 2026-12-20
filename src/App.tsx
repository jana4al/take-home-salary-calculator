import { useEffect, useState } from "react";
import { track } from "./analytics";
import { FeedbackButton } from "./Feedback";
import { calculateTakeHome } from "./tax/calculate";
import { FEDERAL_YEARS, TAX_YEARS, defaultTaxYear } from "./tax/federal";
import { STATES } from "./tax/states";
import { citiesForState, getCity, type Residency } from "./tax/local";
import type { FilingStatus, SalaryInput, TaxLine } from "./tax/types";

type PayMode = "salary" | "hourly";
type Period = "annual" | "monthly" | "paycheck";

const FREQUENCIES = [
  { value: 52, label: "Weekly" },
  { value: 26, label: "Bi-weekly" },
  { value: 24, label: "Semi-monthly" },
  { value: 12, label: "Monthly" },
] as const;

interface FormState {
  payMode: PayMode;
  salary: string;
  hourlyRate: string;
  hoursPerWeek: string;
  payPeriods: number;
  filingStatus: FilingStatus;
  stateCode: string;
  customStateRate: string;
  localCode: string;
  residency: Residency;
  customLocalRate: string;
  traditional401kPct: string;
  roth401kPct: string;
  hsaAnnual: string;
  healthPerPaycheck: string;
  otherPostTaxPerPaycheck: string;
}

const DEFAULTS: FormState = {
  payMode: "salary",
  salary: "85000",
  hourlyRate: "40",
  hoursPerWeek: "40",
  payPeriods: 26,
  filingStatus: "single",
  stateCode: "TX",
  customStateRate: "5",
  localCode: "NONE",
  residency: "resident",
  customLocalRate: "1",
  traditional401kPct: "6",
  roth401kPct: "0",
  hsaAnnual: "0",
  healthPerPaycheck: "0",
  otherPostTaxPerPaycheck: "0",
};

const STORAGE_KEY = "take-home-calc:v1";
const num = (s: string) => {
  const n = parseFloat(s.replace(/[,$\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const usd = (n: number, cents = false) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

function loadForm(): FormState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return { ...DEFAULTS, ...JSON.parse(saved) };
  } catch {
    /* ignore */
  }
  return DEFAULTS;
}

export default function App() {
  const [form, setForm] = useState<FormState>(loadForm);
  const [period, setPeriod] = useState<Period>("paycheck");
  // Not saved between visits: always start on the current tax year.
  const [taxYear, setTaxYear] = useState<number>(defaultTaxYear);
  const fed = FEDERAL_YEARS[taxYear];
  const money0 = (n: number) => `$${n.toLocaleString("en-US")}`;

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
  }, [form]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const grossAnnual =
    form.payMode === "salary" ? num(form.salary) : num(form.hourlyRate) * num(form.hoursPerWeek) * 52;

  const input: SalaryInput = {
    taxYear,
    grossAnnual,
    filingStatus: form.filingStatus,
    stateCode: form.stateCode,
    customStateRate: num(form.customStateRate),
    localCode: form.localCode,
    residency: form.residency,
    customLocalRate: num(form.customLocalRate),
    traditional401kPct: num(form.traditional401kPct),
    roth401kPct: num(form.roth401kPct),
    hsaAnnual: num(form.hsaAnnual),
    healthPremiumsAnnual: num(form.healthPerPaycheck) * form.payPeriods,
    otherPostTaxAnnual: num(form.otherPostTaxPerPaycheck) * form.payPeriods,
  };
  const result = calculateTakeHome(input);

  const divisor = period === "annual" ? 1 : period === "monthly" ? 12 : form.payPeriods;
  const per = (n: number) => usd(n / divisor, period !== "annual");
  const freqLabel = FREQUENCIES.find((f) => f.value === form.payPeriods)?.label.toLowerCase() ?? "";

  const segments = [
    { key: "net", label: "Take-home", amount: result.netAnnual, color: "var(--c-net)" },
    { key: "fed", label: "Federal tax", amount: amt(result.taxes, "federal"), color: "var(--c-fed)" },
    {
      key: "fica",
      label: "FICA",
      amount: amt(result.taxes, "ss") + amt(result.taxes, "medicare"),
      color: "var(--c-fica)",
    },
    {
      key: "state",
      label: "State & local",
      amount: amt(result.taxes, "state") + amt(result.taxes, "statePayroll") + amt(result.taxes, "local"),
      color: "var(--c-state)",
    },
    { key: "ded", label: "Deductions", amount: result.totalDeductions, color: "var(--c-ded)" },
  ].filter((s) => s.amount > 0);

  const selectedState = STATES.find((s) => s.code === form.stateCode);
  const stateCities = citiesForState(form.stateCode);
  const selectedCity = getCity(form.localCode);
  const changeState = (code: string) => {
    track("select_state", { state: code });
    setForm((f) => ({
      ...f,
      stateCode: code,
      // Drop a city that belongs to a different state.
      localCode: getCity(f.localCode) && getCity(f.localCode)!.state !== code ? "NONE" : f.localCode,
    }));
  };
  const changeCity = (code: string) => {
    track("select_city", { city: getCity(code)?.name ?? code, state: form.stateCode });
    set("localCode", code);
  };
  const changeResidency = (r: Residency) => {
    track("select_residency", { residency: r, city: selectedCity?.name ?? "" });
    set("residency", r);
  };

  const [exporting, setExporting] = useState(false);
  const exportPdf = async () => {
    const filing = { single: "Single", mfj: "Married filing jointly", hoh: "Head of household" }[form.filingStatus];
    const frequency = FREQUENCIES.find((f) => f.value === form.payPeriods)?.label ?? "";
    const money = (s: string) => usd(num(s), true);
    const inputs: [string, string][] = [
      form.payMode === "salary"
        ? ["Annual salary", usd(grossAnnual)]
        : ["Hourly pay", `${money(form.hourlyRate)}/hr x ${num(form.hoursPerWeek)} hrs/week (${usd(grossAnnual)}/yr)`],
      ["Pay frequency", `${frequency} (${form.payPeriods} paychecks/yr)`],
      ["Filing status", filing],
      [
        "State",
        selectedState?.kind === "custom"
          ? `Other state at ${num(form.customStateRate)}%`
          : `${selectedState?.name ?? ""}${selectedState?.kind === "none" ? " (no income tax)" : ""}`,
      ],
      [
        "City / local tax",
        selectedCity
          ? `${selectedCity.name}, ${form.residency === "resident" ? "live in the city" : "work there, live elsewhere"}`
          : form.localCode === "CUSTOM"
            ? `${num(form.customLocalRate)}%`
            : "None",
      ],
      ["401(k) contributions", `${num(form.traditional401kPct)}% traditional, ${num(form.roth401kPct)}% Roth`],
      ["HSA", `${money(form.hsaAnnual)} per year`],
      ["Health premiums", `${money(form.healthPerPaycheck)} per paycheck`],
      ["Other post-tax deductions", `${money(form.otherPostTaxPerPaycheck)} per paycheck`],
    ];
    setExporting(true);
    try {
      const { downloadPdf } = await import("./exportPdf");
      await downloadPdf({ result, taxYear, payPeriods: form.payPeriods, frequencyLabel: frequency, inputs });
      // Choices only, never amounts.
      track("download_pdf", {
        state: form.stateCode,
        city: selectedCity?.name ?? (form.localCode === "CUSTOM" ? "custom" : "none"),
        filing_status: form.filingStatus,
        pay_mode: form.payMode,
        pay_frequency: frequency,
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="page">
      <header className="header">
        <div>
          <h1>Take-Home Salary Calculator</h1>
          <p>Estimate your US paycheck after federal, state and payroll taxes · {TAX_YEARS.join(" & ")} tax rates</p>
        </div>
        <FeedbackButton
          context={{
            state: selectedState?.name ?? form.stateCode,
            city: selectedCity
              ? `${selectedCity.name} (${form.residency})`
              : form.localCode === "CUSTOM"
                ? "custom rate"
                : "none",
            filing_status: form.filingStatus,
            pay_type: form.payMode,
          }}
        />
      </header>

      <main className="layout">
        <section className="card inputs" aria-label="Your pay">
          <h2>Your pay</h2>

          <div className="year-row">
            <span className="field-label" id="tax-year-label">Tax year</span>
            <div className="segmented" role="radiogroup" aria-labelledby="tax-year-label">
              {TAX_YEARS.map((y) => (
                <button
                  key={y}
                  role="radio"
                  aria-checked={taxYear === y}
                  className={taxYear === y ? "active" : ""}
                  onClick={() => {
                    track("select_tax_year", { tax_year: y });
                    setTaxYear(y);
                  }}
                >
                  {y}
                </button>
              ))}
            </div>
          </div>

          <div className="segmented" role="tablist" aria-label="Pay type">
            {(["salary", "hourly"] as PayMode[]).map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={form.payMode === m}
                className={form.payMode === m ? "active" : ""}
                onClick={() => {
                  track("select_pay_mode", { pay_mode: m });
                  set("payMode", m);
                }}
              >
                {m === "salary" ? "Annual salary" : "Hourly"}
              </button>
            ))}
          </div>

          {form.payMode === "salary" ? (
            <Field label="Annual salary" prefix="$">
              <input inputMode="decimal" value={form.salary} onChange={(e) => set("salary", e.target.value)} />
            </Field>
          ) : (
            <div className="row">
              <Field label="Hourly rate" prefix="$">
                <input
                  inputMode="decimal"
                  value={form.hourlyRate}
                  onChange={(e) => set("hourlyRate", e.target.value)}
                />
              </Field>
              <Field label="Hours / week">
                <input
                  inputMode="decimal"
                  value={form.hoursPerWeek}
                  onChange={(e) => set("hoursPerWeek", e.target.value)}
                />
              </Field>
            </div>
          )}

          <div className="row">
            <Field label="Pay frequency">
              <select value={form.payPeriods} onChange={(e) => set("payPeriods", Number(e.target.value))}>
                {FREQUENCIES.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Filing status">
              <select
                value={form.filingStatus}
                onChange={(e) => set("filingStatus", e.target.value as FilingStatus)}
              >
                <option value="single">Single</option>
                <option value="mfj">Married filing jointly</option>
                <option value="hoh">Head of household</option>
              </select>
            </Field>
          </div>

          <div className="row">
            <Field label="State">
              <select value={form.stateCode} onChange={(e) => changeState(e.target.value)}>
                {STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                    {s.kind === "none" ? " (no income tax)" : ""}
                  </option>
                ))}
              </select>
            </Field>
            {selectedState?.kind === "custom" && (
              <Field label="State tax rate" suffix="%">
                <input
                  inputMode="decimal"
                  value={form.customStateRate}
                  onChange={(e) => set("customStateRate", e.target.value)}
                />
              </Field>
            )}
          </div>

          <div className="row">
            <Field label="City / local income tax">
              <select value={form.localCode} onChange={(e) => changeCity(e.target.value)}>
                <option value="NONE">None</option>
                {stateCities.length > 0 && (
                  <optgroup label={`${selectedState?.name} cities with income tax`}>
                    {stateCities.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({c.residentRate}% / {c.nonresidentRate}%)
                      </option>
                    ))}
                  </optgroup>
                )}
                <option value="CUSTOM">Other city (enter a rate)</option>
              </select>
            </Field>
            {form.localCode === "CUSTOM" && (
              <Field label="Local tax rate" suffix="%">
                <input
                  inputMode="decimal"
                  value={form.customLocalRate}
                  onChange={(e) => set("customLocalRate", e.target.value)}
                />
              </Field>
            )}
          </div>
          {selectedCity && (
            <div className="segmented" role="radiogroup" aria-label={`Your connection to ${selectedCity.name}`}>
              {(
                [
                  ["resident", `I live in ${selectedCity.name} (${selectedCity.residentRate}%)`],
                  ["nonresident", `I only work there (${selectedCity.nonresidentRate}%)`],
                ] as [Residency, string][]
              ).map(([r, label]) => (
                <button
                  key={r}
                  role="radio"
                  aria-checked={form.residency === r}
                  className={form.residency === r ? "active" : ""}
                  onClick={() => changeResidency(r)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <h3>Deductions</h3>
          <div className="row">
            <Field label="Traditional 401(k)" suffix="%">
              <input
                inputMode="decimal"
                value={form.traditional401kPct}
                onChange={(e) => set("traditional401kPct", e.target.value)}
              />
            </Field>
            <Field label="Roth 401(k)" suffix="%">
              <input
                inputMode="decimal"
                value={form.roth401kPct}
                onChange={(e) => set("roth401kPct", e.target.value)}
              />
            </Field>
          </div>
          <div className="row">
            <Field label="HSA (per year)" prefix="$">
              <input inputMode="decimal" value={form.hsaAnnual} onChange={(e) => set("hsaAnnual", e.target.value)} />
            </Field>
            <Field label="Health premiums (per paycheck)" prefix="$">
              <input
                inputMode="decimal"
                value={form.healthPerPaycheck}
                onChange={(e) => set("healthPerPaycheck", e.target.value)}
              />
            </Field>
          </div>
          <Field label="Other post-tax deductions (per paycheck)" prefix="$">
            <input
              inputMode="decimal"
              value={form.otherPostTaxPerPaycheck}
              onChange={(e) => set("otherPostTaxPerPaycheck", e.target.value)}
            />
          </Field>

          <button className="link" onClick={() => setForm(DEFAULTS)}>
            Reset to defaults
          </button>
        </section>

        <section className="card results" aria-label="Results" aria-live="polite">
          <div className="results-top">
          <div className="segmented" role="tablist" aria-label="Show amounts">
            {(
              [
                ["paycheck", "Per paycheck"],
                ["monthly", "Monthly"],
                ["annual", "Annual"],
              ] as [Period, string][]
            ).map(([p, label]) => (
              <button
                key={p}
                role="tab"
                aria-selected={period === p}
                className={period === p ? "active" : ""}
                onClick={() => setPeriod(p)}
              >
                {label}
              </button>
            ))}
          </div>
          <button className="btn" onClick={exportPdf} disabled={exporting || result.gross <= 0}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12m0 0-5-5m5 5 5-5M4 19h16" />
            </svg>
            {exporting ? "Preparing…" : "Download PDF"}
          </button>
          </div>

          <div className="hero">
            <span className="hero-label">
              Take-home pay {period === "paycheck" ? `(${freqLabel})` : period === "monthly" ? "per month" : "per year"}
            </span>
            <span className="hero-value">{per(result.netAnnual)}</span>
            <span className="hero-sub">
              {usd(result.netAnnual)} / year · {pct(result.gross ? result.netAnnual / result.gross : 0)} of gross
            </span>
          </div>

          {result.gross > 0 && (
            <>
              <div className="bar" role="img" aria-label="Where your gross pay goes">
                {segments.map((s) => (
                  <div
                    key={s.key}
                    style={{ width: `${(s.amount / result.gross) * 100}%`, background: s.color }}
                    title={`${s.label}: ${usd(s.amount)}`}
                  />
                ))}
              </div>
              <ul className="legend">
                {segments.map((s) => (
                  <li key={s.key}>
                    <span className="swatch" style={{ background: s.color }} />
                    {s.label} <strong>{pct(s.amount / result.gross)}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="stats">
            <Stat label="Effective tax rate" value={pct(result.effectiveTaxRate)} />
            <Stat label="Federal marginal rate" value={pct(result.marginalFederalRate)} />
            <Stat label="Federal taxable income" value={usd(result.federalTaxableIncome)} />
          </div>

          <table className="breakdown">
            <tbody>
              <tr className="total">
                <th>Gross pay</th>
                <td>{per(result.gross)}</td>
              </tr>
              <Group title="Pre-tax deductions" lines={result.preTax} per={per} />
              <Group title="Taxes" lines={result.taxes} per={per} />
              <Group title="Post-tax deductions" lines={result.postTax} per={per} />
              <tr className="total net">
                <th>Take-home pay</th>
                <td>{per(result.netAnnual)}</td>
              </tr>
            </tbody>
          </table>

          {result.notes.length > 0 && (
            <ul className="notes">
              {result.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <section className="faq" aria-labelledby="faq-title">
        <h2 id="faq-title">Take-home pay questions</h2>
        <details>
          <summary>How is take-home pay calculated?</summary>
          <p>
            Take-home pay is your gross pay minus pre-tax deductions (traditional 401(k), HSA, health premiums),
            federal income tax, Social Security (6.2% up to {money0(fed.socialSecurityWageBase)} in {taxYear}), Medicare (1.45%, plus 0.9% on
            high earners), state and city income tax, and post-tax deductions such as Roth 401(k).
          </p>
        </details>
        <details>
          <summary>What are the {taxYear} federal tax brackets?</summary>
          <p>
            The federal rates are 10%, 12%, 22%, 24%, 32%, 35% and 37%. For single filers in {taxYear} the 12% bracket
            starts at {money0(fed.brackets.single[1].from)} and the 22% bracket at {money0(fed.brackets.single[2].from)}.
            The standard deduction is {money0(fed.standardDeduction.single)} for single filers,{" "}
            {money0(fed.standardDeduction.mfj)} for married couples filing jointly and{" "}
            {money0(fed.standardDeduction.hoh)} for heads of household. Switch the tax year at the top to compare.
          </p>
        </details>
        <details>
          <summary>Do I pay Michigan city income tax if I work in Pontiac but live elsewhere?</summary>
          <p>
            Yes. Pontiac taxes residents at 1% and nonresidents who work in the city at 0.5%. Detroit charges 2.4%
            for residents and 1.2% for nonresidents; Grand Rapids and Saginaw charge 1.5% and 0.75%. 401(k)
            contributions are not deductible for Michigan city income tax. Pick your city under “City / local
            income tax” above.
          </p>
        </details>
        <details>
          <summary>Does a 401(k) contribution lower my taxes?</summary>
          <p>
            A traditional 401(k) lowers federal and most state income tax, but not Social Security or Medicare.
            Roth 401(k) contributions are taken after tax. The {taxYear} employee limit is {money0(fed.limit401k)}.
          </p>
        </details>
      </section>

      <footer className="footer">
        Estimates only, not tax advice. Uses {taxYear} federal brackets, standard deduction, FICA and
        contribution limits ({fed.source}). Credits, itemized deductions, unlisted local taxes and
        withholding (W-4) adjustments are not included, so actual paychecks may differ.
      </footer>
    </div>
  );
}

function amt(lines: TaxLine[], key: string) {
  return lines.find((l) => l.key === key)?.amount ?? 0;
}

function Field(props: { label: string; prefix?: string; suffix?: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{props.label}</span>
      <span className={`control ${props.prefix ? "has-prefix" : ""} ${props.suffix ? "has-suffix" : ""}`}>
        {props.prefix && <span className="affix prefix">{props.prefix}</span>}
        {props.children}
        {props.suffix && <span className="affix suffix">{props.suffix}</span>}
      </span>
    </label>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}

function Group({ title, lines, per }: { title: string; lines: TaxLine[]; per: (n: number) => string }) {
  if (lines.length === 0) return null;
  return (
    <>
      <tr className="group">
        <th colSpan={2}>{title}</th>
      </tr>
      {lines.map((l) => (
        <tr key={l.key}>
          <th>{l.label}</th>
          <td>−{per(l.amount)}</td>
        </tr>
      ))}
    </>
  );
}
