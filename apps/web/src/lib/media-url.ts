import { getWebEnv } from './env';

export function resolveApiMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  const apiOrigin = getWebEnv().NEXT_PUBLIC_API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  return `${apiOrigin}${url.startsWith('/') ? url : `/${url}`}`;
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
