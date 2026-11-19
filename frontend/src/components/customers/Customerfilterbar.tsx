import type { FC } from 'react';
import { PRODUCTS, STAGES } from '../../types/pipeline';

export interface CustomerFilters {
    stageFilter: string;
    product: string;
    lender: string;
    minAmt: string;
    maxAmt: string;
    referredBy: string;
}

interface CustomerFilterBarProps {
    open: boolean;
    filters: CustomerFilters;
    lendersInUse: string[];
    stageCounts: Record<string, number>;
    onChange: (next: CustomerFilters) => void;
    onClear: () => void;
}

export const CustomerFilterBar: FC<CustomerFilterBarProps> = ({
    open, filters, lendersInUse, stageCounts, onChange, onClear,
}) => {
    if (!open) return null;
    const set = (patch: Partial<CustomerFilters>) => onChange({ ...filters, ...patch });

    return (
        <>
            <div className="fbar" style={{ flexWrap: 'wrap', rowGap: 8 }}>
                <span className="lbl" style={{ flex: '0 0 auto' }}>Status</span>
                <button
                    className={`fchip${filters.stageFilter ? '' : ' on'}`}
                    onClick={() => set({ stageFilter: '' })}
                >
                    All
                </button>
                {STAGES.filter((s) => stageCounts[s.id]).map((s) => (
                    <button
                        key={s.id}
                        className={`fchip${filters.stageFilter === s.id ? ' on' : ''}`}
                        onClick={() => set({ stageFilter: s.id })}
                    >
                        <i style={{ background: s.c }} />
                        {s.short}
                        <b className="mono">{stageCounts[s.id]}</b>
                    </button>
                ))}
                <span style={{ flex: '1 1 auto' }} />
                <button className="btn gh" style={{ fontSize: 11 }} onClick={onClear}>
                    Clear filters
                </button>
            </div>
            <div
                style={{
                    display: 'flex', gap: 9, flexWrap: 'wrap', alignItems: 'center',
                    padding: '9px 15px', borderBottom: '1px solid var(--line)', background: 'var(--raise)',
                }}
            >
                <label style={{ fontSize: 11, color: 'var(--mut)' }}>
                    Product<br />
                    <select
                        style={{ marginTop: 3, minWidth: 110 }}
                        value={filters.product}
                        onChange={(e) => set({ product: e.target.value })}
                    >
                        <option value="">Any</option>
                        {PRODUCTS.map((p) => <option key={p}>{p}</option>)}
                    </select>
                </label>
                <label style={{ fontSize: 11, color: 'var(--mut)' }}>
                    Lender<br />
                    <select
                        style={{ marginTop: 3, minWidth: 130 }}
                        value={filters.lender}
                        onChange={(e) => set({ lender: e.target.value })}
                    >
                        <option value="">Any</option>
                        {lendersInUse.map((l) => <option key={l}>{l}</option>)}
                    </select>
                </label>
                <label style={{ fontSize: 11, color: 'var(--mut)' }}>
                    Requirement ₹ Cr<br />
                    <span style={{ display: 'flex', gap: 5, marginTop: 3 }}>
                        <input
                            type="number" placeholder="min" style={{ width: 64 }}
                            value={filters.minAmt} onChange={(e) => set({ minAmt: e.target.value })}
                        />
                        <input
                            type="number" placeholder="max" style={{ width: 64 }}
                            value={filters.maxAmt} onChange={(e) => set({ maxAmt: e.target.value })}
                        />
                    </span>
                </label>
                <label style={{ fontSize: 11, color: 'var(--mut)' }}>
                    Referred by<br />
                    <input
                        type="text" placeholder="anyone" style={{ marginTop: 3, width: 130 }}
                        value={filters.referredBy} onChange={(e) => set({ referredBy: e.target.value })}
                    />
                </label>
            </div>
        </>
    );
};