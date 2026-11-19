import { useMemo, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { fmtA } from '../types/pipeline';
import { StatStrip, type StatStripItem } from '../components/shared/StatStrip';
import { CommonActions } from '../components/shared/CommonActions';
import { errorMessage } from '../lib/api';
import { disbursedByApp, useApplications, useDisbursements, useProducts, type ApiApplication, type ApiProduct } from '../lib/queries';
import { fileStats, type FileStats } from '../lib/productStats';

interface ProductRow extends FileStats { product: ApiProduct }

export const Products: FC = () => {
  const navigate = useNavigate();
  const productsQ = useProducts();
  const appsQ = useApplications();
  const disbQ = useDisbursements();
  const disbByApp = useMemo(() => disbursedByApp(disbQ.data), [disbQ.data]);
  const apps = appsQ.data ?? [];

  const list = useMemo<ProductRow[]>(() => {
    const byProduct = new Map<string, ApiApplication[]>();
    (appsQ.data ?? []).forEach((a) => {
      if (!a.productId) return;
      const l = byProduct.get(a.productId) ?? [];
      l.push(a); byProduct.set(a.productId, l);
    });
    return (productsQ.data ?? [])
      .map((product) => ({ product, ...fileStats(byProduct.get(product.id) ?? [], disbByApp) }))
      .filter((o) => o.product.isActive !== false || o.n > 0)
      .sort((a, b) => b.disb - a.disb || b.sanc - a.sanc || b.n - a.n || a.product.name.localeCompare(b.product.name));
  }, [productsQ.data, appsQ.data, disbByApp]);

  const inPlay = list.filter((o) => o.n > 0);
  const unassigned = apps.filter((a) => !a.productId).length;
  const tot = list.reduce((s, o) => s + o.logged, 0) || 1;
  const best = inPlay[0];
  const widest = [...inPlay].sort((a, b) => b.custCount - a.custCount)[0];
  const fastest = inPlay.filter((o) => o.avg != null).sort((a, b) => a.avg! - b.avg!)[0];

  const kpis: StatStripItem[] = [
    { label: 'Products in play', value: inPlay.length, sub: `across ${apps.length} files${unassigned ? ` · ${unassigned} without a product` : ''}` },
    { label: 'Best by money', value: best?.product.name || '—', sub: best ? `${fmtA(best.disb)} disbursed` : '', color: 'var(--gold)' },
    { label: 'Widest reach', value: widest?.product.name || '—', sub: widest ? `${widest.custCount} customers` : '' },
    { label: 'Fastest', value: fastest?.product.name || '—', sub: fastest ? `${fastest.avg}d average TAT` : '' },
  ];

  const header = (
    <div className="top">
      <div><h1>Products</h1><div className="subT">What you're actually selling, by the numbers</div></div>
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
            Couldn't load products: {errorMessage(failed.error)}{' '}
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => queries.forEach((q) => q.isError && q.refetch())}>Retry</button>
          </div>
        </div>
      </>
    );
  }
  if (queries.some((q) => q.isPending)) {
    return <>{header}<div className="body"><div className="empty">Loading products…</div></div></>;
  }

  return (
    <>
      {header}

      <div className="body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <StatStrip items={kpis} />

          {list.length ? (
            <div className="tw" style={{ maxHeight: 'none' }}>
              <table style={{ minWidth: 940 }}>
                <thead>
                  <tr>
                    <th className="nm">Product</th>
                    <th>Share of book</th>
                    <th style={{ textAlign: 'right' }}>Files</th>
                    <th style={{ textAlign: 'right' }}>Live</th>
                    <th style={{ textAlign: 'right' }}>Logged</th>
                    <th style={{ textAlign: 'right' }}>Sanctioned</th>
                    <th style={{ textAlign: 'right' }}>Disbursed</th>
                    <th style={{ textAlign: 'right' }}>Win rate</th>
                    <th style={{ textAlign: 'right' }}>Avg TAT</th>
                    <th style={{ textAlign: 'right' }}>Customers</th>
                    <th style={{ textAlign: 'right' }}>Lenders</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((o) => (
                    <tr key={o.product.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/products/${o.product.id}`)}>
                      <td className="nm">
                        <button className="heroLink" title={o.product.code}>{o.product.name}</button>
                        {o.product.isActive === false && <span style={{ marginLeft: 6, fontSize: 10, color: 'var(--dim)' }}>inactive</span>}
                      </td>
                      <td>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="progBar" style={{ width: 96 }}><i style={{ width: `${Math.round((o.logged / tot) * 100)}%`, background: '#2C7E9B' }} /></span>
                          <span className="mono" style={{ fontSize: 11, color: 'var(--dim)' }}>{Math.round((o.logged / tot) * 100)}%</span>
                        </span>
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>{o.n}</td>
                      <td className="mono" style={{ textAlign: 'right', color: o.live ? 'var(--text)' : 'var(--dim)' }}>{o.live}</td>
                      <td className="mono" style={{ textAlign: 'right' }}>{fmtA(o.logged)}</td>
                      <td className="mono" style={{ textAlign: 'right', color: '#9C8420' }}>{fmtA(o.sanc)}</td>
                      <td className="mono" style={{ textAlign: 'right', color: o.disb ? 'var(--gold)' : 'var(--dim)' }}>{fmtA(o.disb)}</td>
                      <td className="mono" style={{ textAlign: 'right', color: o.rate == null ? 'var(--dim)' : o.rate >= 50 ? 'var(--teal)' : 'var(--red)' }}>{o.rate == null ? '—' : `${o.rate}%`}</td>
                      <td className="mono" style={{ textAlign: 'right' }}>{o.avg == null ? '—' : `${o.avg}d`}</td>
                      <td className="mono" style={{ textAlign: 'right' }}>{o.custCount}</td>
                      <td className="mono" style={{ textAlign: 'right' }}>{o.lendCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">No products set up yet. An admin can add them to the product master list.</div>
          )}
        </div>
      </div>
    </>
  );
};

export default Products;
