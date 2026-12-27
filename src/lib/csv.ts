export function toCsv(rows: (string | number | null)[][]) {
  return rows.map((row) => row.map((value) => {
    let s = String(value ?? '');
    // Stop spreadsheet programs from running user text as a formula.
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  }).join(',')).join('\r\n');
}
