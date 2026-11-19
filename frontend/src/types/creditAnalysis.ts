export const fmtCr = (v: number | null | undefined): string => {
  if (v === null || v === undefined || isNaN(v)) return '—';
  return Math.abs(v) >= 100
    ? Math.round(v).toLocaleString('en-IN')
    : (Math.round(v * 100) / 100).toLocaleString('en-IN');
};

const anlNums = (line: string): number[] => {
  const m = String(line).match(/-?[\d,]+\.?\d*%?/g) || [];
  return m.map((x) => parseFloat(x.replace(/[,%]/g, ''))).filter((v) => !isNaN(v));
};

function grab(text: string, label: string, opts?: { all?: boolean }): number | number[] | undefined {
  const lines = String(text).split('\n');
  const esc2 = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const pass of [new RegExp('^\\s*' + esc2, 'i'), new RegExp(esc2, 'i')]) {
    for (const ln of lines) {
      const m = ln.match(pass);
      if (!m) continue;
      const after = ln.slice((m.index ?? 0) + m[0].length);
      const ns = anlNums(after);
      if (!ns.length) continue;
      return opts?.all ? ns : ns[ns.length - 1];
    }
  }
  return undefined;
}

export interface ParsedReport {
  company: string;
  revenue?: number; ebitda?: number; ebitdaMargin?: number; pat?: number; netWorth?: number;
  de?: number; tolTnw?: number; icr?: number; totalDebt?: number; ltDebt?: number; stDebt?: number;
  financeCost?: number; ebit?: number; ca?: number; cl?: number; inventory?: number; receivables?: number;
  payables?: number; cash?: number; currentRatio?: number; quickRatio?: number; debtorDays?: number;
  invDays?: number; credDays?: number; wcCycle?: number; roce?: number; roe?: number; netMargin?: number;
  ocf?: number; employees?: number; score?: string; limit?: string; rating?: string;
  civilNI?: string[]; pending?: string[]; severity?: string; diversion?: string; gstDpd?: string[];
}

export function parseCredMatrix(text: string): ParsedReport {
  const g = (l: string, o?: { all?: boolean }) => grab(text, l, o) as number | undefined;
  return {
    company: (String(text).match(/^([A-Z][A-Z&.,' ]{6,})\s*$/m) || [])[1] || '',
    revenue: g('Operating Income') ?? g('Net revenue'),
    ebitda: g('EBITDA ₹') ?? g('Operating proft \\(EBITDA\\)') ?? g('Operating profit \\(EBITDA\\)'),
    ebitdaMargin: g('EBITDA Margin'),
    pat: g('PAT ₹') ?? g('Proft for the period') ?? g('Profit for the period'),
    netWorth: g('Net Worth') ?? g('Total equity'),
    de: g('D/E Ratio') ?? g('Debt to equity'),
    tolTnw: g('TOL/ATNW') ?? g('Total outside liability to'),
    icr: g('ICR') ?? g('Interest coverage'),
    totalDebt: g('Total Borrowing'),
    ltDebt: g('LT Borrowings') ?? g('Long term borrowings'),
    stDebt: g('ST Borrowings') ?? g('Short term borrowings'),
    financeCost: g('Finance Cost') ?? g('Finance costs'),
    ebit: g('Proft before interest and tax') ?? g('Profit before interest and tax'),
    ca: g('Total current assets'),
    cl: g('Total current liabilities'),
    inventory: g('Inventory ₹') ?? g('Inventories'),
    receivables: g('Trade Receivables') ?? g('Trade receivables'),
    payables: g('Trade Payables') ?? g('Trade payables'),
    cash: g('Cash and bank balances'),
    currentRatio: g('Current ratio'),
    quickRatio: g('Quick ratio'),
    debtorDays: g('Debtor Days') ?? g('Debtors / sales \\(days\\)'),
    invDays: g('Inventory Days') ?? g('Inventory / sales \\(days\\)'),
    credDays: g('Creditor Days') ?? g('Payables / sales \\(days\\)'),
    wcCycle: g('Net WC Cycle') ?? g('Cash conversion cycle'),
    roce: g('ROCE') ?? g('Return on capital employed'),
    roe: g('Return on equity'),
    netMargin: g('Net margin') ?? g('PAT Margin'),
    ocf: g('Operating Cash Flow'),
    employees: g('Employees'),
    score: (String(text).match(/SCORE\s*\n?\s*(\d+)/i) || [])[1],
    limit: (String(text).match(/LIMIT\s*\n?\s*₹\s*([\d.]+)\s*Cr/i) || [])[1],
    rating: (String(text).match(/((?:CRISIL|ICRA|CARE|India Ratings|Acuite|Brickwork)\s*[A-D][A-Za-z+\-\/ ]*)/i) || [])[1],
    civilNI: (String(text).match(/Civil\/NI\s*\n?\s*(\d+)\s*\/\s*(\d+)/i) || []).slice(1, 3),
    pending: (String(text).match(/Insolvency\s*\n?\s*(\d+)\s*\((\d+)P\)/i) || []).slice(1, 3),
    severity: (String(text).match(/Severity\s*\n?\s*(HIGH|MEDIUM|LOW)/i) || [])[1],
    diversion: (String(text).match(/Diversion\s*\n?\s*([\d.]+)%/i) || [])[1],
    gstDpd: (String(text).match(/TOTAL\s*-?\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/i) || []).slice(1, 6),
  };
}

export interface Computed {
  ocl?: number; mpbf2?: number; mpbf1?: number; wcGap?: number; margin25?: number;
  stVsMpbf?: number; crNow?: number | null; turnoverLimit?: number;
  quick?: number; quickBasis?: string; icrCalc?: number; debtCover?: number;
  dsoCalc?: number; dioCalc?: number; dpoCalc?: number; cccCalc?: number;
  wcToRev?: number; deCalc?: number;
}

export function anlCompute(d: ParsedReport): Computed {
  const n = (v: unknown) => (v === undefined || v === null || v === '' ? null : Number(v));
  const rev = n(d.revenue), ca = n(d.ca), cl = n(d.cl), st = n(d.stDebt), lt = n(d.ltDebt);
  const inv = n(d.inventory), rec = n(d.receivables), pay = n(d.payables), csh = n(d.cash);
  const ebit = n(d.ebit), fin = n(d.financeCost), nw = n(d.netWorth), ocf = n(d.ocf);
  const o: Computed = {};

  if (ca !== null && cl !== null) {
    const ocl = Math.max(0, cl - (st || 0));
    o.ocl = ocl;
    o.mpbf2 = Math.max(0, 0.75 * ca - ocl);
    o.mpbf1 = Math.max(0, 0.75 * (ca - ocl));
    o.wcGap = ca - ocl;
    o.margin25 = 0.25 * ca;
    if (st !== null) o.stVsMpbf = st - o.mpbf2;
    o.crNow = cl ? ca / cl : null;
  }
  if (rev) o.turnoverLimit = 0.2 * rev;

  if (csh !== null && rec !== null && cl) { o.quick = (csh + rec) / cl; o.quickBasis = 'cash + receivables'; }
  else if (ca !== null && inv !== null && cl) { o.quick = (ca - inv) / cl; o.quickBasis = 'current assets less inventory'; }

  if (ebit !== null && fin) o.icrCalc = ebit / fin;
  if (ocf !== null && (st !== null || lt !== null)) o.debtCover = ocf / ((st || 0) + (lt || 0));
  if (rev && rec !== null) o.dsoCalc = Math.round((rec / rev) * 365);
  if (rev && inv !== null) o.dioCalc = Math.round((inv / rev) * 365);
  if (rev && pay !== null) o.dpoCalc = Math.round((pay / rev) * 365);
  if (o.dsoCalc !== undefined && o.dioCalc !== undefined && o.dpoCalc !== undefined)
    o.cccCalc = o.dsoCalc + o.dioCalc - o.dpoCalc;
  if (rev && ca !== null && cl !== null) o.wcToRev = ((ca - cl) / rev) * 100;
  if (nw && (st !== null || lt !== null)) o.deCalc = ((st || 0) + (lt || 0)) / nw;
  return o;
}

export type Severity = 'bad' | 'warn' | 'note' | 'ok';
export interface Insight { sev: Severity; title: string; body: string; action: string }

export const SEV: Record<Severity, [string, string]> = {
  bad: ['Act on this', 'var(--red)'],
  warn: ['Watch', 'var(--amb)'],
  note: ['Worth knowing', 'var(--acc)'],
  ok: ['In order', 'var(--grn)'],
};

export function anlInsights(d: ParsedReport, c: Computed): Insight[] {
  const out: Insight[] = [];
  const n = (v: unknown) => (v === undefined || v === null || v === '' ? null : Number(v));
  const add = (sev: Severity, title: string, body: string, action: string) => out.push({ sev, title, body, action });
  const rev = n(d.revenue);

  if (c.mpbf2 !== undefined && n(d.stDebt) !== null) {
    const gap = c.stVsMpbf!;
    if (gap > 0) add('warn', 'Short-term borrowing is above the Tandon Method II ceiling',
      `Method II permits about ₹${fmtCr(c.mpbf2)} Cr against current assets of ₹${fmtCr(n(d.ca))} Cr. Drawings stand at ₹${fmtCr(n(d.stDebt))} Cr, roughly ₹${fmtCr(gap)} Cr beyond it. A credit officer computing MPBF lands here on page one.`,
      'Go in with the excess already explained — non-bank short-term debt, group lines, or a real build-up in current assets since the audited figures. An enhancement needs current assets to grow, not just the limit.');
    else add('ok', 'Room under the Tandon Method II ceiling',
      `Method II permits about ₹${fmtCr(c.mpbf2)} Cr; drawings are ₹${fmtCr(n(d.stDebt))} Cr, leaving roughly ₹${fmtCr(-gap)} Cr of headroom on the computation.`,
      'Headroom on paper is not a sanction. Size the ask to the funding gap the order book evidences, not to the ceiling.');
  }
  if (c.crNow !== null && c.crNow !== undefined && c.crNow < 1.33)
    add('warn', 'Current ratio is below the 1.33 benchmark',
      `At ${c.crNow.toFixed(2)}x the account sits under the level Method II is built to produce, which most banks still carry as a covenant.`,
      'Expect a covenant at 1.33x. If it cannot be met on current numbers, ask for it set at the actual level with a step-up, rather than signing one that breaches on day one.');
  if (c.quick !== undefined && c.quick !== null && c.quick < 0.75)
    add('warn', 'Quick ratio is thin',
      `At ${c.quick.toFixed(2)}x (on ${c.quickBasis || 'liquid assets'}), liquid cover of the short-term book is well under half. For a contractor the gap is work-in-progress, which converts only when the client certifies.`,
      'Carry the WIP and retention ageing into the first meeting. Unexplained WIP is the fastest way to lose a working-capital enhancement.');

  const tol = n(d.tolTnw), de = n(d.de);
  if (tol !== null && de !== null && tol - de > 0.5)
    add('warn', 'Reported gearing understates the real claim on the balance sheet',
      `Debt to equity reads ${de.toFixed(2)}x, but total outside liabilities to net worth is ${tol.toFixed(2)}x. The difference is creditors and other non-bank liabilities funding the business.`,
      'Lead with TOL/TNW yourself. A banker who finds the gap unprompted treats it as something you were hiding.');

  const icr = c.icrCalc !== undefined ? c.icrCalc : n(d.icr);
  if (icr !== null && icr !== undefined) {
    if (icr < 1.5) add('bad', 'Interest cover is below most covenant floors',
      `At ${icr.toFixed(2)}x there is very little between operating profit and the interest bill.`,
      'This is a secured, milestone-linked structure at best. Do not run it as a clean working-capital ask.');
    else if (icr < 3) add('warn', 'Interest cover is adequate but not comfortable',
      `At ${icr.toFixed(2)}x the buffer absorbs a normal year, not a bad one.`,
      'Expect a covenant floor and quarterly testing. Check the sanction does not set it above where the company already sits.');
  }

  const ocf = n(d.ocf), pat = n(d.pat);
  if (ocf !== null && pat !== null && pat > 0 && ocf < pat)
    add('warn', 'Profit is not converting into cash',
      `Operating cash flow of ₹${fmtCr(ocf)} Cr sits below profit after tax of ₹${fmtCr(pat)} Cr. The difference is absorbed by working capital.`,
      'A lender funds the cash cycle, not the P&L. Bring the year-on-year working-capital movement and what drove it.');
  if (c.cccCalc !== undefined && c.cccCalc > 90)
    add('warn', 'The cash cycle is long',
      `Roughly ${c.cccCalc} days from outlay to recovery on the filed figures.`,
      'Size the limit off the cycle. A cycle this long usually argues for milestone-linked disbursement rather than a plain cash credit.');

  if (d.civilNI?.[1] && Number(d.civilNI[1]) > 0)
    add('bad', 'There is a Negotiable Instruments Act matter on record',
      'A cheque-bounce case is on file. Whatever its merit, credit teams read it as a payment failure rather than a dispute.',
      'Get the facts, status and amount before submission and put them in the file yourself. Discovered at sanction stage, this stalls everything.');
  if (d.severity && String(d.severity).toUpperCase() === 'HIGH')
    add('warn', 'Legal risk is flagged High',
      `${d.pending?.[1] ? d.pending[1] + ' matters are shown pending. ' : ''}For a contractor a volume of disputes is normal; concentration and quantum are not.`,
      'Ask for the case schedule with claim amounts and management’s view on each, plus confirmation that provisions are made.');
  if (d.diversion && Number(d.diversion) > 25)
    add('warn', `The report carries a fund-diversion indicator of ${d.diversion}%`,
      'A derived signal rather than a finding, but it sits on a document the lender can pull too.',
      'Be ready to explain inter-company movements and related-party balances, with the group structure to hand.');
  if (d.gstDpd && d.gstDpd.length === 5) {
    const late = Number(d.gstDpd[2]) + Number(d.gstDpd[3]) + Number(d.gstDpd[4]);
    const tot = late + Number(d.gstDpd[0]) + Number(d.gstDpd[1]);
    if (tot && late / tot > 0.05) add('warn', 'GST filings show a pattern of delay',
      `${late} of ${tot} filings in the last year went beyond five days past due.`,
      'Minor alone, but it feeds the behavioural score. Worth a line in the covering note if the delays are explainable.');
  }
  if (String(d.rating || '').match(/BBB|BB|B[^A-Za-z]/i))
    add('note', 'Rating sits at the edge of many banks’ comfort',
      `Rated ${String(d.rating).trim()}. Several PSU banks price or decline below A-; most NBFCs and private banks will still look.`,
      'Route to lenders whose policy admits this grade rather than spending three weeks discovering it. Rating-linked pricing is negotiable; policy is not.');

  if (rev && rev <= 50)
    add('note', 'The turnover method applies at this size',
      `On turnover of ₹${fmtCr(rev)} Cr the Nayak computation puts working capital at 25% (₹${fmtCr(rev * 0.25)} Cr), the bank funding 20% (₹${fmtCr(rev * 0.2)} Cr) and the borrower bringing 5% (₹${fmtCr(rev * 0.05)} Cr) as margin.`,
      'RBI mandates this method for MSE borrowers up to roughly ₹5 crore of limits. Above that banks fall back on MPBF or cash budget.');

  const order: Record<Severity, number> = { bad: 0, warn: 1, note: 2, ok: 3 };
  return out.sort((a, b) => order[a.sev] - order[b.sev]);
}
