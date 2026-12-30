'use client';

import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { toast } from '@/stores/toast.store';
import type {
  PlatformAboutContent,
  PlatformCmsSettingsSectionProps,
} from './platform-console.types';

export function PlatformCmsAboutPanel({
  settings,
  saving,
  onSaveSetting,
}: PlatformCmsSettingsSectionProps) {
  const [about, setAbout] = useState<PlatformAboutContent>(settings.about_content);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setAbout(settings.about_content);
    setErrors({});
  }, [settings.about_content]);

  const isDirty = JSON.stringify(about) !== JSON.stringify(settings.about_content);

  function handleSave() {
    const nextErrors: Record<string, string> = {};
    if (about.eyebrow.trim().length < 2) nextErrors.eyebrow = 'Eyebrow minimal 2 karakter.';
    if (about.headline.trim().length < 5) nextErrors.headline = 'Judul utama minimal 5 karakter.';
    if (about.lead.trim().length < 10) nextErrors.lead = 'Paragraf pembuka minimal 10 karakter.';
    if (about.b2b_title.trim().length < 2) nextErrors.b2b_title = 'Judul kartu B2B wajib diisi.';
    if (about.b2b_description.trim().length < 10) {
      nextErrors.b2b_description = 'Deskripsi B2B minimal 10 karakter.';
    }
    if (about.b2c_title.trim().length < 2) nextErrors.b2c_title = 'Judul kartu B2C wajib diisi.';
    if (about.b2c_description.trim().length < 10) {
      nextErrors.b2c_description = 'Deskripsi B2C minimal 10 karakter.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error('Periksa kembali kolom Halaman Tentang yang belum valid.');
      return;
    }

    setErrors({});
    onSaveSetting('about_content', about);
  }

  return (
    <Panel
      title="Halaman Tentang Pawsnora (/about)"
      description="Atur narasi pengenalan platform untuk mitra bisnis (B2B) dan pemilik hewan (B2C)."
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

        <Field label="Paragraf Pembuka" htmlFor="ab-lead" required error={errors.lead}>
          <Textarea
            id="ab-lead"
            rows={3}
            value={about.lead}
            onChange={(e) => setAbout({ ...about, lead: e.target.value })}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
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
              htmlFor="ab-b2b"
              required
              error={errors.b2b_description}
            >
              <Textarea
                id="ab-b2b"
                rows={3}
                value={about.b2b_description}
                onChange={(e) => setAbout({ ...about, b2b_description: e.target.value })}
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
              htmlFor="ab-b2c"
              required
              error={errors.b2c_description}
            >
              <Textarea
                id="ab-b2c"
                rows={3}
                value={about.b2c_description}
                onChange={(e) => setAbout({ ...about, b2c_description: e.target.value })}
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
                setAbout(settings.about_content);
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
