import type { FC, ReactNode } from 'react';

interface HeroCardProps {
    label: string;
    value: ReactNode;
    valueColor?: string;
    valueSize?: 'big' | 'mid';
    sub?: ReactNode;
    foot?: ReactNode;
    lead?: boolean;
    onClick?: () => void;
}

export const HeroCard: FC<HeroCardProps> = ({
    label, value, valueColor, valueSize = 'mid', sub, foot, lead, onClick,
}) => (
    <div className={`hcard${lead ? ' lead' : ''} clk`} onClick={onClick}>
        <div className="lbl">{label}</div>
        <div className={valueSize} style={{ fontFamily: "'IBM Plex Mono', monospace", color: valueColor }}>
            {value}
        </div>
        {sub && <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: lead ? 3 : 2 }}>{sub}</div>}
        {foot && <div className="foot">{foot}</div>}
    </div>
);