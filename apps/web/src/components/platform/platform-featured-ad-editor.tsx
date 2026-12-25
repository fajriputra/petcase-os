'use client';

import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CheckboxField, Field, Input } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import type { PlatformFeaturedAdEditorProps } from './platform-console.types';

export function PlatformFeaturedAdEditor({
  draft,
  saving,
  onChange,
  onCancel,
  onSave,
}: PlatformFeaturedAdEditorProps) {
  return (
    <Panel
      title={`Atur Mitra Unggulan: ${draft.branchLabel}`}
      description="Slot Mitra Unggulan menampilkan lencana khusus dan memprioritaskan cabang di hasil pencarian Direktori Publik."
    >
      <div className="space-y-4">
        <CheckboxField
          name="plat-featured"
          label="Aktifkan sebagai Mitra Unggulan (Featured Ads)"
          checked={draft.isFeatured}
          onChange={(e) => onChange({ ...draft, isFeatured: e.target.checked })}
        />
        {draft.isFeatured && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tagline promosi singkat" htmlFor="plat-feat-tag">
              <Input
                id="plat-feat-tag"
                placeholder="Contoh: Diskon vaksinasi 20% bulan ini!"
                value={draft.tagline}
                onChange={(e) => onChange({ ...draft, tagline: e.target.value })}
              />
            </Field>
            <Field label="Berlaku sampai tanggal (opsional)" htmlFor="plat-feat-until">
              <Input
                id="plat-feat-until"
                type="date"
                value={draft.until}
                onChange={(e) => onChange({ ...draft, until: e.target.value })}
              />
            </Field>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            Batal
          </Button>
          <Button
            size="sm"
            iconLeft={<Save className="h-3.5 w-3.5" />}
            loading={saving}
            onClick={onSave}
          >
            Simpan Status Unggulan
          </Button>
        </div>
      </div>
    </Panel>
  );
}
