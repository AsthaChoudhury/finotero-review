import { useMemo, type FC } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { fmtA, fmtD, STAGES, PARKED } from '../types/pipeline';
import { StatStrip, type StatStripItem } from '../components/shared/StatStrip';
import { ListItem } from '../components/shared/ListItem';
import { CommonActions } from '../components/shared/CommonActions';
import { errorMessage } from '../lib/api';
import { disbursedByApp, disbursedOf, useApplications, useDisbursements, useProducts } from '../lib/queries';
import { fileStats } from '../lib/productStats';

const ALL_STAGES = [...STAGES, ...PARKED];
const stageName = (id: string) => ALL_STAGES.find((s) => s.id === id)?.name ?? id;

export const ProductDetail: FC = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const productsQ = useProducts();
  const appsQ = useApplications();
  const disbQ = useDisbursements();
  const disbByApp = useMemo(() => disbursedByApp(disbQ.data), [disbQ.data]);

  const product = productsQ.data?.find((p) => p.id === id);
  const files = useMemo(() => (appsQ.data ?? []).filter((a) => a.productId === id), [appsQ.data, id]);
  const o = useMemo(() => fileStats(files, disbByApp), [files, disbByApp]);

  const topLenders = useMemo(() => {
    const m = new Map<string, { k: string; n: number; disb: number; won: number; lost: number }>();
    files.forEach((a) => {
      const k = a.lenderName || '—';
      const z = m.get(k) ?? { k, n: 0, disb: 0, won: 0, lost: 0 };
      z.n++;
      z.disb += disbursedOf(a, disbByApp);
      if (a.status === 'disbursed') z.won++;
      if (a.status === 'rejected' || a.status === 'custrej') z.lost++;
      m.set(k, z);
    });
    return [...m.values()].sort((a, b) => b.disb - a.disb || b.won - a.won).slice(0, 6);
  }, [files, disbByApp]);

  const stageMix = ALL_STAGES.map((s) => ({ s, n: files.filter((a) => a.status === s.id).length })).filter((x) => x.n);

  const name = product?.name ?? 'Product';
  const header = (
    <div className="top">
      <div><h1>{name}</h1><div className="subT">Product{product?.code ? ` · ${product.code}` : ''}{product?.isActive === false ? ' · inactive' : ''}</div></div>
      <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
        <CommonActions />
      </div>
    </div>
  );

  const queries = [productsQ, appsQ, disbQ];
  const failed = queries.find((q) => q.isError);
  if (failed) {
    return (
      <>
        {header}
        <div className="body">
          <div className="empty" style={{ color: 'var(--red)' }}>
            Couldn't load this product: {errorMessage(failed.error)}{' '}
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => queries.forEach((q) => q.isError && q.refetch())}>Retry</button>
          </div>
        </div>
      </>
    );
  }
  if (queries.some((q) => q.isPending)) {
    return <>{header}<div className="body"><div className="empty">Loading product…</div></div></>;
  }
  if (!product) {
    return (
      <>
        {header}
        <div className="body">
          <div className="empty">
            This product doesn't exist or isn't in your organisation.{' '}
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => navigate('/products')}>Back to products</button>
          </div>
        </div>
      </>
    );
  }
  if (!o.n) {
    return <>{header}<div className="body"><div className="empty">No files under {name} yet.</div></div></>;
  }

  const kpis: StatStripItem[] = [
    { label: 'Files', value: o.n, sub: `${o.live} live` },
    { label: 'Logged', value: fmtA(o.logged), sub: `${o.custCount} customers` },
    { label: 'Sanctioned', value: fmtA(o.sanc), sub: `${o.won} won · ${o.lost} lost`, color: '#9C8420' },
    { label: 'Disbursed', value: fmtA(o.disb), sub: 'money released', color: 'var(--gold)' },
    { label: 'Win rate', value: o.rate == null ? '—' : `${o.rate}%`, sub: o.avg != null ? `${o.avg}d average TAT` : '', color: o.rate != null && o.rate < 40 ? 'var(--red)' : undefined },
  ];

  return (
    <>
      {header}
      <div className="body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <StatStrip items={kpis} />
          <div className="recGrid" style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 13, alignItems: 'start' }}>
            <div className="panel">
              <h3>Files</h3>
              <div className="tw" style={{ maxHeight: 'none', border: 'none', borderRadius: 0 }}>
                <table style={{ minWidth: 560 }}>
                  <thead><tr><th>Customer</th><th>Lender</th><th>Stage</th><th style={{ textAlign: 'right' }}>Sanctioned</th><th>Login</th></tr></thead>
                  <tbody>
                    {[...files].sort((a, b) => (b.sanctionedAmount || b.loggedAmount || 0) - (a.sanctionedAmount || a.loggedAmount || 0)).map((a) => (
                      <tr key={a.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/file/${a.id}`)}>
                        <td style={{ fontWeight: 500 }}>
                          <button className="heroLink" onClick={(e) => { e.stopPropagation(); navigate(`/customers/${a.companyId}`); }}>{a.companyName}</button>
                        </td>
                        <td>
                          {a.lenderName
                            ? <button className="heroLink" onClick={(e) => { e.stopPropagation(); navigate(`/lenders/${encodeURIComponent(a.lenderName!)}`); }}>{a.lenderName}</button>
                            : '—'}
                        </td>
                        <td>{stageName(a.status)}</td>
                        <td className="mono" style={{ textAlign: 'right' }}>{fmtA(a.sanctionedAmount)}</td>
                        <td>{fmtD(a.loginDate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div className="panel">
                <h3>Lenders that fund {name}</h3>
                {topLenders.length ? topLenders.map((l) => (
                  <ListItem
                    key={l.k}
                    title={l.k}
                    sub={`${l.n} files · ${l.won} won · ${l.lost} lost`}
                    trailing={<span className="mono" style={{ color: l.disb ? 'var(--gold)' : 'var(--dim)' }}>{fmtA(l.disb)}</span>}
                  />
                )) : <div className="empty">No lender has funded this product yet.</div>}
              </div>
              <div className="panel">
                <h3>Where these files sit</h3>
                <div style={{ padding: '2px 17px 15px' }}>
                  {stageMix.map((x) => (
                    <div key={x.s.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '5px 0' }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: x.s.c }} />
                      <span style={{ flex: 1, fontSize: 12 }}>{x.s.name}</span>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--mut)' }}>{x.n}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default ProductDetail;
