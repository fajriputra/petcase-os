import type { CommunityPostView, CommunityProfileView } from './community.types';

function getInternalApiBaseUrl(): string {
  const raw =
    process.env.INTERNAL_API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    'http://localhost:3001/api/v1';
  return raw.replace(/\/+$/, '');
}

async function fetchCommunityPublicServer<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${getInternalApiBaseUrl()}${path}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const envelope = (await res.json()) as { data?: T };
    return envelope?.data ?? null;
  } catch {
    return null;
  }
}

export async function fetchPublicCommunityPostServer(
  postId: string,
): Promise<CommunityPostView | null> {
  return fetchCommunityPublicServer<CommunityPostView>(
    `/public/community/posts/${encodeURIComponent(postId)}`,
  );
}

export async function fetchPublicCommunityProfileServer(
  handle: string,
): Promise<CommunityProfileView | null> {
  return fetchCommunityPublicServer<CommunityProfileView>(
    `/public/community/u/${encodeURIComponent(handle)}`,
  );
}
