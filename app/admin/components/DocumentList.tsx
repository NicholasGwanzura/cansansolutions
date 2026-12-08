'use client';

import { useEffect, useRef, useState } from 'react';
import { Badge, Card } from './ui';

export type RowAction = {
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
};

/** "⋯" overflow menu with 44px touch targets. */
export function OverflowMenu({ actions, label = 'More actions' }: { actions: RowAction[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition-colors duration-150 hover:bg-zinc-50 lg:h-9 lg:w-9"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <circle cx="5" cy="12" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="19" cy="12" r="1.6" />
        </svg>
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 bottom-full z-20 mb-1 w-48 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 shadow-lg lg:bottom-auto lg:top-full lg:mt-1 lg:mb-0"
        >
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              disabled={action.disabled}
              onClick={() => {
                setOpen(false);
                action.onClick();
              }}
              className={`flex min-h-11 w-full items-center px-4 text-left text-sm transition-colors duration-150 disabled:opacity-50 ${
                action.danger ? 'text-red-600 hover:bg-red-50' : 'text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              {action.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export type CardAction = { label: string; onClick: () => void; disabled?: boolean };

/**
 * Mobile card for one record. Number + client + date, a prominent amount and
 * status badge, one primary action, and an overflow menu for the rest.
 */
export function RecordCard({
  title,
  subtitle,
  date,
  amount,
  status,
  statusLabel,
  primary,
  secondary,
  menu,
}: {
  title: string;
  subtitle?: string;
  date?: string;
  amount?: string;
  status?: string;
  statusLabel?: string;
  primary?: CardAction;
  secondary?: CardAction;
  menu: RowAction[];
}) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-zinc-950">{title}</p>
          {subtitle ? <p className="mt-0.5 truncate text-sm text-zinc-600">{subtitle}</p> : null}
          {date ? <p className="mt-0.5 text-xs text-zinc-500">{date}</p> : null}
        </div>
        <div className="shrink-0 text-right">
          {amount ? (
            <p className="text-lg font-semibold tracking-tight text-zinc-950 tabular-nums">{amount}</p>
          ) : null}
          {status ? (
            <div className="mt-1">
              <Badge status={status} label={statusLabel} />
            </div>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        {secondary ? (
          <button
            type="button"
            onClick={secondary.onClick}
            disabled={secondary.disabled}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-700 transition-colors duration-150 hover:bg-zinc-50 disabled:opacity-50"
          >
            {secondary.label}
          </button>
        ) : null}
        {primary ? (
          <button
            type="button"
            onClick={primary.onClick}
            disabled={primary.disabled}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-zinc-900 px-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-zinc-700 disabled:opacity-50"
          >
            {primary.label}
          </button>
        ) : null}
        <OverflowMenu actions={menu} />
      </div>
    </Card>
  );
}

/** Desktop row actions: Preview, PDF and the rest as compact buttons. */
export function RowButtons({ actions }: { actions: Array<RowAction & { primary?: boolean }> }) {
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {actions.map((action) => (
        <button
          key={action.label}
          type="button"
          disabled={action.disabled}
          onClick={action.onClick}
          className={`inline-flex min-h-8 items-center rounded-lg border px-2.5 text-xs font-medium transition-colors duration-150 disabled:opacity-50 ${
            action.primary
              ? 'border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-700'
              : action.danger
                ? 'border-red-200 bg-red-50 text-red-600 hover:bg-red-100'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
          }`}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}
