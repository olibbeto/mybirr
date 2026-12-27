'use client';
import { useEffect, useState } from 'react';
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
}: Props) {
  const d = getDict(locale);
  const controlled = value !== undefined;
  const [internal, setInternal] = useState(defaultValue);
  const iso = controlled ? value : internal;

  const initialParsed = iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? gregorianToEthiopian(iso) : null;
  const [ey, setEy] = useState(initialParsed ? String(initialParsed.year) : '');
  const [em, setEm] = useState(initialParsed ? String(initialParsed.month) : '1');
  const [ed, setEd] = useState(initialParsed ? String(initialParsed.day) : '');

  const setIso = (next: string) => {
    if (!controlled) setInternal(next);
    onChange?.(next);
  };

  useEffect(() => {
    if (!controlled) setInternal(defaultValue);
  }, [defaultValue, controlled]);

  useEffect(() => {
    if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      const e = gregorianToEthiopian(iso);
      setEy(String(e.year));
      setEm(String(e.month));
      setEd(String(e.day));
    } else if (!iso) {
      setEy('');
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
          value={iso}
          onChange={(e) => setIso(e.target.value)}
        />
      </label>
    );
  }

  const updateFromEth = (ny: string, nm: string, nd: string) => {
    setEy(ny);
    setEm(nm);
    setEd(nd);
    if (!ny || !nm || !nd) {
      if (allowEmpty) setIso('');
      return;
    }
    const y = Number(ny), m = Number(nm), dayNum = Number(nd);
    const maxDay = ethDaysInMonth(y, m);
    const clamped = Math.min(Math.max(dayNum, 1), maxDay || 30);
    const g = ethiopianToGregorian(y, m, clamped);
    if (g) {
      if (clamped !== dayNum) setEd(String(clamped));
      setIso(g);
    }
  };

  const maxDay = ey ? ethDaysInMonth(Number(ey), Number(em)) : 30;

  return (
    <div className={`min-w-0 space-y-1 ${className}`}>
      <span className="block text-xs font-bold text-[#596579]">{label}</span>
      <input type="hidden" name={name} value={iso} required={required} />
      <div className="grid grid-cols-[1fr_1.5fr_0.9fr] gap-1.5">
        <input
          type="number"
          inputMode="numeric"
          min={1990}
          max={2100}
          required={required}
          placeholder={d.common.ethYear}
          aria-label={`${label} — ${d.common.ethYear}`}
          value={ey}
          onChange={(e) => updateFromEth(e.target.value, em, ed)}
        />
        <select
          aria-label={`${label} — ${d.common.ethMonth}`}
          value={em}
          onChange={(e) => updateFromEth(ey, e.target.value, ed)}
        >
          {Array.from({ length: 13 }, (_, i) => i + 1).map((m) => (
            <option key={m} value={m}>{ethMonthName(m, locale)}</option>
          ))}
        </select>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={maxDay || 30}
          required={required}
          placeholder={d.common.ethDay}
          aria-label={`${label} — ${d.common.ethDay}`}
          value={ed}
          onChange={(e) => updateFromEth(ey, em, e.target.value)}
        />
      </div>
      {iso && <p className="hint">{iso}</p>}
    </div>
  );
}
