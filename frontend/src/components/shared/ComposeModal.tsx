import { useState, type FC } from 'react';
import { IconMail, IconWhatsapp } from '../icons/icon';
import { showToast } from './Toast';
import type { Draft, MessageKind } from '../../lib/messages';
import { copyText, emailUrl, mailApp, openExternal, setMailApp, waNumber, whatsappUrl, type MailApp } from '../../lib/send';
import { useLogMessage, useSendEmail } from '../../lib/mutations';
import { useEmailStatus } from '../../lib/queries';
import { errorMessage } from '../../lib/api';

export type Channel = 'whatsapp' | 'email';

export interface ComposeTarget {
  id: string; label: string; email?: string | null; phone?: string | null;
  applicationId?: string | null; lenderId?: string | null;
}

interface Props {
  title: string;
  who: string;
  channels: Channel[];
  initialChannel?: Channel;
  kinds?: { id: MessageKind; label: string }[];
  initialKind: MessageKind;
  draft: (kind: MessageKind, target: ComposeTarget | undefined) => Draft;
  targets?: ComposeTarget[];
  to?: { whatsapp?: string | null; email?: string | null };
  context: { companyId?: string | null; dealId?: string | null; applicationId?: string | null; lenderId?: string | null };
  onSaveContact?: (channel: Channel, value: string, target?: ComposeTarget) => void;
  saveContactLabel?: string;
  queue?: { index: number; total: number; onSkip: () => void };
  onClose: () => void;
  onSent?: () => void;
}

export const ComposeModal: FC<Props> = ({
  title, who, channels, initialChannel, kinds, initialKind, draft, targets, to, context, onSaveContact, saveContactLabel, queue, onClose, onSent,
}) => {
  const [channel, setChannel] = useState<Channel>(initialChannel && channels.includes(initialChannel) ? initialChannel : channels[0]);
  const [kind, setKind] = useState<MessageKind>(initialKind);
  const [targetId, setTargetId] = useState(targets?.[0]?.id ?? '');
  const target = targets?.find((t) => t.id === targetId);
  const first = draft(initialKind, targets?.[0]);
  const [subject, setSubject] = useState(first.subject);
  const [body, setBody] = useState(first.body);
  const [phone, setPhone] = useState(targets?.[0]?.phone ?? to?.whatsapp ?? '');
  const [email, setEmail] = useState(targets?.[0]?.email ?? to?.email ?? '');
  const [app, setApp] = useState<MailApp>(mailApp());
  const log = useLogMessage();
  const sendEmail = useSendEmail();
  const emailOn = useEmailStatus().data?.enabled === true;
  const mailVia: MailApp = app === 'finotero' && !emailOn ? 'gmail' : app;
  const sendsHere = channel === 'email' && mailVia === 'finotero';

  const redraft = (k: MessageKind, t: ComposeTarget | undefined) => {
    const d = draft(k, t);
    setSubject(d.subject); setBody(d.body);
  };
  const pickKind = (k: MessageKind) => { setKind(k); redraft(k, target); };
  const pickTarget = (id: string) => {
    const t = targets?.find((x) => x.id === id);
    setTargetId(id); redraft(kind, t);
    setEmail(t?.email ?? ''); setPhone(t?.phone ?? '');
  };

  const hadContact = channel === 'whatsapp' ? !!(target?.phone ?? to?.whatsapp) : !!(target?.email ?? to?.email);

  const send = () => {
    const recipient = channel === 'whatsapp' ? phone : email;
    if (channel === 'whatsapp' && !waNumber(phone)) return showToast('Add a WhatsApp number (10-digit mobile)');
    if (channel === 'email' && !email.trim()) return showToast('Add an email address');
    if (!body.trim()) return showToast('The message is empty');
    const message = {
      channel, kind, recipient: recipient.trim(), subject: channel === 'email' ? subject : null, body,
      companyId: context.companyId, dealId: context.dealId,
      applicationId: target?.applicationId ?? context.applicationId, lenderId: target?.lenderId ?? context.lenderId,
    };
    if (sendsHere) {
      sendEmail.mutate(message, {
        onSuccess: () => {
          showToast(`Email sent to ${email.trim()}${kind === 'status' ? ' — logged as today’s update' : ''}`);
          onSent?.();
          if (!queue) onClose();
        },
        onError: (err) => showToast(errorMessage(err, 'The email couldn’t be sent'), 5000),
      });
      return;
    }
    openExternal(channel === 'whatsapp' ? whatsappUrl(phone, body)
      : emailUrl(email.trim(), subject, body, mailVia === 'default' ? 'default' : 'gmail'));
    log.mutate(message);
    showToast(`${channel === 'whatsapp' ? 'WhatsApp' : mailVia === 'gmail' ? 'Gmail' : 'Mail'} draft opened${kind === 'status' ? ' — logged as today’s update' : ''}`);
    onSent?.();
    if (!queue) onClose();
  };

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" role="dialog" aria-label={title} style={{ maxWidth: 620 }}>
        <div style={{ padding: '15px 18px 9px', display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <div>
            <div className="lbl">{title}</div>
            <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>{who}</div>
          </div>
          {queue && <span className="mono" style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--dim)' }}>{queue.index + 1} of {queue.total}</span>}
        </div>

        <div style={{ padding: '0 18px 10px', display: 'flex', gap: 9, flexWrap: 'wrap', alignItems: 'center' }}>
          {channels.length > 1 && (
            <div className="tabs">
              {channels.map((c) => (
                <button key={c} className={`tab${channel === c ? ' on' : ''}`} onClick={() => setChannel(c)}>
                  {c === 'whatsapp' ? <><IconWhatsapp /> WhatsApp</> : <><IconMail /> Email</>}
                </button>
              ))}
            </div>
          )}
          {kinds && kinds.length > 1 && (
            <div className="tabs">
              {kinds.map((k) => <button key={k.id} className={`tab${kind === k.id ? ' on' : ''}`} onClick={() => pickKind(k.id)}>{k.label}</button>)}
            </div>
          )}
        </div>

        {targets && targets.length > 1 && (
          <div style={{ padding: '0 18px 10px', display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {targets.map((t) => <button key={t.id} className={`fchip${targetId === t.id ? ' on' : ''}`} onClick={() => pickTarget(t.id)}>{t.label}</button>)}
          </div>
        )}

        <div style={{ padding: '0 18px 10px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {channel === 'whatsapp' ? (
            <label><div className="lbl">WhatsApp number</div>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="10-digit mobile" style={{ width: '100%', marginTop: 4 }} />
            </label>
          ) : (
            <>
              <label><div className="lbl">To</div>
                <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com (comma-separate several)" style={{ width: '100%', marginTop: 4 }} />
              </label>
              <label><div className="lbl">Subject</div>
                <input value={subject} onChange={(e) => setSubject(e.target.value)} style={{ width: '100%', marginTop: 4 }} />
              </label>
            </>
          )}
          {!hadContact && onSaveContact && (channel === 'whatsapp' ? waNumber(phone) : email.includes('@')) && (
            <div style={{ fontSize: 11, color: 'var(--amber)' }}>
              Not on the record yet —{' '}
              <button className="lnk" onClick={() => onSaveContact(channel, channel === 'whatsapp' ? phone.replace(/\D/g, '').slice(-10) : email.trim(), target)}>
                {saveContactLabel ?? 'save it to the customer'}
              </button>
            </div>
          )}
        </div>

        <div style={{ padding: '0 18px 11px' }}>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={11} style={{ width: '100%', fontSize: 12, lineHeight: 1.55, resize: 'vertical' }} />
        </div>

        <div style={{ padding: '11px 18px', borderTop: '1px solid var(--line)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11, color: 'var(--dim)', flex: '1 1 160px', minWidth: 0 }}>
            {channel === 'whatsapp' ? 'Opens WhatsApp — you press send there' : (
              <>{sendsHere ? 'Send' : 'Opens in'}{' '}
                <select value={mailVia} onChange={(e) => { const v = e.target.value as MailApp; setApp(v); setMailApp(v); }} style={{ fontSize: 11 }}>
                  {emailOn && <option value="finotero">from Finotero (replies come to you)</option>}
                  <option value="gmail">Gmail (browser)</option>
                  <option value="default">my mail app</option>
                </select>
              </>
            )}
          </span>
          {queue && <button className="btn gh" onClick={queue.onSkip}>Skip</button>}
          <button className="btn gh" onClick={onClose}>{queue ? 'Stop' : 'Cancel'}</button>
          <button className="btn" onClick={async () => showToast((await copyText(body)) ? 'Message copied' : 'Copy failed — select the text instead')}>Copy</button>
          <button className="btn pri" onClick={send} disabled={sendEmail.isPending}>
            {channel === 'whatsapp' ? <IconWhatsapp /> : <IconMail />}
            {channel === 'whatsapp' ? 'Open WhatsApp' : sendsHere ? (sendEmail.isPending ? 'Sending…' : 'Send email') : 'Open email'}
          </button>
        </div>
      </div>
    </>
  );
};
