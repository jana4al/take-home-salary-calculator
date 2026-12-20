import type { RowInput, Styles } from "jspdf-autotable";
import { getFederalYear } from "./tax/federal";
import type { SalaryResult, TaxLine } from "./tax/types";

export interface PdfSummaryInput {
  result: SalaryResult;
  taxYear: number;
  payPeriods: number;
  frequencyLabel: string;
  /** Label/value pairs describing what the user entered. */
  inputs: [string, string][];
}

// jsPDF's built-in fonts only cover basic Latin, so keep to plain ASCII here.
const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

const ACCENT: [number, number, number] = [47, 111, 79];
const MUTED: [number, number, number] = [93, 100, 112];

/** Builds a one-page PDF summary and starts the download. */
export async function downloadPdf(summary: PdfSummaryInput): Promise<void> {
  const doc = await buildPdf(summary);
  doc.save(`take-home-pay-${summary.taxYear}.pdf`);
}

/** Builds the PDF document. jsPDF is loaded on demand to keep the main bundle small. */
export async function buildPdf(summary: PdfSummaryInput) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const { result, taxYear, payPeriods, frequencyLabel, inputs } = summary;

  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 48;
  let y = margin;

  // ---- Title ----
  doc.setFont("helvetica", "bold").setFontSize(20).setTextColor(22, 24, 29);
  doc.text("Take-Home Pay Summary", margin, y + 6);
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...MUTED);
  const generated = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  doc.text(`${taxYear} tax year  |  Generated ${generated}`, margin, y + 24);
  y += 46;

  // ---- Headline box ----
  doc.setFillColor(231, 242, 236).roundedRect(margin, y, pageW - margin * 2, 70, 8, 8, "F");
  doc.setFontSize(10).setTextColor(...MUTED);
  doc.text(`Take-home pay per paycheck (${frequencyLabel.toLowerCase()})`, margin + 16, y + 22);
  doc.setFont("helvetica", "bold").setFontSize(26).setTextColor(...ACCENT);
  doc.text(usd(result.netAnnual / payPeriods), margin + 16, y + 52);
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...MUTED);
  const right = pageW - margin - 16;
  doc.text(`${usd(result.netAnnual / 12)} per month`, right, y + 30, { align: "right" });
  doc.text(`${usd(result.netAnnual)} per year`, right, y + 46, { align: "right" });
  y += 92;

  // ---- Inputs ----
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Your details", ""]],
    body: inputs,
    theme: "plain",
    styles: { fontSize: 9.5, cellPadding: { top: 3, bottom: 3, left: 0, right: 0 } },
    headStyles: { fontStyle: "bold", fontSize: 11, textColor: [22, 24, 29] },
    columnStyles: { 0: { textColor: MUTED, cellWidth: 200 } },
  });
  y = lastY(doc) + 18;

  // ---- Breakdown ----
  const row = (label: string, amount: number, sign = "") => [
    label,
    sign + usd(amount),
    sign + usd(amount / 12),
    sign + usd(amount / payPeriods),
  ];
  const group = (title: string, lines: TaxLine[]): RowInput[] =>
    lines.length ? [[{ content: title.toUpperCase(), colSpan: 4, styles: GROUP_STYLE }], ...lines.map((l) => row(l.label, l.amount, "-"))] : [];

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Breakdown", "Annual", "Monthly", "Per paycheck"]],
    body: [
      row("Gross pay", result.gross),
      ...group("Pre-tax deductions", result.preTax),
      ...group("Taxes", result.taxes),
      ...group("Post-tax deductions", result.postTax),
    ],
    foot: [row("Take-home pay", result.netAnnual)],
    theme: "grid",
    styles: { fontSize: 9.5, cellPadding: 5, lineColor: [226, 229, 234], lineWidth: 0.5 },
    headStyles: { fillColor: [246, 247, 249], textColor: [22, 24, 29], fontStyle: "bold" },
    footStyles: { fillColor: ACCENT, textColor: 255, fontStyle: "bold" },
    columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    didParseCell: (data) => {
      if (data.section !== "body" && data.column.index > 0) data.cell.styles.halign = "right";
      if (data.section === "body" && data.row.index === 0) data.cell.styles.fontStyle = "bold";
    },
  });
  y = lastY(doc) + 18;

  // ---- Key rates ----
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Effective tax rate", "Federal marginal rate", "Federal taxable income", "Total taxes (year)"]],
    body: [
      [pct(result.effectiveTaxRate), pct(result.marginalFederalRate), usd(result.federalTaxableIncome), usd(result.totalTaxes)],
    ],
    theme: "plain",
    styles: { fontSize: 11, fontStyle: "bold", cellPadding: { top: 2, bottom: 2, left: 0, right: 8 } },
    headStyles: { fontSize: 8.5, fontStyle: "normal", textColor: MUTED },
  });
  y = lastY(doc) + 20;

  // ---- Notes & disclaimer ----
  doc.setFontSize(8.5).setTextColor(...MUTED);
  const width = pageW - margin * 2;
  const notes = [
    ...result.notes,
    `Estimates only, not tax advice. Uses ${taxYear} federal brackets, standard deduction, FICA and contribution limits (${getFederalYear(taxYear).source}). Credits, itemized deductions, unlisted local taxes and W-4 adjustments are not included, so actual paychecks may differ.`,
  ];
  for (const note of notes) {
    const lines = doc.splitTextToSize(`- ${note}`, width) as string[];
    doc.text(lines, margin, y);
    y += lines.length * 11 + 3;
  }

  return doc;
}

const GROUP_STYLE: Partial<Styles> = { fontStyle: "bold", fontSize: 8, textColor: MUTED, fillColor: [255, 255, 255] };

function lastY(doc: unknown): number {
  return (doc as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}
