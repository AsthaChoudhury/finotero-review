export type MeetingTarget = { id: string }
  | { companyId?: string; lenderId?: string; kind?: 'meeting' | 'call' | 'visit' | 'task'; date?: string; time?: string };
type Listener = (t: MeetingTarget) => void;
let listener: Listener | null = null;

export function openMeeting(t: MeetingTarget = {}) {
  listener?.(t);
}

export function setMeetingOpener(fn: Listener | null) {
  listener = fn;
}
