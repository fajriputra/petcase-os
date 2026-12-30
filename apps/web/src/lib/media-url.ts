import { getWebEnv } from './env';

const SAFE_CHAT_MEDIA_PATH_RE = /^\/api\/v1\/chat\/media\/[A-Za-z0-9._-]+$/;

function getApiOrigin(): string {
  return getWebEnv().NEXT_PUBLIC_API_BASE_URL.replace(/\/api\/v1\/?$/, '');
}

export function resolveApiMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('//')) return null;

  if (trimmed.startsWith('/')) {
    return `${getApiOrigin()}${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    // Tolak skema berbahaya (data:, javascript:, vbscript:, dll.)
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
      return null;
    }
    return `${getApiOrigin()}/${trimmed}`;
  }
}

export function resolveSafeChatAttachmentUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const apiOrigin = getApiOrigin();
  if (SAFE_CHAT_MEDIA_PATH_RE.test(trimmed) && !trimmed.includes('..')) {
    return `${apiOrigin}${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!SAFE_CHAT_MEDIA_PATH_RE.test(parsed.pathname) || parsed.pathname.includes('..')) {
      return null;
    }
    if (parsed.search || parsed.hash) {
      return null;
    }
    const expectedOrigin = apiOrigin
      ? new URL(apiOrigin).origin
      : typeof window !== 'undefined'
        ? window.location.origin
        : null;
    if (!expectedOrigin || parsed.origin !== expectedOrigin) {
      return null;
    }
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return null;
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas foto.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas foto.'));
    reader.readAsDataURL(file);
  });
}
