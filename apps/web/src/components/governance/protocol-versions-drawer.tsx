'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Calendar, CheckSquare, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { PROTOCOL_CATEGORY_META } from './governance.constants';
import type { ClinicalProtocolItem, ClinicalProtocolVersionItem } from './governance.types';

function renderProtocolContent(content: Record<string, unknown>) {
  const summary = typeof content.summary === 'string' ? content.summary.trim() : '';
  const steps = Array.isArray(content.steps)
    ? content.steps.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    : [];
  const notes = typeof content.notes === 'string' ? content.notes.trim() : '';

  const hasStructured = Boolean(summary || steps.length > 0 || notes);

  if (hasStructured) {
    return (
      <div className="mt-2.5 space-y-2.5 text-xs">
        {summary && (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
              Ringkasan SOP
            </p>
            <p className="mt-0.5 whitespace-pre-wrap leading-relaxed text-ink">{summary}</p>
          </div>
        )}
        {steps.length > 0 && (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
              Langkah-Langkah Checklist ({steps.length})
            </p>
            <ol className="mt-1 space-y-1">
              {steps.map((step, i) => (
                <li key={`${i}-${step.slice(0, 12)}`} className="flex items-start gap-2 text-ink">
                  <CheckSquare
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700"
                    aria-hidden="true"
                  />
                  <span className="leading-relaxed">
                    <span className="font-semibold text-forest-800">{i + 1}.</span> {step}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {notes && (
          <div className="rounded-lg bg-paper/55 px-3 py-2 text-ink-soft">
            <span className="font-semibold text-ink">Catatan Klinis: </span>
            <span className="whitespace-pre-wrap">{notes}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <pre className="mt-2.5 overflow-x-auto rounded-lg border border-line bg-paper/45 p-2.5 font-mono text-[11px] text-ink-soft">
      {JSON.stringify(content, null, 2)}
    </pre>
  );
}

export function ProtocolVersionsDrawer({
  protocol,
  orgId,
  canManage,
  onClose,
}: {
  protocol: ClinicalProtocolItem | null;
  orgId: string;
  canManage: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [publishMode, setPublishMode] = useState(false);

  const [effectiveFrom, setEffectiveFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState('');
  const [steps, setSteps] = useState<string[]>(['']);
  const [notes, setNotes] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (protocol) {
      setPublishMode(false);
      setEffectiveFrom(new Date().toISOString().slice(0, 10));
      setSummary('');
      setSteps(['']);
      setNotes('');
      setTouched(false);
    }
  }, [protocol?.id]);

  const cleanedSteps = steps.map((s) => s.trim()).filter(Boolean);
  const hasContent = summary.trim().length > 0 || cleanedSteps.length > 0 || notes.trim().length > 0;
  const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom.trim());

  const publishMutation = useMutation({
    mutationFn: () => {
      if (!protocol) throw new Error('Protokol tidak dipilih.');
      return apiRequest<ClinicalProtocolVersionItem>(
        `/clinical-protocols/${protocol.id}/versions`,
        {
          method: 'POST',
          organizationId: orgId,
          body: {
            effective_from: effectiveFrom.trim(),
            content_json: {
              summary: summary.trim(),
              steps: cleanedSteps,
              notes: notes.trim() || undefined,
            },
          },
        },
      );
    },
    onSuccess: async () => {
      toast.success(
        'Versi SOP baru berhasil diterbitkan. Versi aktif sebelumnya otomatis dipensiunkan.',
      );
      setPublishMode(false);
      setSummary('');
      setSteps(['']);
      setNotes('');
      setTouched(false);
      await qc.invalidateQueries({ queryKey: ['clinical-protocols', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menerbitkan versi SOP baru.')),
  });

  const catMeta = protocol
    ? (PROTOCOL_CATEGORY_META[protocol.category] ?? {
        label: protocol.category,
        tone: 'forest' as const,
      })
    : null;

  return (
    <Drawer
      open={Boolean(protocol)}
      onClose={() => !publishMutation.isPending && onClose()}
      size="lg"
      title={protocol ? `${protocol.code} — ${protocol.title}` : 'Versi Protokol & SOP'}
      description="Baca riwayat versi SOP atau terbitkan revisi baru. Menerbitkan versi baru otomatis memensiunkan versi aktif sebelumnya."
      footer={
        publishMode ? (
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={publishMutation.isPending}
              onClick={() => {
                setPublishMode(false);
                setTouched(false);
              }}
            >
              Kembali ke Daftar Versi
            </Button>
            <Button
              type="button"
              loading={publishMutation.isPending}
              iconLeft={<Plus className="h-4 w-4" />}
              onClick={() => {
                setTouched(true);
                if (!dateValid || !hasContent) return;
                publishMutation.mutate();
              }}
            >
              Terbitkan Versi Baru
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="secondary" onClick={onClose}>
              Tutup
            </Button>
            {canManage && (
              <Button
                type="button"
                iconLeft={<Plus className="h-4 w-4" />}
                onClick={() => setPublishMode(true)}
              >
                Terbitkan Versi Baru
              </Button>
            )}
          </>
        )
      }
    >
      {protocol && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 border-b border-line pb-3">
            {catMeta && <Badge tone={catMeta.tone}>{catMeta.label}</Badge>}
            <Badge tone={protocol.is_active ? 'ok' : 'neutral'}>
              {protocol.is_active ? 'Protokol Aktif' : 'Protokol Nonaktif'}
            </Badge>
            <span className="text-xs text-ink-mute">
              {protocol.versions.length} versi tersimpan
            </span>
          </div>

          {publishMode ? (
            <div className="space-y-4">
              <Field
                label="Tanggal Efektif Berlaku"
                htmlFor="proto-ver-eff"
                required
                error={touched && !dateValid ? 'Pilih tanggal efektif yang valid.' : undefined}
              >
                <Input
                  id="proto-ver-eff"
                  type="date"
                  hasError={touched && !dateValid}
                  value={effectiveFrom}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                />
              </Field>

              <Field
                label="Ringkasan SOP"
                htmlFor="proto-ver-summary"
                error={
                  touched && !hasContent
                    ? 'Isi ringkasan atau minimal 1 langkah checklist SOP.'
                    : undefined
                }
              >
                <Textarea
                  id="proto-ver-summary"
                  rows={3}
                  value={summary}
                  hasError={touched && !hasContent}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Tujuan, ruang lingkup, dan standar kualitas klinis dari protokol ini…"
                />
              </Field>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-ink">
                    Langkah-Langkah Checklist SOP
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    iconLeft={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => setSteps((prev) => [...prev, ''])}
                  >
                    Tambah Langkah
                  </Button>
                </div>
                <div className="space-y-2">
                  {steps.map((step, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-6 shrink-0 text-right font-mono text-xs text-ink-mute">
                        {idx + 1}.
                      </span>
                      <Input
                        value={step}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((item, i) => (i === idx ? e.target.value : item)),
                          )
                        }
                        placeholder={`Tulis langkah operasional ke-${idx + 1}…`}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={steps.length <= 1}
                        aria-label={`Hapus langkah ${idx + 1}`}
                        onClick={() =>
                          setSteps((prev) =>
                            prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              <Field label="Catatan Klinis / Referensi (Opsional)" htmlFor="proto-ver-notes">
                <Textarea
                  id="proto-ver-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Mis. Disetujui oleh Kepala Dokter Hewan; mengacu standar AAHA/WSAVA…"
                />
              </Field>
            </div>
          ) : protocol.versions.length === 0 ? (
            <EmptyState
              compact
              icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada versi SOP diterbitkan"
              description="Klik 'Terbitkan Versi Baru' di bawah untuk menyusun isi, checklist, dan tanggal berlaku SOP ini."
            />
          ) : (
            <div className="space-y-3">
              {protocol.versions.map((ver) => {
                const isRetired = Boolean(ver.retired_at);
                return (
                  <article
                    key={ver.id}
                    className="rounded-xl border border-line bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-forest-800">
                          Versi v{ver.version_number}
                        </span>
                        <Badge tone={isRetired ? 'neutral' : 'ok'}>
                          {isRetired ? `Dipensiunkan (${ver.retired_at})` : 'Aktif Berlaku'}
                        </Badge>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs text-ink-mute">
                        <Calendar className="h-3 w-3" aria-hidden="true" />
                        Efektif: {ver.effective_from}
                      </span>
                    </div>

                    {renderProtocolContent(ver.content_json ?? {})}

                    <p className="mt-3 border-t border-line/60 pt-2 text-[11px] text-ink-mute">
                      Diterbitkan pada {formatDateTime(ver.created_at)}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
