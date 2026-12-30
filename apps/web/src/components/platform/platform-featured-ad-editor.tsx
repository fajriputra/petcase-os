'use client';

import { Award, CalendarClock, MapPin } from 'lucide-react';
import { Alert } from '@/components/ui/feedback';
import { CheckboxField, Field, Input } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import type { PlatformFeaturedAdEditorProps } from './platform-console.types';
import { formatRemainingCountdown, getTodayWibDateInput } from './platform-console.utils';

export function PlatformFeaturedAdEditor({
  draft,
  saving,
  error,
  onChange,
}: PlatformFeaturedAdEditorProps) {
  const minDate = getTodayWibDateInput();
  const countdown =
    draft.isFeatured && draft.until
      ? formatRemainingCountdown(`${draft.until}T23:59:59+07:00`)
      : null;

  return (
    <div className="space-y-5">
      <p className="text-xs leading-relaxed text-ink-soft">
        Slot <strong>Mitra Unggulan</strong> menampilkan lencana khusus dan memprioritaskan cabang
        di urutan atas hasil pencarian Direktori Publik &amp; Beranda.
      </p>

      {error && <Alert tone="danger">{error}</Alert>}

      <CheckboxField
        name="plat-featured"
        label="Aktifkan sebagai Mitra Unggulan (Featured Ads)"
        description="Cabang akan memperoleh sorotan khusus pada kartu direktori publik."
        checked={draft.isFeatured}
        disabled={saving}
        onChange={(e) => onChange({ ...draft, isFeatured: e.target.checked })}
      />

      {draft.isFeatured ? (
        <div className="space-y-4">
          <Field
            label="Tagline promosi singkat"
            htmlFor="plat-feat-tag"
            hint={`${draft.tagline.length}/180 karakter — tampil pada kartu direktori cabang.`}
          >
            <Input
              id="plat-feat-tag"
              maxLength={180}
              disabled={saving}
              placeholder="Contoh: Diskon vaksinasi 20% bulan ini!"
              value={draft.tagline}
              onChange={(e) => onChange({ ...draft, tagline: e.target.value.slice(0, 180) })}
            />
          </Field>

          <Field
            label="Berlaku sampai tanggal (opsional, akhir hari WIB)"
            htmlFor="plat-feat-until"
            hint="Kosongkan jika promosi berlaku tanpa batas tanggal otomatis."
          >
            <Input
              id="plat-feat-until"
              type="date"
              min={minDate}
              disabled={saving}
              value={draft.until}
              onChange={(e) => onChange({ ...draft, until: e.target.value })}
            />
          </Field>

          {/* Pratinjau Langsung Lencana Mitra Unggulan */}
          <div className="rounded-xl border border-ochre-300 bg-ochre-50/40 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ochre-800">
              Pratinjau Lencana Direktori Publik
            </p>
            <div className="mt-2.5 rounded-lg border border-line bg-white p-3.5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{draft.branchLabel}</p>
                <Badge tone="ochre">
                  <Award className="mr-1 inline h-3 w-3" aria-hidden="true" />
                  Mitra Unggulan
                </Badge>
              </div>
              <p className="mt-1 inline-flex items-center gap-1 text-xs text-ink-soft">
                <MapPin className="h-3 w-3 text-ink-mute" aria-hidden="true" />
                <span>{draft.cityLabel || 'Lokasi cabang publik'}</span>
              </p>
              {draft.tagline.trim() && (
                <p className="mt-2 rounded-md border border-ochre-200 bg-ochre-50/70 px-2.5 py-1.5 text-xs font-medium text-ochre-900">
                  &ldquo;{draft.tagline.trim()}&rdquo;
                </p>
              )}
              {countdown && (
                <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-ink-mute">
                  <CalendarClock className="h-3 w-3" aria-hidden="true" />
                  <span>
                    Berlaku s.d. {draft.until} (23:59 WIB) · {countdown.label}
                  </span>
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <Alert tone="info">
          Menonaktifkan Mitra Unggulan akan menghapus lencana promosi, tagline, dan tanggal masa
          berlaku cabang ini dari Direktori Publik.
        </Alert>
      )}
    </div>
  );
}
