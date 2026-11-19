import type { FC, ReactNode } from 'react';

interface PanelProps {
    title?: ReactNode;
    headerExtra?: ReactNode;
    className?: string;
    children: ReactNode;
}

export const Panel: FC<PanelProps> = ({ title, headerExtra, className, children }) => (
    <div className={`panel${className ? ' ' + className : ''}`}>
        {title && (
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
                {title}
                {headerExtra && <span style={{ marginLeft: 'auto', display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 9, alignItems: 'center', minWidth: 0 }}>{headerExtra}</span>}
            </h3>
        )}
        {children}
    </div>
);