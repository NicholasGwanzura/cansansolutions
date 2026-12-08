'use client';

import { useEffect, useId } from 'react';
import { Icon } from '@/components/icons';

/**
 * Shared admin UI primitives. Keep these small and dependency-free so every
 * admin page looks and behaves the same.
 */

const ERROR_PATTERN =
  /\b(fail|failed|failure|error|invalid|unable|cannot|can't|could not|couldn't|required|denied|unauthori[sz]ed|forbidden|not found|not configured|not set|too many|too large|missing|exceeds?|timed? ?out|unavailable|unsupported|not allowed|must be|must have)\b/i;

export type NoticeTone = 'success' | 'error';

export function inferNoticeTone(message: string): NoticeTone {
  return ERROR_PATTERN.test(message) ? 'error' : 'success';
}

/**
 * Floating toast for page messages. Sits above drawers and modals so save
 * errors are visible while an editor is open. Success messages auto-dismiss.
 */
export function Notice({
  message,
  onDismiss,
  tone,
}: {
  message: string;
  onDismiss: () => void;
  tone?: NoticeTone;
}) {
  const resolvedTone = tone ?? (message ? inferNoticeTone(message) : 'success');

  useEffect(() => {
    if (!message || resolvedTone === 'error') return;
    const timer = window.setTimeout(onDismiss, 4500);
    return () => window.clearTimeout(timer);
  }, [message, resolvedTone, onDismiss]);

  if (!message) return null;

  const isError = resolvedTone === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className="pointer-events-none fixed inset-x-0 bottom-24 z-[80] flex justify-center px-4 sm:inset-x-auto sm:right-6 sm:bottom-6"
    >
      <div
        className={`pointer-events-auto flex max-w-md items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg shadow-zinc-900/10 ${
          isError
            ? 'border-red-200 bg-white text-red-800'
            : 'border-zinc-200 bg-zinc-900 text-white'
        }`}
      >
        <span
          aria-hidden
          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
            isError ? 'bg-red-600 text-white' : 'bg-emerald-500 text-white'
          }`}
        >
          {isError ? '!' : '✓'}
        </span>
        <p className="min-w-0 flex-1 leading-5">{message}</p>
        <button
          type="button"
          onClick={onDismiss}
          className={`-my-2 -mr-3 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded ${isError ? 'text-red-400 hover:text-red-700' : 'text-zinc-400 hover:text-white'}`}
          aria-label="Dismiss"
        >
          <Icon name="xMark" className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/** Standard page title row: title + optional description on the left, actions on the right. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl">{title}</h1>
        {description ? <p className="mt-1 text-sm text-zinc-500">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/* ───────────────────────── Design system ───────────────────────── */

export const inputClass =
  'block w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20 disabled:bg-zinc-50 disabled:text-zinc-500 sm:py-2';

export const labelClass = 'mb-1 block text-xs font-medium text-zinc-600';

export const sectionLabelClass = 'text-xs font-semibold uppercase tracking-wide text-zinc-500';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-zinc-900 text-white hover:bg-zinc-700 border border-zinc-900',
  accent: 'bg-red-600 text-white hover:bg-red-700 border border-red-600',
  secondary: 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50',
  ghost: 'border border-transparent text-zinc-600 hover:bg-zinc-100',
  danger: 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100',
};

export function buttonClass(variant: ButtonVariant = 'secondary', size: 'sm' | 'md' = 'md') {
  const sizing = size === 'sm' ? 'min-h-11 px-3 text-xs lg:min-h-8' : 'min-h-11 px-4 text-sm lg:min-h-9';
  return `inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${sizing} ${BUTTON_VARIANTS[variant]}`;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
}) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...props} />;
}

export function Card({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-2xl border border-zinc-200/70 bg-white shadow-sm ${className}`}>
      {children}
    </div>
  );
}

export function StatCard({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <Card className="p-4 sm:p-5">
      <p className="text-xs font-medium text-zinc-500">{label}</p>
      <div className="mt-1 text-xl font-semibold tracking-tight text-zinc-950 tabular-nums sm:text-2xl">
        {children}
      </div>
      {hint ? <p className="mt-0.5 text-xs text-zinc-500">{hint}</p> : null}
    </Card>
  );
}

const BADGE_TONES: Record<string, string> = {
  draft: 'bg-zinc-100 text-zinc-700',
  sent: 'bg-blue-50 text-blue-700',
  paid: 'bg-emerald-50 text-emerald-700',
  accepted: 'bg-emerald-50 text-emerald-700',
  delivered: 'bg-emerald-50 text-emerald-700',
  dispatched: 'bg-blue-50 text-blue-700',
  overdue: 'bg-red-50 text-red-700',
  rejected: 'bg-red-50 text-red-700',
  cancelled: 'bg-zinc-100 text-zinc-500 line-through',
  expired: 'bg-zinc-100 text-zinc-500',
};

export function Badge({ status, label }: { status: string; label?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${BADGE_TONES[status] ?? 'bg-zinc-100 text-zinc-700'}`}
    >
      {label ?? status}
    </span>
  );
}

/** Label + control with a matching htmlFor/id. */
export function Field({
  label,
  children,
  className = '',
}: {
  label: string;
  children: (id: string) => React.ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children(id)}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="px-6 py-12 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">
        <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
        </svg>
      </div>
      <p className="text-sm font-medium text-zinc-900">{title}</p>
      {description ? <p className="mt-1 text-sm text-zinc-500">{description}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </Card>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-zinc-200/70 ${className}`} />;
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Card key={i} className="p-4">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="mt-3 h-3 w-2/3" />
          <Skeleton className="mt-4 h-11 w-full" />
        </Card>
      ))}
    </div>
  );
}

/** Horizontally scrolling status filter chips. */
export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  counts,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  counts?: Partial<Record<T, number>>;
}) {
  return (
    <div
      role="tablist"
      aria-label="Filter by status"
      className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {options.map((option) => {
        const active = option.value === value;
        const count = counts?.[option.value];
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium capitalize transition-colors duration-150 lg:min-h-9 ${
              active
                ? 'border-zinc-900 bg-zinc-900 text-white'
                : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
            }`}
          >
            {option.label}
            {count !== undefined ? (
              <span className={`text-xs tabular-nums ${active ? 'text-zinc-300' : 'text-zinc-400'}`}>
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Floating "+ New" button, phones only. Sits above the safe area. */
export function Fab({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 inline-flex h-14 items-center gap-2 rounded-full bg-red-600 px-5 text-sm font-semibold text-white shadow-lg shadow-red-600/30 transition-colors duration-150 hover:bg-red-700 sm:hidden"
    >
      <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
      </svg>
      {label}
    </button>
  );
}

/** One line per currency (USD first). */
export function MoneyLines({
  entries,
  format,
}: {
  entries: Array<{ currency: string; amount: number }>;
  format: (amount: number, currency: string) => string;
}) {
  if (entries.length === 0) return <span className="text-zinc-400">{format(0, 'USD')}</span>;
  return (
    <div className="space-y-0.5">
      {entries.map((entry) => (
        <div key={entry.currency} className="leading-tight">
          {format(entry.amount, entry.currency)}
        </div>
      ))}
    </div>
  );
}
