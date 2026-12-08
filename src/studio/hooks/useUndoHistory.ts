import { useCallback, useRef, useState } from 'react';

export interface UndoSetOptions {
  coalesceKey?: string;
  coalesceMs?: number;
}

interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

export function useUndoHistory<T>(initialValue: T, maxSteps = 50) {
  const [history, setHistory] = useState<HistoryState<T>>(() => ({
    past: [],
    present: initialValue,
    future: [],
  }));
  const [savedSnapshot, setSavedSnapshot] = useState<T>(initialValue);
  const lastCoalesceRef = useRef<{ key: string; at: number } | null>(null);

  const set = useCallback(
    (updater: T | ((prev: T) => T), options?: UndoSetOptions) => {
      const now = Date.now();
      const coalesceKey = options?.coalesceKey;
      const coalesceMs = options?.coalesceMs ?? 500;
      const canCoalesce =
        Boolean(coalesceKey) &&
        lastCoalesceRef.current !== null &&
        lastCoalesceRef.current.key === coalesceKey &&
        now - lastCoalesceRef.current.at <= coalesceMs;

      if (coalesceKey) {
        lastCoalesceRef.current = { key: coalesceKey, at: now };
      } else {
        lastCoalesceRef.current = null;
      }

      setHistory(prev => {
        const nextPresent =
          typeof updater === 'function' ? (updater as (p: T) => T)(prev.present) : updater;
        if (Object.is(nextPresent, prev.present)) {
          return prev;
        }
        if (canCoalesce && prev.past.length > 0) {
          return {
            past: prev.past,
            present: nextPresent,
            future: [],
          };
        }
        const nextPast = [...prev.past, prev.present];
        if (nextPast.length > maxSteps) {
          nextPast.splice(0, nextPast.length - maxSteps);
        }
        return {
          past: nextPast,
          present: nextPresent,
          future: [],
        };
      });
    },
    [maxSteps],
  );

  const reset = useCallback((nextSavedValue: T) => {
    lastCoalesceRef.current = null;
    setHistory({
      past: [],
      present: nextSavedValue,
      future: [],
    });
    setSavedSnapshot(nextSavedValue);
  }, []);

  const markSaved = useCallback((savedValue?: T) => {
    lastCoalesceRef.current = null;
    setHistory(prev => {
      const target = savedValue !== undefined ? savedValue : prev.present;
      setSavedSnapshot(target);
      if (savedValue !== undefined && !Object.is(savedValue, prev.present)) {
        return { ...prev, present: savedValue };
      }
      return prev;
    });
  }, []);

  const undo = useCallback(() => {
    lastCoalesceRef.current = null;
    setHistory(prev => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future].slice(0, maxSteps),
      };
    });
  }, [maxSteps]);

  const redo = useCallback(() => {
    lastCoalesceRef.current = null;
    setHistory(prev => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      const nextPast = [...prev.past, prev.present];
      if (nextPast.length > maxSteps) {
        nextPast.splice(0, nextPast.length - maxSteps);
      }
      return {
        past: nextPast,
        present: next,
        future: prev.future.slice(1),
      };
    });
  }, [maxSteps]);

  const isDirty = !Object.is(history.present, savedSnapshot);

  return {
    value: history.present,
    set,
    reset,
    markSaved,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    pastCount: history.past.length,
    futureCount: history.future.length,
    isDirty,
  };
}
