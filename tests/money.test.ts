import { describe, expect, it } from 'vitest';
import { toCsv } from '../src/lib/csv';
import { isDate, todayISO } from '../src/lib/dates';
import { adjustOpeningForBalance, parseAmount } from '../src/lib/money';

describe('parseAmount', () => {
  it('keeps exact decimal text', () => expect(parseAmount('1,000.10')).toBe('1000.10'));
  it.each(['0', '-1', '1.001', 'abc', '1e5', '', 'Infinity'])('rejects %s', (v) => expect(parseAmount(v)).toBeNull());
  it('allows zero or negative only when asked', () => {
    expect(parseAmount('0', { allowZero: true })).toBe('0');
    expect(parseAmount('-5', { allowNegative: true })).toBe('-5');
  });
});
describe('adjustOpeningForBalance', () => {
  it('computes exact opening balance delta without float drift', () => {
    expect(adjustOpeningForBalance('1000.00', '4500.10', '5200.30')).toBe('1700.20');
    expect(adjustOpeningForBalance('500.00', '500.00', '0')).toBe('0.00');
    expect(adjustOpeningForBalance('100.00', '250.00', '50.00')).toBe('-100.00');
  });
  it('keeps opening balance unchanged when target matches current', () => {
    expect(adjustOpeningForBalance('1000.00', '4500.00', '4500')).toBe('1000.00');
  });
});
describe('csv', () => {
  it('escapes quotes and blocks formulas', () => expect(toCsv([['=1+1', 'a "b"', -2]])).toBe('"\'=1+1","a ""b""","-2"'));
});
describe('dates', () => {
  it('uses Addis Ababa time', () => expect(todayISO(new Date('2026-12-31T22:00:00Z'))).toBe('2027-01-01'));
  it('rejects impossible dates', () => expect(isDate('2026-02-30')).toBe(false));
});
