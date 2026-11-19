const FORMULA_START = /^[=+\-@\t\r]/;

export const csvCell = (v: unknown, numeric = false): string => {
  const s = v == null ? '' : String(v);
  if (s === '') return '';
  if (numeric && s.trim() !== '' && !isNaN(Number(s))) return s;
  const safe = FORMULA_START.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
};

export const toCsv = (header: string[], rows: unknown[][], numericCols: Set<number> = new Set()) =>
  '﻿' + [header.map((h) => csvCell(h)), ...rows.map((r) => r.map((v, i) => csvCell(v, numericCols.has(i))))]
    .map((r) => r.join(',')).join('\r\n');

export const downloadCsv = (fileName: string, csv: string) => {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const el = document.createElement('a');
  el.href = url;
  el.download = fileName;
  el.click();
  URL.revokeObjectURL(url);
};
