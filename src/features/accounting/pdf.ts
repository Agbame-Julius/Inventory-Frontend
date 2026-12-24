/** One row of a statement in a PDF: a section heading, an indented line, a subtotal or the grand total. */
export interface PdfRow {
  cells: string[];
  kind: 'section' | 'line' | 'subtotal' | 'total';
  indent?: number;
}

/**
 * A financial statement as a PDF download: business name, title, period or
 * "as at" date and currency in the header, figures right-aligned. jsPDF is
 * loaded only when someone exports.
 */
export async function downloadStatementPdf({
  filename,
  business,
  title,
  subtitle,
  currency,
  head,
  rows,
  notes = [],
}: {
  filename: string;
  business: string;
  title: string;
  subtitle: string;
  currency: string;
  head: string[];
  rows: PdfRow[];
  notes?: string[];
}): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 48;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(business, margin, 56);
  doc.setFontSize(18);
  doc.setTextColor(20);
  doc.text(title, margin, 80);
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(`${subtitle}  ·  Amounts in ${currency}`, margin, 98);

  autoTable(doc, {
    startY: 116,
    margin: { left: margin, right: margin },
    head: [head],
    body: rows.map((r) => r.cells.map((c, i) => (i === 0 ? `${'    '.repeat(r.indent ?? 0)}${c}` : c))),
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: { top: 4, bottom: 4, left: 4, right: 4 }, textColor: 30 },
    headStyles: { fontStyle: 'bold', textColor: 90, lineWidth: { bottom: 0.75 }, lineColor: 180 },
    columnStyles: Object.fromEntries(head.map((_, i) => [i, { halign: i === 0 ? 'left' : 'right' }])),
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const row = rows[data.row.index];
      if (!row) return;
      if (row.kind === 'section') {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = 70;
        data.cell.styles.fillColor = [243, 244, 246];
      } else if (row.kind === 'subtotal') {
        data.cell.styles.fontStyle = 'bold';
      } else if (row.kind === 'total') {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [238, 242, 255];
      }
    },
  });
  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  doc.setFontSize(9);
  doc.setTextColor(110);
  for (const note of notes) {
    doc.text(note, margin, y, { maxWidth: 500 });
    y += 14;
  }
  doc.text(`Printed ${new Date().toLocaleString()}`, margin, doc.internal.pageSize.getHeight() - 30);
  doc.save(filename);
}

/** A plain number with 2 decimals and thousands separators, for PDF cells. */
export function pdfMoney(value: number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
