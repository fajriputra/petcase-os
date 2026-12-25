'use client';

import { Save } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import type {
  PlatformCmsSettingsSectionProps,
  PlatformSiteProfile,
} from './platform-console.types';

export function PlatformCmsSiteProfilePanel({
  settings,
  saving,
  onSaveSetting,
}: PlatformCmsSettingsSectionProps) {
  const [profile, setProfile] = useState<PlatformSiteProfile>(settings.site_profile);

  return (
    <Panel
      title="Profil Situs, Kontak Dukungan & Footer"
      description="Tampil otomatis di Footer, Pusat Bantuan (/help), metadata halaman, dan Schema.org Google."
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama Brand" htmlFor="sp-brand">
            <Input
              id="sp-brand"
              value={profile.brand_name}
              onChange={(e) => setProfile({ ...profile, brand_name: e.target.value })}
            />
          </Field>
          <Field label="Email Dukungan" htmlFor="sp-email">
            <Input
              id="sp-email"
              type="email"
              value={profile.support_email}
              onChange={(e) => setProfile({ ...profile, support_email: e.target.value })}
            />
          </Field>
          <Field label="Nomor WhatsApp Dukungan" htmlFor="sp-wa">
            <Input
              id="sp-wa"
              value={profile.support_whatsapp}
              onChange={(e) => setProfile({ ...profile, support_whatsapp: e.target.value })}
            />
          </Field>
          <Field label="Jam Layanan Dukungan" htmlFor="sp-hours">
            <Input
              id="sp-hours"
              value={profile.support_hours}
              onChange={(e) => setProfile({ ...profile, support_hours: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Ringkasan Footer" htmlFor="sp-footer">
          <Textarea
            id="sp-footer"
            rows={2}
            value={profile.footer_summary}
            onChange={(e) => setProfile({ ...profile, footer_summary: e.target.value })}
          />
        </Field>
        <div className="flex justify-end">
          <Button
            size="sm"
            iconLeft={<Save className="h-3.5 w-3.5" />}
            loading={saving}
            onClick={() => onSaveSetting('site_profile', profile)}
          >
            Simpan Profil & Footer
          </Button>
        </div>
      </div>
    </Panel>
  );
}
