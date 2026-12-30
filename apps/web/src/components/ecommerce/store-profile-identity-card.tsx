'use client';

import { AtSign, Film, Globe, MessageSquareText, Sparkles } from 'lucide-react';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import type { StoreProfileValues } from './ecommerce.schemas';

interface StoreProfileIdentityCardProps {
  values: StoreProfileValues;
  errors: Partial<Record<keyof StoreProfileValues, string>>;
  canManage: boolean;
  onChange: <K extends keyof StoreProfileValues>(key: K, value: StoreProfileValues[K]) => void;
}

export function StoreProfileIdentityCard({
  values,
  errors,
  canManage,
  onChange,
}: StoreProfileIdentityCardProps) {
  return (
    <Panel
      title="2. Identitas Etalase & Media Sosial"
      description="Tampilkan keunggulan cabang, video tur lokasi, website resmi, serta kanal media sosial untuk meningkatkan kepercayaan pemilik hewan."
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-ink-mute">
            <span className="inline-flex items-center gap-1 font-medium text-forest-700">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Headline Publik</span>
            </span>
            <span className="font-mono">{values.headline.length}/160</span>
          </div>
          <Field label="Judul singkat etalase" htmlFor="sp-headline" error={errors.headline}>
            <Input
              id="sp-headline"
              maxLength={160}
              disabled={!canManage}
              placeholder="Contoh: Klinik Hewan & IGD 24 Jam Terpercaya"
              value={values.headline}
              onChange={(e) => onChange('headline', e.target.value)}
            />
          </Field>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-ink-mute">
            <span className="inline-flex items-center gap-1 font-medium text-forest-700">
              <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Profil &amp; Fasilitas</span>
            </span>
            <span className="font-mono">{values.description.length}/1200</span>
          </div>
          <Field
            label="Deskripsi layanan & fasilitas"
            htmlFor="sp-desc"
            error={errors.description}
          >
            <Textarea
              id="sp-desc"
              rows={3}
              maxLength={1200}
              disabled={!canManage}
              placeholder="Jelaskan keunggulan layanan, dokter jaga, grooming, kamar pet hotel, serta produk pakan yang tersedia…"
              value={values.description}
              onChange={(e) => onChange('description', e.target.value)}
            />
          </Field>
        </div>

        <div className="grid gap-4 rounded-xl border border-line bg-paper/30 p-4 sm:grid-cols-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-ink-mute">
              <span className="inline-flex items-center gap-1 font-medium text-forest-700">
                <Film className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Video Tur</span>
              </span>
              <span className="font-mono">{values.video_url.length}/500</span>
            </div>
            <Field
              label="URL Video Tur Lokasi"
              htmlFor="sp-video"
              hint="YouTube, Vimeo, atau tautan MP4 dengan https://"
              error={errors.video_url}
            >
              <Input
                id="sp-video"
                maxLength={500}
                disabled={!canManage}
                placeholder="https://youtube.com/watch?v=…"
                value={values.video_url}
                onChange={(e) => onChange('video_url', e.target.value)}
              />
            </Field>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-ink-mute">
              <span className="inline-flex items-center gap-1 font-medium text-forest-700">
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Situs Web</span>
              </span>
              <span className="font-mono">{values.website_url.length}/300</span>
            </div>
            <Field
              label="Website Resmi Cabang (opsional)"
              htmlFor="sp-web"
              hint="Diawali https:// atau http://"
              error={errors.website_url}
            >
              <Input
                id="sp-web"
                maxLength={300}
                disabled={!canManage}
                placeholder="https://klinikanda.com"
                value={values.website_url}
                onChange={(e) => onChange('website_url', e.target.value)}
              />
            </Field>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-ink-mute">
              <span className="inline-flex items-center gap-1 font-medium text-forest-700">
                <AtSign className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Instagram</span>
              </span>
              <span className="font-mono">
                {values.instagram_handle.replace(/^@+/, '').length}/80
              </span>
            </div>
            <Field
              label="Username Instagram (opsional)"
              htmlFor="sp-ig"
              hint="Huruf, angka, titik (.), atau garis bawah (_) tanpa spasi"
              error={errors.instagram_handle}
            >
              <Input
                id="sp-ig"
                maxLength={81}
                disabled={!canManage}
                placeholder="pawcare.kemang"
                value={values.instagram_handle}
                onChange={(e) => onChange('instagram_handle', e.target.value)}
              />
            </Field>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-ink-mute">
              <span className="inline-flex items-center gap-1 font-medium text-forest-700">
                <AtSign className="h-3.5 w-3.5" aria-hidden="true" />
                <span>TikTok</span>
              </span>
              <span className="font-mono">
                {values.tiktok_handle.replace(/^@+/, '').length}/80
              </span>
            </div>
            <Field
              label="Username TikTok (opsional)"
              htmlFor="sp-tt"
              hint="Huruf, angka, titik (.), atau garis bawah (_) tanpa spasi"
              error={errors.tiktok_handle}
            >
              <Input
                id="sp-tt"
                maxLength={81}
                disabled={!canManage}
                placeholder="pawcare.kemang"
                value={values.tiktok_handle}
                onChange={(e) => onChange('tiktok_handle', e.target.value)}
              />
            </Field>
          </div>
        </div>
      </div>
    </Panel>
  );
}
