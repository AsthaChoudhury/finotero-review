export const REM_WIN: [string, string, number][] = [
  ['now', 'Now', 0],
  ['3d', '3 days', 3],
  ['1w', '1 week', 7],
  ['all', 'Everything', 9999],
];

export const REM_KINDS: Record<string, [string, string]> = {
  followup: ['Follow-up', '#2C7E9B'],
  status: ['Status update', '#0E8A80'],
  docs: ['Documents', '#B0770F'],
  meeting: ['Meeting', '#8A5D12'],
  renewal: ['Renewal', '#9C8420'],
  mandate: ['Mandate', '#8B4A70'],
  empanel: ['Empanelment', '#8B4A70'],
  quiet: ['Gone quiet', '#AE322C'],
};

export interface Reminder {
  id: string;
  kind: keyof typeof REM_KINDS;
  title: string;
  sub: string;
  due: string | null;
  time?: string;
  late: number | null;
  cid: string | null;
  appId?: string;
  lender?: string;
}
