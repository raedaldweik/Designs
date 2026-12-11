/** Saves rows as a CSV file that opens correctly in Excel, Arabic included. */
export function saveCsv(name: string, rows: string[][]) {
  const cell = (c: string) => `"${c.replace(/"/g, '""')}"`;
  const csv = '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
