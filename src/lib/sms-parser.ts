// Pure client-side parser for Ethiopian bank and Telebirr SMS alerts.
// Runs entirely in the browser — SMS text is never sent anywhere.

export type ParsedSms = {
  transaction_type?: 'income' | 'expense' | 'transfer';
  amount?: string;
  fee?: string;
  date?: string; // ISO YYYY-MM-DD
  description?: string;
  sourceHint?: string;
  rawMatched: boolean;
};

const BANK_HINTS: Array<[RegExp, string]> = [
  [/telebirr|ቴሌብር/i, 'Telebirr'],
  [/\bcbe\s*birr\b/i, 'CBE Birr'],
  [/\bcommercial bank\b|\bcbe\b|ንግድ\s*ባንክ/i, 'CBE'],
  [/\bdashen\b|ዳሽን/i, 'Dashen'],
  [/\bawash\b|አዋሽ/i, 'Awash'],
  [/\babyssinia\b|\bboa\b|አቢሲኒያ/i, 'Abyssinia'],
  [/\bm-?pesa\b/i, 'M-Pesa'],
  [/\bcoop\b|ኦሮሚያ/i, 'Coop'],
  [/\bnib\b|ንብ/i, 'Nib'],
  [/\bbunna\b|ቡና/i, 'Bunna'],
  [/\bzemen\b|ዘመን/i, 'Zemen'],
  [/\bwegagen\b|ወጋገን/i, 'Wegagen'],
  [/\bhibret\b|ሕብረት/i, 'Hibret'],
  [/\bberhan\b|ብርሃን/i, 'Berhan'],
  [/\babay\b|አባይ/i, 'Abay'],
  [/\benat\b|እናት/i, 'Enat'],
  [/\bamhara\b|አማራ/i, 'Amhara'],
  [/\bzamzam\b|ዘምዘም/i, 'ZamZam'],
  [/\bhijra\b|ሂጅራ/i, 'Hijra'],
  [/\blion\b|አንበሳ/i, 'Lion'],
];

function cleanNum(raw: string): string | undefined {
  const s = raw.replace(/[,\s]/g, '');
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(s)) return undefined;
  if (Number(s) <= 0) return undefined;
  return Number(s).toFixed(2).replace(/\.00$/, '');
}

function addDecimals(a: string, b: string): string {
  // Exact integer-cent addition to avoid float drift.
  const toCents = (v: string) => {
    const [w, f = ''] = v.split('.');
    return Number(w) * 100 + Number(f.padEnd(2, '0').slice(0, 2));
  };
  const total = toCents(a) + toCents(b);
  const w = Math.floor(total / 100);
  const f = String(total % 100).padStart(2, '0');
  return f === '00' ? String(w) : `${w}.${f}`;
}

function validIso(y: number, m: number, d: number): string | undefined {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const dt = new Date(iso + 'T00:00:00Z');
  return !Number.isNaN(dt.getTime()) && dt.toISOString().startsWith(iso) ? iso : undefined;
}

function parseDate(text: string): string | undefined {
  // YYYY-MM-DD or YYYY/MM/DD
  let m = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (m) return validIso(Number(m[1]), Number(m[2]), Number(m[3]));
  // DD/MM/YYYY or DD-MM-YYYY
  m = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2})\b/);
  if (m) {
    const a = Number(m[1]), b = Number(m[2]), y = Number(m[3]);
    return validIso(y, b, a) ?? validIso(y, a, b);
  }
  return undefined;
}

function detectType(text: string): ParsedSms['transaction_type'] {
  if (/\b(credited|received|deposited|refunded)\b|ተቀብለዋል|ገብቷል/i.test(text)) return 'income';
  if (/\b(debited|paid|sent|withdrawn|purchased|bought|airtime|bill payment)\b|ተከፍሏል|ወጪ|ተቆርጧል/i.test(text)) return 'expense';
  if (/\b(transferred|transfer)\b|ተላልፏል/i.test(text)) return 'expense';
  return undefined;
}

function detectAmount(text: string): string | undefined {
  // Prefer explicit currency-labeled transaction amount (avoid balance / fee / VAT lines).
  const patterns = [
    /(?:debited|credited|transferred|paid|sent|received|withdrawn|deposited|payment|purchase)(?:\s+(?:with|of|amount))?\s*(?:ETB|Birr|Br\.?|ብር)\s*([\d,]+(?:\.\d{1,2})?)/i,
    /(?:debited|credited|transferred|paid|sent|received|withdrawn|deposited|payment|purchase)(?:\s+(?:with|of|amount))?\s*([\d,]+(?:\.\d{1,2})?)\s*(?:ETB|Birr|Br\.?|ብር)/i,
    /(?:amount|amt)[:\s]*(?:ETB|Birr|Br\.?|ብር)?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /(?:ETB|Birr|Br\.?)\s*([\d,]+(?:\.\d{1,2})?)/i,
    /([\d,]+(?:\.\d{1,2})?)\s*(?:ETB|Birr|Br\.?|ብር)/i,
  ];
  for (const re of patterns) {
    const match = text.match(re);
    if (match) {
      const n = cleanNum(match[1]);
      if (n) return n;
    }
  }
  return undefined;
}

function detectFee(text: string): string | undefined {
  let fee: string | undefined;
  const chargePatterns = [
    /(?:service\s*(?:fee|charge)|s\.?\s*charge|transaction\s*fee|commission|fee|የአገልግሎት\s*ክፍያ)(?:\s+(?:is|of|:))?\s*(?:ETB|Birr|Br\.?|ብር)?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /(?:ETB|Birr|Br\.?)\s*([\d,]+(?:\.\d{1,2})?)\s*(?:service\s*(?:fee|charge)|fee|commission)/i,
  ];
  for (const re of chargePatterns) {
    const m = text.match(re);
    if (m) {
      const v = cleanNum(m[1]);
      if (v) { fee = v; break; }
    }
  }
  const vatMatch = text.match(/\b(?:vat|tax)(?:\s*(?:\(\d+%?\)|15%?))?(?:\s+(?:is|of|:))?\s*(?:ETB|Birr|Br\.?|ብር)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (vatMatch) {
    const vat = cleanNum(vatMatch[1]);
    if (vat) fee = fee ? addDecimals(fee, vat) : vat;
  }
  return fee;
}

function detectDescription(text: string, sourceHint?: string, type?: ParsedSms['transaction_type']): string | undefined {
  const patterns = [
    /(?:paid|transferred|sent)\s+(?:ETB|Birr|Br\.?)?\s*[\d,.]+\s*(?:ETB|Birr|Br\.?)?\s+to\s+([A-Za-z0-9\s.&'()-]{2,50}?)(?=\s+(?:on|via|ref|with|your|current|balance|at|\.|,|\(|$))/i,
    /(?:received|credited)\s+(?:ETB|Birr|Br\.?)?\s*[\d,.]+\s*(?:ETB|Birr|Br\.?)?\s+from\s+([A-Za-z0-9\s.&'()-]{2,50}?)(?=\s+(?:on|via|ref|with|your|current|balance|at|\.|,|\(|$))/i,
    /(?:reason|remark|merchant|beneficiary|to|from)[:\s]+([A-Za-z0-9\s.&'()-]{2,50}?)(?=[.,;\n]|$)/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const d = m[1].replace(/\s+/g, ' ').trim();
      if (d && !/^(account|your|balance|etb|birr)/i.test(d)) {
        return d.slice(0, 70);
      }
    }
  }
  if (sourceHint) {
    const label = type === 'income' ? `${sourceHint} deposit` : `${sourceHint} payment`;
    return label.slice(0, 70);
  }
  return undefined;
}

export function parseBankSms(input: string): ParsedSms {
  const text = input.replace(/\s+/g, ' ').trim();
  if (!text) return { rawMatched: false };

  const sourceHint = BANK_HINTS.find(([re]) => re.test(text))?.[1];
  const transaction_type = detectType(text);
  const amount = detectAmount(text);
  const fee = transaction_type === 'income' ? undefined : detectFee(text);
  const date = parseDate(text);
  const description = detectDescription(text, sourceHint, transaction_type);

  return {
    transaction_type,
    amount,
    fee,
    date,
    description,
    sourceHint,
    rawMatched: Boolean(amount || transaction_type),
  };
}
