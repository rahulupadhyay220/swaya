import { get, set, del } from 'idb-keyval';

export async function cacheMetadata<T>(key: string, value: T): Promise<void> {
  try {
    await set(`swaya:${key}`, { value, savedAt: Date.now() });
  } catch {
    // IndexedDB unavailable in private contexts; ignore gracefully.
  }
}

export async function readCachedMetadata<T>(key: string, maxAgeMs = 1000 * 60 * 30): Promise<T | null> {
  try {
    const entry = await get<{ value: T; savedAt: number }>(`swaya:${key}`);
    if (!entry) return null;
    if (Date.now() - entry.savedAt > maxAgeMs) {
      await del(`swaya:${key}`);
      return null;
    }
    return entry.value;
  } catch {
    return null;
  }
}
