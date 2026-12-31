'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import { PlatformCmsAboutPanel } from './platform-cms-about-panel';
import { PlatformCmsAnnouncementPanel } from './platform-cms-announcement-panel';
import { PlatformCmsFaqsPanel } from './platform-cms-faqs-panel';
import { PlatformCmsHelpGuidesPanel } from './platform-cms-help-guides-panel';
import { PlatformCmsHeroPanel } from './platform-cms-hero-panel';
import { PlatformCmsSiteProfilePanel } from './platform-cms-site-profile-panel';
import type { PlatformCmsTabProps } from './platform-console.types';

const SETTING_KEY_LABELS: Record<string, string> = {
  site_profile: 'Profil Situs & Footer',
  about_content: 'Halaman Tentang',
  home_hero: 'Konten Hero Beranda',
  announcement_banner: 'Banner Pengumuman Global',
  home_faqs: 'FAQ Beranda',
  help_guides: 'Panduan Pusat Bantuan',
};

export function PlatformCmsSettingsTab({
  settings,
  mode = 'all',
}: PlatformCmsTabProps & { mode?: 'profile' | 'faqs' | 'all' }) {
  const queryClient = useQueryClient();
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const saveSettingMutation = useMutation({
    mutationFn: ({ key, value }: { key: string; value: unknown }) => {
      setSavingKey(key);
      return apiRequest(`/platform/cms/settings/${key}`, {
        method: 'PUT',
        body: { value },
      });
    },
    onSuccess: (_data, vars) => {
      const label = SETTING_KEY_LABELS[vars.key] ?? vars.key;
      toast.success(`${label} berhasil disimpan & langsung aktif di halaman publik.`);
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'site-config'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan pengaturan konten.')),
    onSettled: () => setSavingKey(null),
  });

  function handleSaveSetting(key: string, value: unknown) {
    saveSettingMutation.mutate({ key, value });
  }

  return (
    <div className="space-y-6">
      {(mode === 'all' || mode === 'profile') && (
        <>
          <PlatformCmsAnnouncementPanel
            settings={settings}
            saving={saveSettingMutation.isPending && savingKey === 'announcement_banner'}
            onSaveSetting={handleSaveSetting}
          />
          <PlatformCmsHeroPanel
            settings={settings}
            saving={saveSettingMutation.isPending && savingKey === 'home_hero'}
            onSaveSetting={handleSaveSetting}
          />
          <PlatformCmsSiteProfilePanel
            settings={settings}
            saving={saveSettingMutation.isPending && savingKey === 'site_profile'}
            onSaveSetting={handleSaveSetting}
          />
          <PlatformCmsAboutPanel
            settings={settings}
            saving={saveSettingMutation.isPending && savingKey === 'about_content'}
            onSaveSetting={handleSaveSetting}
          />
        </>
      )}
      {(mode === 'all' || mode === 'faqs') && (
        <>
          <PlatformCmsFaqsPanel
            settings={settings}
            saving={saveSettingMutation.isPending && savingKey === 'home_faqs'}
            onSaveSetting={handleSaveSetting}
          />
          <PlatformCmsHelpGuidesPanel
            settings={settings}
            saving={saveSettingMutation.isPending && savingKey === 'help_guides'}
            onSaveSetting={handleSaveSetting}
          />
        </>
      )}
    </div>
  );
}
