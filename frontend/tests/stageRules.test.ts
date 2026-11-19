import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/components/shared/Toast', () => ({ showToast: vi.fn() }));
const { canTransition, numOrNull, strOrNull } = await import('../src/lib/mutations');

const javaSource = readFileSync(fileURLToPath(new URL(
  '../../backend/src/main/java/com/finotero/domain/service/impl/ApplicationServiceImpl.java', import.meta.url)), 'utf8');

const backendRules = (): Map<string, Set<string>> => {
  const rules = new Map<string, Set<string>>();
  const put = /ALLOWED_TRANSITIONS\.put\(\s*ApplicationStatus\.(\w+)\s*,\s*Set\.of\(([^)]*)\)\s*\)/gs;
  for (const m of javaSource.matchAll(put)) {
    const to = [...m[2].matchAll(/ApplicationStatus\.(\w+)/g)].map((x) => x[1].toLowerCase());
    rules.set(m[1].toLowerCase(), new Set(to));
  }
  return rules;
};

const STATUSES = [...javaSource.matchAll(/ApplicationStatus\.(\w+)/g)]
  .map((m) => m[1].toLowerCase()).filter((s, i, a) => a.indexOf(s) === i);

describe('stage rules', () => {
  it('found the backend map', () => {
    expect(backendRules().size).toBeGreaterThanOrEqual(12);
    expect(STATUSES).toContain('disbursed');
  });

  it('allow exactly the moves the backend allows, for every pair of stages', () => {
    const rules = backendRules();
    const drift: string[] = [];
    for (const from of STATUSES) {
      for (const to of STATUSES) {
        const server = rules.get(from)?.has(to) ?? false;
        if (canTransition(from, to) !== server) drift.push(`${from} -> ${to}: ui ${!server}, server ${server}`);
      }
    }
    expect(drift).toEqual([]);
  });

  it('let a file on hold resume only where it was paused, or be dropped', () => {
    expect(canTransition('hold', 'docs', 'docs')).toBe(true);
    expect(canTransition('hold', 'rejected', 'docs')).toBe(true);
    expect(canTransition('hold', 'custrej', 'docs')).toBe(true);
    expect(canTransition('hold', 'sanction', 'docs')).toBe(false);
    expect(canTransition('hold', 'mandate', 'docs')).toBe(false);
    expect(canTransition('hold', 'sanction', null)).toBe(true);
  });

  it('treat settled files as final', () => {
    for (const to of STATUSES) {
      expect(canTransition('disbursed', to)).toBe(false);
      expect(canTransition('rejected', to)).toBe(false);
      expect(canTransition('custrej', to)).toBe(false);
    }
  });
});

describe('inline-edit parsing', () => {
  it('numOrNull: blank clears, junk clears, numbers parse', () => {
    expect(numOrNull('')).toBeNull();
    expect(numOrNull('   ')).toBeNull();
    expect(numOrNull(null)).toBeNull();
    expect(numOrNull('abc')).toBeNull();
    expect(numOrNull('Infinity')).toBeNull();
    expect(numOrNull('0')).toBe(0);
    expect(numOrNull('2.5')).toBe(2.5);
    expect(numOrNull(7)).toBe(7);
  });

  it('strOrNull: blank clears, text is kept as typed', () => {
    expect(strOrNull('  ')).toBeNull();
    expect(strOrNull(' a ')).toBe(' a ');
  });
});
