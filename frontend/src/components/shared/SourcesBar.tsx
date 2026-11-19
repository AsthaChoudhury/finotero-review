import type { FC } from 'react';
import { IconDrive, IconWhatsapp, IconMail, IconCheck } from '../icons/icon';
import { useDriveStatus, useEmailStatus } from '../../lib/queries';
import { ReadNewFiles } from './ReadNewFiles';

export interface Source { key: 'drive' | 'wa' | 'mail'; label: string; connected: boolean; detail: string; offLabel?: string }

export const defaultSources: Source[] = [
  { key: 'drive', label: 'Google Drive', connected: false, detail: 'An admin sets this up on the server', offLabel: 'Not set up' },
  { key: 'wa', label: 'WhatsApp', connected: false, detail: 'Messages open in WhatsApp on your phone', offLabel: 'Via your phone' },
  { key: 'mail', label: 'Email', connected: false, detail: 'Emails open in Gmail or your mail app', offLabel: 'Via your mail app' },
];

export const useSources = (sources: Source[] = defaultSources): Source[] => {
  const drive = !!useDriveStatus().data?.enabled;
  const mail = !!useEmailStatus().data?.enabled;
  return sources.map((s) => {
    if (s.key === 'drive' && drive) return { ...s, connected: true, detail: "Customers' folders are read every few minutes" };
    if (s.key === 'mail' && mail) return { ...s, connected: true, detail: 'Sent from the workspace address' };
    return s;
  });
};

export const SourcesBar: FC<{ sources: Source[] }> = ({ sources: given }) => {
  const sources = useSources(given);
  return (
    <div className="intbar">
      {sources.map((s) => (
        <div className="intcard" key={s.key}>
          <span style={{ color: s.connected ? 'var(--teal)' : 'var(--dim)', flex: 'none' }}>
            {s.key === 'drive' ? <IconDrive /> : s.key === 'wa' ? <IconWhatsapp /> : <IconMail />}
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 500 }}>{s.label}</div>
            <div style={{ fontSize: 11, color: 'var(--dim)' }}>{s.detail}</div>
          </div>
          <span className="intActions">
            {s.connected
              ? <span className="stpill" style={{ color: 'var(--teal)', background: '#0E8A801A' }}><IconCheck />Connected</span>
              : <span className="stpill" style={{ color: 'var(--mut)', background: 'var(--raise)' }}>{s.offLabel ?? 'Not set up'}</span>}
            {s.key === 'drive' && s.connected && <ReadNewFiles />}
          </span>
        </div>
      ))}
    </div>
  );
};
