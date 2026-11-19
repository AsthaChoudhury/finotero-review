import type { FC, ReactNode } from 'react';

export interface StatStripItem {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  color?: string;
}

export const StatStrip: FC<{ items: StatStripItem[] }> = ({ items }) => (
  <div className="kpis">
    {items.map((it, i) => (
      <div className="kpi" key={i}>
        <div className="lbl">{it.label}</div>
        <div className="v mono" style={it.color ? { color: it.color } : undefined}>{it.value}</div>
        {it.sub && <div className="s">{it.sub}</div>}
      </div>
    ))}
  </div>
);
