/**
 * Development-only logging. Release builds stay quiet; real problems use console.warn or
 * console.error instead, which release builds keep (adb logcat -s ReactNativeJS).
 */
export function devLog(...args: unknown[]): void {
  if (__DEV__) console.log(...args);
}

/** Rejects after `ms` so a stalled connection never blocks the caller. */
export function withTimeout<T>(p: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}
