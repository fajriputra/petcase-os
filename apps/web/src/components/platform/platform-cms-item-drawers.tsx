'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RichTextEditor } from '@/components/rich-text/rich-text-editor';
import { richTextHtmlToPlainText } from '@/components/rich-text/rich-text.utils';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { CMS_ICON_OPTIONS, resolveCmsIcon } from '@/lib/cms-icon.registry';
import { buildRichBlock } from './platform-cms-defaults';
import type {
  CmsRichTextBlock,
  PlatformFeatureCardItem,
  PlatformHomeModuleTabItem,
  PlatformMobileAboutPillar,
  PlatformStepCardItem,
} from './platform-console.types';
import { moveArrayItem } from './platform-console.utils';

function IconPreviewSelectField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const Icon = resolveCmsIcon(value);
  return (
    <Field label="Ikon Kartu" htmlFor={id}>
      <div className="flex items-center gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-forest-50 text-forest-700">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <Select
            id={id}
            value={value || 'Sparkles'}
            options={[...CMS_ICON_OPTIONS]}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      </div>
    </Field>
  );
}

export function PlatformCmsFeatureCardDrawer({
  open,
  title,
  initialItem,
  onClose,
  onApply,
}: {
  open: boolean;
  title: string;
  initialItem: PlatformFeatureCardItem | null;
  onClose: () => void;
  onApply: (item: PlatformFeatureCardItem) => void;
}) {
  const [draft, setDraft] = useState<PlatformFeatureCardItem>({
    id: '',
    badge: '',
    title: '',
    description: '',
    icon_key: 'Sparkles',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open && initialItem) {
      setDraft({ ...initialItem });
      setErrors({});
    }
  }, [open, initialItem]);

  function handleApply() {
    const nextErrors: Record<string, string> = {};
    if (draft.title.trim().length < 2) nextErrors.title = 'Judul kartu minimal 2 karakter.';
    if (draft.description.trim().length < 5) {
      nextErrors.description = 'Deskripsi kartu minimal 5 karakter.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    onApply({
      id: draft.id.trim() || `card-${Date.now()}`,
      badge: draft.badge.trim(),
      title: draft.title.trim(),
      description: draft.description.trim(),
      icon_key: draft.icon_key || 'Sparkles',
    });
  }

  return (
    <Drawer
      open={open}
      size="md"
      title={title}
      description="Ubah ikon, label singkat, judul, dan deskripsi kartu lalu klik Terapkan."
      onClose={onClose}
      footer={
        <>
          <Button type="button" size="sm" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="button" size="sm" onClick={handleApply}>
            Terapkan Kartu
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <IconPreviewSelectField
          id="fc-icon"
          value={draft.icon_key}
          onChange={(icon_key) => setDraft((p) => ({ ...p, icon_key }))}
        />
        <Field label="Label Badge (opsional)" htmlFor="fc-badge">
          <Input
            id="fc-badge"
            placeholder="Contoh: Inti, Anti-Selisih, UU PDP"
            value={draft.badge}
            onChange={(e) => setDraft((p) => ({ ...p, badge: e.target.value }))}
          />
        </Field>
        <Field label="Judul Kartu" htmlFor="fc-title" required error={errors.title}>
          <Input
            id="fc-title"
            value={draft.title}
            onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
          />
        </Field>
        <Field label="Deskripsi Singkat" htmlFor="fc-desc" required error={errors.description}>
          <Textarea
            id="fc-desc"
            rows={4}
            value={draft.description}
            onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
          />
        </Field>
      </div>
    </Drawer>
  );
}

export function PlatformCmsStepCardDrawer({
  open,
  title,
  initialItem,
  onClose,
  onApply,
}: {
  open: boolean;
  title: string;
  initialItem: PlatformStepCardItem | null;
  onClose: () => void;
  onApply: (item: PlatformStepCardItem) => void;
}) {
  const [draft, setDraft] = useState<PlatformStepCardItem>({
    step: '01',
    title: '',
    description: '',
    icon_key: 'Sparkles',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open && initialItem) {
      setDraft({ ...initialItem });
      setErrors({});
    }
  }, [open, initialItem]);

  function handleApply() {
    const nextErrors: Record<string, string> = {};
    if (draft.step.trim().length < 1) nextErrors.step = 'Nomor langkah wajib diisi (mis. 01).';
    if (draft.title.trim().length < 2) nextErrors.title = 'Judul langkah minimal 2 karakter.';
    if (draft.description.trim().length < 5) {
      nextErrors.description = 'Penjelasan langkah minimal 5 karakter.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    onApply({
      step: draft.step.trim(),
      title: draft.title.trim(),
      description: draft.description.trim(),
      icon_key: draft.icon_key || 'Sparkles',
    });
  }

  return (
    <Drawer
      open={open}
      size="md"
      title={title}
      description="Atur nomor urutan, ikon, judul, dan penjelasan singkat langkah."
      onClose={onClose}
      footer={
        <>
          <Button type="button" size="sm" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="button" size="sm" onClick={handleApply}>
            Terapkan Langkah
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Kode Langkah" htmlFor="st-step" required error={errors.step}>
            <Input
              id="st-step"
              placeholder="01"
              value={draft.step}
              onChange={(e) => setDraft((p) => ({ ...p, step: e.target.value }))}
            />
          </Field>
          <div className="sm:col-span-2">
            <IconPreviewSelectField
              id="st-icon"
              value={draft.icon_key}
              onChange={(icon_key) => setDraft((p) => ({ ...p, icon_key }))}
            />
          </div>
        </div>
        <Field label="Judul Langkah" htmlFor="st-title" required error={errors.title}>
          <Input
            id="st-title"
            value={draft.title}
            onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
          />
        </Field>
        <Field label="Penjelasan Langkah" htmlFor="st-desc" required error={errors.description}>
          <Textarea
            id="st-desc"
            rows={4}
            value={draft.description}
            onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
          />
        </Field>
      </div>
    </Drawer>
  );
}

export function PlatformCmsPillarDrawer({
  open,
  title,
  initialItem,
  onClose,
  onApply,
}: {
  open: boolean;
  title: string;
  initialItem: PlatformMobileAboutPillar | null;
  onClose: () => void;
  onApply: (item: PlatformMobileAboutPillar) => void;
}) {
  const [draft, setDraft] = useState<{
    id: string;
    title: string;
    icon_key: string;
    description: string;
    description_rich: CmsRichTextBlock;
  }>({
    id: '',
    title: '',
    icon_key: 'HeartHandshake',
    description: '',
    description_rich: { html: '', json: null },
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open && initialItem) {
      setDraft({
        id: initialItem.id,
        title: initialItem.title,
        icon_key: initialItem.icon_key || 'HeartHandshake',
        description: initialItem.description,
        description_rich: buildRichBlock(initialItem.description_rich, initialItem.description),
      });
      setErrors({});
    }
  }, [open, initialItem]);

  function handleApply() {
    const nextErrors: Record<string, string> = {};
    if (draft.title.trim().length < 2) nextErrors.title = 'Judul pilar minimal 2 karakter.';
    if (draft.description.trim().length < 5) {
      nextErrors.description = 'Deskripsi pilar minimal 5 karakter.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    onApply({
      id: draft.id.trim() || `pillar-${Date.now()}`,
      title: draft.title.trim(),
      icon_key: draft.icon_key || 'HeartHandshake',
      description: draft.description.trim(),
      description_rich: draft.description_rich,
    });
  }

  return (
    <Drawer
      open={open}
      size="md"
      title={title}
      description="Pilar ini tampil pada halaman Tentang Pawsnora di Aplikasi Mobile Pawrents."
      onClose={onClose}
      footer={
        <>
          <Button type="button" size="sm" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="button" size="sm" onClick={handleApply}>
            Terapkan Pilar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <IconPreviewSelectField
          id="pl-icon"
          value={draft.icon_key}
          onChange={(icon_key) => setDraft((p) => ({ ...p, icon_key }))}
        />
        <Field label="Judul Pilar" htmlFor="pl-title" required error={errors.title}>
          <Input
            id="pl-title"
            value={draft.title}
            onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
          />
        </Field>
        <Field
          label="Deskripsi Pilar"
          required
          hint="Mendukung cetak tebal, miring, daftar poin, dan tautan."
          error={errors.description}
        >
          <RichTextEditor
            key={`pillar-ed-${draft.id}`}
            variant="mini"
            valueJson={draft.description_rich.json}
            valueHtml={draft.description_rich.html}
            placeholder="Jelaskan nilai atau pilar utama Pawsnora bagi pemilik anabul…"
            onChange={({ json, html }) =>
              setDraft((prev) => ({
                ...prev,
                description: richTextHtmlToPlainText(html),
                description_rich: { html, json },
              }))
            }
          />
        </Field>
      </div>
    </Drawer>
  );
}

export function PlatformCmsModuleTabDrawer({
  open,
  title,
  initialItem,
  onClose,
  onApply,
}: {
  open: boolean;
  title: string;
  initialItem: PlatformHomeModuleTabItem | null;
  onClose: () => void;
  onApply: (item: PlatformHomeModuleTabItem) => void;
}) {
  const [draft, setDraft] = useState<
    Omit<PlatformHomeModuleTabItem, 'summary_rich'> & { summary_rich: CmsRichTextBlock }
  >({
    id: '',
    label: '',
    icon_key: 'Store',
    headline: '',
    summary: '',
    summary_rich: { html: '', json: null },
    bullets: [],
    preview_title: '',
    preview_badge: '',
    preview_metrics: [],
    preview_rows: [],
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open && initialItem) {
      setDraft({
        ...initialItem,
        icon_key: initialItem.icon_key || 'Store',
        summary_rich: buildRichBlock(initialItem.summary_rich, initialItem.summary),
        bullets: [...initialItem.bullets],
        preview_metrics: initialItem.preview_metrics.map((m) => ({ ...m })),
        preview_rows: initialItem.preview_rows.map((r) => ({ ...r })),
      });
      setErrors({});
    }
  }, [open, initialItem]);

  function handleApply() {
    const nextErrors: Record<string, string> = {};
    if (draft.label.trim().length < 2) nextErrors.label = 'Nama tab modul minimal 2 karakter.';
    if (draft.headline.trim().length < 4) nextErrors.headline = 'Judul modul minimal 4 karakter.';
    if (draft.summary.trim().length < 10) {
      nextErrors.summary = 'Ringkasan modul minimal 10 karakter.';
    }
    const cleanBullets = draft.bullets.map((b) => b.trim()).filter(Boolean);
    if (cleanBullets.length === 0) {
      nextErrors.bullets = 'Tambahkan minimal 1 poin keunggulan modul.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onApply({
      id: draft.id.trim() || `mod-${Date.now()}`,
      label: draft.label.trim(),
      icon_key: draft.icon_key || 'Store',
      headline: draft.headline.trim(),
      summary: draft.summary.trim(),
      summary_rich: draft.summary_rich,
      bullets: cleanBullets,
      preview_title: draft.preview_title.trim() || draft.label.trim(),
      preview_badge: draft.preview_badge.trim() || 'Live',
      preview_metrics: draft.preview_metrics
        .map((m) => ({ label: m.label.trim(), value: m.value.trim() }))
        .filter((m) => m.label && m.value),
      preview_rows: draft.preview_rows
        .map((r) => ({
          title: r.title.trim(),
          detail: r.detail.trim(),
          status: r.status.trim(),
        }))
        .filter((r) => r.title),
    });
  }

  return (
    <Drawer
      open={open}
      size="lg"
      title={title}
      description="Atur konten tab modul showcase beserta kartu pratinjau metrik & aktivitas di Beranda B2B."
      onClose={onClose}
      footer={
        <>
          <Button type="button" size="sm" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="button" size="sm" onClick={handleApply}>
            Terapkan Tab Modul
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Label Tab Modul" htmlFor="mod-label" required error={errors.label}>
            <Input
              id="mod-label"
              placeholder="Contoh: Kasir POS & Stok"
              value={draft.label}
              onChange={(e) => setDraft((p) => ({ ...p, label: e.target.value }))}
            />
          </Field>
          <IconPreviewSelectField
            id="mod-icon"
            value={draft.icon_key}
            onChange={(icon_key) => setDraft((p) => ({ ...p, icon_key }))}
          />
        </div>

        <Field label="Judul Utama Modul" htmlFor="mod-head" required error={errors.headline}>
          <Input
            id="mod-head"
            value={draft.headline}
            onChange={(e) => setDraft((p) => ({ ...p, headline: e.target.value }))}
          />
        </Field>

        <Field
          label="Ringkasan Modul"
          required
          hint="Editor ringkas (tebal, miring, garis bawah, tautan) untuk paragraf pembuka modul."
          error={errors.summary}
        >
          <RichTextEditor
            key={`mod-summary-${draft.id}`}
            variant="inline"
            valueJson={draft.summary_rich.json}
            valueHtml={draft.summary_rich.html}
            placeholder="Jelaskan manfaat utama modul ini bagi operasional bisnis pet care…"
            onChange={({ json, html }) =>
              setDraft((prev) => ({
                ...prev,
                summary: richTextHtmlToPlainText(html),
                summary_rich: { html, json },
              }))
            }
          />
        </Field>

        {/* Dynamic Bullets */}
        <div className="space-y-2 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink">
              Poin Keunggulan Modul ({draft.bullets.length})
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={draft.bullets.length >= 10}
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setDraft((p) => ({ ...p, bullets: [...p.bullets, ''] }))}
            >
              Tambah Poin
            </Button>
          </div>
          {errors.bullets && <p className="text-xs font-medium text-danger-600">{errors.bullets}</p>}
          <div className="space-y-2">
            {draft.bullets.map((bullet, idx) => (
              <div key={`mod-b-${idx}`} className="flex items-center gap-1.5">
                <Input
                  value={bullet}
                  placeholder={`Poin keunggulan #${idx + 1}…`}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      bullets: p.bullets.map((b, i) => (i === idx ? e.target.value : b)),
                    }))
                  }
                  className="flex-1"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={idx === 0}
                  aria-label="Naikkan poin"
                  onClick={() =>
                    setDraft((p) => ({ ...p, bullets: moveArrayItem(p.bullets, idx, idx - 1) }))
                  }
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={idx === draft.bullets.length - 1}
                  aria-label="Turunkan poin"
                  onClick={() =>
                    setDraft((p) => ({ ...p, bullets: moveArrayItem(p.bullets, idx, idx + 1) }))
                  }
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label="Hapus poin"
                  onClick={() =>
                    setDraft((p) => ({ ...p, bullets: p.bullets.filter((_, i) => i !== idx) }))
                  }
                >
                  <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                </Button>
              </div>
            ))}
          </div>
        </div>

        {/* Preview Card Metadata */}
        <div className="space-y-3 border-t border-line pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
            Panel Pratinjau Antarmuka (Sisi Kanan Showcase)
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Judul Kartu Pratinjau" htmlFor="mod-pv-title">
              <Input
                id="mod-pv-title"
                placeholder="Contoh: Shift Kasir Pagi · Cabang Kemang"
                value={draft.preview_title}
                onChange={(e) => setDraft((p) => ({ ...p, preview_title: e.target.value }))}
              />
            </Field>
            <Field label="Badge Status Pratinjau" htmlFor="mod-pv-badge">
              <Input
                id="mod-pv-badge"
                placeholder="Contoh: Sinkron Real-Time"
                value={draft.preview_badge}
                onChange={(e) => setDraft((p) => ({ ...p, preview_badge: e.target.value }))}
              />
            </Field>
          </div>

          {/* Preview Metrics */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink">
                Metrik Ringkas ({draft.preview_metrics.length}/4)
              </span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={draft.preview_metrics.length >= 4}
                iconLeft={<Plus className="h-3.5 w-3.5" />}
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    preview_metrics: [...p.preview_metrics, { label: '', value: '' }],
                  }))
                }
              >
                Tambah Metrik
              </Button>
            </div>
            {draft.preview_metrics.map((metric, idx) => (
              <div key={`mod-m-${idx}`} className="flex items-center gap-2">
                <Input
                  placeholder="Label (mis. Omzet Hari Ini)"
                  value={metric.label}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      preview_metrics: p.preview_metrics.map((m, i) =>
                        i === idx ? { ...m, label: e.target.value } : m,
                      ),
                    }))
                  }
                  className="flex-1"
                />
                <Input
                  placeholder="Nilai (mis. Rp 8,4 jt)"
                  value={metric.value}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      preview_metrics: p.preview_metrics.map((m, i) =>
                        i === idx ? { ...m, value: e.target.value } : m,
                      ),
                    }))
                  }
                  className="w-40"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label="Hapus metrik"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      preview_metrics: p.preview_metrics.filter((_, i) => i !== idx),
                    }))
                  }
                >
                  <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                </Button>
              </div>
            ))}
          </div>

          {/* Preview Rows */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink">
                Baris Aktivitas Contoh ({draft.preview_rows.length}/5)
              </span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={draft.preview_rows.length >= 5}
                iconLeft={<Plus className="h-3.5 w-3.5" />}
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    preview_rows: [...p.preview_rows, { title: '', detail: '', status: '' }],
                  }))
                }
              >
                Tambah Baris
              </Button>
            </div>
            {draft.preview_rows.map((row, idx) => (
              <div
                key={`mod-r-${idx}`}
                className="grid gap-2 rounded-lg border border-line bg-paper/35 p-2.5 sm:grid-cols-2"
              >
                <Input
                  placeholder="Judul baris…"
                  value={row.title}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      preview_rows: p.preview_rows.map((r, i) =>
                        i === idx ? { ...r, title: e.target.value } : r,
                      ),
                    }))
                  }
                />
                <Input
                  placeholder="Detail singkat…"
                  value={row.detail}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      preview_rows: p.preview_rows.map((r, i) =>
                        i === idx ? { ...r, detail: e.target.value } : r,
                      ),
                    }))
                  }
                />
                <Input
                  placeholder="Status"
                  value={row.status}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      preview_rows: p.preview_rows.map((r, i) =>
                        i === idx ? { ...r, status: e.target.value } : r,
                      ),
                    }))
                  }
                />
                <div className="flex items-center justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label="Hapus baris pratinjau"
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        preview_rows: p.preview_rows.filter((_, i) => i !== idx),
                      }))
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Drawer>
  );
}
