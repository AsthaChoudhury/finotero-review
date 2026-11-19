import type { ApiCreditAnalysis } from './queries';

export interface DgFigures {
  rev: string; revPrior: string; cogs: string; cogsPrior: string; ebitda: string; finCost: string;
  ar: string; arPrior: string; inv: string; invPrior: string; ap: string; apPrior: string;
  stDebt: string; ltDebt: string; stDebtPrior: string; ltDebtPrior: string; dirLoans: string;
  grossBlock: string; grossBlockPrior: string; cwip: string; netWorth: string; cash: string;
  sanctioned: string; newCharge: 'yes' | 'no'; gstMonthly: string; imports: boolean; exports: boolean;
}
export type DgNumField = Exclude<keyof DgFigures, 'newCharge' | 'imports' | 'exports'>;

export const BLANK: DgFigures = {
  rev: '', revPrior: '', cogs: '', cogsPrior: '', ebitda: '', finCost: '', ar: '', arPrior: '', inv: '', invPrior: '',
  ap: '', apPrior: '', stDebt: '', ltDebt: '', stDebtPrior: '', ltDebtPrior: '', dirLoans: '', grossBlock: '', grossBlockPrior: '',
  cwip: '', netWorth: '', cash: '', sanctioned: '', newCharge: 'no', gstMonthly: '', imports: false, exports: false,
};
export const DEMO: DgFigures = {
  rev: '142', revPrior: '108', cogs: '104', cogsPrior: '80', ebitda: '13.2', finCost: '4.1', ar: '31', arPrior: '22', inv: '26',
  invPrior: '19', ap: '14', apPrior: '13', stDebt: '26', ltDebt: '9', stDebtPrior: '21', ltDebtPrior: '6', dirLoans: '3.5',
  grossBlock: '48', grossBlockPrior: '37', cwip: '6.5', netWorth: '34', cash: '1.8', sanctioned: '28', newCharge: 'no',
  gstMonthly: '15.5', imports: true, exports: false,
};

export const DG_FIELDS: { title: string; fields: [DgNumField, string, string][] }[] = [
  { title: 'Profit and loss', fields: [['rev', 'Revenue', '142'], ['revPrior', 'Revenue, prior year', '108'], ['cogs', 'Cost of materials / COGS', '104'],
    ['cogsPrior', 'COGS, prior year', '80'], ['ebitda', 'EBITDA', '13.2'], ['finCost', 'Finance cost', '4.1']] },
  { title: 'The working capital cycle', fields: [['ar', 'Trade receivables', '31'], ['arPrior', 'Receivables, prior', '22'], ['inv', 'Inventory', '26'],
    ['invPrior', 'Inventory, prior', '19'], ['ap', 'Trade payables', '14'], ['apPrior', 'Payables, prior', '13']] },
  { title: 'Debt and funding', fields: [['stDebt', 'Short-term borrowings', '26'], ['ltDebt', 'Long-term borrowings', '9'],
    ['stDebtPrior', 'Short-term, prior', '21'], ['ltDebtPrior', 'Long-term, prior', '6'], ['dirLoans', 'Loans from promoters', '3.5'],
    ['netWorth', 'Net worth', '34'], ['cash', 'Cash and bank', '1.8']] },
  { title: 'Fixed assets', fields: [['grossBlock', 'Gross block', '48'], ['grossBlockPrior', 'Gross block, prior', '37'], ['cwip', 'Capital work in progress', '6.5']] },
  { title: 'What the books don’t show', fields: [['sanctioned', 'Working capital limits sanctioned today', '28'], ['gstMonthly', 'GST turnover, monthly run-rate', '15.5']] },
];

const n = (v: unknown) => { const x = parseFloat(String(v)); return isNaN(x) ? 0 : x; };
export const has = (v: unknown) => v !== '' && v !== undefined && v !== null && !isNaN(parseFloat(String(v)));
export const cr = (v: number | null | undefined, dp = 1) => (v === null || v === undefined || isNaN(v) ? '—' : `₹${v.toFixed(dp)} Cr`);
export const days = (v: number | null | undefined) => (v === null || v === undefined || isNaN(v) || !isFinite(v) ? '—' : `${Math.round(v)}d`);
export const pct = (v: number | null | undefined, dp = 1) => (v === null || v === undefined || isNaN(v) || !isFinite(v) ? '—' : `${v.toFixed(dp)}%`);

export interface Signal { id: string; sev: 1 | 2 | 3; head: string; body: string; prod: string[] }
export interface Lever { label: string; from: string; to: string; amt: number; annual?: boolean }
export interface Diagnosis {
  dso: number; dio: number; dpo: number; ccc: number; dsoP: number | null; dioP: number | null; dpoP: number | null;
  rev: number; fwdRev: number; gstAnnual: number | null; growthAudit: number | null; growthSinceAudit: number | null;
  wcNow: number; wcFwd: number; mpbf: number; sanctioned: number; gapNow: number; gapFwd: number; bankHeadroom: number; wedge: number;
  cof: number | null; coverage: number | null; leverage: number | null; currentRatio: number | null; capex: number | null; avgDebt: number;
  sig: Signal[]; levers: Lever[]; totalRelease: number;
}

export function analyse(f: DgFigures): Diagnosis | null {
  const rev = n(f.rev), revP = n(f.revPrior);
  const cogs = n(f.cogs) || rev * 0.72;
  const cogsP = n(f.cogsPrior);
  const ar = n(f.ar), arP = n(f.arPrior);
  const inv = n(f.inv), invP = n(f.invPrior);
  const ap = n(f.ap), apP = n(f.apPrior);
  const stDebt = n(f.stDebt), ltDebt = n(f.ltDebt);
  const debtNow = stDebt + ltDebt;
  const debtPrior = n(f.stDebtPrior) + n(f.ltDebtPrior);
  const gb = n(f.grossBlock), gbP = n(f.grossBlockPrior);
  const nw = n(f.netWorth);
  if (rev <= 0) return null;
  const dso = (ar / rev) * 365;
  const dio = cogs > 0 ? (inv / cogs) * 365 : 0;
  const dpo = cogs > 0 ? (ap / cogs) * 365 : 0;
  const ccc = dso + dio - dpo;
  const dsoP = revP > 0 ? (arP / revP) * 365 : null;
  const dioP = cogsP > 0 ? (invP / cogsP) * 365 : null;
  const dpoP = cogsP > 0 ? (apP / cogsP) * 365 : null;
  const gstAnnual = has(f.gstMonthly) ? n(f.gstMonthly) * 12 : null;
  const growthAudit = revP > 0 ? (rev / revP - 1) * 100 : null;
  const growthSinceAudit = gstAnnual ? (gstAnnual / rev - 1) * 100 : null;
  const fwdRev = gstAnnual ? gstAnnual : growthAudit !== null ? rev * (1 + Math.max(0, growthAudit) / 100) : rev;
  const wcNow = (rev / 365) * ccc;
  const wcFwd = (fwdRev / 365) * ccc;
  const ca = ar + inv + n(f.cash);
  const ocl = ap;
  const mpbf = Math.max(0, 0.75 * ca - ocl);
  const sanctioned = has(f.sanctioned) ? n(f.sanctioned) : stDebt;
  const gapNow = wcNow - sanctioned;
  const gapFwd = wcFwd - sanctioned;
  const bankHeadroom = mpbf - sanctioned;
  const wedge = Math.max(0, wcFwd - Math.max(mpbf, sanctioned));
  const avgDebt = debtPrior > 0 ? (debtNow + debtPrior) / 2 : debtNow;
  const cof = avgDebt > 0 ? (n(f.finCost) / avgDebt) * 100 : null;
  const coverage = n(f.finCost) > 0 ? n(f.ebitda) / n(f.finCost) : null;
  const leverage = nw > 0 ? debtNow / nw : null;
  const currentRatio = ap + stDebt > 0 ? ca / (ap + stDebt) : null;
  const capex = gbP > 0 ? gb - gbP : null;
  const perDayRev = rev / 365;
  const perDayCogs = cogs / 365;
  const sig: Signal[] = [];
  const add = (id: string, sev: Signal['sev'], head: string, body: string, prod: string[]) => sig.push({ id, sev, head, body, prod });
  if (gapFwd > 0) {
    add('gap', 3, `Funding gap of ${cr(gapFwd)}`,
      `At a ${Math.round(ccc)}-day cycle on ${cr(fwdRev, 0)} of forward revenue, the business needs ${cr(wcFwd)} of working capital and holds ${cr(sanctioned)}.`,
      ['Limit enhancement', 'Additional lender on the panel']);
  }
  if (wedge > 0.5) {
    add('wedge', 3, `${cr(wedge)} sits beyond what a bank will lend`,
      `Tandon Method II caps bank finance at ${cr(mpbf)}. The requirement above that line has to be structured, not sanctioned.`,
      ['Invoice discounting', 'Non-bank SCF', 'Sale and leaseback']);
  }
  if (growthSinceAudit !== null && growthSinceAudit > 12) {
    add('growth', 3, `Grown ${pct(growthSinceAudit, 0)} since the audit`,
      `Limits were set on ${cr(rev, 0)}. The business is running at ${cr(gstAnnual, 0)}. Nobody has financed the difference.`,
      ['Limit enhancement on current numbers']);
  } else if (growthAudit !== null && growthAudit > 25) {
    add('growth', 2, `Grew ${pct(growthAudit, 0)} last year`,
      'Limits set on prior-year numbers lag a business growing this fast. Ask for the GST run-rate to size the real gap.',
      ['Limit enhancement', 'Additional lender']);
  }
  if (cof !== null && cof > 13) {
    add('cof', 3, `Paying ${pct(cof)} blended`,
      'Above 13% means NBFC, unsecured or promoter money in the stack. A secured, counterparty-backed structure prices materially lower.',
      ['Refinance', 'Buyer-backed discounting']);
  }
  if (dso > 75) {
    add('dso', 2, `Receivables running ${days(dso)}`,
      dsoP !== null && dso > dsoP + 7
        ? `Up from ${days(dsoP)} last year. Buyers are stretching, and ${cr(perDayRev * (dso - dsoP))} of cash went with it.`
        : 'Cash is sitting in the buyer ledger. Discountable against named counterparties.',
      ['Invoice discounting', 'Factoring, non-recourse where the buyer is rated']);
  }
  if (dio > 85) {
    add('dio', 2, `Inventory at ${days(dio)}`,
      `Roughly ${cr(inv)} is locked in stock. Fundable against the stock itself rather than the balance sheet.`,
      ['Inventory funding', 'Cash credit against stock']);
  }
  if (dpo < 30 && ap > 0) {
    add('dpo-low', 2, `Paying suppliers in ${days(dpo)}`,
      `Faster than the market. Every 15 days of extension releases ${cr(perDayCogs * 15)} without asking a lender for anything.`,
      ['Payables finance', 'Vendor finance programme']);
  }
  if (dpo > 90 && growthAudit !== null && growthAudit < 8) {
    add('dpo-high', 3, `Suppliers stretched to ${days(dpo)} on flat revenue`,
      'This is a liquidity signal, not a negotiation win. The supplier base is carrying the shortfall and will push back.',
      ['Working capital, urgently', 'Vendor finance for their suppliers']);
  }
  if (capex !== null && capex > 1 && f.newCharge === 'no') {
    add('capex', 3, `${cr(capex)} of capex, no charge registered`,
      'Equipment bought with cash. That money can be released without disturbing any existing facility.',
      ['Sale and leaseback', 'Equipment refinance']);
  }
  if (n(f.cwip) > 0.5) {
    add('cwip', 2, `${cr(n(f.cwip))} in capital work in progress`,
      'A line is being built and is not yet producing. On commissioning the working capital requirement steps up again. Nobody has sized that yet.',
      ['Term loan', 'Pre-arranged limit enhancement at commissioning']);
  }
  if (n(f.dirLoans) > 0.3) {
    add('dir', 2, `${cr(n(f.dirLoans))} funded by the promoter`,
      'Money went in personally because it could not be raised institutionally. Replaceable, and releasing it is the easiest thing to sell in the room.',
      ['Institutional replacement of promoter funding']);
  }
  if (leverage !== null && leverage > 3) {
    add('lev', 2, `Leverage at ${leverage.toFixed(1)}x net worth`,
      'Conventional bank appetite thins here. Structures secured on the counterparty rather than the borrower still work.',
      ['Buyer-backed discounting', 'Structured trade finance']);
  }
  if (coverage !== null && coverage < 2 && coverage > 0) {
    add('cov', 3, `Interest cover at ${coverage.toFixed(1)}x`,
      'Thin. Any new facility has to reduce the blended rate, not add to the burden. Lead with refinance rather than enhancement.',
      ['Refinance first', 'Self-liquidating structures only']);
  }
  if (currentRatio !== null && currentRatio < 1.1) {
    add('cr', 3, `Current ratio at ${currentRatio.toFixed(2)}`,
      'Short-term obligations are close to short-term assets. Liquidity, not solvency, is the live problem.',
      ['Immediate working capital', 'Payables extension']);
  }
  if (f.imports) {
    add('imp', 1, 'Imports on the book',
      'Bills of entry give the supplier, the goods and the landed cost by tariff line. That opens structures a domestic lender never offers.',
      ["Buyer's credit", 'Import LC and usance', 'Bill-to-ship-to']);
  }
  if (f.exports) {
    add('exp', 1, 'Exports on the book',
      'DGFT holds the realisation dates against every shipping bill, so foreign buyer behaviour is already measured.',
      ['Export factoring', 'PCFC', 'Post-shipment credit']);
  }
  sig.sort((a, b) => b.sev - a.sev);
  const levers: Lever[] = [
    { label: 'Collect 10 days faster', from: days(dso), to: days(dso - 10), amt: perDayRev * 10 },
    { label: 'Extend payables 15 days', from: days(dpo), to: days(dpo + 15), amt: perDayCogs * 15 },
    { label: 'Turn stock 10 days quicker', from: days(dio), to: days(dio - 10), amt: perDayCogs * 10 },
  ];
  if (cof !== null && cof > 11) {
    levers.push({ label: 'Refinance 250 bps lower', from: pct(cof), to: pct(cof - 2.5), amt: (avgDebt * 2.5) / 100, annual: true });
  }
  return {
    dso, dio, dpo, ccc, dsoP, dioP, dpoP, rev, fwdRev, gstAnnual, growthAudit, growthSinceAudit, wcNow, wcFwd, mpbf, sanctioned,
    gapNow, gapFwd, bankHeadroom, wedge, cof, coverage, leverage, currentRatio, capex, avgDebt, sig, levers,
    totalRelease: levers.filter((l) => !l.annual).reduce((s, l) => s + l.amt, 0),
  };
}

export const summarise = (f: DgFigures) => {
  const r = analyse(f);
  if (!r) return null;
  return {
    gap: r.gapFwd, wedge: r.wedge, ccc: r.ccc, cof: r.cof, release: r.totalRelease,
    top: r.sig[0] ?? null, nSig: r.sig.length, sev3: r.sig.filter((s) => s.sev === 3).length,
  };
};

export interface DiagData { kind: 'diag'; f: DgFigures; src?: { kind: 'file' | 'read' | 'manual'; name?: string; at?: string } }
export type StoredDiag = ApiCreditAnalysis<DiagData>;
export const isDiag = (a: ApiCreditAnalysis): a is StoredDiag => (a.parsedData as { kind?: string } | null)?.kind === 'diag';
