'use client';

import { ArrowDown, ArrowUp, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RichTextEditor } from '@/components/rich-text/rich-text-editor';
import { RichTextRenderer } from '@/components/rich-text/rich-text-renderer';
import { plainTextToRichHtml, richTextHtmlToPlainText } from '@/components/rich-text/rich-text.utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { toast } from '@/stores/toast.store';
import { buildRichBlock } from './platform-cms-defaults';
import type {
  CmsRichTextBlock,
  PlatformCmsSettingsSectionProps,
  PlatformHelpGuideEntry,
  PlatformHelpGuidesContent,
} from './platform-console.types';
import { moveArrayItem } from './platform-console.utils';

type HelpGroupKey = 'business_guides' | 'pawrent_guides';

const GROUP_LABELS: Record<HelpGroupKey, string> = {
  business_guides: 'Panduan Pemilik Bisnis',
  pawrent_guides: 'Panduan Pemilik Hewan',
};

interface GuideDrawerDraft {
  group: HelpGroupKey;
  index: number | null;
  title: string;
  detail: string;
  detail_rich: CmsRichTextBlock;
}

export function PlatformCmsHelpGuidesPanel({
  settings,
  saving,
  onSaveSetting,
}: PlatformCmsSettingsSectionProps) {
  const [help, setHelp] = useState<PlatformHelpGuidesContent>(settings.help_guides);
  const [headlineError, setHeadlineError] = useState<string | undefined>(undefined);
  const [drawerDraft, setDrawerDraft] = useState<GuideDrawerDraft | null>(null);
  const [drawerErrors, setDrawerErrors] = useState<{ title?: string; detail?: string }>({});
  const [pendingDelete, setPendingDelete] = useState<{
    group: HelpGroupKey;
    idx: number;
    label: string;
  } | null>(null);

  useEffect(() => {
    setHelp(settings.help_guides);
    setHeadlineError(undefined);
  }, [settings.help_guides]);

  const isDirty = JSON.stringify(help) !== JSON.stringify(settings.help_guides);

  function moveGroupItem(group: HelpGroupKey, fromIdx: number, toIdx: number) {
    setHelp((prev) => ({
      ...prev,
      [group]: moveArrayItem(prev[group], fromIdx, toIdx),
    }));
  }

  function openCreateDrawer(group: HelpGroupKey) {
    setDrawerErrors({});
    setDrawerDraft({
      group,
      index: null,
      title: '',
      detail: '',
      detail_rich: { html: '', json: null },
    });
  }

  function openEditDrawer(group: HelpGroupKey, idx: number) {
    const item = help[group][idx];
    if (!item) return;
    setDrawerErrors({});
    setDrawerDraft({
      group,
      index: idx,
      title: item.title,
      detail: item.detail,
      detail_rich: buildRichBlock(item.detail_rich, item.detail),
    });
  }

  function handleApplyDrawer() {
    if (!drawerDraft) return;
    const nextErrors: { title?: string; detail?: string } = {};
    const title = drawerDraft.title.trim();
    const detail = drawerDraft.detail.trim();

    if (title.length < 2) {
      nextErrors.title = 'Judul panduan wajib diisi (minimal 2 karakter).';
    }
    if (detail.length < 5) {
      nextErrors.detail = 'Penjelasan panduan wajib diisi (minimal 5 karakter).';
    }
    if (Object.keys(nextErrors).length > 0) {
      setDrawerErrors(nextErrors);
      return;
    }

    const nextEntry: PlatformHelpGuideEntry = {
      title,
      detail,
      detail_rich: drawerDraft.detail_rich,
    };

    const { group, index } = drawerDraft;
    setHelp((prev) => ({
      ...prev,
      [group]:
        index === null
          ? [...prev[group], nextEntry]
          : prev[group].map((row, i) => (i === index ? nextEntry : row)),
    }));
    setDrawerDraft(null);
    setDrawerErrors({});
  }

  function handleSave() {
    if (help.headline.trim().length < 3) {
      setHeadlineError('Judul utama Pusat Bantuan minimal 3 karakter.');
      toast.error('Periksa kembali judul utama Pusat Bantuan.');
      return;
    }
    setHeadlineError(undefined);

    for (const group of ['business_guides', 'pawrent_guides'] as const) {
      const badIdx = help[group].findIndex(
        (row) => row.title.trim().length < 2 || row.detail.trim().length < 5,
      );
      if (badIdx !== -1) {
        toast.error(
          `${GROUP_LABELS[group]} #${badIdx + 1} belum lengkap. Lengkapi sebelum menyimpan.`,
        );
        openEditDrawer(group, badIdx);
        return;
      }
    }

    onSaveSetting('help_guides', {
      headline: help.headline.trim(),
      business_guides: help.business_guides.map((g) => ({
        title: g.title.trim(),
        detail: g.detail.trim(),
        ...(g.detail_rich ? { detail_rich: g.detail_rich } : {}),
      })),
      pawrent_guides: help.pawrent_guides.map((g) => ({
        title: g.title.trim(),
        detail: g.detail.trim(),
        ...(g.detail_rich ? { detail_rich: g.detail_rich } : {}),
      })),
    });
  }

  function renderGuideGroup(group: HelpGroupKey) {
    const heading = GROUP_LABELS[group];
    const list = help[group];
    return (
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold text-ink">{heading}</p>
            <Badge tone="neutral">{list.length} panduan</Badge>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={list.length >= 30}
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={() => openCreateDrawer(group)}
          >
            Tambah Panduan
          </Button>
        </div>

        {list.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line-strong bg-paper/30 px-3.5 py-4 text-center text-xs text-ink-mute">
            Belum ada panduan pada kelompok ini.
          </p>
        ) : (
          <div className="space-y-2.5">
            {list.map((g, idx) => {
              const previewHtml = g.detail_rich?.html?.trim()
                ? g.detail_rich.html
                : plainTextToRichHtml(g.detail);
              return (
                <div
                  key={`${group}-${idx}`}
                  className="flex flex-col gap-3 rounded-xl border border-line bg-paper/35 p-3.5 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-forest-800">
                        #{idx + 1}
                      </span>
                      {g.detail_rich?.html && <Badge tone="forest">Rich Text</Badge>}
                    </div>
                    <p className="text-sm font-semibold text-ink">{g.title}</p>
                    <div className="line-clamp-3 text-ink-soft">
                      <RichTextRenderer html={previewHtml} compact />
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={idx === 0}
                      aria-label={`Naikkan ${heading} urutan ${idx + 1}`}
                      onClick={() => moveGroupItem(group, idx, idx - 1)}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={idx === list.length - 1}
                      aria-label={`Turunkan ${heading} urutan ${idx + 1}`}
                      onClick={() => moveGroupItem(group, idx, idx + 1)}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<Pencil className="h-3.5 w-3.5" />}
                      onClick={() => openEditDrawer(group, idx)}
                    >
                      Ubah
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Hapus ${heading} urutan ${idx + 1}`}
                      onClick={() =>
                        setPendingDelete({
                          group,
                          idx,
                          label: g.title.trim() || `${heading} #${idx + 1}`,
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <Panel
      title="Panduan Pusat Bantuan (/help)"
      description="Kelola panduan langkah cepat bagi pemilik bisnis dan pemilik hewan dengan dukungan format teks kaya."
      actions={
        <div className="flex items-center gap-2">
          <Badge tone="neutral">
            {help.business_guides.length + help.pawrent_guides.length} total
          </Badge>
          {isDirty && <Badge tone="warn">Belum disimpan</Badge>}
        </div>
      }
    >
      <div className="space-y-5">
        <Field
          label="Judul Utama Pusat Bantuan"
          htmlFor="hlp-head"
          required
          error={headlineError}
        >
          <Input
            id="hlp-head"
            value={help.headline}
            onChange={(e) => setHelp({ ...help, headline: e.target.value })}
          />
        </Field>

        <div className="space-y-6">
          {renderGuideGroup('business_guides')}
          {renderGuideGroup('pawrent_guides')}
        </div>

        <div className="flex justify-end gap-2">
          {isDirty && (
            <Button
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setHelp(settings.help_guides);
                setHeadlineError(undefined);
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
            Simpan Pusat Bantuan
          </Button>
        </div>
      </div>

      <Drawer
        open={Boolean(drawerDraft)}
        size="md"
        title={
          drawerDraft
            ? drawerDraft.index === null
              ? `Tambah ${GROUP_LABELS[drawerDraft.group]}`
              : `Ubah ${GROUP_LABELS[drawerDraft.group]} #${drawerDraft.index + 1}`
            : ''
        }
        description="Gunakan daftar langkah atau cetak tebal agar pengguna bisa mengikuti panduan dengan cepat."
        onClose={() => setDrawerDraft(null)}
        footer={
          <>
            <Button type="button" size="sm" variant="secondary" onClick={() => setDrawerDraft(null)}>
              Batal
            </Button>
            <Button type="button" size="sm" onClick={handleApplyDrawer}>
              {drawerDraft?.index === null ? 'Tambahkan ke Daftar' : 'Terapkan Perubahan'}
            </Button>
          </>
        }
      >
        {drawerDraft && (
          <div className="space-y-4">
            <Field
              label="Judul Panduan"
              htmlFor="help-drawer-title"
              required
              error={drawerErrors.title}
            >
              <Input
                id="help-drawer-title"
                placeholder="Contoh: Cara Mengaktifkan Booking Online Cabang"
                value={drawerDraft.title}
                onChange={(e) =>
                  setDrawerDraft((prev) => (prev ? { ...prev, title: e.target.value } : prev))
                }
              />
            </Field>

            <Field
              label="Langkah / Penjelasan Panduan"
              required
              hint="Mendukung cetak tebal, miring, daftar bernomor/poin, dan tautan."
              error={drawerErrors.detail}
            >
              <RichTextEditor
                key={`help-editor-${drawerDraft.group}-${drawerDraft.index ?? 'new'}`}
                variant="mini"
                valueJson={drawerDraft.detail_rich.json}
                valueHtml={drawerDraft.detail_rich.html}
                placeholder="Tulis langkah singkat atau penjelasan panduan di sini…"
                onChange={({ json, html }) =>
                  setDrawerDraft((prev) =>
                    prev
                      ? {
                          ...prev,
                          detail: richTextHtmlToPlainText(html),
                          detail_rich: { html, json },
                        }
                      : prev,
                  )
                }
              />
            </Field>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus panduan bantuan ini?"
        description={`Panduan "${pendingDelete?.label ?? ''}" akan dihapus dari daftar (klik Simpan Pusat Bantuan untuk menerapkan).`}
        confirmLabel="Ya, hapus panduan"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            setHelp((prev) => ({
              ...prev,
              [pendingDelete.group]: prev[pendingDelete.group].filter(
                (_, i) => i !== pendingDelete.idx,
              ),
            }));
          }
          setPendingDelete(null);
        }}
      />
    </Panel>
  );
}
