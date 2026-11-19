import type { FC } from 'react';
import { STAGES } from '../../types/pipeline';

interface FilterChipsProps {
    counts: Record<string, number>;
    active: string;
    compact?: boolean;
    onChange: (stageId: string) => void;
}

export const FilterChips: FC<FilterChipsProps> = ({ counts, active, compact, onChange }) => (
    <>
        <button className={`fchip${active ? '' : ' on'}`} onClick={() => onChange('')}>All</button>
        {STAGES.filter((s) => counts[s.id]).map((s) => (
            <button
                key={s.id}
                className={`fchip${active === s.id ? ' on' : ''}`}
                style={compact ? { padding: '3px 9px', fontSize: 11 } : undefined}
                onClick={() => onChange(s.id)}
            >
                <i style={{ background: s.c }} />
                {s.short}
                <b className="mono">{counts[s.id]}</b>
            </button>
        ))}
    </>
);