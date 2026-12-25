'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { TabBar } from '@/components/ui/tab-bar';
import { apiRequest } from '@/lib/api-client';
import { PlatformCmsArticlesTab } from './platform-cms-articles-tab';
import { PlatformCmsPlansTab } from './platform-cms-plans-tab';
import { PlatformCmsSettingsTab } from './platform-cms-settings-tab';
import { PLATFORM_CMS_TABS } from './platform-console.constants';
import type { AdminCmsSettingsResponse, PlatformCmsTabId } from './platform-console.types';
import { isMfaRequiredError } from './platform-console.utils';
import { PlatformShell } from './platform-shell';

export function PlatformCmsView() {
  const [activeTab, setActiveTab] = useState<PlatformCmsTabId>('articles');

  const settingsQuery = useQuery({
    queryKey: ['platform', 'cms', 'settings'],
    queryFn: async () =>
      (await apiRequest<AdminCmsSettingsResponse>('/platform/cms/settings')).data,
    retry: false,
  });

  return (
    <PlatformShell
      title="CMS Konten Publik & Konfigurasi Pembayaran"
      description="Kelola artikel panduan SEO, teks Tentang/Bantuan/Footer/FAQ, harga paket, dan metode pembayaran Midtrans secara dinamis."
      mfaBlocked={isMfaRequiredError(settingsQuery.error)}
    >
      <TabBar
        tabs={[...PLATFORM_CMS_TABS]}
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as PlatformCmsTabId)}
      />

      {activeTab === 'articles' && <PlatformCmsArticlesTab />}

      {activeTab !== 'articles' &&
        (settingsQuery.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : settingsQuery.isError && !isMfaRequiredError(settingsQuery.error) ? (
          <ErrorState error={settingsQuery.error} onRetry={() => void settingsQuery.refetch()} />
        ) : settingsQuery.data ? (
          activeTab === 'site' ? (
            <PlatformCmsSettingsTab settings={settingsQuery.data} />
          ) : (
            <PlatformCmsPlansTab settings={settingsQuery.data} />
          )
        ) : null)}
    </PlatformShell>
  );
}
