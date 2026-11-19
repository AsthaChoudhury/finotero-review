export type MailApp = 'finotero' | 'gmail' | 'default';
const MAIL_KEY = 'finotero_mail_app';

export const mailApp = (): MailApp => {
  try {
    const v = localStorage.getItem(MAIL_KEY);
    return v === 'default' || v === 'gmail' ? v : 'finotero';
  } catch { return 'finotero'; }
};
export const setMailApp = (v: MailApp) => { try { localStorage.setItem(MAIL_KEY, v); } catch { } };

export const waNumber = (raw: string | null | undefined) => {
  let n = (raw ?? '').replace(/\D/g, '');
  if (n.length === 11 && n.startsWith('0')) n = n.slice(1);
  if (n.length === 10) n = `91${n}`;
  return n.length >= 11 ? n : '';
};

export const whatsappUrl = (phone: string, text: string) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;

export const emailUrl = (to: string, subject: string, body: string, app: Exclude<MailApp, 'finotero'>) => (app === 'gmail'
  ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  : `mailto:${to.split(',').map((x) => encodeURIComponent(x.trim())).join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);

export const openExternal = (url: string) => {
  if (url.startsWith('mailto:')) window.location.href = url;
  else window.open(url, '_blank', 'noopener');
};

export const copyText = async (text: string) => {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
};
