import { describe, expect, it } from 'vitest';
import { am } from '../src/lib/i18n/am';
import { en } from '../src/lib/i18n/en';
import { parseBankSms } from '../src/lib/sms-parser';

describe('parseBankSms', () => {
  it('parses Telebirr transfer with service fee', () => {
    const r = parseBankSms(
      'Dear customer, you have transferred ETB 500.00 to Abebe Kebede on 27/12/2026. The service fee is ETB 3.00 and VAT is ETB 0.45. Thank you for using telebirr.',
    );
    expect(r.rawMatched).toBe(true);
    expect(r.sourceHint).toBe('Telebirr');
    expect(r.amount).toBe('500');
    expect(r.fee).toBe('3.45');
    expect(r.date).toBe('2026-12-27');
    expect(r.description).toBe('Abebe Kebede');
  });

  it('parses CBE debit alert', () => {
    const r = parseBankSms(
      'Dear Customer, your Account 1000****1234 has been debited with ETB 1,250.50 on 2026-12-20. S.Charge of ETB 1.00 and VAT of ETB 0.15. Commercial Bank of Ethiopia.',
    );
    expect(r.transaction_type).toBe('expense');
    expect(r.sourceHint).toBe('CBE');
    expect(r.amount).toBe('1250.50');
    expect(r.fee).toBe('1.15');
    expect(r.date).toBe('2026-12-20');
  });

  it('parses income credit without fee', () => {
    const r = parseBankSms('You have received ETB 2,000.00 from Sara Tesfaye via Telebirr on 15/12/2026.');
    expect(r.transaction_type).toBe('income');
    expect(r.amount).toBe('2000');
    expect(r.fee).toBeUndefined();
    expect(r.description).toBe('Sara Tesfaye');
  });

  it('returns rawMatched=false on unrelated text', () => {
    expect(parseBankSms('Hello, meet me at 5pm').rawMatched).toBe(false);
  });
});

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null
      ? collectKeys(v as Record<string, unknown>, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  );
}

describe('i18n dictionary parity', () => {
  it('has identical keys in English and Amharic', () => {
    expect(collectKeys(am).sort()).toEqual(collectKeys(en).sort());
  });
});
