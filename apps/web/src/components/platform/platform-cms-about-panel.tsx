'use client';

import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RichTextEditor } from '@/components/rich-text/rich-text-editor';
import { richTextHtmlToPlainText } from '@/components/rich-text/rich-text.utils';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { toast } from '@/stores/toast.store';
import { buildRichBlock } from './platform-cms-defaults';
import type {
  PlatformAboutContent,
  PlatformCmsSettingsSectionProps,
} from './platform-console.types';

function hydrateAbout(source: PlatformAboutContent): PlatformAboutContent {
  return {
    ...source,
    lead_rich: buildRichBlock(source.lead_rich, source.lead),
    b2b_description_rich: buildRichBlock(source.b2b_description_rich, source.b2b_description),
    b2c_description_rich: buildRichBlock(source.b2c_description_rich, source.b2c_description),
  };
}

export function PlatformCmsAboutPanel({
  settings,
  saving,
  onSaveSetting,
}: PlatformCmsSettingsSectionProps) {
  const [about, setAbout] = useState<PlatformAboutContent>(() =>
    hydrateAbout(settings.about_content),
  );
  const [baselineJson, setBaselineJson] = useState(() =>
    JSON.stringify(hydrateAbout(settings.about_content)),
  );
  const [resetKey, setResetKey] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const next = hydrateAbout(settings.about_content);
    setAbout(next);
    setBaselineJson(JSON.stringify(next));
    setErrors({});
  }, [settings.about_content]);

  const isDirty = JSON.stringify(about) !== baselineJson;

  function handleSave() {
    const nextErrors: Record<string, string> = {};
    const plainLead = about.lead.trim();
    const plainB2b = about.b2b_description.trim();
    const plainB2c = about.b2c_description.trim();

    if (about.eyebrow.trim().length < 2) nextErrors.eyebrow = 'Eyebrow minimal 2 karakter.';
    if (about.headline.trim().length < 5) nextErrors.headline = 'Judul utama minimal 5 karakter.';
    if (plainLead.length < 10) nextErrors.lead = 'Paragraf pembuka minimal 10 karakter.';
    if (about.b2b_title.trim().length < 2) nextErrors.b2b_title = 'Judul kartu B2B wajib diisi.';
    if (plainB2b.length < 10) {
      nextErrors.b2b_description = 'Deskripsi B2B minimal 10 karakter.';
    }
    if (about.b2c_title.trim().length < 2) nextErrors.b2c_title = 'Judul kartu B2C wajib diisi.';
    if (plainB2c.length < 10) {
      nextErrors.b2c_description = 'Deskripsi B2C minimal 10 karakter.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error('Periksa kembali kolom Halaman Tentang yang belum valid.');
      return;
    }

    setErrors({});
    onSaveSetting('about_content', {
      eyebrow: about.eyebrow.trim(),
      headline: about.headline.trim(),
      lead: plainLead,
      lead_rich: about.lead_rich,
      b2b_title: about.b2b_title.trim(),
      b2b_description: plainB2b,
      b2b_description_rich: about.b2b_description_rich,
      b2c_title: about.b2c_title.trim(),
      b2c_description: plainB2c,
      b2c_description_rich: about.b2c_description_rich,
    });
  }

  return (
    <Panel
      title="Halaman Tentang Pawsnora (/about)"
      description="Atur narasi pengenalan platform untuk mitra bisnis (B2B) dan pemilik hewan (B2C) dengan dukungan format teks kaya."
      actions={isDirty ? <Badge tone="warn">Belum disimpan</Badge> : undefined}
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Label Atas (Eyebrow)" htmlFor="ab-eye" required error={errors.eyebrow}>
            <Input
              id="ab-eye"
              value={about.eyebrow}
              onChange={(e) => setAbout({ ...about, eyebrow: e.target.value })}
            />
          </Field>
          <Field label="Judul Utama" htmlFor="ab-head" required error={errors.headline}>
            <Input
              id="ab-head"
              value={about.headline}
              onChange={(e) => setAbout({ ...about, headline: e.target.value })}
            />
          </Field>
        </div>

        <Field
          label="Paragraf Pembuka"
          required
          hint="Mendukung cetak tebal, miring, daftar poin, dan tautan."
          error={errors.lead}
        >
          <RichTextEditor
            key={`ab-lead-${resetKey}`}
            variant="mini"
            valueJson={about.lead_rich?.json ?? null}
            valueHtml={about.lead_rich?.html ?? ''}
            placeholder="Tulis pengantar singkat tentang misi Pawsnora…"
            onChange={({ json, html }) =>
              setAbout((prev) => ({
                ...prev,
                lead: richTextHtmlToPlainText(html),
                lead_rich: { html, json },
              }))
            }
          />
        </Field>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-line bg-paper/35 p-3.5">
            <Field label="Judul Kartu B2B" htmlFor="ab-b2b-title" required error={errors.b2b_title}>
              <Input
                id="ab-b2b-title"
                value={about.b2b_title}
                onChange={(e) => setAbout({ ...about, b2b_title: e.target.value })}
              />
            </Field>
            <Field
              label="Deskripsi Mitra Bisnis (B2B)"
              required
              error={errors.b2b_description}
            >
              <RichTextEditor
                key={`ab-b2b-${resetKey}`}
                variant="mini"
                valueJson={about.b2b_description_rich?.json ?? null}
                valueHtml={about.b2b_description_rich?.html ?? ''}
                placeholder="Jelaskan manfaat sistem operasional Pawsnora untuk mitra bisnis…"
                onChange={({ json, html }) =>
                  setAbout((prev) => ({
                    ...prev,
                    b2b_description: richTextHtmlToPlainText(html),
                    b2b_description_rich: { html, json },
                  }))
                }
              />
            </Field>
          </div>

          <div className="space-y-3 rounded-xl border border-line bg-paper/35 p-3.5">
            <Field label="Judul Kartu B2C" htmlFor="ab-b2c-title" required error={errors.b2c_title}>
              <Input
                id="ab-b2c-title"
                value={about.b2c_title}
                onChange={(e) => setAbout({ ...about, b2c_title: e.target.value })}
              />
            </Field>
            <Field
              label="Deskripsi Pemilik Hewan (B2C)"
              required
              error={errors.b2c_description}
            >
              <RichTextEditor
                key={`ab-b2c-${resetKey}`}
                variant="mini"
                valueJson={about.b2c_description_rich?.json ?? null}
                valueHtml={about.b2c_description_rich?.html ?? ''}
                placeholder="Jelaskan manfaat direktori, toko online & Portal Anabul untuk Pawrents…"
                onChange={({ json, html }) =>
                  setAbout((prev) => ({
                    ...prev,
                    b2c_description: richTextHtmlToPlainText(html),
                    b2c_description_rich: { html, json },
                  }))
                }
              />
            </Field>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          {isDirty && (
            <Button
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setAbout(hydrateAbout(settings.about_content));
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
            Simpan Halaman Tentang
          </Button>
        </div>
      </div>
    </Panel>
  );
}
