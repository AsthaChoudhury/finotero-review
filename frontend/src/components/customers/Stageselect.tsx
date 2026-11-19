import type { FC } from 'react';
import { PARKED, STAGES, stg } from '../../types/pipeline';

interface StageSelectProps {
    status: string;
    short?: boolean;
    onChange: (next: string) => void;
}

export const StageSelect: FC<StageSelectProps> = ({ status, short, onChange }) => {
    const s = stg(status);
    return (
        <span className="st">
            <i style={{ background: s.c }} />
            <select
                className="q"
                value={status}
                style={{ color: s.c, fontWeight: 500 }}
                onChange={(e) => onChange(e.target.value)}
            >
                <optgroup label="Pipeline">
                    {STAGES.map((x) => (
                        <option key={x.id} value={x.id}>{short ? x.short : x.name}</option>
                    ))}
                </optgroup>
                <optgroup label="Parked">
                    {PARKED.map((x) => (
                        <option key={x.id} value={x.id}>{short ? x.short : x.name}</option>
                    ))}
                </optgroup>
            </select>
        </span>
    );
};