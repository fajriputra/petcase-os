'use client';

import { ArrowRight, Megaphone, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RichTextEditor } from '@/components/rich-text/rich-text-editor';
import { RichTextRenderer } from '@/components/rich-text/rich-text-renderer';
import { richTextHtmlToPlainText } from '@/components/rich-text/rich-text.utils';
import { Button } from '@/components/ui/button';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import { toast } from '@/stores/toast.store';
import { buildRichBlock, DEFAULT_ANNOUNCEMENT_BANNER } from './platform-cms-defaults';
import type {
  PlatformAnnouncementBannerConfig,
  PlatformAnnouncementTone,
  PlatformCmsSettingsSectionProps,
} from './platform-console.types';

const TONE_OPTIONS = [
  { value: 'forest', label: 'Hijau Pawsnora (Promo & Pengumuman Utama)' },
  { value: 'warn', label: 'Kuning Peringatan (Pemeliharaan / Jadwal Penting)' },
  { value: 'info', label: 'Biru Informatif (Pembaruan Fitur)' },
] as const;

const TONE_PREVIEW_CLASSES: Record<
  PlatformAnnouncementTone,
  { container: string; badge: string; title: string; body: string; cta: string }
> = {
  forest: {
    container: 'border-forest-700/25 bg-forest-900 text-paper',
    badge: 'bg-forest-700 text-forest-100',
    title: 'text-paper',
    body: 'text-paper/85 [&_a]:!text-forest-200',
    cta: 'bg-white text-forest-900',
  },
  warn: {
    container: 'border-warn-600/30 bg-warn-50 text-ink',
    badge: 'bg-warn-600 text-white',
    title: 'text-ink',
    body: 'text-ink-soft',
    cta: 'bg-warn-600 text-white',
  },
  info: {
    container: 'border-sky-600/25 bg-sky-50 text-slate-900',
    badge: 'bg-sky-700 text-white',
    title: 'text-slate-900',
    body: 'text-slate-700',
    cta: 'bg-sky-700 text-white',
  },
};

function hydrateAnnouncement(
  source: PlatformAnnouncementBannerConfig | undefined,
): PlatformAnnouncementBannerConfig {
  const base = source ?? DEFAULT_ANNOUNCEMENT_BANNER;
  return {
    ...base,
    message_rich: buildRichBlock(base.message_rich, base.message),
  };
}

export function PlatformCmsAnnouncementPanel({
  settings,
  saving,
  onSaveSetting,
}: PlatformCmsSettingsSectionProps) {
  const [banner, setBanner] = useState<PlatformAnnouncementBannerConfig>(() =>
    hydrateAnnouncement(settings.announcement_banner),
  );
  const [baselineJson, setBaselineJson] = useState(() =>
    JSON.stringify(hydrateAnnouncement(settings.announcement_banner)),
  );
  const [resetKey, setResetKey] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const next = hydrateAnnouncement(settings.announcement_banner);
    setBanner(next);
    setBaselineJson(JSON.stringify(next));
    setErrors({});
  }, [settings.announcement_banner]);

  const isDirty = JSON.stringify(banner) !== baselineJson;

  function handleSave() {
    const nextErrors: Record<string, string> = {};
    const plainMessage = banner.message.trim();
    const ctaHref = banner.cta_href.trim();

    if (banner.badge.trim().length > 40) {
      nextErrors.badge = 'Label badge maksimal 40 karakter.';
    }
    if (banner.is_active && banner.title.trim().length < 3) {
      nextErrors.title = 'Judul pengumuman minimal 3 karakter saat banner aktif.';
    }
    if (banner.is_active && plainMessage.length < 5) {
      nextErrors.message = 'Isi pesan pengumuman minimal 5 karakter saat banner aktif.';
    }
    if (ctaHref && !/^(https?:\/\/|\/(?!\/))/i.test(ctaHref)) {
      nextErrors.cta_href = 'Tautan CTA harus diawali / (path internal) atau https://.';
    }
    if (banner.cta_label.trim() && !ctaHref) {
      nextErrors.cta_href = 'Isi tautan CTA jika label tombol CTA diisi.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error('Periksa kembali kolom Banner Pengumuman yang belum valid.');
      return;
    }

    setErrors({});
    onSaveSetting('announcement_banner', {
      is_active: banner.is_active,
      badge: banner.badge.trim(),
      title: banner.title.trim(),
      message: plainMessage,
      message_rich: banner.message_rich,
      cta_label: banner.cta_label.trim(),
      cta_href: ctaHref,
      tone: banner.tone,
      show_on_web: banner.show_on_web,
      show_on_mobile: banner.show_on_mobile,
    });
  }

  const toneStyle = TONE_PREVIEW_CLASSES[banner.tone] ?? TONE_PREVIEW_CLASSES.forest;

  return (
    <Panel
      title="Banner Pengumuman Global (Web & Mobile)"
      description="Tampilkan pengumuman penting, promo musiman, atau jadwal pemeliharaan di bagian atas situs web publik dan aplikasi mobile Pawrents."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={banner.is_active ? 'ok' : 'neutral'}>
            {banner.is_active ? 'Aktif' : 'Nonaktif'}
          </Badge>
          {isDirty && <Badge tone="warn">Belum disimpan</Badge>}
        </div>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-3 rounded-xl border border-line bg-paper/45 p-3.5 sm:grid-cols-3">
          <CheckboxField
            name="ann-active"
            label="Aktifkan Banner Pengumuman"
            description="Menampilkan banner secara live."
            checked={banner.is_active}
            onChange={(e) => setBanner({ ...banner, is_active: e.target.checked })}
          />
          <CheckboxField
            name="ann-web"
            label="Tampilkan di Web Publik"
            description="Beranda, Direktori & Halaman Publik."
            checked={banner.show_on_web}
            onChange={(e) => setBanner({ ...banner, show_on_web: e.target.checked })}
          />
          <CheckboxField
            name="ann-mobile"
            label="Tampilkan di Mobile App"
            description="Aplikasi Pawrents Android & iOS."
            checked={banner.show_on_mobile}
            onChange={(e) => setBanner({ ...banner, show_on_mobile: e.target.checked })}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Nuansa Warna (Tone)" htmlFor="ann-tone">
            <Select
              id="ann-tone"
              value={banner.tone}
              options={[...TONE_OPTIONS]}
              onChange={(e) =>
                setBanner({ ...banner, tone: e.target.value as PlatformAnnouncementTone })
              }
            />
          </Field>
          <Field label="Badge Singkat" htmlFor="ann-badge" error={errors.badge}>
            <Input
              id="ann-badge"
              placeholder="Info Terbaru"
              value={banner.badge}
              onChange={(e) => setBanner({ ...banner, badge: e.target.value })}
            />
          </Field>
          <Field
            label="Judul Pengumuman"
            htmlFor="ann-title"
            required={banner.is_active}
            error={errors.title}
          >
            <Input
              id="ann-title"
              placeholder="Promo Uji Coba & Pembaruan Sistem"
              value={banner.title}
              onChange={(e) => setBanner({ ...banner, title: e.target.value })}
            />
          </Field>
        </div>

        <Field
          label="Pesan Pengumuman"
          required={banner.is_active}
          hint="Editor ringkas (tebal, miring, garis bawah, tautan) agar tetap rapi dalam satu strip banner."
          error={errors.message}
        >
          <RichTextEditor
            key={`ann-msg-${resetKey}`}
            variant="inline"
            valueJson={banner.message_rich?.json ?? null}
            valueHtml={banner.message_rich?.html ?? ''}
            placeholder="Tulis pengumuman singkat yang jelas dan mudah dibaca…"
            onChange={({ json, html }) =>
              setBanner((prev) => ({
                ...prev,
                message: richTextHtmlToPlainText(html),
                message_rich: { html, json },
              }))
            }
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Label Tombol CTA (opsional)"
            htmlFor="ann-cta-label"
            hint="Kosongkan jika tidak memerlukan tombol."
          >
            <Input
              id="ann-cta-label"
              placeholder="Lihat Detail"
              value={banner.cta_label}
              onChange={(e) => setBanner({ ...banner, cta_label: e.target.value })}
            />
          </Field>
          <Field
            label="Tautan CTA (opsional)"
            htmlFor="ann-cta-href"
            hint="Path lokal (/discover, /guides) atau URL https://…"
            error={errors.cta_href}
          >
            <Input
              id="ann-cta-href"
              placeholder="/discover"
              value={banner.cta_href}
              onChange={(e) => setBanner({ ...banner, cta_href: e.target.value })}
            />
          </Field>
        </div>

        {/* Live Banner Preview */}
        <div className="space-y-2">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
            Pratinjau Banner Pengumuman {!banner.is_active && '(Saat ini Nonaktif)'}
          </p>
          <div
            className={cn(
              'flex flex-col gap-3 rounded-xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between',
              toneStyle.container,
              !banner.is_active && 'opacity-65',
            )}
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <Megaphone className="mt-0.5 h-4 w-4 shrink-0 opacity-85" aria-hidden="true" />
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  {banner.badge.trim() && (
                    <span
                      className={cn(
                        'inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                        toneStyle.badge,
                      )}
                    >
                      {banner.badge.trim()}
                    </span>
                  )}
                  {banner.title.trim() && (
                    <span className={cn('text-xs font-semibold sm:text-sm', toneStyle.title)}>
                      {banner.title.trim()}
                    </span>
                  )}
                </div>
                {banner.message_rich?.html && (
                  <RichTextRenderer
                    html={banner.message_rich.html}
                    inline
                    className={cn('text-xs', toneStyle.body)}
                  />
                )}
              </div>
            </div>
            {banner.cta_label.trim() && (
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg px-3 py-1.5 text-xs font-semibold sm:self-center',
                  toneStyle.cta,
                )}
              >
                <span>{banner.cta_label.trim()}</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </span>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2">
          {isDirty && (
            <Button
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setBanner(hydrateAnnouncement(settings.announcement_banner));
                setResetKey((k) => k + 1);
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
            Simpan Pengumuman Global
          </Button>
        </div>
      </div>
    </Panel>
  );
}
