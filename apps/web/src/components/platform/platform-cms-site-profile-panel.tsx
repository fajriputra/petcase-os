'use client';

import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, PhoneInput, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { toast } from '@/stores/toast.store';
import type {
  PlatformCmsSettingsSectionProps,
  PlatformSiteProfile,
} from './platform-console.types';

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[0-9\s\-()]{8,25}$/;

export function PlatformCmsSiteProfilePanel({
  settings,
  saving,
  onSaveSetting,
}: PlatformCmsSettingsSectionProps) {
  const [profile, setProfile] = useState<PlatformSiteProfile>(settings.site_profile);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setProfile(settings.site_profile);
    setErrors({});
  }, [settings.site_profile]);

  const isDirty = JSON.stringify(profile) !== JSON.stringify(settings.site_profile);

  function handleSave() {
    const nextErrors: Record<string, string> = {};
    if (profile.brand_name.trim().length < 2) nextErrors.brand_name = 'Nama Brand minimal 2 karakter.';
    if (profile.tagline.trim().length < 2) nextErrors.tagline = 'Tagline situs wajib diisi.';
    if (profile.description.trim().length < 5) nextErrors.description = 'Deskripsi situs minimal 5 karakter.';
    if (!SIMPLE_EMAIL_RE.test(profile.support_email.trim())) {
      nextErrors.support_email = 'Format email dukungan tidak valid.';
    }
    if (!PHONE_RE.test(profile.support_whatsapp.trim())) {
      nextErrors.support_whatsapp = 'Nomor WhatsApp tidak valid (contoh: +62 812-3456-7890).';
    }
    if (profile.support_hours.trim().length < 2) nextErrors.support_hours = 'Jam layanan wajib diisi.';
    if (profile.whatsapp_sla_label.trim().length < 2) {
      nextErrors.whatsapp_sla_label = 'Estimasi balas WhatsApp wajib diisi.';
    }
    if (profile.country_served.trim().length < 2) nextErrors.country_served = 'Negara layanan wajib diisi.';
    if (profile.footer_summary.trim().length < 5) {
      nextErrors.footer_summary = 'Ringkasan footer minimal 5 karakter.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error('Periksa kembali kolom Profil Situs yang belum valid.');
      return;
    }

    setErrors({});
    onSaveSetting('site_profile', profile);
  }

  return (
    <Panel
      title="Profil Situs, Kontak Dukungan & Footer"
      description="Tampil otomatis di Footer, Pusat Bantuan (/help), metadata halaman, dan Schema.org Google."
      actions={isDirty ? <Badge tone="warn">Belum disimpan</Badge> : undefined}
    >
      <div className="space-y-4">
        {settings.whatsapp_env_override_active && (
          <Alert tone="warn">
            Variabel lingkungan <code>ADMIN_WHATSAPP_NUMBER</code> sedang aktif di server. Nomor
            WhatsApp publik akan selalu menggunakan nilai dari env server selama variabel tersebut
            disetel.
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama Brand" htmlFor="sp-brand" required error={errors.brand_name}>
            <Input
              id="sp-brand"
              value={profile.brand_name}
              onChange={(e) => setProfile({ ...profile, brand_name: e.target.value })}
            />
          </Field>
          <Field label="Negara Layanan" htmlFor="sp-country" required error={errors.country_served}>
            <Input
              id="sp-country"
              value={profile.country_served}
              onChange={(e) => setProfile({ ...profile, country_served: e.target.value })}
            />
          </Field>
        </div>

        <Field label="Tagline Situs" htmlFor="sp-tagline" required error={errors.tagline}>
          <Input
            id="sp-tagline"
            value={profile.tagline}
            onChange={(e) => setProfile({ ...profile, tagline: e.target.value })}
          />
        </Field>

        <Field
          label="Deskripsi SEO Situs"
          htmlFor="sp-description"
          required
          error={errors.description}
        >
          <Textarea
            id="sp-description"
            rows={2}
            value={profile.description}
            onChange={(e) => setProfile({ ...profile, description: e.target.value })}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email Dukungan" htmlFor="sp-email" required error={errors.support_email}>
            <Input
              id="sp-email"
              type="email"
              value={profile.support_email}
              onChange={(e) => setProfile({ ...profile, support_email: e.target.value })}
            />
          </Field>
          <Field
            label="Nomor WhatsApp Dukungan"
            htmlFor="sp-wa"
            required
            error={errors.support_whatsapp}
          >
            <PhoneInput
              id="sp-wa"
              emitFormatted
              invalid={Boolean(errors.support_whatsapp)}
              value={profile.support_whatsapp}
              onValueChange={(v) => setProfile({ ...profile, support_whatsapp: v })}
            />
          </Field>
          <Field
            label="Jam Layanan Dukungan"
            htmlFor="sp-hours"
            required
            error={errors.support_hours}
          >
            <Input
              id="sp-hours"
              value={profile.support_hours}
              onChange={(e) => setProfile({ ...profile, support_hours: e.target.value })}
            />
          </Field>
          <Field
            label="Label SLA Balas WhatsApp"
            htmlFor="sp-wa-sla"
            required
            error={errors.whatsapp_sla_label}
          >
            <Input
              id="sp-wa-sla"
              placeholder="Estimasi balas ±15 menit pada jam kerja"
              value={profile.whatsapp_sla_label}
              onChange={(e) => setProfile({ ...profile, whatsapp_sla_label: e.target.value })}
            />
          </Field>
        </div>

        <Field
          label="Ringkasan Footer"
          htmlFor="sp-footer"
          required
          error={errors.footer_summary}
        >
          <Textarea
            id="sp-footer"
            rows={2}
            value={profile.footer_summary}
            onChange={(e) => setProfile({ ...profile, footer_summary: e.target.value })}
          />
        </Field>

        <div className="flex justify-end gap-2">
          {isDirty && (
            <Button
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setProfile(settings.site_profile);
                setErrors({});
              }}
            >
              Batalkan Perubahan
            </Button>
          )}
          <Button
            size="sm"
            iconLeft={<Save className="h-3.5 w-3.5" />}
            loading={saving}
            onClick={handleSave}
          >
            Simpan Profil &amp; Footer
          </Button>
        </div>
      </div>
    </Panel>
  );
}
