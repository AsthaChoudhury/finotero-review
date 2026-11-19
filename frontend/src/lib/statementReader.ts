import type { DgFigures, DgNumField } from './diagnostic';

export interface ReadResult {
  vals: Partial<Pick<DgFigures, DgNumField | 'imports' | 'exports'>>;
  meta: { unit: Unit; unitsAssumed: boolean; found: DgNumField[]; missing: string[]; lines: number };
}

export async function fileToLines(file: File): Promise<string[]> {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf' || file.type === 'application/pdf') return pdfLines(file);
  if (ext === 'xlsx' || ext === 'xlsm') return xlsxLines(file);
  if (ext === 'docx') return docxLines(file);
  if (['txt', 'csv', 'text', 'md'].includes(ext)) return (await file.text()).split(/\r?\n/);
  if (ext === 'xls' || ext === 'doc') throw new Error(`Old .${ext} format — save it as .${ext}x or PDF first.`);
  if (file.type.startsWith('image/')) throw new Error('Photos need OCR, which this reader doesn’t do — upload the PDF, or enter the figures by hand.');
  throw new Error('Use a PDF, Excel (.xlsx) or Word (.docx) file.');
}

async function pdfLines(file: File): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const lines: string[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const content = await (await pdf.getPage(p)).getTextContent();
    const rows: { y: number; parts: { x: number; s: string }[] }[] = [];
    content.items.forEach((it) => {
      if (!('str' in it) || !it.str.trim()) return;
      const y = Math.round(it.transform[5]);
      let row = rows.find((r) => Math.abs(r.y - y) <= 2);
      if (!row) { row = { y, parts: [] }; rows.push(row); }
      row.parts.push({ x: it.transform[4], s: it.str });
    });
    rows.sort((a, b) => b.y - a.y).forEach((r) => lines.push(r.parts.sort((a, b) => a.x - b.x).map((x) => x.s).join('  ')));
  }
  if (lines.length < 5) throw new Error('No text in this PDF — it looks like a scan. Enter the figures by hand, or upload an exported PDF.');
  return lines;
}

async function xlsxLines(file: File): Promise<string[]> {
  const readXlsxFile = (await import('read-excel-file/browser')).default;
  const sheets = await readXlsxFile(file);
  return sheets.flatMap(({ data }) => data.map((row) => row.map((v) => (v == null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v))).join('  ').trim()));
}

async function docxLines(file: File): Promise<string[]> {
  const { unzipSync, strFromU8 } = await import('fflate');
  const zip = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => f.name === 'word/document.xml' });
  const xml = zip['word/document.xml'];
  if (!xml) throw new Error('This is not a Word document.');
  const doc = new DOMParser().parseFromString(strFromU8(xml), 'application/xml');
  const text = (el: Element) => Array.from(el.getElementsByTagName('w:t')).map((t) => t.textContent ?? '').join('');
  const lines: string[] = [];
  const body = doc.getElementsByTagName('w:body')[0];
  Array.from(body?.children ?? []).forEach((el) => {
    if (el.tagName === 'w:p') lines.push(text(el));
    else if (el.tagName === 'w:tbl') {
      Array.from(el.getElementsByTagName('w:tr')).forEach((tr) => lines.push(Array.from(tr.getElementsByTagName('w:tc')).map(text).join('  ')));
    }
  });
  return lines;
}

const UNIT_RE = /(?:^|[^a-z])(?:rs\.?|₹|inr|rupees|amounts?|figures)[^\n]{0,30}?\bin\s+(?:₹|rs\.?|inr)?\s*(lakhs?|lacs?|crores?|thousands?|'000|000s|millions?|rupees)\b/i;
export type Unit = 'rupees' | 'thousand' | 'lakh' | 'million' | 'crore';
export const UNITS: Unit[] = ['rupees', 'thousand', 'lakh', 'million', 'crore'];
const TO_CRORE: Record<Unit, number> = { rupees: 1e-7, thousand: 1e-4, lakh: 0.01, million: 0.1, crore: 1 };
const unitKey = (u: string): Unit => (/lakh|lac/i.test(u) ? 'lakh' : /crore/i.test(u) ? 'crore' : /thousand|000/i.test(u) ? 'thousand' : /million/i.test(u) ? 'million' : 'rupees');

const NUM_TOKEN = /\(?-?[\d,]+(?:\.\d+)?\)?|(?<=\s)[-–—](?=\s|$)/g;
function numbersIn(rest: string): number[] {
  const toks = rest.match(NUM_TOKEN) ?? [];
  const nums = toks.map((t) => {
    if (/^[-–—]$/.test(t)) return 0;
    const neg = t.startsWith('(') && t.endsWith(')');
    const v = parseFloat(t.replace(/[(),]/g, ''));
    return isNaN(v) ? NaN : neg ? -v : v;
  }).filter((v) => !isNaN(v));
  if (nums.length >= 3 && Number.isInteger(nums[0]) && nums[0] > 0 && nums[0] < 60 && !/[,.]/.test(toks[0] ?? '')) nums.shift();
  return nums;
}

type Section = 'nca' | 'ca' | 'ncl' | 'cl' | 'eq' | 'pl' | 'cf' | '';
const SECTIONS: [RegExp, Section][] = [
  [/^non[- ]current liabilities/i, 'ncl'], [/^current liabilities/i, 'cl'],
  [/^non[- ]current assets/i, 'nca'], [/^current assets/i, 'ca'],
  [/^(equity|shareholders'? funds)$/i, 'eq'],
  [/^(statement of )?profit and loss|^income$|^revenue$/i, 'pl'],
  [/^cash flows? (statement|from)/i, 'cf'],
];

interface Hit { cur: number; prior?: number }

export function extractFigures(lines: string[], unit?: Unit): ReadResult {
  const unitLine = lines.find((l) => UNIT_RE.test(l));
  const unitWord = unitLine ? (unitLine.match(UNIT_RE) as RegExpMatchArray)[1] : '';
  const k: Unit = unit ?? unitKey(unitWord);
  const scale = TO_CRORE[k];

  let section: Section = '';
  const rows: { label: string; nums: number[]; section: Section }[] = [];
  lines.forEach((raw) => {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) return;
    const sec = SECTIONS.find(([re]) => re.test(line));
    if (sec) section = sec[1];
    if (/^[(\d-–—]/.test(line)) { rows.push({ label: '', nums: numbersIn(' ' + line), section }); return; }
    const m = line.match(/^([^\d(₹-][^\d]*?)\s+(?=[(\d-–—])/);
    const label = (m ? m[1] : line).replace(/[:.]+$/, '').trim();
    const nums = m ? numbersIn(' ' + line.slice(m[0].length - 1)) : [];
    rows.push({ label, nums, section });
  });
  rows.forEach((r, i) => {
    if (!r.nums.length) return;
    const before = rows[i - 1] && !rows[i - 1].nums.length && !SECTIONS.some(([re]) => re.test(rows[i - 1].label)) ? rows[i - 1].label : '';
    const after = !r.label && rows[i + 1] && !rows[i + 1].nums.length ? rows[i + 1].label : '';
    r.label = [before && !r.label.match(/^[A-Z(]/) ? before : !r.label ? before : '', r.label, after].filter(Boolean).join(' ');
  });
  const find = (re: RegExp, within?: Section[]): Hit | undefined => {
    const r = rows.find((x) => re.test(x.label) && x.nums.length > 0 && (!within || within.includes(x.section)));
    return r ? { cur: r.nums[0] * scale, prior: r.nums.length > 1 ? r.nums[1] * scale : undefined } : undefined;
  };
  const sum = (...hits: (Hit | undefined)[]): Hit | undefined => {
    const hs = hits.filter((h): h is Hit => !!h);
    if (!hs.length) return undefined;
    const prior = hs.every((h) => h.prior !== undefined) ? hs.reduce((s, h) => s + (h.prior as number), 0) : undefined;
    return { cur: hs.reduce((s, h) => s + h.cur, 0), prior };
  };

  const rev = find(/^revenue from operations/i);
  const cogs = sum(
    find(/^cost of (raw )?materials? consumed/i),
    find(/^purchases? of stock[- ]in[- ]trade/i),
    find(/^changes? in inventor(y|ies)/i),
  );
  const finCost = find(/^finance costs?/i);
  const pbt = find(/^(profit|\(?loss\)?|profit\s*\/\s*\(loss\))\s*before tax/i);
  const dep = find(/^depreciation and amorti[sz]ation/i);
  const ebitda = pbt && finCost && dep ? sum(pbt, finCost, dep) : undefined;
  const ar = find(/^trade receivables/i, ['ca', '']);
  const inv = find(/^inventories/i, ['ca', '']);
  const ap = find(/^trade payables/i, ['cl', '']);
  const stDebt = sum(
    find(/^short[- ]term borrowings/i) ?? find(/^borrowings/i, ['cl']),
    find(/^current maturities of long[- ]term (debt|borrowings)/i),
  );
  const ltDebt = find(/^long[- ]term borrowings/i) ?? find(/^borrowings/i, ['ncl']);
  const netWorth = find(/^total equity$/i) ?? find(/^(total )?shareholders'? funds/i)
    ?? sum(find(/^(equity )?share capital/i), find(/^(other equity|reserves (and|&) surplus)/i));
  const cash = sum(find(/^cash and cash equivalents/i, ['ca', '']), find(/^(other )?bank balances? other than/i, ['ca', '']));
  const cwip = find(/^capital work[- ]in[- ]progress/i);

  const vals: ReadResult['vals'] = {};
  const found: DgNumField[] = [];
  const put = (key: DgNumField, v: number | undefined) => {
    if (v === undefined || !isFinite(v)) return;
    vals[key] = String(Math.round(v * 100) / 100);
    found.push(key);
  };
  const pair = (key: DgNumField, prior: DgNumField | null, h: Hit | undefined) => { put(key, h?.cur); if (prior) put(prior, h?.prior); };
  pair('rev', 'revPrior', rev); pair('cogs', 'cogsPrior', cogs); put('ebitda', ebitda?.cur); put('finCost', finCost?.cur);
  pair('ar', 'arPrior', ar); pair('inv', 'invPrior', inv); pair('ap', 'apPrior', ap);
  pair('stDebt', 'stDebtPrior', stDebt); pair('ltDebt', 'ltDebtPrior', ltDebt);
  put('netWorth', netWorth?.cur); put('cash', cash?.cur); put('cwip', cwip?.cur);

  const all = lines.join('\n');
  if (/cif value of imports|value of imports|imported (raw )?materials/i.test(all)) vals.imports = true;
  if (/fob value of exports|export (sales|revenue|turnover)|earnings in foreign exchange/i.test(all)) vals.exports = true;

  const names: Partial<Record<DgNumField, string>> = {
    rev: 'revenue', cogs: 'cost of materials', ebitda: 'EBITDA', finCost: 'finance cost', ar: 'receivables', inv: 'inventory',
    ap: 'payables', stDebt: 'short-term borrowings', ltDebt: 'long-term borrowings', netWorth: 'net worth', cash: 'cash',
  };
  const missing = (Object.keys(names) as DgNumField[]).filter((f) => !found.includes(f)).map((f) => names[f] as string);
  missing.push('gross block', 'promoter loans');
  return {
    vals,
    meta: {
      unit: k, unitsAssumed: !unit && !unitWord,
      found, missing, lines: lines.length,
    },
  };
}

export async function readStatements(file: File): Promise<{ lines: string[]; result: ReadResult }> {
  if (file.size > 28 * 1024 * 1024) throw new Error('That file is over 28 MB. Upload only the Balance Sheet, P&L and notes.');
  const lines = await fileToLines(file);
  return { lines, result: extractFigures(lines) };
}
