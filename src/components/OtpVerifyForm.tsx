'use client';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { resendSignupOtp, verifySignupOtp } from '@/app/actions/auth';
import type { State } from '@/app/actions/state';
import { fmt, getDict, type Locale } from '@/lib/i18n';

const LENGTH = 6;

export function OtpVerifyForm({
  email,
  locale,
  initialMessage,
  onBack,
}: {
  email: string;
  locale: Locale;
  initialMessage?: string;
  onBack?: () => void;
}) {
  const d = getDict(locale);
  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(''));
  const [shakeKey, setShakeKey] = useState(0);
  const [cooldown, setCooldown] = useState(45);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const formRef = useRef<HTMLFormElement>(null);

  const [verifyState, verifyDispatch, verifying] = useActionState<State, FormData>(verifySignupOtp, {});
  const [resendState, resendDispatch, resending] = useActionState<State, FormData>(resendSignupOtp, {});

  useEffect(() => {
    inputsRef.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (verifyState.error) setShakeKey((k) => k + 1);
  }, [verifyState]);

  useEffect(() => {
    if (resendState.ok) setCooldown(45);
  }, [resendState]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const token = digits.join('');

  const submitToken = (nextDigits: string[]) => {
    const code = nextDigits.join('');
    if (code.length !== LENGTH || verifying) return;
    const fd = new FormData();
    fd.set('email', email);
    fd.set('token', code);
    startTransition(() => verifyDispatch(fd));
  };

  const handleChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[idx] = '';
      setDigits(next);
      return;
    }
    if (cleaned.length > 1) {
      // Handle autofill or multi-char paste into a single cell
      const next = Array(LENGTH).fill('');
      for (let i = 0; i < Math.min(LENGTH, cleaned.length); i++) {
        next[i] = cleaned[i];
      }
      setDigits(next);
      const focusIdx = Math.min(cleaned.length, LENGTH - 1);
      inputsRef.current[focusIdx]?.focus();
      if (cleaned.length >= LENGTH) submitToken(next);
      return;
    }
    const next = [...digits];
    next[idx] = cleaned;
    setDigits(next);
    if (idx < LENGTH - 1) {
      inputsRef.current[idx + 1]?.focus();
    } else if (next.every((c) => c.length === 1)) {
      submitToken(next);
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[idx]) {
        const next = [...digits];
        next[idx] = '';
        setDigits(next);
      } else if (idx > 0) {
        const next = [...digits];
        next[idx - 1] = '';
        setDigits(next);
        inputsRef.current[idx - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < LENGTH - 1) {
      inputsRef.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, LENGTH);
    if (!pasted) return;
    e.preventDefault();
    const next = Array(LENGTH).fill('');
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setDigits(next);
    const focusIdx = Math.min(pasted.length, LENGTH - 1);
    inputsRef.current[focusIdx]?.focus();
    if (pasted.length === LENGTH) submitToken(next);
  };

  const statusError = verifyState.error ?? resendState.error;
  const statusOk = resendState.ok ?? initialMessage;

  return (
    <div className="animate-otp-enter space-y-5">
      <div className="flex flex-col items-center text-center">
        <div className="animate-otp-float mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-linear-135 from-deep to-birr text-white shadow-[0_10px_24px_rgba(22,132,91,0.28)]">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="m3 7 9 6 9-6" />
          </svg>
        </div>
        <h2 className="text-lg font-extrabold tracking-tight">{d.auth.otpTitle}</h2>
        <p className="hint mt-1">{fmt(d.auth.otpSubtitle, { email })}</p>
      </div>

      <form
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          submitToken(digits);
        }}
        className="space-y-4"
      >
        <div
          key={shakeKey}
          className={`grid grid-cols-6 gap-2 ${shakeKey > 0 ? 'animate-otp-shake' : ''}`}
          role="group"
          aria-label={d.auth.otpTitle}
        >
          {digits.map((digit, idx) => {
            const filled = digit !== '';
            return (
              <input
                key={idx}
                ref={(el) => { inputsRef.current[idx] = el; }}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                maxLength={6}
                value={digit}
                onChange={(e) => handleChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                aria-label={`${idx + 1}`}
                style={{ animationDelay: `${idx * 45}ms` }}
                className={`animate-otp-pop h-13! w-full! rounded-xl! border-2! px-0! text-center! text-xl! font-extrabold! tabular-nums transition-all duration-150 ${
                  filled
                    ? 'scale-[1.03] border-birr! bg-[#f1fbf6]! text-deep! shadow-[0_4px_14px_rgba(22,132,91,0.16)]'
                    : 'border-[#dce2eb]! bg-white! text-ink!'
                } focus:scale-[1.05] focus:border-birr! focus:ring-4! focus:ring-birr/20!`}
              />
            );
          })}
        </div>

        <p className="hint text-center">{d.auth.otpPasteHint}</p>

        <button
          type="submit"
          disabled={verifying || token.length !== LENGTH}
          className="btn w-full transition-transform active:scale-[0.99]"
        >
          {verifying ? d.auth.otpVerifying : d.auth.otpVerify}
        </button>

        {statusError && (
          <p role="status" className="text-center text-[13px] font-semibold text-spend">
            {statusError}
          </p>
        )}
        {!statusError && statusOk && (
          <p role="status" className="text-center text-[13px] font-semibold text-birr">
            {statusOk}
          </p>
        )}
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
        <button
          type="button"
          disabled={cooldown > 0 || resending}
          onClick={() => {
            const fd = new FormData();
            fd.set('email', email);
            startTransition(() => resendDispatch(fd));
          }}
          className="cursor-pointer font-bold text-birr disabled:cursor-not-allowed disabled:text-muted"
        >
          {cooldown > 0 ? fmt(d.auth.otpResendWait, { s: cooldown }) : d.auth.otpResend}
        </button>
        {onBack && (
          <button type="button" onClick={onBack} className="cursor-pointer font-semibold text-muted hover:text-ink">
            {d.auth.otpChangeEmail}
          </button>
        )}
      </div>
    </div>
  );
}
