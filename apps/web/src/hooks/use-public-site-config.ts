'use client';

import { useQuery } from '@tanstack/react-query';
import type {
  PlatformCmsArticleItem,
  PublicSiteConfigResponse,
} from '@/components/platform/platform-console.types';
import { apiRequest } from '@/lib/api-client';

export function usePublicSiteConfig(enabled = true) {
  return useQuery({
    queryKey: ['public', 'site-config'],
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: false,
    queryFn: async () =>
      (await apiRequest<PublicSiteConfigResponse>('/public/cms/site-config')).data,
  });
}

export function usePublicCmsArticles(params?: { category?: string; q?: string }) {
  return useQuery({
    queryKey: ['public', 'cms-articles', params?.category ?? '', params?.q ?? ''],
    staleTime: 5 * 60 * 1000,
    retry: false,
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.category && params.category !== 'Semua') qs.set('category', params.category);
      if (params?.q?.trim()) qs.set('q', params.q.trim());
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return (await apiRequest<PlatformCmsArticleItem[]>(`/public/cms/articles${suffix}`)).data;
    },
  });
}
