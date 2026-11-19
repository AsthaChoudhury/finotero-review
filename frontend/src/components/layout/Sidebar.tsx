import type { FC, ReactElement } from 'react';
import { NavLink } from 'react-router-dom';

const I = {
    home: <svg aria-hidden="true" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M3 9.5 12 3l9 6.5V21H3z" /><path d="M9 21v-7h6v7" /></svg>,
    cols: <svg aria-hidden="true" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><rect x={3} y={3} width={5} height={18} rx={1} /><rect x={10} y={3} width={5} height={12} rx={1} /><rect x={17} y={3} width={5} height={8} rx={1} /></svg>,
    rows: <svg aria-hidden="true" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><rect x={3} y={4} width={18} height={5} rx={1} /><rect x={3} y={15} width={18} height={5} rx={1} /></svg>,
    bank: <svg aria-hidden="true" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M3 21h18M4 18h16M6 18V9m4 9V9m4 9V9m4 9V9M2 9l10-6 10 6z" /></svg>,
    file: <svg aria-hidden="true" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></svg>,
    clock: <svg aria-hidden="true" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><circle cx={12} cy={12} r={9} /><path d="M12 7v5l3 2" /></svg>,
    box: <svg aria-hidden="true" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M3 8.5 12 4l9 4.5v7L12 20l-9-4.5z" /><path d="M3 8.5 12 13l9-4.5M12 13v7" /></svg>,
    ren: <svg aria-hidden="true" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M21 12a9 9 0 1 1-2.6-6.4" /><path d="M21 3v6h-6" /></svg>,
    gear: <svg aria-hidden="true" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><circle cx={12} cy={12} r={3.2} /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7.9 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H2a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 3.7 7.9a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 2.7-1.1V2a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H22a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1.3z" /></svg>,
    side: <svg aria-hidden="true" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><rect x={3} y={4} width={18} height={16} rx={2} /><path d="M9 4v16" /></svg>,
    dl: <svg aria-hidden="true" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16" /></svg>,
};

const ITEMS: { to: string; label: string; icon: ReactElement }[] = [
    { to: '/analytics', label: 'Analytics', icon: I.cols },
    { to: '/leads', label: 'Leads', icon: I.rows },
    { to: '/deals', label: 'Deals', icon: I.cols },
    { to: '/customers', label: 'Customers', icon: I.rows },
    { to: '/lenders', label: 'Lenders', icon: I.bank },
    { to: '/documents', label: 'Documents', icon: I.file },
    { to: '/reminders', label: 'Reminders', icon: I.clock },
    { to: '/products', label: 'Products', icon: I.box },
    { to: '/renewals', label: 'Renewals', icon: I.ren },
];

interface SidebarProps {
    isAdmin?: boolean; userName?: string; onExport?: () => void; onLogout?: () => void;
    collapsed?: boolean; onToggle?: () => void;
}

export const Sidebar: FC<SidebarProps> = ({ isAdmin = true, userName, onExport, onLogout, collapsed, onToggle }) => {
    const link = (to: string, label: string, icon: ReactElement) => (
        <NavLink key={to} to={to} title={collapsed ? label : undefined} className={({ isActive }) => `rb${isActive ? ' on' : ''}`}>
            {icon}<span className="tx">{label}</span>
        </NavLink>
    );
    return (
        <nav className={`rail${collapsed ? ' mini' : ''}`}>
            <div className="railHead">
                <NavLink to="/home" className="brand" title="Finotero">
                    <span className="tx">Finotero</span>
                </NavLink>
                {onToggle && (
                    <button
                        className="railTog" onClick={onToggle}
                        title={`${collapsed ? 'Show' : 'Hide'} sidebar (Ctrl/⌘ B)`} aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'}
                        aria-expanded={!collapsed}
                    >
                        {I.side}
                    </button>
                )}
            </div>
            {link('/home', 'Overview', I.home)}
            {ITEMS.map((it) => link(it.to, it.label, it.icon))}
            {isAdmin && link('/team', 'Team', I.rows)}
            {link('/settings', 'Settings', I.gear)}
            <div className="railFoot">
                {userName && !collapsed && (
                    <div style={{ padding: '6px 10px 2px', fontSize: 11, color: 'var(--dim)' }}>
                        {userName} · {isAdmin ? 'Admin' : 'Agent'}
                    </div>
                )}
                <button className="rb" onClick={onLogout} title={collapsed ? 'Log out' : undefined}>{I.gear}<span className="tx">Log out</span></button>
                <button className="rb" onClick={onExport} title={collapsed ? 'Export Excel' : undefined}>{I.dl}<span className="tx">Export Excel</span></button>
            </div>
        </nav>
    );
};

export default Sidebar;