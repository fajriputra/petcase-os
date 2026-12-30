'use client';

import { useMutation } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  Building2,
  ImageIcon,
  MapPin,
  Plus,
  Save,
  Send,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { RichTextEditor } from '@/components/rich-text/rich-text-editor';
import { readFileAsDataUrl } from '@/components/rich-text/rich-text.utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { CodeInput, Field, Input, Select, Textarea } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { initials } from '@/lib/format';
import { useUnsavedChangesWarning } from '@/lib/forms/use-unsaved-warning';
import { toast } from '@/stores/toast.store';
import {
  BUSINESS_ARTICLE_CATEGORY_OPTIONS,
  BUSINESS_ARTICLE_SPECIES_OPTIONS,
  businessArticleToFormState,
  createEmptyBusinessArticleForm,
  normalizeBusinessModerationStatus,
  resolveAuthorRoleLabel,
  resolveBusinessCoverPreviewUrl,
} from './articles.constants';
import type {
  BusinessArticleDrawerProps,
  BusinessArticleFaqDraft,
  BusinessArticleFormState,
  BusinessArticleItem,
  BusinessArticleSpeciesTag,
} from './articles.types';

const SAFE_RELATIVE_OR_HTTPS_RE = /^(\/(?![/\\])[^\s\\]*|https:\/\/[^\s\\]+)$/i;

const businessArticleFormSchema = z.object({
  slug: z
    .string()
    .trim()
    .max(160, 'Slug maksimal 160 karakter.')
    .refine(
      (v) => v === '' || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v),
      'Slug hanya boleh huruf kecil, angka, dan tanda hubung (-).',
    ),
  title: z
    .string()
    .trim()
    .min(5, 'Judul artikel minimal 5 karakter.')
    .max(200, 'Judul artikel maksimal 200 karakter.'),
  summary: z
    .string()
    .trim()
    .min(10, 'Ringkasan artikel minimal 10 karakter.')
    .max(600, 'Ringkasan artikel maksimal 600 karakter.'),
  category: z.string().trim().min(2, 'Kategori wajib dipilih.').max(60),
  speciesTag: z.enum(['ALL', 'CAT', 'DOG', 'BIRD', 'RABBIT', 'EXOTIC']),
  coverImageUrl: z
    .string()
    .trim()
    .max(500, 'URL foto sampul maksimal 500 karakter.')
    .refine(
      (v) => v === '' || SAFE_RELATIVE_OR_HTTPS_RE.test(v),
      'URL foto sampul harus berupa path relatif (/...) atau tautan https://.',
    ),
  contentHtml: z
    .string()
    .refine(
      (html) =>
        html
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/gi, ' ')
          .trim().length >= 20,
      'Isi artikel minimal 20 karakter teks.',
    ),
  faqs: z
    .array(
      z.object({
        question: z.string().trim().min(1, 'Pertanyaan FAQ wajib diisi.').max(300),
        answer: z.string().trim().min(1, 'Jawaban FAQ wajib diisi.').max(2000),
      }),
    )
    .max(20, 'Maksimal 20 item FAQ per artikel.'),
});

function moveFaqItem(
  list: BusinessArticleFaqDraft[],
  fromIndex: number,
  toIndex: number,
): BusinessArticleFaqDraft[] {
  if (toIndex < 0 || toIndex >= list.length || fromIndex === toIndex) return list;
  const copy = [...list];
  const [moved] = copy.splice(fromIndex, 1);
  if (moved) copy.splice(toIndex, 0, moved);
  return copy;
}

export function BusinessArticleDrawer({
  open,
  editingArticle,
  org,
  user,
  meta,
  activeBranchId,
  onClose,
  onSaved,
}: BusinessArticleDrawerProps) {
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState<BusinessArticleFormState>(() =>
    createEmptyBusinessArticleForm(),
  );
  const [initialSnapshot, setInitialSnapshot] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploadingCover, setUploadingCover] = useState(false);
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [pendingSubmitAction, setPendingSubmitAction] = useState<'DRAFT' | 'SUBMIT' | null>(null);

  const branches = useMemo(() => meta?.branches ?? [], [meta?.branches]);
  const autoPublish = Boolean(meta?.auto_publish_articles);

  useEffect(() => {
    if (!open) return;
    const defaultBranchId =
      activeBranchId && branches.some((b) => b.id === activeBranchId)
        ? activeBranchId
        : branches.length === 1
          ? (branches[0]?.id ?? '')
          : '';
    const next = editingArticle
      ? businessArticleToFormState(editingArticle)
      : createEmptyBusinessArticleForm(defaultBranchId);
    setForm(next);
    setInitialSnapshot(JSON.stringify(next));
    setErrors({});
    setFailedCoverUrl(null);
  }, [open, editingArticle, activeBranchId, branches]);

  const isDirty = useMemo(
    () => open && initialSnapshot !== '' && JSON.stringify(form) !== initialSnapshot,
    [open, form, initialSnapshot],
  );
  useUnsavedChangesWarning(isDirty);

  const categoryOptions = useMemo(() => {
    const base = [...BUSINESS_ARTICLE_CATEGORY_OPTIONS];
    if (form.category && !base.some((c) => c.value === form.category)) {
      return [{ value: form.category, label: form.category }, ...base];
    }
    return base;
  }, [form.category]);

  const branchOptions = useMemo(() => {
    const opts = branches.map((b) => ({
      value: b.id,
      label: `${b.name} (${b.code})${b.city ? ` — ${b.city}` : ''}${b.is_listed ? ' · Tayang di Direktori' : ''}`,
    }));
    if (branches.length !== 1) {
      return [{ value: '', label: 'Umum (Profil Bisnis / Tanpa Cabang Spesifik)' }, ...opts];
    }
    return opts;
  }, [branches]);

  const selectedBranch = useMemo(
    () => branches.find((b) => b.id === form.branchId) ?? null,
    [branches, form.branchId],
  );

  const saveMutation = useMutation({
    mutationFn: ({
      state,
      submitAction,
    }: {
      state: BusinessArticleFormState;
      submitAction: 'DRAFT' | 'SUBMIT';
    }) => {
      setPendingSubmitAction(submitAction);
      const keywords = state.keywordsCsv
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      const faqs = state.faqs.map((f) => ({
        question: f.question.trim(),
        answer: f.answer.trim(),
      }));

      const payload = {
        slug: state.slug.trim() || undefined,
        title: state.title.trim(),
        summary: state.summary.trim(),
        category: state.category,
        species_tag: state.speciesTag,
        cover_image_url: state.coverImageUrl.trim() || null,
        branch_id: state.branchId || null,
        content_json: state.contentJson ?? undefined,
        content_html: state.contentHtml,
        keywords,
        faqs,
        submit_action: submitAction,
      };

      if (state.id) {
        return apiRequest<BusinessArticleItem>(`/articles/${state.id}`, {
          method: 'PATCH',
          organizationId: org.organization_id,
          body: payload,
        });
      }
      return apiRequest<BusinessArticleItem>('/articles', {
        method: 'POST',
        organizationId: org.organization_id,
        body: payload,
      });
    },
    onSuccess: (res, vars) => {
      const resultStatus = normalizeBusinessModerationStatus(
        res.data.moderation_status,
        res.data.is_published,
      );
      if (vars.submitAction === 'DRAFT') {
        toast.success('Artikel berhasil disimpan sebagai Draf.');
      } else if (resultStatus === 'PUBLISHED') {
        toast.success('Artikel berhasil diterbitkan langsung ke portal publik /guides.');
      } else {
        toast.success(
          'Artikel berhasil diajukan untuk moderasi tim Pawsnora. Kami akan meninjau sebelum ditayangkan.',
        );
      }
      setInitialSnapshot('');
      setErrors({});
      onSaved();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menyimpan artikel bisnis.'));
    },
    onSettled: () => setPendingSubmitAction(null),
  });

  async function handleUploadCover(file: File | undefined) {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Format gambar sampul harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran gambar sampul maksimal 5 MB.');
      return;
    }
    setUploadingCover(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await apiRequest<{ url: string; mime_type: string }>('/guides/media/upload', {
        method: 'POST',
        body: { data_url: dataUrl, purpose: 'COVER' },
      });
      setFailedCoverUrl(null);
      setForm((prev) => ({ ...prev, coverImageUrl: res.data.url }));
      toast.success('Foto sampul artikel berhasil diunggah.');
    } catch (err) {
      toast.error(describeApiError(err, 'Gagal mengunggah foto sampul artikel.'));
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  }

  function handleSubmit(submitAction: 'DRAFT' | 'SUBMIT') {
    const keywordsList = form.keywordsCsv
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);

    const parsed = businessArticleFormSchema.safeParse({
      slug: form.slug,
      title: form.title,
      summary: form.summary,
      category: form.category,
      speciesTag: form.speciesTag,
      coverImageUrl: form.coverImageUrl,
      contentHtml: form.contentHtml,
      faqs: form.faqs,
    });

    const nextErrors: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'contentHtml';
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
    }
    if (keywordsList.length > 20) {
      nextErrors.keywordsCsv = 'Maksimal 20 kata kunci SEO per artikel.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error('Periksa kembali kolom artikel yang masih perlu dilengkapi.');
      return;
    }

    setErrors({});
    saveMutation.mutate({ state: form, submitAction });
  }

  function requestClose() {
    if (saveMutation.isPending) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  }

  function updateForm(patch: Partial<BusinessArticleFormState>) {
    setForm((prev) => ({ ...prev, ...patch }));
    if (Object.keys(errors).length > 0) setErrors({});
  }

  function addFaq() {
    updateForm({
      faqs: [
        ...form.faqs,
        {
          id: `bfaq-${Date.now()}-${form.faqs.length}`,
          question: '',
          answer: '',
        },
      ],
    });
  }

  function updateFaq(idx: number, patch: Partial<BusinessArticleFaqDraft>) {
    updateForm({
      faqs: form.faqs.map((f, i) => (i === idx ? { ...f, ...patch } : f)),
    });
  }

  const coverUrl = form.coverImageUrl.trim();
  const resolvedCoverPreview = resolveBusinessCoverPreviewUrl(coverUrl);
  const canPreviewCover = Boolean(resolvedCoverPreview) && failedCoverUrl !== coverUrl;

  const previewAuthorName = editingArticle?.author_name || user?.full_name || 'Tim Praktisi';
  const previewAuthorRole = editingArticle?.author_role || resolveAuthorRoleLabel(org);
  const previewOrgName = meta?.organization_name || org.name;
  const previewOrgSlug = meta?.organization_slug || org.slug;
  const editingModStatus = editingArticle
    ? normalizeBusinessModerationStatus(
        editingArticle.moderation_status,
        editingArticle.is_published,
      )
    : null;

  return (
    <>
      <Drawer
        open={open}
        onClose={requestClose}
        title={editingArticle ? 'Ubah Artikel Edukasi' : 'Tulis Artikel & Edukasi Baru'}
        description={`Atribusi resmi atas nama ${previewOrgName} di portal edukasi publik /guides.`}
        size="lg"
        footer={
          <>
            {isDirty && (
              <span className="mr-auto text-xs font-medium text-ochre-700">
                Perubahan belum disimpan
              </span>
            )}
            <Button
              type="button"
              variant="secondary"
              disabled={saveMutation.isPending}
              onClick={requestClose}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="secondary"
              iconLeft={<Save className="h-3.5 w-3.5" aria-hidden="true" />}
              loading={saveMutation.isPending && pendingSubmitAction === 'DRAFT'}
              disabled={saveMutation.isPending && pendingSubmitAction !== 'DRAFT'}
              onClick={() => handleSubmit('DRAFT')}
            >
              Simpan Draf
            </Button>
            <Button
              type="button"
              iconLeft={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
              loading={saveMutation.isPending && pendingSubmitAction === 'SUBMIT'}
              disabled={saveMutation.isPending && pendingSubmitAction !== 'SUBMIT'}
              onClick={() => handleSubmit('SUBMIT')}
            >
              {autoPublish ? 'Terbitkan Langsung' : 'Ajukan Moderasi'}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {/* Status Auto-Publish / Moderasi */}
          {autoPublish ? (
            <Alert tone="ok">
              <strong>Auto-Publish Aktif:</strong> Artikel yang Anda klik &ldquo;Terbitkan
              Langsung&rdquo; akan segera tayang di portal publik <code>/guides</code> tanpa
              menunggu antrean moderasi.
            </Alert>
          ) : (
            <Alert tone="info">
              <strong>Alur Moderasi Kurasi:</strong> Artikel yang diajukan akan ditinjau singkat
              oleh tim Pawsnora sebelum tayang di <code>/guides</code>.
              {editingModStatus === 'PUBLISHED' && (
                <span>
                  {' '}
                  Catatan: Mengubah artikel yang sudah terbit akan mengirim ulang perubahan ke
                  antrean moderasi.
                </span>
              )}
            </Alert>
          )}

          {editingModStatus === 'REJECTED' && editingArticle?.moderation_note && (
            <Alert tone="danger">
              <strong>Catatan Revisi dari Tim Moderasi:</strong> {editingArticle.moderation_note}
            </Alert>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Judul Artikel" htmlFor="biz-art-title" required error={errors.title}>
              <Input
                id="biz-art-title"
                placeholder="Contoh: Panduan Lengkap Jadwal Vaksinasi Kucing Pertama"
                value={form.title}
                onChange={(e) => updateForm({ title: e.target.value })}
              />
            </Field>
            <Field
              label="Slug URL (opsional, otomatis dari judul)"
              htmlFor="biz-art-slug"
              error={errors.slug}
            >
              <CodeInput
                mode="slug"
                id="biz-art-slug"
                placeholder="panduan-jadwal-vaksinasi-kucing"
                invalid={Boolean(errors.slug)}
                value={form.slug}
                onValueChange={(v) => updateForm({ slug: v })}
              />
            </Field>
          </div>

          <Field
            label="Ringkasan Artikel (Tampil di Daftar & Meta SEO)"
            htmlFor="biz-art-summary"
            required
            error={errors.summary}
          >
            <Textarea
              id="biz-art-summary"
              rows={2}
              placeholder="Ringkas manfaat utama artikel ini dalam 1–2 kalimat agar menarik minat pemilik anabul…"
              value={form.summary}
              onChange={(e) => updateForm({ summary: e.target.value })}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kategori" htmlFor="biz-art-category" required error={errors.category}>
              <Select
                id="biz-art-category"
                value={form.category}
                options={categoryOptions}
                onChange={(e) => updateForm({ category: e.target.value })}
              />
            </Field>
            <Field
              label="Target Spesies Hewan"
              htmlFor="biz-art-species"
              required
              error={errors.speciesTag}
            >
              <Select
                id="biz-art-species"
                value={form.speciesTag}
                options={[...BUSINESS_ARTICLE_SPECIES_OPTIONS]}
                onChange={(e) =>
                  updateForm({ speciesTag: e.target.value as BusinessArticleSpeciesTag })
                }
              />
            </Field>
          </div>

          {/* Foto Sampul */}
          <div className="space-y-2.5">
            <Field
              label="Foto Sampul Artikel (opsional)"
              htmlFor="biz-art-cover"
              hint="Unggah foto langsung (JPG, PNG, atau WebP maks 5 MB) atau tempel tautan gambar https://."
              error={errors.coverImageUrl}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  id="biz-art-cover"
                  placeholder="https://… atau klik Unggah Foto Sampul"
                  value={form.coverImageUrl}
                  onChange={(e) => {
                    setFailedCoverUrl(null);
                    updateForm({ coverImageUrl: e.target.value });
                  }}
                  className="flex-1"
                />
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={uploadingCover}
                    loadingText="Mengunggah…"
                    iconLeft={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => coverInputRef.current?.click()}
                  >
                    Unggah Foto Sampul
                  </Button>
                  {coverUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label="Hapus foto sampul"
                      onClick={() => {
                        setFailedCoverUrl(null);
                        updateForm({ coverImageUrl: '' });
                      }}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  )}
                </div>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handleUploadCover(e.target.files?.[0])}
                />
              </div>
            </Field>
            {coverUrl && (
              <div className="overflow-hidden rounded-xl border border-line bg-paper/45 p-2.5">
                {canPreviewCover && resolvedCoverPreview ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={resolvedCoverPreview}
                      alt={form.title || 'Pratinjau foto sampul'}
                      onError={() => setFailedCoverUrl(coverUrl)}
                      className="h-20 w-32 shrink-0 rounded-lg border border-line object-cover"
                    />
                    <div className="min-w-0 text-xs">
                      <p className="font-semibold text-ink">Pratinjau Foto Sampul</p>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-ink-mute">
                        {coverUrl}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-ink-mute">
                    <ImageIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Pratinjau foto sampul belum dapat dimuat.</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Pemilih Cabang Atribusi + Live Preview Card Atribusi /guides */}
          <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-4">
            <Field
              label="Cabang Atribusi & Tautan Kunjungan"
              htmlFor="biz-art-branch"
              hint="Pembaca artikel dapat langsung mengeklik profil cabang yang Anda pilih untuk booking atau belanja."
            >
              <Select
                id="biz-art-branch"
                value={form.branchId}
                options={branchOptions}
                onChange={(e) => updateForm({ branchId: e.target.value })}
              />
            </Field>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
                Pratinjau Kartu Penulis di Halaman /guides
              </p>
              <div className="flex flex-col gap-3 rounded-xl border border-line bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-forest-700 font-display text-sm font-semibold text-white">
                    {initials(previewAuthorName)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-ink">
                        {previewAuthorName}
                      </span>
                      <Badge tone="ok">
                        <BadgeCheck className="mr-1 inline h-3 w-3" aria-hidden="true" />
                        Mitra Terverifikasi
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-soft">
                      {previewAuthorRole} ·{' '}
                      <span className="font-medium text-ink">{previewOrgName}</span>
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-ink-mute">
                      {selectedBranch ? (
                        <>
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="h-3 w-3 text-forest-700" aria-hidden="true" />
                            {selectedBranch.name} ({selectedBranch.code})
                          </span>
                          {selectedBranch.city && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" aria-hidden="true" />
                              {selectedBranch.city}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="h-3 w-3 text-forest-700" aria-hidden="true" />
                          Profil Resmi {previewOrgName}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="shrink-0">
                  {selectedBranch?.is_listed ? (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-forest-700/25 bg-forest-50 px-2.5 py-1.5 text-xs font-medium text-forest-800">
                      <Store className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Kunjungi {selectedBranch.name}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[11px] text-ink-mute">
                      {selectedBranch
                        ? `Cabang belum tayang di direktori publik (/stores/${previewOrgSlug}/${selectedBranch.code})`
                        : 'Tautan CTA mengarah ke Direktori Mitra Pawsnora'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Rich Text Editor */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-medium text-ink">
                Isi Artikel Lengkap <span className="text-danger-600">*</span>
              </label>
              <span className="text-[11px] text-ink-mute">
                Tambahkan judul bagian, daftar checklist, tabel, atau foto ilustrasi
              </span>
            </div>
            <RichTextEditor
              valueJson={form.contentJson}
              valueHtml={form.contentHtml}
              onChange={({ json, html }) => updateForm({ contentJson: json, contentHtml: html })}
            />
            {errors.contentHtml && (
              <p className="text-xs font-medium text-danger-600">{errors.contentHtml}</p>
            )}
          </div>

          <Field
            label="Kata Kunci SEO (opsional, pisahkan dengan koma, maks 20)"
            htmlFor="biz-art-keywords"
            error={errors.keywordsCsv}
          >
            <Input
              id="biz-art-keywords"
              placeholder="vaksinasi kucing, jadwal vaksin f3 f4, klinik hewan bandung"
              value={form.keywordsCsv}
              onChange={(e) => updateForm({ keywordsCsv: e.target.value })}
            />
          </Field>

          {/* Mini FAQ Opsional */}
          <div className="space-y-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-ink">
                  Tanya Jawab Singkat / FAQ ({form.faqs.length}/20)
                </p>
                <p className="text-xs text-ink-mute">
                  Opsional. Membantu artikel lebih mudah muncul di hasil pencarian Google.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={form.faqs.length >= 20}
                iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={addFaq}
              >
                Tambah FAQ
              </Button>
            </div>

            {errors.faqs && <p className="text-xs font-medium text-danger-600">{errors.faqs}</p>}

            {form.faqs.length > 0 && (
              <div className="space-y-3">
                {form.faqs.map((faq, idx) => (
                  <div
                    key={faq.id}
                    className="space-y-2.5 rounded-xl border border-line bg-paper/40 p-3.5"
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
                          aria-label={`Pindahkan FAQ ${idx + 1} ke atas`}
                          onClick={() => updateForm({ faqs: moveFaqItem(form.faqs, idx, idx - 1) })}
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={idx === form.faqs.length - 1}
                          aria-label={`Pindahkan FAQ ${idx + 1} ke bawah`}
                          onClick={() => updateForm({ faqs: moveFaqItem(form.faqs, idx, idx + 1) })}
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Hapus FAQ ${idx + 1}`}
                          onClick={() =>
                            updateForm({
                              faqs: form.faqs.filter((_, i) => i !== idx),
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-clay-600" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                    <Field
                      label="Pertanyaan"
                      htmlFor={`biz-faq-q-${faq.id}`}
                      required
                      error={errors[`faqs.${idx}.question`]}
                    >
                      <Input
                        id={`biz-faq-q-${faq.id}`}
                        placeholder="Contoh: Kapan waktu terbaik untuk vaksinasi booster?"
                        value={faq.question}
                        onChange={(e) => updateFaq(idx, { question: e.target.value })}
                      />
                    </Field>
                    <Field
                      label="Jawaban"
                      htmlFor={`biz-faq-a-${faq.id}`}
                      required
                      error={errors[`faqs.${idx}.answer`]}
                    >
                      <Textarea
                        id={`biz-faq-a-${faq.id}`}
                        rows={2}
                        placeholder="Tulis jawaban yang singkat dan jelas…"
                        value={faq.answer}
                        onChange={(e) => updateFaq(idx, { answer: e.target.value })}
                      />
                    </Field>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Drawer>

      <ConfirmDialog
        open={confirmDiscardOpen}
        tone="danger"
        title="Buang perubahan yang belum disimpan?"
        description="Perubahan pada editor artikel belum disimpan. Tutup panel dan buang perubahan?"
        confirmLabel="Ya, buang perubahan"
        onCancel={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          setInitialSnapshot('');
          setErrors({});
          onClose();
        }}
      />
    </>
  );
}
