# Take-Home Salary Calculator

**Live app:** https://jana4al.github.io/take-home-salary-calculator/

Estimate your US take-home pay after federal income tax, Social Security, Medicare, state income tax and payroll deductions, using **2026 and 2027** tax-year figures (pick the year in the app; it defaults to the current year).

## Features

- Annual salary or hourly (rate × hours/week × 52)
- Weekly, bi-weekly, semi-monthly or monthly paychecks; view results per paycheck, monthly or annually
- Filing status: single, married filing jointly, head of household
- 2026 and 2027 federal brackets and standard deduction (IRS Rev. Proc. 2025-32 and 2026-35)
- FICA: Social Security (6.2% up to the $184,500 wage base in 2026, $192,300 in 2027), Medicare (1.45% + 0.9% Additional Medicare)
- Pre-tax deductions: traditional 401(k) (capped at $24,500 in 2026, $25,500 in 2027), HSA, health premiums (Section 125, also exempt from FICA)
- Post-tax deductions: Roth 401(k), other
- City income tax: all 23 Michigan cities with an income tax (e.g. Detroit, Pontiac, Grand Rapids), with resident vs. work-only rates, plus a custom local rate
- State income tax: no-tax states, flat-tax states, progressive brackets for California (incl. SDI) and New York, or a custom rate for any other state
- Download a one-page PDF summary
- Inputs saved in your browser (localStorage); light and dark mode

## Run locally

```bash
npm install
npm run dev     # http://localhost:5199
npm test        # tax engine unit tests
npm run build   # type-check + production build to dist/
```

## Project layout

- `src/tax/federal.ts` – 2026 federal brackets, deductions, FICA and contribution limits
- `src/tax/states.ts` – state tax tables
- `src/tax/calculate.ts` – pure calculation engine (`calculateTakeHome`)
- `src/tax/calculate.test.ts` – unit tests
- `src/App.tsx` – React UI

## Limitations

Estimates only, not tax advice. Tax credits (e.g. Child Tax Credit), itemized deductions, local taxes outside Michigan cities (use the custom rate), state exemptions and credits, and W-4 withholding adjustments are not modeled. California and New York use their latest published (2025) state brackets.

## Adding a new tax year

Add an entry to `FEDERAL_YEARS` in `src/tax/federal.ts` (standard deduction, bracket starts, Social Security wage base, 401(k) and HSA limits) and a test in `src/tax/calculate.test.ts`. The year switch picks it up automatically.
