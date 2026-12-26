import { useCallback, useLayoutEffect, useReducer, useRef } from 'react';
import type { Design } from '../../lib/design/model';

interface State<T> { past: T[]; present: T; future: T[] }
type Action<T> =
  | { t: 'set'; d: T; push: boolean }
  | { t: 'undo' } | { t: 'redo' }
  | { t: 'reset'; d: T }
  | { t: 'checkpoint'; before: T };
const LIMIT = 150;
function reducer<T>(s: State<T>, a: Action<T>): State<T> {
  switch (a.t) {
    case 'set': return a.d === s.present ? s : a.push ? { past: [...s.past, s.present].slice(-LIMIT), present: a.d, future: [] } : { ...s, present: a.d };
    case 'checkpoint': return a.before === s.present ? s : { past: [...s.past, a.before].slice(-LIMIT), present: s.present, future: [] };
    case 'undo': return s.past.length ? { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present, ...s.future] } : s;
    case 'redo': return s.future.length ? { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1) } : s;
    case 'reset': return { past: [], present: a.d, future: [] };
  }
}

/**
 * Undo and redo for the design (or, in KaiPresent, the whole presentation). Drags change the
 * document live and add one undo step at the end.
 */
export function useDesignHistory<T = Design>(initial: T) {
  const [s, dispatch] = useReducer(reducer<T>, { past: [], present: initial, future: [] });
  const gesture = useRef<T | null>(null);
  const present = useRef(s.present);
  useLayoutEffect(() => { present.current = s.present; }, [s.present]);
  const commit = useCallback((next: T | ((d: T) => T)) => {
    const d = typeof next === 'function' ? (next as (d: T) => T)(present.current) : next;
    present.current = d;
    dispatch({ t: 'set', d, push: !gesture.current });
  }, []);
  const begin = useCallback(() => { gesture.current = present.current; }, []);
  const end = useCallback(() => { const before = gesture.current; gesture.current = null; if (before) dispatch({ t: 'checkpoint', before }); }, []);
  return {
    design: s.present, canUndo: s.past.length > 0, canRedo: s.future.length > 0,
    commit, begin, end,
    undo: useCallback(() => dispatch({ t: 'undo' }), []),
    redo: useCallback(() => dispatch({ t: 'redo' }), []),
    reset: useCallback((d: T) => { present.current = d; dispatch({ t: 'reset', d }); }, []),
    current: () => present.current,
    gestureStart: () => gesture.current ?? present.current,
  };
}
export type DesignHistory = ReturnType<typeof useDesignHistory<Design>>;
