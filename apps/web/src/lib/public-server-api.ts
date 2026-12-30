import { findPetCareGuideBySlug } from '@/components/public/guides.constants';
import {
  mapCmsArticleToGuide,
  type PetCareGuide,
  type PublicCmsArticle,
} from '@/components/public/guides.types';
import type { PublicSiteConfigResponse } from '@/components/platform/platform-console.types';
import type {
  PublicBranchDetail,
  PublicDirectoryBranch,
  PublicPromoVoucher,
  PublicSeoIndex,
} from '@/components/public/public.types';

function getInternalApiBaseUrl(): string {
  const raw =
    process.env.INTERNAL_API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    'http://localhost:3001/api/v1';
  return raw.replace(/\/+$/, '');
}

async function fetchPublicJson<T>(path: string, revalidateSeconds = 300): Promise<T | null> {
  try {
    const cacheOpts: RequestInit & { next?: { revalidate: number } } =
      revalidateSeconds <= 0
        ? { cache: 'no-store' }
        : { next: { revalidate: revalidateSeconds } };
    const res = await fetch(`${getInternalApiBaseUrl()}${path}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
      ...cacheOpts,
    });
    if (!res.ok) return null;
    const envelope = (await res.json()) as { data?: T };
    return envelope?.data ?? null;
  } catch {
    return null;
  }
}

export async function fetchPublicBranchDetailServer(
  orgSlug: string,
  branchCode: string,
): Promise<PublicBranchDetail | null> {
  return fetchPublicJson<PublicBranchDetail>(
    `/public/branches/${encodeURIComponent(orgSlug)}/${encodeURIComponent(branchCode)}`,
    0,
  );
}

export async function fetchPublicDiscoverServer(
  params: Record<string, string | undefined>,
): Promise<PublicDirectoryBranch[]> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v && v.trim()) qs.set(k, v.trim());
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await fetchPublicJson<PublicDirectoryBranch[]>(`/public/discover${suffix}`, 30);
  return Array.isArray(data) ? data : [];
}

export async function fetchPublicSeoIndexServer(): Promise<PublicSeoIndex> {
  const data = await fetchPublicJson<PublicSeoIndex>('/public/seo-index', 600);
  return data ?? { branches: [], cities: [] };
}

export async function fetchPublicPromosServer(
  params?: Record<string, string | undefined>,
): Promise<PublicPromoVoucher[]> {
  const qs = new URLSearchParams();
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v && v.trim()) qs.set(k, v.trim());
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await fetchPublicJson<PublicPromoVoucher[]>(`/public/promos${suffix}`, 45);
  return Array.isArray(data) ? data : [];
}

export async function fetchPublicCmsArticlesServer(params?: {
  category?: string;
  author_type?: string;
  species_tag?: string;
  org_slug?: string;
  sort?: string;
  q?: string;
  page?: number;
  page_size?: number;
}): Promise<PublicCmsArticle[]> {
  const qs = new URLSearchParams();
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && String(v).trim()) {
        qs.set(k, String(v).trim());
      }
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await fetchPublicJson<PublicCmsArticle[]>(`/public/cms/articles${suffix}`, 180);
  return Array.isArray(data) ? data : [];
}

export async function fetchPublicCmsArticleBySlugServer(
  slug: string,
): Promise<PublicCmsArticle | null> {
  return fetchPublicJson<PublicCmsArticle>(
    `/public/cms/articles/${encodeURIComponent(slug)}`,
    180,
  );
}

export async function fetchPublicSiteConfigServer(): Promise<PublicSiteConfigResponse | null> {
  return fetchPublicJson<PublicSiteConfigResponse>('/public/cms/site-config', 60);
}

export async function resolvePublicGuideServer(slug: string): Promise<PetCareGuide | null> {
  const cms = await fetchPublicCmsArticleBySlugServer(slug);
  if (cms) return mapCmsArticleToGuide(cms);
  return findPetCareGuideBySlug(slug) ?? null;
}
