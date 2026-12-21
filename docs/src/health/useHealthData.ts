import { useCallback, useEffect, useRef, useState } from 'react';
import { HealthApi, Preferences } from './api';
import { clamp } from './format';
import { LIMITS, LimitKey } from './limits';

/** Loads preferences and auto-saves changes ("Changes save automatically", FR-HN-32..37). */
export function usePreferences(api: HealthApi) {
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<Partial<Preferences>>({});
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const load = useCallback(() => {
    setError(null);
    api.getPreferences().then(setPrefs).catch(() => setError('Could not load your reminder settings.'));
  }, [api]);
  useEffect(load, [load]);

  const flush = useCallback(async () => {
    const patch = pending.current;
    pending.current = {};
    if (!Object.keys(patch).length) return;
    try { setPrefs(await api.updatePreferences(patch)); setError(null); }
    catch { setError('Your last change was not saved. Check your connection and try again.'); }
  }, [api]);

  const update = useCallback((patch: Partial<Preferences>) => {
    setPrefs(p => (p ? { ...p, ...patch } : p)); // instant UI
    pending.current = { ...pending.current, ...patch };
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 500);      // batch quick taps on +/-
  }, [flush]);

  useEffect(() => () => { clearTimeout(timer.current); flush(); }, [flush]);

  /** Move a number up or down by its step, inside the allowed range (same limits the server enforces). */
  const step = useCallback((key: LimitKey, dir: 1 | -1) => {
    setPrefs(p => {
      if (!p) return p;
      const L = LIMITS[key];
      const next = Math.round(clamp(Number(p[key]) + dir * L.step, L.min, L.max) * 10) / 10;
      pending.current = { ...pending.current, [key]: next };
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 500);
      return { ...p, [key]: next };
    });
  }, [flush]);

  return { prefs, error, update, step, reload: load };
}
