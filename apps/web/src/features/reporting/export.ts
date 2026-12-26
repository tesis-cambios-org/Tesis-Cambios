import type { OperationalReport } from '@el-flaco/contracts';
const escapeXml = (s: string) =>
  [...s]
    .filter((v) => {
      const code = v.codePointAt(0)!;
      return (
        [9, 10, 13].includes(code) ||
        (code >= 32 && code <= 0xd7ff) ||
        (code >= 0xe000 && code <= 0xfffd) ||
        code >= 0x10000
      );
    })
    .join('')
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&apos;');
// SpreadsheetML uses explicit String cells: user text is never interpreted as a formula.
export function reportExcel(report: OperationalReport) {
  const row = (cells: string[]) =>
    '<Row>' +
    cells.map((s) => '<Cell><Data ss:Type="String">' + escapeXml(s) + '</Data></Cell>').join('') +
    '</Row>';
  const sheets = report.sections
    .map(
      (s, index) =>
        `<Worksheet ss:Name="Reporte ${index + 1}"><Table>${row([s.title])}${row([s.description])}${row(['Desde', report.query.from, 'Hasta', report.query.to])}${row(['Generado', report.generatedAt])}${(report.filterSummary ?? []).map((f) => row([f.label, f.value])).join('')}${row(s.columns)}${s.rows.map(row).join('')}</Table></Worksheet>`,
    )
    .join('');
  return (
    '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
    sheets +
    '</Workbook>'
  );
}
export function downloadReport(report: OperationalReport) {
  const href = URL.createObjectURL(
    new Blob([reportExcel(report)], { type: 'application/xml;charset=utf-8' }),
  );
  const a = document.createElement('a');
  a.href = href;
  a.download = `reporte-${report.query.kind}-${report.query.from}-${report.query.to}.xml`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
