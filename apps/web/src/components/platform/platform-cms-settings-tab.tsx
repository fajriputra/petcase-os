'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import { PlatformCmsAboutPanel } from './platform-cms-about-panel';
import { PlatformCmsFaqsPanel } from './platform-cms-faqs-panel';
import { PlatformCmsHelpGuidesPanel } from './platform-cms-help-guides-panel';
import { PlatformCmsSiteProfilePanel } from './platform-cms-site-profile-panel';
import type { PlatformCmsTabProps } from './platform-console.types';

export function PlatformCmsSettingsTab({ settings }: PlatformCmsTabProps) {
  const queryClient = useQueryClient();

  const saveSettingMutation = useMutation({
    mutationFn: ({ key, value }: { key: string; value: unknown }) =>
      apiRequest(`/platform/cms/settings/${key}`, {
        method: 'PUT',
        body: { value },
      }),
    onSuccess: (_data, vars) => {
      toast.success(`Konten '${vars.key}' berhasil disimpan & langsung aktif di halaman publik.`);
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'site-config'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan pengaturan konten.')),
  });

  function handleSaveSetting(key: string, value: unknown) {
    saveSettingMutation.mutate({ key, value });
  }

  return (
    <div className="space-y-6">
      <PlatformCmsSiteProfilePanel
        settings={settings}
        saving={saveSettingMutation.isPending}
        onSaveSetting={handleSaveSetting}
      />
      <PlatformCmsAboutPanel
        settings={settings}
        saving={saveSettingMutation.isPending}
        onSaveSetting={handleSaveSetting}
      />
      <PlatformCmsFaqsPanel
        settings={settings}
        saving={saveSettingMutation.isPending}
        onSaveSetting={handleSaveSetting}
      />
      <PlatformCmsHelpGuidesPanel
        settings={settings}
        saving={saveSettingMutation.isPending}
        onSaveSetting={handleSaveSetting}
      />
    </div>
  );
}
