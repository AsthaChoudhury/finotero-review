import type { FC, ReactNode } from 'react';

interface ListItemProps {
  leading?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
}

export const ListItem: FC<ListItemProps> = ({ leading, title, sub, trailing, onClick }) => (
  <div className="li" onClick={onClick}>
    {leading}
    <div style={{ flex: 1, minWidth: 0 }}>
      <div className="hname">{title}</div>
      {sub && <div className="hsub">{sub}</div>}
    </div>
    {trailing}
  </div>
);
