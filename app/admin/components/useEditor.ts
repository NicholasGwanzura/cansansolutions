'use client';

import { useCallback, useState, type SetStateAction } from 'react';

/**
 * State for an editor panel that knows when it has unsaved changes.
 * `open(value)` snapshots the value; `dirty` compares against that snapshot.
 */
export function useEditor<T>() {
  const [state, setState] = useState<{ value: T | null; baseline: string }>({
    value: null,
    baseline: '',
  });

  const open = useCallback((value: T) => {
    setState({ value, baseline: JSON.stringify(value) });
  }, []);

  const close = useCallback(() => setState({ value: null, baseline: '' }), []);

  const update = useCallback((next: SetStateAction<T | null>) => {
    setState((prev) => ({
      ...prev,
      value: typeof next === 'function' ? (next as (v: T | null) => T | null)(prev.value) : next,
    }));
  }, []);

  const dirty = state.value !== null && JSON.stringify(state.value) !== state.baseline;

  return { value: state.value, open, close, update, dirty };
}
