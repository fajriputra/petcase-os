/**
 * Mengekstrak array secara aman dari berbagai bentuk respons API (`T[]`, `{ items: T[] }`, `{ rows: T[] }`).
 * Mencegah galat runtime `.map is not a function` ketika endpoint memakai pembungkus koleksi.
 */
export function extractList<T>(data: unknown): T[] {
  if (Array.isArray(data)) {
    return data as T[];
  }
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj['items'])) {
      return obj['items'] as T[];
    }
    if (Array.isArray(obj['rows'])) {
      return obj['rows'] as T[];
    }
  }
  return [];
}
