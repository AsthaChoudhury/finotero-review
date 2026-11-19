import { useState, type FC } from 'react';
import { fmtD } from '../../types/pipeline';
import { showToast } from '../shared/Toast';
import { mandateLetter } from '../../lib/messages';
import { copyText } from '../../lib/send';
import type { ApiCompany, ApiDeal } from '../../lib/queries';
import { useUpdateDeal } from '../../lib/mutations';

interface Props {
  deal: ApiDeal;
  company: Pick<ApiCompany, 'name'>;
  productName?: string;
  mode: 'draft' | 'view';
  canEdit: boolean;
  onEmail: (letter: string) => void;
  onClose: () => void;
}

export const MandateModal: FC<Props> = ({ deal, company, productName, mode, canEdit, onEmail, onClose }) => {
  const fromTerms = () => mandateLetter({ company, deal, productName });
  const [text, setText] = useState(mode === 'view' && deal.mandateText ? deal.mandateText : fromTerms());
  const update = useUpdateDeal();
  const missing = [deal.mandateFeePct == null && 'fee %', deal.mandateValidityMonths == null && 'validity'].filter(Boolean);

  const save = (after?: () => void) => update.mutate({
    deal,
    changes: {
      mandateText: text,
      mandateApprovedAt: new Date().toISOString(),
      ...(!deal.mandateStatus || deal.mandateStatus === 'pending' ? { mandateStatus: 'drafted' } : {}),
    },
  }, { onSuccess: () => { showToast('Mandate saved'); after?.(); } });

  const print = () => {
    const w = window.open('', '_blank');
    if (!w) return showToast('Allow pop-ups to print the mandate');
    w.document.write(`<!doctype html><title>Mandate — ${company.name.replace(/</g, '')}</title>`
      + '<pre style="font:13px/1.6 Georgia,serif;white-space:pre-wrap;max-width:680px;margin:48px auto"></pre>');
    w.document.querySelector('pre')!.textContent = text;
    w.document.close();
    w.focus();
    w.print();
  };

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" role="dialog" aria-label={`Mandate — ${company.name}`} style={{ maxWidth: 700 }}>
        <div style={{ padding: '15px 18px 9px' }}>
          <div className="lbl">Mandate letter{deal.mandateApprovedAt ? ` · last saved ${fmtD(deal.mandateApprovedAt)}` : ''}</div>
          <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>{company.name}</div>
          {missing.length > 0 && (
            <div style={{ fontSize: 11, color: 'var(--amber)', marginTop: 5 }}>
              No {missing.join(' or ')} set on this deal yet — fill them in the mandate section, or edit the blanks below.
            </div>
          )}
        </div>
        <div style={{ padding: '0 18px 11px' }}>
          <textarea
            value={text} onChange={(e) => setText(e.target.value)} readOnly={!canEdit} rows={18}
            style={{ width: '100%', fontSize: 12, lineHeight: 1.55, resize: 'vertical', fontFamily: 'Georgia, serif' }}
          />
        </div>
        <div style={{ padding: '11px 18px', borderTop: '1px solid var(--line)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {canEdit && <button className="btn gh" onClick={() => setText(fromTerms())} title="Rebuild the letter from the deal's current terms">Rebuild from terms</button>}
          <button className="btn gh" style={{ marginLeft: 'auto' }} onClick={onClose}>Close</button>
          <button className="btn" onClick={async () => showToast((await copyText(text)) ? 'Letter copied' : 'Copy failed')}>Copy</button>
          <button className="btn" onClick={print}>Print / PDF</button>
          {canEdit && <button className="btn" disabled={update.isPending} onClick={() => save()}>Save</button>}
          {canEdit && (
            <button className="btn pri" disabled={update.isPending} onClick={() => save(() => onEmail(text))}>Save &amp; email</button>
          )}
        </div>
      </div>
    </>
  );
};
