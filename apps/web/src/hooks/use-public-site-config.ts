'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type {
  CoolpayPaymentMethodOption,
  PlatformCmsArticleItem,
  PlatformPlanEntry,
} from '@/components/platform/platform-console.types';
import { apiRequest } from '@/lib/api-client';
import type {
  PlatformAboutConfig,
  PlatformAnnouncementBannerConfig,
  PlatformHelpGuidesConfig,
  PlatformHomeFaqItem,
  PlatformHomeHeroConfig,
  PlatformHomeLandingConfig,
  PlatformLegalDocumentsConfig,
  PlatformPawrentAppConfig,
  PlatformPlanPresentationsConfig,
  PlatformSiteProfileConfig,
} from '@/lib/cms-site-config.types';

export interface PublicSiteConfigResponse {
  site_profile: PlatformSiteProfileConfig;
  about_content: PlatformAboutConfig;
  home_hero?: PlatformHomeHeroConfig;
  help_guides: PlatformHelpGuidesConfig;
  home_faqs: PlatformHomeFaqItem[];
  announcement_banner?: PlatformAnnouncementBannerConfig;
  legal_documents?: PlatformLegalDocumentsConfig;
  plan_presentations?: PlatformPlanPresentationsConfig;
  pawrent_app_content?: PlatformPawrentAppConfig;
  home_landing_sections?: PlatformHomeLandingConfig;
  coolpay_enabled_methods: CoolpayPaymentMethodOption[];
  plans: PlatformPlanEntry[];
}

export function usePublicSiteConfig(enabled = true) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return useQuery({
    queryKey: ['public', 'site-config'],
    enabled: mounted && enabled,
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
