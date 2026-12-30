'use client';

import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { toast } from '@/stores/toast.store';
import type {
  PlatformCmsSettingsSectionProps,
  PlatformHomeFaqEntry,
} from './platform-console.types';
import { moveArrayItem } from './platform-console.utils';

export function PlatformCmsFaqsPanel({
  settings,
  saving,
  onSaveSetting,
}: PlatformCmsSettingsSectionProps) {
  const [faqs, setFaqs] = useState<PlatformHomeFaqEntry[]>(settings.home_faqs);
  const [rowErrors, setRowErrors] = useState<Record<number, { question?: string; answer?: string }>>(
    {},
  );
  const [pendingDeleteIdx, setPendingDeleteIdx] = useState<number | null>(null);

  useEffect(() => {
    setFaqs(settings.home_faqs);
    setRowErrors({});
  }, [settings.home_faqs]);

  const isDirty = JSON.stringify(faqs) !== JSON.stringify(settings.home_faqs);

  function handleSave() {
    const nextErrors: Record<number, { question?: string; answer?: string }> = {};
    faqs.forEach((item, idx) => {
      const qErr =
        item.question.trim().length < 3 ? 'Pertanyaan FAQ wajib diisi (minimal 3 karakter).' : undefined;
      const aErr =
        item.answer.trim().length < 3 ? 'Jawaban FAQ wajib diisi (minimal 3 karakter).' : undefined;
      if (qErr || aErr) {
        nextErrors[idx] = { question: qErr, answer: aErr };
      }
    });

    if (Object.keys(nextErrors).length > 0) {
      setRowErrors(nextErrors);
      toast.error('Lengkapi atau hapus kartu FAQ yang masih kosong sebelum menyimpan.');
      return;
    }

    setRowErrors({});
    onSaveSetting(
      'home_faqs',
      faqs.map((f, idx) => ({
        id: f.id.trim() || `faq-${idx + 1}`,
        question: f.question.trim(),
        answer: f.answer.trim(),
      })),
    );
  }

  return (
    <Panel
      title="FAQ Beranda (/#faq)"
      description="Atur urutan dan isi pertanyaan umum yang tampil pada bagian FAQ di halaman Beranda."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">{faqs.length} item</Badge>
          {isDirty && <Badge tone="warn">Belum disimpan</Badge>}
          <Button
            size="sm"
            variant="secondary"
            disabled={faqs.length >= 50}
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={() => {
              setRowErrors({});
              setFaqs((prev) => [
                ...prev,
                { id: `faq-${Date.now()}-${prev.length}`, question: '', answer: '' },
              ]);
            }}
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
            const err = rowErrors[idx];
            return (
              <div
                key={item.id}
                className="space-y-2.5 rounded-xl border border-line bg-paper/35 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-forest-800">
                    FAQ #{idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={idx === 0}
                      aria-label={`Naikkan FAQ urutan ${idx + 1}`}
                      onClick={() => {
                        setRowErrors({});
                        setFaqs((prev) => moveArrayItem(prev, idx, idx - 1));
                      }}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={idx === faqs.length - 1}
                      aria-label={`Turunkan FAQ urutan ${idx + 1}`}
                      onClick={() => {
                        setRowErrors({});
                        setFaqs((prev) => moveArrayItem(prev, idx, idx + 1));
                      }}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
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
                <div>
                  <Input
                    placeholder="Pertanyaan FAQ…"
                    value={item.question}
                    aria-invalid={Boolean(err?.question)}
                    onChange={(e) => {
                      setFaqs((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, question: e.target.value } : row,
                        ),
                      );
                    }}
                  />
                  {err?.question && (
                    <p className="mt-1 text-xs font-medium text-danger-600">{err.question}</p>
                  )}
                </div>
                <div>
                  <Textarea
                    rows={2}
                    placeholder="Jawaban singkat & jelas…"
                    value={item.answer}
                    aria-invalid={Boolean(err?.answer)}
                    onChange={(e) => {
                      setFaqs((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, answer: e.target.value } : row,
                        ),
                      );
                    }}
                  />
                  {err?.answer && (
                    <p className="mt-1 text-xs font-medium text-danger-600">{err.answer}</p>
                  )}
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
              onClick={() => {
                setFaqs(settings.home_faqs);
                setRowErrors({});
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
            Simpan Daftar FAQ
          </Button>
        </div>
      </div>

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
            setRowErrors({});
          }
          setPendingDeleteIdx(null);
        }}
      />
    </Panel>
  );
}
