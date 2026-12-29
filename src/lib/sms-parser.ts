// Pure client-side parser for Ethiopian bank and Telebirr SMS alerts.
// Runs entirely in the browser — SMS text is never sent anywhere.

export type ParsedSms = {
  transaction_type?: 'income' | 'expense' | 'transfer';
  amount?: string;
  fee?: string;
  date?: string; // ISO YYYY-MM-DD
  description?: string;
  sourceHint?: string;
  destinationHint?: string;
  rawMatched: boolean;
};

const URL_BANK_HINTS: Array<[RegExp, string]> = [
  [/awash(?:bank|pay)/i, 'Awash'],
  [/combanketh|cbe\.com\.et/i, 'CBE'],
  [/telebirr|ethiotelecom/i, 'Telebirr'],
  [/dashenbank/i, 'Dashen'],
  [/bankofabyssinia/i, 'Abyssinia'],
  [/zemenbank/i, 'Zemen'],
  [/coopbank/i, 'Coop'],
  [/nibbank/i, 'Nib'],
  [/bunnabank/i, 'Bunna'],
  [/wegagenbank/i, 'Wegagen'],
  [/hibretbank/i, 'Hibret'],
  [/berhanbank/i, 'Berhan'],
  [/abaybank/i, 'Abay'],
  [/enatbank/i, 'Enat'],
  [/amharabank/i, 'Amhara'],
  [/zamzambank/i, 'ZamZam'],
  [/hijrabank/i, 'Hijra'],
  [/anbesabank|lionbank/i, 'Lion'],
];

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

function stripBalanceClauses(text: string): string {
  return text
    .replace(
      /(?:your\s+)?(?:available|current|new|closing|remaining|ledger|account)?\s*balance\s*(?:is|:)?\s*(?:ETB|Birr|Br\.?|ብር)?\s*[\d,]+(?:\.\d{1,2})?(?:\s*(?:ETB|Birr|Br\.?|ብር))?\.?/gi,
      ' ',
    )
    .replace(/ቀሪ\s*ሂሳብ\s*[:፡]?\s*(?:ብር)?\s*[\d,]+(?:\.\d{1,2})?(?:\s*ብር)?\.?/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ');
}

function detectBanks(text: string): { sourceHint?: string; destinationHint?: string } {
  // 1. Check receipt / portal URLs for the sending bank (never opened or fetched).
  let sourceFromUrl: string | undefined;
  const urls = text.match(/https?:\/\/\S+/gi) ?? [];
  for (const url of urls) {
    const hit = URL_BANK_HINTS.find(([re]) => re.test(url))?.[1];
    if (hit) {
      sourceFromUrl = hit;
      break;
    }
  }

  // 2. Detect explicit destination bank clauses (e.g. "In Zemen Bank", "at Dashen Bank").
  let destinationHint: string | undefined;
  let textWithoutDest = text;
  const destMatch = text.match(
    /\b(?:in|into|at)\s+(?:the\s+)?([A-Za-z0-9\s]{2,40}?\bBank|Telebirr|CBE\s*Birr|M-?Pesa)\b/i,
  );
  if (destMatch) {
    const hit = BANK_HINTS.find(([re]) => re.test(destMatch[1]))?.[1];
    if (hit) {
      destinationHint = hit;
      textWithoutDest = text.replace(destMatch[0], ' ');
    }
  }

  // 3. Determine source bank from URL first, otherwise from non-destination text.
  let sourceHint = sourceFromUrl;
  if (!sourceHint) {
    const nonUrlText = textWithoutDest.replace(/https?:\/\/\S+/gi, ' ');
    const hit = BANK_HINTS.find(([re]) => re.test(nonUrlText))?.[1];
    if (hit && hit !== destinationHint) {
      sourceHint = hit;
    }
  }

  return { sourceHint, destinationHint };
}

function detectAmount(text: string): string | undefined {
  // Prefer explicit currency-labeled transaction amount (balance & URLs already stripped).
  const patterns = [
    /(?:debited|credited|transferred|paid|sent|received|withdrawn|deposited|payment|purchase)(?:\s+(?:with|of|amount|to\s+other\s+bank))?\s*(?:ETB|Birr|Br\.?|ብር)\s*([\d,]+(?:\.\d{1,2})?)/i,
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
  const addPart = (raw?: string) => {
    if (!raw) return;
    const v = cleanNum(raw);
    if (v) fee = fee ? addDecimals(fee, v) : v;
  };

  const chargePatterns = [
    /(?:\b(?:service\s*(?:fee|charge)|s\.?\s*charge|transaction\s*fee|commission|charge|fee)|የአገልግሎት\s*ክፍያ)(?:\s*(?::|\b(?:is|of)\b))?\s*(?:ETB|Birr|Br\.?|ብር)?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /(?:ETB|Birr|Br\.?)\s*([\d,]+(?:\.\d{1,2})?)\s*(?:service\s*(?:fee|charge)|charge|fee|commission)/i,
  ];
  for (const re of chargePatterns) {
    const m = text.match(re);
    if (m) {
      addPart(m[1]);
      break;
    }
  }
  const vatMatch = text.match(/\b(?:vat|tax)(?:\s*(?:\(\d+%?\)|15%?))?(?:\s*(?::|\b(?:is|of)\b))?\s*(?:ETB|Birr|Br\.?|ብር)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (vatMatch) addPart(vatMatch[1]);

  const edrrfMatch = text.match(/\bedrrf(?:\s*(?::|\b(?:is|of)\b))?\s*(?:ETB|Birr|Br\.?|ብር)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (edrrfMatch) addPart(edrrfMatch[1]);

  return fee;
}

function detectDescription(text: string, sourceHint?: string, type?: ParsedSms['transaction_type']): string | undefined {
  const maskedTo = text.match(/\bto\s+[\d*xX-]{4,}\s*\(([^)]{2,50})\)/i);
  if (maskedTo) {
    const name = maskedTo[1].replace(/\s+/g, ' ').trim();
    if (name) return `To ${name}`.slice(0, 70);
  }
  const maskedFrom = text.match(/\bfrom\s+[\d*xX-]{4,}\s*\(([^)]{2,50})\)/i);
  if (maskedFrom) {
    const name = maskedFrom[1].replace(/\s+/g, ' ').trim();
    if (name) return `From ${name}`.slice(0, 70);
  }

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

  const { sourceHint, destinationHint } = detectBanks(text);
  const transaction_type = detectType(text);
  const sanitized = stripBalanceClauses(text);
  const amount = detectAmount(sanitized);
  const fee = transaction_type === 'income' ? undefined : detectFee(sanitized);
  const date = parseDate(sanitized);
  const description = detectDescription(sanitized, sourceHint, transaction_type);

  return {
    transaction_type,
    amount,
    fee,
    date,
    description,
    sourceHint,
    destinationHint,
    rawMatched: Boolean(amount || transaction_type),
  };
}
