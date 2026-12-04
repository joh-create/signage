/** RFC 4180 cell encoding with spreadsheet formula-injection protection. */
export function csvCell(value) {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const csvRow = (values) => `${values.map(csvCell).join(',')}\r\n`;

export const toCsv = (header, rows) => csvRow(header) + rows.map(csvRow).join('');
