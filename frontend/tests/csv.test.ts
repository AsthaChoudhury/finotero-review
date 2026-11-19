import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from '../src/lib/csv';

describe('csvCell', () => {
  it('neutralises anything a spreadsheet would run as a formula', () => {
    expect(csvCell('=HYPERLINK("http://evil","x")')).toBe(`"'=HYPERLINK(""http://evil"",""x"")"`);
    expect(csvCell('+91 98765')).toBe(`"'+91 98765"`);
    expect(csvCell('-cmd')).toBe(`"'-cmd"`);
    expect(csvCell('@SUM(A1)')).toBe(`"'@SUM(A1)"`);
    expect(csvCell('\t=1')).toBe(`"'\t=1"`);
  });

  it('leaves ordinary text and real numbers alone', () => {
    expect(csvCell('Acme, "Pvt" Ltd')).toBe('"Acme, ""Pvt"" Ltd"');
    expect(csvCell(-12.5, true)).toBe('-12.5');
    expect(csvCell('-12.5', true)).toBe('-12.5');
    expect(csvCell('-x', true)).toBe(`"'-x"`);
    expect(csvCell(null)).toBe('');
  });

  it('builds a file Excel opens as UTF-8, one line per row', () => {
    const csv = toCsv(['Name', 'Amount'], [['=evil', 5]], new Set([1]));
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv.split('\r\n')).toEqual(['﻿"Name","Amount"', `"'=evil",5`]);
  });
});
