import { useMemo, useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { STAGES, fmtA, isSettled, stg } from '../types/pipeline';
import { CommonActions } from '../components/shared/CommonActions';
import { useApplications, type ApiApplication } from '../lib/queries';
import { canTransition, useChangeApplicationStatus } from '../lib/mutations';
import { showToast } from '../components/shared/Toast';
import { errorMessage } from '../lib/api';

type DealApp = ApiApplication;

const fyStartISO = () => {
  const now = new Date();
  return new Date(now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1, 3, 1).toISOString().slice(0, 10);
};

const ageOf = (a: DealApp): number => {
  const ref = a.stageAt || a.loginDate;
  if (!ref) return 0;
  return Math.floor((Date.now() - new Date(ref).getTime()) / 86400000);
};

const cols = STAGES.slice(3);

const MIN_VAL_TABS: [number, string][] = [[0, 'All'], [1, '≥ 1 Cr'], [5, '≥ 5 Cr'], [25, '≥ 25 Cr']];

const ZOOMS = [0.5, 0.65, 0.8, 1];

export const Deals: FC = () => {
  const navigate = useNavigate();
  const appsQ = useApplications();
  const changeStatus = useChangeApplicationStatus();
  const [zoom, setZoomState] = useState(() => {
    try { const v = Number(localStorage.getItem('finotero.dealZoom')); return ZOOMS.includes(v) ? v : 1; } catch { return 1; }
  });
  const setZoom = (z: number) => {
    setZoomState(z);
    try { localStorage.setItem('finotero.dealZoom', String(z)); } catch { }
  };
  const stepZoom = (dir: 1 | -1) => setZoom(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + dir))]);
  const [minVal, setMinVal] = useState(0);
  const [dragId, setDragId] = useState<string | null>(null);

  const val = (a: DealApp) => Number(a.sanctionedAmount || a.loggedAmount) || 0;

  const columns = useMemo(() => cols.map((s) => {
    const apps = appsQ.data ?? [];
    let list = apps.filter((a) => a.status === s.id && val(a) >= minVal);
    if (s.id === 'disbursed') {
      const fy = fyStartISO();
      list = list.filter((a) => (a.stageAt ?? a.outcomeDate ?? '').slice(0, 10) >= fy);
    }
    list = list.sort((a, b) => val(b) - val(a));
    const tot = list.reduce((sum, a) => sum + val(a), 0);
    return { stage: s, list, tot };
  }), [appsQ.data, minVal]);

  const handleDrop = (stageId: string) => {
    const a = appsQ.data?.find((x) => x.id === dragId);
    setDragId(null);
    if (!a || a.status === stageId) return;
    if (!canTransition(a.status, stageId, a.holdFromStatus)) {
      showToast(`Can't move ${a.companyName} from ${stg(a.status).short} straight to ${stg(stageId).short}`, 4000);
      return;
    }
    changeStatus.mutate({ app: a, to: stageId });
  };

  return (
    <>
      <div className="top">
        <div>
          <h1>Deals</h1>
          <div className="subT">Every file with a lender, by stage</div>
        </div>
        <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="tabs">
            {MIN_VAL_TABS.map(([v, label]) => (
              <button key={v} className={`tab${minVal === v ? ' on' : ''}`} onClick={() => setMinVal(v)}>{label}</button>
            ))}
          </div>
          <CommonActions />
        </div>
      </div>

      <div className="body">
        {appsQ.isError ? (
          <div className="empty" style={{ color: 'var(--red)' }}>
            Couldn't load deals: {errorMessage(appsQ.error)}{' '}
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => appsQ.refetch()}>Retry</button>
          </div>
        ) : appsQ.isPending ? (
          <div className="empty">Loading deals…</div>
        ) : <>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 9 }}>
          <span style={{ fontSize: 11, color: 'var(--dim)' }}>Drag any card to another column to move its stage</span>
          <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>
            <button className="btn gh" style={{ fontSize: 12, padding: '2px 9px' }} aria-label="Zoom out" disabled={zoom <= ZOOMS[0]} onClick={() => stepZoom(-1)}>−</button>
            <button className="btn gh mono" style={{ fontSize: 11, padding: '2px 7px', minWidth: 46 }} title="Back to 100%" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
            <button className="btn gh" style={{ fontSize: 12, padding: '2px 9px' }} aria-label="Zoom in" disabled={zoom >= 1} onClick={() => stepZoom(1)}>+</button>
          </span>
        </div>
        <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 12, zoom }}>
          {columns.map(({ stage: s, list, tot }) => (
            <div
              key={s.id} className="dcol"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(s.id)}
            >
              <div className="dcolH">
                <i style={{ width: 7, height: 7, borderRadius: '50%', background: s.c }} />
                <span style={{ fontSize: 12, fontWeight: 600 }}>{s.short}</span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--dim)', marginLeft: 'auto' }}>
                  {tot ? fmtA(tot) : list.length}
                </span>
              </div>
              <div className="dcolB">
                {list.map((a) => {
                  const hi = val(a) >= 1;
                  const age = ageOf(a);
                  return (
                    <div
                      key={a.id} className={`deal${hi ? ' hi' : ''}`} draggable
                      onClick={() => navigate(`/file/${a.id}`)}
                      onDragStart={() => setDragId(a.id)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'baseline' }}>
                        <button className="heroLink" title={a.companyName} style={{ fontSize: 12, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {a.companyName}
                        </button>
                        <span className="mono" style={{ fontSize: 12, fontWeight: 500, color: hi ? 'var(--gold)' : s.c }}>{fmtA(val(a))}</span>
                      </div>
                      <div style={{ marginTop: 4 }}>
                        <button className="heroLink" style={{ fontSize: 12, color: 'var(--mut)', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
                          {a.lenderName || 'Unassigned'}
                        </button>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 2 }}>
                        {a.productName || '—'}
                        {!isSettled(a.status) && age > 7 && <> · <span style={{ color: 'var(--red)' }}>{age}d</span></>}
                      </div>
                    </div>
                  );
                })}
                {!list.length && <div style={{ fontSize: 11, color: '#C9CFD8', textAlign: 'center', padding: '12px 4px' }}>—</div>}
              </div>
            </div>
          ))}
        </div>
        </>}
      </div>
    </>
  );
};

export default Deals;
