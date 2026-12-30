'use client';

import { ArrowRight, Building2, HeartHandshake, Save, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { toast } from '@/stores/toast.store';
import { DEFAULT_HOME_HERO_CONTENT } from './platform-console.constants';
import type {
  PlatformCmsSettingsSectionProps,
  PlatformHomeHeroContent,
} from './platform-console.types';

export function PlatformCmsHeroPanel({
  settings,
  saving,
  onSaveSetting,
}: PlatformCmsSettingsSectionProps) {
  const sourceHero = settings.home_hero ?? DEFAULT_HOME_HERO_CONTENT;
  const [hero, setHero] = useState<PlatformHomeHeroContent>(sourceHero);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setHero(settings.home_hero ?? DEFAULT_HOME_HERO_CONTENT);
    setErrors({});
  }, [settings.home_hero]);

  const isDirty = JSON.stringify(hero) !== JSON.stringify(sourceHero);

  function handleSave() {
    const nextErrors: Record<string, string> = {};
    if (hero.eyebrow.trim().length < 2) nextErrors.eyebrow = 'Eyebrow minimal 2 karakter.';
    if (hero.headline.trim().length < 5) nextErrors.headline = 'Judul utama hero minimal 5 karakter.';
    if (hero.subheadline.trim().length < 10) {
      nextErrors.subheadline = 'Subjudul hero minimal 10 karakter.';
    }
    if (hero.primary_cta_label.trim().length < 2) {
      nextErrors.primary_cta_label = 'Label CTA utama wajib diisi.';
    }
    if (hero.secondary_cta_label.trim().length < 2) {
      nextErrors.secondary_cta_label = 'Label CTA sekunder wajib diisi.';
    }
    if (hero.trust_note.trim().length < 2) {
      nextErrors.trust_note = 'Catatan kepercayaan hero wajib diisi.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error('Periksa kembali kolom Konten Hero Beranda yang belum valid.');
      return;
    }

    setErrors({});
    onSaveSetting('home_hero', hero);
  }

  return (
    <Panel
      title="Konten Hero Beranda (/)"
      description="Ubah teks utama, label tombol pintu masuk, dan catatan kepercayaan di bagian Hero halaman Beranda secara real-time."
      actions={isDirty ? <Badge tone="warn">Belum disimpan</Badge> : undefined}
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Label Atas (Eyebrow)" htmlFor="hero-eyebrow" required error={errors.eyebrow}>
            <Input
              id="hero-eyebrow"
              value={hero.eyebrow}
              onChange={(e) => setHero({ ...hero, eyebrow: e.target.value })}
            />
          </Field>
          <Field
            label="Catatan Kepercayaan (Trust Note)"
            htmlFor="hero-trust"
            required
            error={errors.trust_note}
          >
            <Input
              id="hero-trust"
              value={hero.trust_note}
              onChange={(e) => setHero({ ...hero, trust_note: e.target.value })}
            />
          </Field>
        </div>

        <Field label="Judul Utama (Headline)" htmlFor="hero-headline" required error={errors.headline}>
          <Textarea
            id="hero-headline"
            rows={2}
            value={hero.headline}
            onChange={(e) => setHero({ ...hero, headline: e.target.value })}
          />
        </Field>

        <Field
          label="Deskripsi Subjudul (Subheadline)"
          htmlFor="hero-subheadline"
          required
          error={errors.subheadline}
        >
          <Textarea
            id="hero-subheadline"
            rows={3}
            value={hero.subheadline}
            onChange={(e) => setHero({ ...hero, subheadline: e.target.value })}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Label CTA Sekunder (Pemilik Hewan)"
            htmlFor="hero-sec-cta"
            required
            error={errors.secondary_cta_label}
          >
            <Input
              id="hero-sec-cta"
              value={hero.secondary_cta_label}
              onChange={(e) => setHero({ ...hero, secondary_cta_label: e.target.value })}
            />
          </Field>
          <Field
            label="Label CTA Utama (Pelaku Usaha)"
            htmlFor="hero-pri-cta"
            required
            error={errors.primary_cta_label}
          >
            <Input
              id="hero-pri-cta"
              value={hero.primary_cta_label}
              onChange={(e) => setHero({ ...hero, primary_cta_label: e.target.value })}
            />
          </Field>
        </div>

        {/* Live Hero Preview Banner */}
        <div className="rounded-2xl border border-line-strong bg-paper p-4 sm:p-5">
          <p className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
            Pratinjau Langsung Hero Beranda
          </p>
          <div className="space-y-3">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-clay-500/30 bg-clay-50 px-3 py-1 text-[11px] font-semibold text-clay-600">
              <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{hero.eyebrow || DEFAULT_HOME_HERO_CONTENT.eyebrow}</span>
            </div>
            <h3 className="font-display text-xl leading-snug tracking-tight text-ink sm:text-2xl">
              {hero.headline || DEFAULT_HOME_HERO_CONTENT.headline}
            </h3>
            <p className="text-xs leading-relaxed text-ink-soft sm:text-sm">
              {hero.subheadline || DEFAULT_HOME_HERO_CONTENT.subheadline}
            </p>
            <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-xl border border-line bg-white px-3.5 py-2.5">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                  <HeartHandshake className="h-4 w-4 text-clay-600" aria-hidden="true" />
                  <span>{hero.secondary_cta_label || DEFAULT_HOME_HERO_CONTENT.secondary_cta_label}</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-forest-700/30 bg-forest-50/70 px-3.5 py-2.5">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                  <Building2 className="h-4 w-4 text-forest-700" aria-hidden="true" />
                  <span>{hero.primary_cta_label || DEFAULT_HOME_HERO_CONTENT.primary_cta_label}</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-forest-950 px-3.5 py-2 text-[11px] text-paper/80">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-forest-200" aria-hidden="true" />
                <span>{hero.trust_note || DEFAULT_HOME_HERO_CONTENT.trust_note}</span>
              </span>
              <span className="font-mono text-forest-200">WIB · WITA · WIT</span>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          {isDirty && (
            <Button
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setHero(sourceHero);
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
            Simpan Hero Beranda
          </Button>
        </div>
      </div>
    </Panel>
  );
}
