type IdleCallback = () => void;

export function scheduleIdleTask(task: IdleCallback, timeoutMs = 1500): number {
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    return window.requestIdleCallback(() => task(), { timeout: timeoutMs });
  }
  return globalThis.setTimeout(task, 50) as unknown as number;
}

export function cancelIdleTask(handle: number): void {
  if (typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
    window.cancelIdleCallback(handle);
  } else {
    globalThis.clearTimeout(handle);
  }
}
