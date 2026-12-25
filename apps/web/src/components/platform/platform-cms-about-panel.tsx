'use client';

import { Save } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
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

  return (
    <Panel title="Halaman Tentang Pawsnora (/about)">
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Label Atas (Eyebrow)" htmlFor="ab-eye">
            <Input
              id="ab-eye"
              value={about.eyebrow}
              onChange={(e) => setAbout({ ...about, eyebrow: e.target.value })}
            />
          </Field>
          <Field label="Judul Utama" htmlFor="ab-head">
            <Input
              id="ab-head"
              value={about.headline}
              onChange={(e) => setAbout({ ...about, headline: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Paragraf Pembuka" htmlFor="ab-lead">
          <Textarea
            id="ab-lead"
            rows={3}
            value={about.lead}
            onChange={(e) => setAbout({ ...about, lead: e.target.value })}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Deskripsi Mitra Bisnis (B2B)" htmlFor="ab-b2b">
            <Textarea
              id="ab-b2b"
              rows={3}
              value={about.b2b_description}
              onChange={(e) => setAbout({ ...about, b2b_description: e.target.value })}
            />
          </Field>
          <Field label="Deskripsi Pemilik Hewan (B2C)" htmlFor="ab-b2c">
            <Textarea
              id="ab-b2c"
              rows={3}
              value={about.b2c_description}
              onChange={(e) => setAbout({ ...about, b2c_description: e.target.value })}
            />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button
            size="sm"
            iconLeft={<Save className="h-3.5 w-3.5" />}
            loading={saving}
            onClick={() => onSaveSetting('about_content', about)}
          >
            Simpan Halaman Tentang
          </Button>
        </div>
      </div>
    </Panel>
  );
}
