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
  PlatformHomeFaqEntry,
} from './platform-console.types';
import { moveArrayItem } from './platform-console.utils';

interface FaqDrawerDraft {
  index: number | null;
  id: string;
  question: string;
  answer: string;
  answer_rich: CmsRichTextBlock;
}

export function PlatformCmsFaqsPanel({
  settings,
  saving,
  onSaveSetting,
}: PlatformCmsSettingsSectionProps) {
  const [faqs, setFaqs] = useState<PlatformHomeFaqEntry[]>(settings.home_faqs);
  const [pendingDeleteIdx, setPendingDeleteIdx] = useState<number | null>(null);
  const [drawerDraft, setDrawerDraft] = useState<FaqDrawerDraft | null>(null);
  const [drawerErrors, setDrawerErrors] = useState<{ question?: string; answer?: string }>({});

  useEffect(() => {
    setFaqs(settings.home_faqs);
  }, [settings.home_faqs]);

  const isDirty = JSON.stringify(faqs) !== JSON.stringify(settings.home_faqs);

  function openCreateDrawer() {
    setDrawerErrors({});
    setDrawerDraft({
      index: null,
      id: `faq-${Date.now()}-${faqs.length}`,
      question: '',
      answer: '',
      answer_rich: { html: '', json: null },
    });
  }

  function openEditDrawer(idx: number) {
    const item = faqs[idx];
    if (!item) return;
    setDrawerErrors({});
    setDrawerDraft({
      index: idx,
      id: item.id,
      question: item.question,
      answer: item.answer,
      answer_rich: buildRichBlock(item.answer_rich, item.answer),
    });
  }

  function handleApplyDrawer() {
    if (!drawerDraft) return;
    const nextErrors: { question?: string; answer?: string } = {};
    const q = drawerDraft.question.trim();
    const a = drawerDraft.answer.trim();
    if (q.length < 3) {
      nextErrors.question = 'Pertanyaan FAQ wajib diisi (minimal 3 karakter).';
    }
    if (a.length < 3) {
      nextErrors.answer = 'Jawaban FAQ wajib diisi (minimal 3 karakter).';
    }
    if (Object.keys(nextErrors).length > 0) {
      setDrawerErrors(nextErrors);
      return;
    }

    const nextItem: PlatformHomeFaqEntry = {
      id: drawerDraft.id.trim() || `faq-${Date.now()}`,
      question: q,
      answer: a,
      answer_rich: drawerDraft.answer_rich,
    };

    if (drawerDraft.index === null) {
      setFaqs((prev) => [...prev, nextItem]);
    } else {
      const targetIdx = drawerDraft.index;
      setFaqs((prev) => prev.map((row, i) => (i === targetIdx ? nextItem : row)));
    }
    setDrawerDraft(null);
    setDrawerErrors({});
  }

  function handleSaveAll() {
    const invalidIdx = faqs.findIndex(
      (item) => item.question.trim().length < 3 || item.answer.trim().length < 3,
    );
    if (invalidIdx !== -1) {
      toast.error(`FAQ #${invalidIdx + 1} belum lengkap. Periksa sebelum menyimpan.`);
      openEditDrawer(invalidIdx);
      return;
    }

    onSaveSetting(
      'home_faqs',
      faqs.map((f, idx) => ({
        id: f.id.trim() || `faq-${idx + 1}`,
        question: f.question.trim(),
        answer: f.answer.trim(),
        ...(f.answer_rich ? { answer_rich: f.answer_rich } : {}),
      })),
    );
  }

  return (
    <Panel
      title="FAQ Beranda (/#faq)"
      description="Atur urutan, pertanyaan, dan jawaban (dengan format teks kaya) yang tampil pada bagian FAQ di halaman Beranda."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">{faqs.length} item</Badge>
          {isDirty && <Badge tone="warn">Belum disimpan</Badge>}
          <Button
            size="sm"
            variant="secondary"
            disabled={faqs.length >= 50}
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={openCreateDrawer}
          >
            Tambah Pertanyaan
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {faqs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong bg-paper/30 px-4 py-6 text-center text-xs text-ink-mute">
            Belum ada pertanyaan FAQ kustom. Klik &ldquo;Tambah Pertanyaan&rdquo; untuk menambahkan.
          </p>
        ) : (
          faqs.map((item, idx) => {
            const previewHtml = item.answer_rich?.html?.trim()
              ? item.answer_rich.html
              : plainTextToRichHtml(item.answer);
            return (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-line bg-paper/35 p-3.5 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-forest-800">
                      FAQ #{idx + 1}
                    </span>
                    {item.answer_rich?.html && <Badge tone="forest">Rich Text</Badge>}
                  </div>
                  <p className="text-sm font-semibold text-ink">{item.question}</p>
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
                    aria-label={`Naikkan FAQ urutan ${idx + 1}`}
                    onClick={() => setFaqs((prev) => moveArrayItem(prev, idx, idx - 1))}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={idx === faqs.length - 1}
                    aria-label={`Turunkan FAQ urutan ${idx + 1}`}
                    onClick={() => setFaqs((prev) => moveArrayItem(prev, idx, idx + 1))}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    iconLeft={<Pencil className="h-3.5 w-3.5" />}
                    onClick={() => openEditDrawer(idx)}
                  >
                    Ubah
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Hapus FAQ urutan ${idx + 1}`}
                    onClick={() => setPendingDeleteIdx(idx)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                  </Button>
                </div>
              </div>
            );
          })
        )}

        <div className="flex justify-end gap-2 pt-1">
          {isDirty && (
            <Button
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => setFaqs(settings.home_faqs)}
            >
              Batalkan Perubahan
            </Button>
          )}
          <Button
            size="sm"
            iconLeft={<Save className="h-3.5 w-3.5" />}
            loading={saving}
            onClick={handleSaveAll}
          >
            Simpan Daftar FAQ
          </Button>
        </div>
      </div>

      <Drawer
        open={Boolean(drawerDraft)}
        size="md"
        title={drawerDraft?.index === null ? 'Tambah Pertanyaan FAQ' : `Ubah FAQ #${(drawerDraft?.index ?? 0) + 1}`}
        description="Gunakan format cetak tebal, daftar poin, atau tautan agar jawaban mudah dipahami pengunjung."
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
              label="Pertanyaan FAQ"
              htmlFor="faq-drawer-q"
              required
              error={drawerErrors.question}
            >
              <Input
                id="faq-drawer-q"
                placeholder="Contoh: Apakah Pawsnora gratis untuk pemilik hewan?"
                value={drawerDraft.question}
                onChange={(e) =>
                  setDrawerDraft((prev) => (prev ? { ...prev, question: e.target.value } : prev))
                }
              />
            </Field>

            <Field
              label="Jawaban FAQ"
              required
              hint="Mendukung cetak tebal, miring, daftar poin, dan tautan internal/eksternal."
              error={drawerErrors.answer}
            >
              <RichTextEditor
                key={`faq-editor-${drawerDraft.id}-${drawerDraft.index ?? 'new'}`}
                variant="mini"
                valueJson={drawerDraft.answer_rich.json}
                valueHtml={drawerDraft.answer_rich.html}
                placeholder="Tulis jawaban FAQ yang ringkas, jelas, dan membantu…"
                onChange={({ json, html }) =>
                  setDrawerDraft((prev) =>
                    prev
                      ? {
                          ...prev,
                          answer: richTextHtmlToPlainText(html),
                          answer_rich: { html, json },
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
        open={pendingDeleteIdx !== null}
        tone="danger"
        title="Hapus pertanyaan FAQ ini?"
        description={
          pendingDeleteIdx !== null
            ? `FAQ "${faqs[pendingDeleteIdx]?.question || `#${pendingDeleteIdx + 1}`}" akan dihapus dari daftar (klik Simpan Daftar FAQ untuk menerapkan).`
            : ''
        }
        confirmLabel="Ya, hapus FAQ"
        onCancel={() => setPendingDeleteIdx(null)}
        onConfirm={() => {
          if (pendingDeleteIdx !== null) {
            setFaqs((prev) => prev.filter((_, i) => i !== pendingDeleteIdx));
          }
          setPendingDeleteIdx(null);
        }}
      />
    </Panel>
  );
}
