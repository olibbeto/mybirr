import { describe, expect, it } from 'vitest';
import { toCsv } from '../src/lib/csv';
import { isDate, todayISO } from '../src/lib/dates';
import { parseAmount } from '../src/lib/money';

describe('parseAmount', () => {
  it('keeps exact decimal text', () => expect(parseAmount('1,000.10')).toBe('1000.10'));
  it.each(['0', '-1', '1.001', 'abc', '1e5', '', 'Infinity'])('rejects %s', (v) => expect(parseAmount(v)).toBeNull());
  it('allows zero or negative only when asked', () => {
    expect(parseAmount('0', { allowZero: true })).toBe('0');
    expect(parseAmount('-5', { allowNegative: true })).toBe('-5');
  });
});
describe('csv', () => {
  it('escapes quotes and blocks formulas', () => expect(toCsv([['=1+1', 'a "b"', -2]])).toBe('"\'=1+1","a ""b""","-2"'));
});
describe('dates', () => {
  it('uses Addis Ababa time', () => expect(todayISO(new Date('2026-12-31T22:00:00Z'))).toBe('2027-01-01'));
  it('rejects impossible dates', () => expect(isDate('2026-02-30')).toBe(false));
});
