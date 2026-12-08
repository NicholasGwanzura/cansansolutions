'use client';

import { useCallback, useEffect, useState } from 'react';
import ConfirmModal from './ConfirmModal';

/**
 * Unsaved-changes guard for editors that render their own chrome. Call
 * `requestClose()` from the backdrop, close button, Cancel and Escape; render
 * `discardModal` once. When `dirty` is false it just closes.
 */
export function useDiscardGuard(open: boolean, dirty: boolean, onClose: () => void) {
  const [confirming, setConfirming] = useState(false);

  const requestClose = useCallback(() => {
    if (dirty) setConfirming(true);
    else onClose();
  }, [dirty, onClose]);

  useEffect(() => {
    if (!open || confirming) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, confirming, requestClose]);

  const discardModal = (
    <ConfirmModal
      open={open && confirming}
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
  );

  return { requestClose, discardModal };
}
