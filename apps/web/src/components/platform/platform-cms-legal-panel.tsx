'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, PencilLine, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RichTextEditor } from '@/components/rich-text/rich-text-editor';
import { RichTextRenderer } from '@/components/rich-text/rich-text-renderer';
import { richTextHtmlToPlainText } from '@/components/rich-text/rich-text.utils';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { TabBar } from '@/components/ui/tab-bar';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import { DEFAULT_LEGAL_DOCUMENTS } from './platform-cms-defaults';
import type {
  PlatformCmsTabProps,
  PlatformLegalDocumentEntry,
  PlatformLegalDocumentsConfig,
} from './platform-console.types';

type LegalDocTabId = 'privacy' | 'terms';

const LEGAL_TABS: Array<{ id: LegalDocTabId; label: string }> = [
  { id: 'privacy', label: 'Kebijakan Privasi (/privacy + Mobile)' },
  { id: 'terms', label: 'Syarat & Ketentuan (/terms + Mobile)' },
];

function hydrateLegalDocs(
  source: PlatformLegalDocumentsConfig | undefined,
): PlatformLegalDocumentsConfig {
  return {
    privacy: {
      eyebrow: source?.privacy?.eyebrow ?? DEFAULT_LEGAL_DOCUMENTS.privacy.eyebrow,
      title: source?.privacy?.title ?? DEFAULT_LEGAL_DOCUMENTS.privacy.title,
      updated_label:
        source?.privacy?.updated_label ?? DEFAULT_LEGAL_DOCUMENTS.privacy.updated_label,
      content_rich: {
        html:
          source?.privacy?.content_rich?.html ??
          DEFAULT_LEGAL_DOCUMENTS.privacy.content_rich.html,
        json: source?.privacy?.content_rich?.json ?? null,
      },
    },
    terms: {
      eyebrow: source?.terms?.eyebrow ?? DEFAULT_LEGAL_DOCUMENTS.terms.eyebrow,
      title: source?.terms?.title ?? DEFAULT_LEGAL_DOCUMENTS.terms.title,
      updated_label: source?.terms?.updated_label ?? DEFAULT_LEGAL_DOCUMENTS.terms.updated_label,
      content_rich: {
        html:
          source?.terms?.content_rich?.html ?? DEFAULT_LEGAL_DOCUMENTS.terms.content_rich.html,
        json: source?.terms?.content_rich?.json ?? null,
      },
    },
  };
}

export function PlatformCmsLegalPanel({ settings }: PlatformCmsTabProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<LegalDocTabId>('privacy');
  const [previewMode, setPreviewMode] = useState(false);
  const [docs, setDocs] = useState<PlatformLegalDocumentsConfig>(() =>
    hydrateLegalDocs(settings.legal_documents),
  );
  const [baselineJson, setBaselineJson] = useState(() =>
    JSON.stringify(hydrateLegalDocs(settings.legal_documents)),
  );
  const [resetKey, setResetKey] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const next = hydrateLegalDocs(settings.legal_documents);
    setDocs(next);
    setBaselineJson(JSON.stringify(next));
    setErrors({});
  }, [settings.legal_documents]);

  const saveMutation = useMutation({
    mutationFn: (value: PlatformLegalDocumentsConfig) =>
      apiRequest('/platform/cms/settings/legal_documents', {
        method: 'PUT',
        body: { value },
      }),
    onSuccess: () => {
      toast.success(
        'Dokumen Legal berhasil disimpan & otomatis tersinkron ke Web (/privacy, /terms) dan Aplikasi Mobile.',
      );
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'site-config'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan Dokumen Legal.')),
  });

  const isDirty = JSON.stringify(docs) !== baselineJson;
  const currentDoc = docs[activeTab];

  function updateCurrentDoc(patch: Partial<PlatformLegalDocumentEntry>) {
    setDocs((prev) => ({
      ...prev,
      [activeTab]: { ...prev[activeTab], ...patch },
    }));
  }

  function handleSave() {
    const nextErrors: Record<string, string> = {};
    const validateDoc = (key: LegalDocTabId, label: string) => {
      const entry = docs[key];
      if (entry.eyebrow.trim().length < 2) {
        nextErrors[`${key}.eyebrow`] = `Eyebrow ${label} minimal 2 karakter.`;
      }
      if (entry.title.trim().length < 3) {
        nextErrors[`${key}.title`] = `Judul ${label} minimal 3 karakter.`;
      }
      if (entry.updated_label.trim().length < 2) {
        nextErrors[`${key}.updated_label`] = `Label pembaruan ${label} wajib diisi.`;
      }
      if (richTextHtmlToPlainText(entry.content_rich.html).length < 20) {
        nextErrors[`${key}.content_rich`] = `Isi ${label} minimal 20 karakter.`;
      }
    };

    validateDoc('privacy', 'Kebijakan Privasi');
    validateDoc('terms', 'Syarat & Ketentuan');

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const firstKey = Object.keys(nextErrors)[0] ?? '';
      if (firstKey.startsWith('terms.') && activeTab !== 'terms') {
        setActiveTab('terms');
      } else if (firstKey.startsWith('privacy.') && activeTab !== 'privacy') {
        setActiveTab('privacy');
      }
      toast.error('Periksa kembali dokumen legal yang belum lengkap sebelum menyimpan.');
      return;
    }

    setErrors({});
    saveMutation.mutate({
      privacy: {
        eyebrow: docs.privacy.eyebrow.trim(),
        title: docs.privacy.title.trim(),
        updated_label: docs.privacy.updated_label.trim(),
        content_rich: docs.privacy.content_rich,
      },
      terms: {
        eyebrow: docs.terms.eyebrow.trim(),
        title: docs.terms.title.trim(),
        updated_label: docs.terms.updated_label.trim(),
        content_rich: docs.terms.content_rich,
      },
    });
  }

  return (
    <Panel
      title="Dokumen Legal & Kepatuhan UU PDP"
      description="Kelola naskah resmi Kebijakan Privasi dan Syarat & Ketentuan Pawsnora secara terpusat."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {isDirty && <Badge tone="warn">Belum disimpan</Badge>}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            iconLeft={
              previewMode ? (
                <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
            onClick={() => setPreviewMode((v) => !v)}
          >
            {previewMode ? 'Kembali ke Editor' : 'Pratinjau Dokumen'}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <Alert tone="info">
          Perubahan yang disimpan di halaman ini akan langsung disinkronkan secara bersamaan ke{' '}
          <strong>Situs Web Publik (/privacy &amp; /terms)</strong> dan{' '}
          <strong>Aplikasi Mobile Pawrents</strong> tanpa perlu merilis ulang aplikasi.
        </Alert>

        <TabBar tabs={LEGAL_TABS} activeTab={activeTab} onChange={setActiveTab} />

        {previewMode ? (
          <div className="space-y-4 rounded-2xl border border-line bg-paper/45 p-5 sm:p-6">
            <div className="space-y-1.5 border-b border-line pb-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-forest-700">
                {currentDoc.eyebrow}
              </p>
              <h3 className="font-display text-2xl font-semibold text-ink">{currentDoc.title}</h3>
              <p className="text-xs text-ink-mute">{currentDoc.updated_label}</p>
            </div>
            <RichTextRenderer html={currentDoc.content_rich.html} />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field
                label="Label Atas (Eyebrow)"
                htmlFor={`legal-eyebrow-${activeTab}`}
                required
                error={errors[`${activeTab}.eyebrow`]}
              >
                <Input
                  id={`legal-eyebrow-${activeTab}`}
                  value={currentDoc.eyebrow}
                  onChange={(e) => updateCurrentDoc({ eyebrow: e.target.value })}
                />
              </Field>
              <Field
                label="Judul Dokumen"
                htmlFor={`legal-title-${activeTab}`}
                required
                error={errors[`${activeTab}.title`]}
              >
                <Input
                  id={`legal-title-${activeTab}`}
                  value={currentDoc.title}
                  onChange={(e) => updateCurrentDoc({ title: e.target.value })}
                />
              </Field>
              <Field
                label="Label Tanggal Pembaruan"
                htmlFor={`legal-updated-${activeTab}`}
                required
                error={errors[`${activeTab}.updated_label`]}
              >
                <Input
                  id={`legal-updated-${activeTab}`}
                  placeholder="Diperbarui Desember 2026"
                  value={currentDoc.updated_label}
                  onChange={(e) => updateCurrentDoc({ updated_label: e.target.value })}
                />
              </Field>
            </div>

            <Field
              label={
                activeTab === 'privacy'
                  ? 'Isi Lengkap Kebijakan Privasi'
                  : 'Isi Lengkap Syarat & Ketentuan'
              }
              required
              hint="Mendukung Judul Pasal (H2/H3), daftar bernomor/poin, kutipan penting, tabel, garis pemisah, dan tautan."
              error={errors[`${activeTab}.content_rich`]}
            >
              <RichTextEditor
                key={`legal-editor-${activeTab}-${resetKey}`}
                variant="full"
                hideImageUpload
                minHeightClassName="min-h-[380px]"
                valueJson={currentDoc.content_rich.json}
                valueHtml={currentDoc.content_rich.html}
                placeholder="Tulis pasal dan ketentuan dokumen legal secara terstruktur menggunakan H2/H3 dan daftar poin…"
                onChange={({ json, html }) =>
                  updateCurrentDoc({ content_rich: { html, json } })
                }
              />
            </Field>
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          {isDirty && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={saveMutation.isPending}
              onClick={() => {
                setDocs(hydrateLegalDocs(settings.legal_documents));
                setResetKey((k) => k + 1);
                setErrors({});
              }}
            >
              Batalkan Perubahan
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            iconLeft={<Save className="h-3.5 w-3.5" />}
            loading={saveMutation.isPending}
            onClick={handleSave}
          >
            Simpan Dokumen Legal
          </Button>
        </div>
      </div>
    </Panel>
  );
}
