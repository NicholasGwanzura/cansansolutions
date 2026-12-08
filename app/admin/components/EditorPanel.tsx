'use client';

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/icons';
import ConfirmModal from './ConfirmModal';
import { Button } from './ui';

interface EditorPanelProps {
  title: string;
  /** True when there are unsaved changes; closing then asks for confirmation. */
  dirty: boolean;
  onClose: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  children: React.ReactNode;
  saving?: boolean;
  saveLabel?: string;
  /** Large summary shown in the sticky footer, e.g. the grand total. */
  summary?: { label: string; value: string };
  /** Extra buttons rendered before Cancel/Save in the footer (e.g. Download PDF). */
  extraActions?: React.ReactNode;
  /** Disable Escape handling while a nested picker is open. */
  escapeDisabled?: boolean;
  maxWidth?: string;
}

/**
 * Right-hand slide-over editor. Full-height on phones (100dvh) with a sticky
 * footer. Backdrop click and Escape close it, asking "Discard changes?" first
 * when the form is dirty.
 */
export default function EditorPanel({
  title,
  dirty,
  onClose,
  onSubmit,
  children,
  saving = false,
  saveLabel = 'Save',
  summary,
  extraActions,
  escapeDisabled = false,
  maxWidth = 'max-w-2xl',
}: EditorPanelProps) {
  const [confirming, setConfirming] = useState(false);

  const requestClose = useCallback(() => {
    if (dirty) setConfirming(true);
    else onClose();
  }, [dirty, onClose]);

  useEffect(() => {
    if (escapeDisabled || confirming) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [escapeDisabled, confirming, requestClose]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="flex-1 bg-black/40 backdrop-blur-sm" onClick={requestClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex h-[100dvh] w-full ${maxWidth} flex-col bg-white shadow-2xl`}
      >
        <div className="flex items-center justify-between border-b border-zinc-100 py-1 pr-2 pl-5">
          <h2 className="text-base font-semibold text-zinc-900">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={requestClose}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 transition-colors duration-150 hover:bg-zinc-100 hover:text-zinc-800"
          >
            <Icon name="xMark" className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto bg-zinc-50/50 p-4 sm:p-6">
            {children}
          </div>
          <div className="sticky bottom-0 border-t border-zinc-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            {summary ? (
              <div className="mb-3 flex items-baseline justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  {summary.label}
                </span>
                <span className="text-xl font-semibold tracking-tight text-zinc-950 tabular-nums">
                  {summary.value}
                </span>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {extraActions}
              <Button variant="secondary" onClick={requestClose} className="flex-1">
                Cancel
              </Button>
              <Button type="submit" variant="accent" disabled={saving} className="flex-[2]">
                {saving ? 'Saving…' : saveLabel}
              </Button>
            </div>
          </div>
        </form>
      </div>

      <ConfirmModal
        open={confirming}
        title="Discard changes?"
        message="You have unsaved changes. If you close now they will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onConfirm={() => {
          setConfirming(false);
          onClose();
        }}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
