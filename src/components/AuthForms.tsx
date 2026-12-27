'use client';
import { startTransition, useActionState, useState } from 'react';
import { login, register } from '@/app/actions/auth';
import type { State } from '@/app/actions/state';
import { getDict, type Locale } from '@/lib/i18n';
import { OtpVerifyForm } from './OtpVerifyForm';

export function LoginForm({ locale }: { locale: Locale }) {
  const d = getDict(locale);
  const [state, dispatch, pending] = useActionState<State, FormData>(login, {});
  const [otpEmail, setOtpEmail] = useState<string | null>(null);

  const activeOtpEmail = otpEmail ?? state.otpEmail ?? null;
  if (activeOtpEmail && otpEmail) {
    return (
      <OtpVerifyForm
        email={activeOtpEmail}
        locale={locale}
        onBack={() => setOtpEmail(null)}
      />
    );
  }

  return (
    <form
      action={dispatch}
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => dispatch(fd));
      }}
    >
      <label>
        {d.auth.emailOrUsername}
        <input name="identifier" required autoComplete="username" placeholder="name@example.com or abebe" />
      </label>
      <label>
        {d.auth.password}
        <input name="password" type="password" required autoComplete="current-password" />
      </label>
      <button type="submit" disabled={pending} className="btn">
        {pending ? d.common.working : d.auth.loginTitle}
      </button>
      {state.error && (
        <div role="status" className="space-y-2 text-[13px] font-semibold text-spend">
          <p>{state.error}</p>
          {state.otpEmail && (
            <button
              type="button"
              onClick={() => setOtpEmail(state.otpEmail!)}
              className="btn-soft w-full text-xs!"
            >
              {d.auth.otpVerifyInstead}
            </button>
          )}
        </div>
      )}
    </form>
  );
}

export function RegisterForm({ locale }: { locale: Locale }) {
  const d = getDict(locale);
  const [state, dispatch, pending] = useActionState<State, FormData>(register, {});
  const [dismissedOtp, setDismissedOtp] = useState(false);

  if (state.otpEmail && !dismissedOtp) {
    return (
      <OtpVerifyForm
        email={state.otpEmail}
        locale={locale}
        initialMessage={state.ok}
        onBack={() => setDismissedOtp(true)}
      />
    );
  }

  return (
    <form
      action={dispatch}
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setDismissedOtp(false);
        const fd = new FormData(e.currentTarget);
        startTransition(() => dispatch(fd));
      }}
    >
      <label>
        {d.auth.fullName}
        <input name="full_name" required maxLength={100} autoComplete="name" />
      </label>
      <label>
        {d.auth.username}
        <input
          name="username"
          required
          minLength={3}
          maxLength={30}
          pattern="[a-zA-Z0-9_.\-]{3,30}"
          autoComplete="username"
          placeholder="abebe_b"
        />
        <span className="hint font-normal">{d.auth.usernameHint}</span>
      </label>
      <label>
        {d.auth.email}
        <input name="email" type="email" required autoComplete="email" />
      </label>
      <label>
        {d.auth.passwordHint}
        <input name="password" type="password" required minLength={8} autoComplete="new-password" />
      </label>
      <button type="submit" disabled={pending} className="btn">
        {pending ? d.common.working : d.auth.createAccountBtn}
      </button>
      <p role="status" className={`text-[13px] font-semibold empty:hidden ${state.error ? 'text-spend' : 'text-birr'}`}>
        {state.error ?? state.ok}
      </p>
    </form>
  );
}
