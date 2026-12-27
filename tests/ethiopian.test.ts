import { describe, expect, it } from 'vitest';
import {
  ethDaysInMonth,
  ethiopianToGregorian,
  ethPeriodBounds,
  gregorianToEthiopian,
} from '../src/lib/ethiopian';

describe('Ethiopian calendar conversion vs Intl', () => {
  const fmt = new Intl.DateTimeFormat('en-US-u-ca-ethiopic', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  });

  it('matches Intl ethiopic calendar for every day from 2000-01-01 to 2035-12-31', () => {
    for (let y = 2000; y <= 2035; y++) {
      for (let m = 1; m <= 12; m++) {
        const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
        for (let d = 1; d <= dim; d++) {
          const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const e = gregorianToEthiopian(iso);
          const parts = Object.fromEntries(
            fmt.formatToParts(new Date(iso + 'T00:00:00Z')).map((p) => [p.type, p.value]),
          );
          expect(e.year, iso).toBe(Number(parts.year));
          expect(e.month, iso).toBe(Number(parts.month));
          expect(e.day, iso).toBe(Number(parts.day));
          expect(ethiopianToGregorian(e.year, e.month, e.day), iso).toBe(iso);
        }
      }
    }
  });

  it('handles Pagume 5 and leap-year Pagume 6 properly', () => {
    expect(ethDaysInMonth(2015, 13)).toBe(6); // EC 2015 % 4 === 3
    expect(ethDaysInMonth(2016, 13)).toBe(5);
    expect(ethiopianToGregorian(2015, 13, 6)).toBe('2023-09-11');
    expect(ethiopianToGregorian(2016, 1, 1)).toBe('2023-09-12');
    expect(ethiopianToGregorian(2016, 13, 6)).toBeNull();
  });

  it('counts Pagume with Nehase in monthly period bounds', () => {
    const pagume = ethPeriodBounds('2026-09-09'); // Pagume 4, 2018
    expect(pagume.year).toBe(2018);
    expect(pagume.month).toBe(12); // Nehase
    expect(pagume.start).toBe('2026-08-07'); // Nehase 1, 2018
    expect(pagume.end).toBe('2026-09-10'); // Pagume 5, 2018 (day before Meskerem 1, 2019)
  });
});
