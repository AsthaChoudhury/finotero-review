import { useState, type FC } from 'react';
import { fmtA, fmtD } from '../../types/pipeline';

interface EditableCellProps {
    value: string | number | null;
    type?: 'text' | 'num' | 'date';
    placeholder?: string;
    muted?: boolean;
    width?: number;
    onCommit: (next: string) => void;
}

export const EditableCell: FC<EditableCellProps> = ({
    value, type = 'text', placeholder = '—', muted, width, onCommit,
}) => {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(String(value ?? ''));

    const has = !(value === '' || value == null);
    const display =
        type === 'date' ? (has ? fmtD(value as string) : placeholder)
            : type === 'num' ? fmtA(value as number)
                : has ? String(value) : placeholder;

    const empty = !has && placeholder === '';

    if (editing) {
        return (
            <input
                autoFocus
                className="qin"
                type={type === 'num' ? 'number' : type === 'date' ? 'date' : 'text'}
                value={draft}
                style={width ? { width } : undefined}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => { setEditing(false); onCommit(draft); }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') { setEditing(false); onCommit(draft); }
                    if (e.key === 'Escape') setEditing(false);
                }}
            />
        );
    }

    return (
        <span
            className={`cell${type === 'num' ? ' mono' : ''}${empty ? ' emptycell' : ''}`}
            tabIndex={0}
            onClick={() => setEditing(true)}
            style={{ color: !has ? 'var(--dim)' : muted ? 'var(--mut)' : 'inherit' }}
        >
            {display}
        </span>
    );
};