import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { fmtA, stg } from '../../types/pipeline';
import { searchEntities } from '../../lib/fuzzySearch';
import type { Company } from '../../types/company';
import type { Deal, Application } from '../../types/deal';
import type { Lender } from '../../types/lender';

interface Result {
  label: string;
  sub: string;
  color?: string;
  onRun: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  companies: Company[];
  deals: Deal[];
  applications: Application[];
  lenders: Lender[];
}

export const CommandPalette: FC<CommandPaletteProps> = ({ open, onClose, companies, deals, applications, lenders }) => {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const lenderNameById = useMemo(() => new Map(lenders.map((l) => [l.id, l.name])), [lenders]);
  const lenderNameFor = (id: string | null) => (id && lenderNameById.get(id)) || 'Unassigned';

  useEffect(() => {
    if (open) { setQ(''); setI(0); setTimeout(() => inputRef.current?.focus(), 0); }
  }, [open]);

  const results = useMemo<Result[]>(() => {
    const s = q.trim().toLowerCase();
    const out: Result[] = [];

    if (s.startsWith('new ')) {
      const nm = q.trim().slice(4);
      if (nm) out.push({ label: `Create customer "${nm}"`, sub: 'Opens the customer list', onRun: () => navigate('/customers') });
    }

    if (s) {
      const words = s.split(/\s+/);
      const custMatches = companies.filter((c) => words.some((w) => w.length > 2 && c.name.toLowerCase().includes(w)));
      const lenderNames = [...new Set(applications.map((a) => lenderNameFor(a.lenderId)))];
      const lenderMatch = lenderNames
        .filter((l) => words.some((w) => w.length > 2 && l.toLowerCase().includes(w)))
        .sort((a, b) => a.length - b.length)[0];

      custMatches.forEach((c) => {
        const dealIds = new Set(deals.filter((d) => d.companyId === c.id).map((d) => d.id));
        const list = applications.filter((a) => dealIds.has(a.dealId));
        const totalAmt = deals.filter((d) => d.companyId === c.id).reduce((sum, d) => sum + (d.amountRequested || 0), 0);
        const files = (lenderMatch ? list.filter((a) => lenderNameFor(a.lenderId) === lenderMatch) : list).slice(0, lenderMatch ? 4 : 2);
        files.forEach((a) => out.push({
          label: `${c.name} × ${lenderNameFor(a.lenderId)}`, color: stg(a.status).c,
          sub: `Open the file · ${stg(a.status).name} · ${fmtA(a.sanctionedAmount || a.loggedAmount)}`,
          onRun: () => navigate(`/file/${a.id}`),
        }));
        out.push({ label: c.name, sub: `${list.length} lender${list.length === 1 ? '' : 's'} · needs ${fmtA(totalAmt)}`, onRun: () => navigate(`/customers/${c.id}`) });
      });

      const lmatch = lenderNames.filter((l) => words.some((w) => w.length > 2 && l.toLowerCase().includes(w))).slice(0, 3);
      lmatch.forEach((l) => {
        const n = applications.filter((a) => lenderNameFor(a.lenderId) === l).length;
        out.push({ label: l, color: '#8F6114', sub: `Open the lender · ${n} file${n === 1 ? '' : 's'}`, onRun: () => navigate(`/lenders/${encodeURIComponent(l)}`) });
      });
    }

    if (!out.length && s.length > 2) {
      searchEntities(s, companies, deals, applications, lenders, 6).forEach((e) => {
        if (e.type === 'cust') {
          const dealIds = new Set(deals.filter((d) => d.companyId === e.id).map((d) => d.id));
          const n = applications.filter((a) => dealIds.has(a.dealId)).length;
          out.push({ label: e.label, color: '#2C7E9B', sub: `${n} lender${n === 1 ? '' : 's'}`, onRun: () => navigate(`/customers/${e.id}`) });
        } else {
          out.push({ label: e.label, color: '#8F6114', sub: `Open the lender · ${e.n} file${e.n === 1 ? '' : 's'}`, onRun: () => navigate(`/lenders/${encodeURIComponent(e.id)}`) });
        }
      });
    }

    return out.slice(0, 9);
  }, [q, companies, deals, applications, lenders, navigate]);

  const run = (r: Result) => { r.onRun(); onClose(); };

  if (!open) return null;

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" style={{ maxWidth: 600 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '13px 16px', borderBottom: '1px solid var(--line)' }}>
          <span style={{ color: 'var(--gold)' }}>⌘</span>
          <input
            ref={inputRef}
            placeholder="Acme Corp · Acme Corp Nuvama · Nuvama · new Bluewave Traders"
            style={{ flex: 1, background: 'transparent', border: 'none', fontSize: 15, padding: 0 }}
            value={q}
            onChange={(e) => { setQ(e.target.value); setI(0); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'ArrowDown') { e.preventDefault(); setI((p) => Math.min(results.length - 1, p + 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setI((p) => Math.max(0, p - 1)); }
              if (e.key === 'Enter' && results[i]) run(results[i]);
            }}
          />
          <span className="kbd">esc</span>
        </div>
        <div style={{ maxHeight: 330, overflowY: 'auto', padding: 6 }}>
          {results.length ? results.map((r, idx) => (
            <button
              key={idx}
              onClick={() => run(r)}
              style={{ display: 'flex', alignItems: 'center', gap: 11, width: '100%', textAlign: 'left', padding: '9px 11px', borderRadius: 7, background: idx === i ? 'var(--raise)' : 'transparent' }}
            >
              <i style={{ width: 7, height: 7, borderRadius: '50%', background: r.color || '#2C7E9B', flex: '0 0 7px' }} />
              <span style={{ flex: 1 }}>
                <div style={{ fontSize: 13 }}>{r.label}</div>
                <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 1 }}>{r.sub}</div>
              </span>
              {idx === i && <span className="kbd">↵</span>}
            </button>
          )) : (
            <div style={{ padding: '15px 12px', fontSize: 12, color: 'var(--dim)', lineHeight: 1.8 }}>
              Type a customer to open it. Add a lender to jump straight to that file.<br />
              Start with <span className="kbd">new</span> to create a customer.
            </div>
          )}
        </div>
      </div>
    </>
  );
};
