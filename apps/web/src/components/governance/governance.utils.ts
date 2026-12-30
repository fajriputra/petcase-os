import { refreshSession } from '@/lib/api-client';
import { getWebEnv } from '@/lib/env';

export async function downloadGovernanceCsv(params: {
  path: string;
  organizationId: string;
  branchId?: string;
  fallbackFilename: string;
}): Promise<void> {
  const base = getWebEnv().NEXT_PUBLIC_API_BASE_URL;
  const normalizedPath = params.path.startsWith('/') ? params.path : `/${params.path}`;
  const headers: Record<string, string> = {
    'X-Organization-Id': params.organizationId,
  };
  if (params.branchId) {
    headers['X-Branch-Id'] = params.branchId;
  }

  const requestUrl = `${base}${normalizedPath}`;
  let res = await fetch(requestUrl, {
    credentials: 'include',
    headers,
  });

  if (res.status === 401 && (await refreshSession())) {
    res = await fetch(requestUrl, {
      credentials: 'include',
      headers,
    });
  }

  if (!res.ok) {
    let message = 'Gagal mengunduh file CSV kepatuhan.';
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) {
        message = errJson.error.message;
      }
    } catch {
      // Gunakan pesan fallback jika respons bukan JSON
    }
    throw new Error(message);
  }

  const disposition = res.headers.get('Content-Disposition') ?? '';
  const filenameMatch = /filename="([^"]+)"/.exec(disposition);
  const filename = filenameMatch?.[1] ?? params.fallbackFilename;

  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

/** Mengubah ISO timestamp ke nilai `datetime-local` (YYYY-MM-DDTHH:mm) pada zona lokal browser. */
export function toDateTimeLocalValue(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
