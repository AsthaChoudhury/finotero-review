import type { FC } from 'react';
import { DOC_STATES, fmtD } from '../../types/pipeline';
import { type DocRecord, emptyDocRecord } from '../../types/documents';
import { IconCheck, IconX, IconDownload, IconFile } from '../icons/icon';
import { downloadCsv, toCsv } from '../../lib/csv';

interface DocChipsProps {
  need: string[];
  records: Record<string, DocRecord>;
  driveLink?: string | null;
  listName?: string;
  onSetStatus: (name: string, status: string) => void;
}

const openFile = (link: string) => window.open(link, '_blank', 'noopener');

export const DocChips: FC<DocChipsProps> = ({ need, records, driveLink, listName = 'documents', onSetStatus }) => {
  const inHandCount = need.filter((n) => ['received', 'sent'].includes((records[n] || emptyDocRecord()).st)).length;
  const stateName = (st: string) => (DOC_STATES.find((z) => z.id === st) || DOC_STATES[0]).n;

  const exportList = () => {
    const rows = need.map((n) => {
      const r = records[n] || emptyDocRecord();
      return [n, stateName(r.st), r.src, r.at ? fmtD(r.at) : '', r.link];
    });
    const today = new Date().toISOString().slice(0, 10);
    downloadCsv(`${listName.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'documents'}-${today}.csv`,
      toCsv(['Document', 'Status', 'Source', 'Updated', 'File link'], rows));
  };

  return (
    <div>
      <div className="docCount mono">{inHandCount} / {need.length} received</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {need.map((n) => {
          const r = records[n] || emptyDocRecord();
          const ds = DOC_STATES.find((z) => z.id === r.st) || DOC_STATES[0];
          const got = r.st === 'received' || r.st === 'sent';
          const fileTitle = r.link ? `Open ${n}` : 'No file linked yet';
          return (
            <span key={n} className="docItem" style={{ borderColor: ds.c + '44' }}>
              <button
                className={`docName${r.link ? ' has' : ''}`} style={{ color: ds.c }}
                title={r.link ? `${ds.n}${r.src ? ` · ${r.src}` : ''} — click to open the file` : `${ds.n}${r.src ? ` · ${r.src}` : ''}`}
                onClick={() => r.link && openFile(r.link)}
              >{n}</button>
              <button className={`tick${got ? ' on' : ''}`} title="Mark received" aria-label="Mark received" onClick={() => onSetStatus(n, 'received')}><IconCheck /></button>
              <button className={`cross${r.st === 'query' ? ' on' : ''}`} title="Mark queried" aria-label="Mark queried" onClick={() => onSetStatus(n, 'query')}><IconX /></button>
              <button
                className={`dlBtn${r.link ? ' has' : ''}`} title={fileTitle} aria-label={fileTitle}
                disabled={!r.link} onClick={() => r.link && openFile(r.link)}
              ><IconDownload /></button>
            </span>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 7, marginTop: 9, flexWrap: 'wrap' }}>
        <button className="btn gh" style={{ fontSize: 11 }} onClick={exportList}><IconFile />Document list (CSV)</button>
        {driveLink && (
          <a className="btn gh" href={driveLink} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11, textDecoration: 'none' }}
            title="Open the customer's Drive folder — Drive's Download gets every file at once">Drive folder ↗</a>
        )}
      </div>
    </div>
  );
};
