import { useState, type FC } from 'react';

interface Props {
  value: string | null;
  options: { id: string; name: string }[];
  placeholder: string;
  blankLabel?: string;
  disabled?: boolean;
  title?: string;
  onPick: (id: string | null) => void;
}

export const PickCell: FC<Props> = ({ value, options, placeholder, blankLabel, disabled, title, onPick }) => {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.id === value)?.name;

  if (open && !disabled) {
    return (
      <select
        autoFocus className="qin" value={value ?? ''} style={{ maxWidth: 200, fontSize: 12 }}
        onBlur={() => setOpen(false)}
        onChange={(e) => { setOpen(false); const v = e.target.value || null; if (v !== value) onPick(v); }}
      >
        {blankLabel !== undefined ? <option value="">{blankLabel}</option> : !value && <option value="" disabled>{placeholder}</option>}
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    );
  }
  return (
    <button
      className={`cell${current ? '' : ' emptycell'}`} disabled={disabled} title={title}
      style={{ fontSize: 12, color: current ? 'var(--mut)' : 'var(--dim)', textAlign: 'left', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: disabled ? 'default' : 'pointer' }}
      onClick={() => setOpen(true)}
    >
      {current ?? placeholder}
    </button>
  );
};
