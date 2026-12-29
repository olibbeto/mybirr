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

  it('parses Awash to Zemen Bank transfer with charge + VAT + EDRRF without reading balance', () => {
    const r = parseBankSms(
      'Dear Customer , You have transferred to other bank ETB 20,000 To 1211110*****012 (Test Person) In Zemen Bank with charge of 98.00 VAT: 14.70 EDRRF 4.90 ETB. Your available Balance is ETB 100,168.10. Receipt Link: https://awashpay.awashbank.com:8225/TEST. Contact Center 8980.',
    );
    expect(r.rawMatched).toBe(true);
    expect(r.transaction_type).toBe('expense');
    expect(r.amount).toBe('20000');
    expect(r.fee).toBe('117.60');
    expect(r.description).toBe('To Test Person');
    expect(r.sourceHint).toBe('Awash');
    expect(r.destinationHint).toBe('Zemen');
  });

  it('does not treat destination bank as source or balance as amount when source is unclear', () => {
    const r = parseBankSms(
      'You have transferred ETB 1,500 To 1211110*****012 (Test Person) In Zemen Bank. Your available Balance is ETB 100,168.10.',
    );
    expect(r.sourceHint).toBeUndefined();
    expect(r.destinationHint).toBe('Zemen');
    expect(r.amount).toBe('1500');
    expect(r.fee).toBeUndefined();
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
