import { useCallback, useEffect, useRef, useState } from 'react';

import AccessibilityReader, { type ModelPackId, type ModelStatus } from '../../modules/accessibility-reader';
import { pushModelAuth } from './modelAuth';

export const GB = 1e9;

export const formatGb = (bytes: number) => (bytes / GB).toFixed(1);

/**
 * Status of one model pack from the native module. Listens to onModelProgress and reads the status once
 * on mount. All calls are guarded: a native error becomes an error status, never a crash.
 */
export function useModel(pack: ModelPackId) {
  const [status, setStatus] = useState<ModelStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const s = await AccessibilityReader.getPackStatus(pack);
      if (alive.current) setStatus(s);
    } catch (e) {
      if (alive.current) setError(String(e));
    }
  }, [pack]);

  useEffect(() => {
    alive.current = true;
    void refresh();
    let sub: { remove(): void } | null = null;
    try {
      sub = AccessibilityReader.addListener('onModelProgress', (s) => {
        if (alive.current && s.pack === pack) setStatus(s);
      });
    } catch {
      sub = null;
    }
    return () => {
      alive.current = false;
      sub?.remove();
    };
  }, [pack, refresh]);

  const run = useCallback(
    async (task: () => Promise<unknown>) => {
      setError(null);
      try {
        await task();
      } catch (e) {
        setError(String(e));
      }
      await refresh();
    },
    [refresh]
  );

  const download = useCallback(
    // A fresh access token first: the downloader asks model-url for the link as this user.
    (wifiOnly: boolean) =>
      run(async () => {
        await pushModelAuth();
        await AccessibilityReader.downloadPack(pack, wifiOnly);
      }),
    [pack, run]
  );
  const pause = useCallback(() => run(() => AccessibilityReader.pausePack(pack)), [pack, run]);
  const remove = useCallback(() => run(() => AccessibilityReader.deletePack(pack)), [pack, run]);

  return { status, error, refresh, download, pause, remove };
}
