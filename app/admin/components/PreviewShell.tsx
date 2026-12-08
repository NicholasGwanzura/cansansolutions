'use client';

import { useEffect } from 'react';
import { Icon } from '@/components/icons';
import { Badge, Button } from './ui';

/**
 * Full-screen (phones) / centred (desktop) document preview with a sticky
 * action bar. The printable "paper" goes in `children`.
 */
export default function PreviewShell({
  title,
  onClose,
  onDownload,
  downloading,
  onEmail,
  emailing,
  onPrint = () => window.print(),
  status,
  extra,
  children,
}: {
  title: string;
  onClose: () => void;
  onDownload: () => void;
  downloading?: boolean;
  /** Omit when the document has no recipient email. */
  onEmail?: () => void;
  emailing?: boolean;
  onPrint?: () => void;
  status?: string;
  /** Extra action buttons (e.g. Convert to invoice). */
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const closeButton = (
    <button
      type="button"
      aria-label="Close preview"
      onClick={onClose}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors duration-150 hover:bg-zinc-100 lg:h-9 lg:w-9"
    >
      <Icon name="xMark" className="h-5 w-5" />
    </button>
  );
  const downloadButton = (
    <Button variant="primary" size="sm" onClick={onDownload} disabled={downloading}>
      {downloading ? 'Generating…' : 'Download PDF'}
    </Button>
  );
  const emailButton = (
    <Button variant="accent" size="sm" onClick={onEmail} disabled={emailing}>
      {emailing ? 'Sending…' : 'Email'}
    </Button>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-zinc-900/60 backdrop-blur-sm sm:items-center sm:p-6 print:bg-transparent print:p-0"
    >
      <div className="flex h-[100dvh] w-full max-w-3xl flex-col overflow-hidden bg-zinc-100 shadow-2xl sm:h-auto sm:max-h-[92vh] sm:rounded-2xl print:h-auto print:max-h-none print:max-w-none print:rounded-none print:shadow-none">
        {/* Phone top bar: close, title, status */}
        <div className="flex items-center gap-2 border-b border-zinc-200 bg-white px-2 py-1.5 sm:hidden print:hidden">
          {closeButton}
          <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-900">{title}</h3>
          {status ? <Badge status={status} /> : null}
        </div>
        {/* Desktop header with action group */}
        <div className="hidden items-center gap-2 border-b border-zinc-200 bg-white px-4 py-2 sm:flex print:hidden">
          <h3 className="mr-auto min-w-0 truncate pl-1 text-sm font-semibold text-zinc-900">{title}</h3>
          {status ? <Badge status={status} /> : null}
          {downloadButton}
          {onEmail ? emailButton : null}
          {extra}
          <Button variant="secondary" size="sm" onClick={onPrint}>
            Print
          </Button>
          {closeButton}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto sm:p-6 print:overflow-visible print:p-0">
          <div className="mx-auto min-w-0 overflow-x-hidden bg-white shadow-sm sm:rounded-lg print:shadow-none">{children}</div>
        </div>
        {/* Phone sticky action bar */}
        <div className="flex items-center gap-2 border-t border-zinc-200 bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:hidden print:hidden">
          <div className="min-w-0 flex-1 [&>button]:w-full">{downloadButton}</div>
          {onEmail ? emailButton : null}
          {extra}
        </div>
      </div>
    </div>
  );
}
