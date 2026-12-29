'use client';
import { useEffect, useRef, useState } from 'react';
import {
  ethDaysInMonth,
  ethMonthName,
  ethiopianToGregorian,
  gregorianToEthiopian,
  type CalendarMode,
} from '@/lib/ethiopian';
import { getDict, type Locale } from '@/lib/i18n';

type Props = {
  name: string;
  label: string;
  calendar: CalendarMode;
  locale: Locale;
  value?: string;
  defaultValue?: string;
  onChange?: (iso: string) => void;
  required?: boolean;
  className?: string;
  allowEmpty?: boolean;
  maxDate?: string;
};

export function DateField({
  name,
  label,
  calendar,
  locale,
  value,
  defaultValue = '',
  onChange,
  required,
  className = '',
  allowEmpty = false,
  maxDate,
}: Props) {
  const d = getDict(locale);
  const controlled = value !== undefined;
  const [internal, setInternal] = useState(defaultValue);
  const iso = controlled ? value : internal;

  const initialParsed = iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? gregorianToEthiopian(iso) : null;
  const [ey, setEy] = useState(initialParsed ? String(initialParsed.year) : '');
  const [em, setEm] = useState(initialParsed ? String(initialParsed.month) : '');
  const [ed, setEd] = useState(initialParsed ? String(initialParsed.day) : '');
  const lastEmittedRef = useRef<string | null>(null);

  const setIso = (next: string) => {
    lastEmittedRef.current = next;
    if (!controlled) setInternal(next);
    onChange?.(next);
  };

  useEffect(() => {
    if (!controlled) setInternal(defaultValue);
  }, [defaultValue, controlled]);

  useEffect(() => {
    if (lastEmittedRef.current === iso) {
      lastEmittedRef.current = null;
      return;
    }
    if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      const e = gregorianToEthiopian(iso);
      setEy(String(e.year));
      setEm(String(e.month));
      setEd(String(e.day));
    } else if (!iso) {
      setEy('');
      setEm('');
      setEd('');
    }
  }, [iso]);

  if (calendar === 'gregorian') {
    return (
      <label className={className}>
        {label}
        <input
          type="date"
          name={name}
          required={required}
          max={maxDate}
          value={iso}
          onChange={(e) => setIso(e.target.value)}
        />
      </label>
    );
  }

  const updateFromEth = (ny: string, nm: string, nd: string) => {
    const cleanY = ny.replace(/\D/g, '').slice(0, 4);
    const cleanD = nd.replace(/\D/g, '').slice(0, 2);
    setEy(cleanY);
    setEm(nm);
    setEd(cleanD);

    if (!cleanY && !nm && !cleanD) {
      if (allowEmpty) setIso('');
      return;
    }
    if (cleanY.length !== 4 || !nm || !cleanD) {
      if (allowEmpty) setIso('');
      return;
    }

    const y = Number(cleanY);
    const m = Number(nm);
    const dayNum = Number(cleanD);
    if (y < 1990 || y > 2100 || dayNum < 1) return;

    const maxDay = ethDaysInMonth(y, m);
    const clamped = Math.min(Math.max(dayNum, 1), maxDay || 30);
    const g = ethiopianToGregorian(y, m, clamped);
    if (g) {
      if (clamped !== dayNum) setEd(String(clamped));
      setIso(g);
    }
  };

  const parsedY = ey.length === 4 ? Number(ey) : 2019;
  const maxDay = ethDaysInMonth(parsedY, Number(em)) || 30;
  const isFuture = Boolean(maxDate && iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) && iso > maxDate);

  return (
    <div className={`min-w-0 space-y-1 ${className}`}>
      <span className="block text-xs font-bold text-[#596579]">{label}</span>
      <input type="hidden" name={name} value={iso} required={required} />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.7fr)_minmax(72px,0.75fr)_minmax(92px,1fr)]">
        <select
          required={required}
          aria-label={`${label} — ${d.common.ethMonth}`}
          value={em}
          onChange={(e) => updateFromEth(ey, e.target.value, ed)}
        >
          <option value="">{d.common.ethMonth}</option>
          {Array.from({ length: 13 }, (_, i) => i + 1).map((m) => (
            <option key={m} value={m}>{ethMonthName(m, locale)}</option>
          ))}
        </select>
        <input
          type="text"
          inputMode="numeric"
          maxLength={2}
          required={required}
          placeholder={d.common.ethDay}
          aria-label={`${label} — ${d.common.ethDay}`}
          value={ed}
          onChange={(e) => updateFromEth(ey, em, e.target.value)}
        />
        <input
          type="text"
          inputMode="numeric"
          maxLength={4}
          required={required}
          placeholder={d.common.ethYear}
          aria-label={`${label} — ${d.common.ethYear}`}
          value={ey}
          onChange={(e) => updateFromEth(e.target.value, em, ed)}
        />
      </div>
      {iso && <p className="hint">{iso}</p>}
      {isFuture && <p role="status" className="text-xs font-semibold text-spend">{d.common.futureDateError}</p>}
    </div>
  );
}
