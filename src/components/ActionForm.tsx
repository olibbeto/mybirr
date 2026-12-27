'use client';
import { startTransition, useActionState, useEffect, useRef, type ReactNode } from 'react';
import type { State } from '@/app/actions/state';

type Props = {
  action: (prev: State, fd: FormData) => Promise<State>;
  children?: ReactNode; submit: string; workingLabel?: string; className?: string; buttonClass?: string;
  confirm?: string; reset?: boolean; onSuccess?: () => void;
};

export function ActionForm({ action, children, submit, workingLabel = 'Working…', className = 'fields', buttonClass = 'btn', confirm, reset, onSuccess }: Props) {
  const [state, dispatch, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      if (reset) ref.current?.reset();
      onSuccess?.();
    }
  }, [state, reset, onSuccess]);

  return (
    <form ref={ref} action={dispatch} className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const data = new FormData(e.currentTarget);
        startTransition(() => dispatch(data));
      }}>
      {children}
      <button type="submit" disabled={pending} className={`${buttonClass} col-span-full`}>{pending ? workingLabel : submit}</button>
      <p role="status" className={`col-span-full text-[13px] font-semibold empty:hidden ${state.error ? 'text-spend' : 'text-birr'}`}>{state.error ?? state.ok}</p>
    </form>
  );
}
