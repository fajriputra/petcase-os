'use client';

import {
  ArrowDown,
  ArrowUp,
  ImageIcon,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { RichTextEditor } from '@/components/rich-text/rich-text-editor';
import { readFileAsDataUrl } from '@/components/rich-text/rich-text.utils';
import { Button } from '@/components/ui/button';
import {
  CheckboxField,
  CodeInput,
  DecimalUnitInput,
  Field,
  Input,
  Select,
  Textarea,
} from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import {
  CMS_ARTICLE_BUSINESS_TYPE_OPTIONS,
  CMS_ARTICLE_CATEGORY_OPTIONS,
  CMS_ARTICLE_SPECIES_OPTIONS,
} from './platform-console.constants';
import type {
  ArticleSpeciesTag,
  CmsArticleFaqDraft,
  PlatformCmsArticleEditorProps,
} from './platform-console.types';
import { moveArrayItem, resolveArticleCoverPreviewUrl } from './platform-console.utils';

export function PlatformCmsArticleEditor({
  form,
  errors,
  onChange,
}: PlatformCmsArticleEditorProps) {
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);

  const coverUrl = form.coverImageUrl.trim();
  const resolvedCoverPreview = resolveArticleCoverPreviewUrl(coverUrl);
  const canPreviewCover = Boolean(resolvedCoverPreview) && failedCoverUrl !== coverUrl;

  const categoryOptions = useMemo(() => {
    const base = [...CMS_ARTICLE_CATEGORY_OPTIONS];
    if (form.category && !base.some((c) => c.value === form.category)) {
      return [{ value: form.category, label: form.category }, ...base];
    }
    return base;
  }, [form.category]);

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
      onChange({ ...form, coverImageUrl: res.data.url });
      toast.success('Foto sampul artikel berhasil diunggah.');
    } catch (err) {
      toast.error(describeApiError(err, 'Gagal mengunggah foto sampul artikel.'));
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  }

  function addFaq() {
    onChange({
      ...form,
      faqs: [
        ...form.faqs,
        {
          id: `faq-${Date.now()}-${form.faqs.length}`,
          question: '',
          answer: '',
        },
      ],
    });
  }

  function updateFaq(idx: number, patch: Partial<CmsArticleFaqDraft>) {
    onChange({
      ...form,
      faqs: form.faqs.map((f, i) => (i === idx ? { ...f, ...patch } : f)),
    });
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Judul artikel" htmlFor="cms-title" required error={errors.title}>
          <Input
            id="cms-title"
            value={form.title}
            onChange={(e) => onChange({ ...form, title: e.target.value })}
          />
        </Field>
        <Field
          label="Slug URL (kosongkan untuk otomatis)"
          htmlFor="cms-slug"
          error={errors.slug}
        >
          <CodeInput
            mode="slug"
            id="cms-slug"
            placeholder="jadwal-vaksinasi-kucing-terbaru"
            invalid={Boolean(errors.slug)}
            value={form.slug}
            onValueChange={(v) => onChange({ ...form, slug: v })}
          />
        </Field>
      </div>

      <Field
        label="Ringkasan SEO (Meta Description)"
        htmlFor="cms-summary"
        required
        error={errors.summary}
      >
        <Textarea
          id="cms-summary"
          rows={2}
          value={form.summary}
          onChange={(e) => onChange({ ...form, summary: e.target.value })}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Kategori" htmlFor="cms-cat" error={errors.category}>
          <Select
            id="cms-cat"
            value={form.category}
            options={categoryOptions}
            onChange={(e) => onChange({ ...form, category: e.target.value })}
          />
        </Field>
        <Field label="Target Spesies Hewan" htmlFor="cms-species" error={errors.speciesTag}>
          <Select
            id="cms-species"
            value={form.speciesTag}
            options={[...CMS_ARTICLE_SPECIES_OPTIONS]}
            onChange={(e) =>
              onChange({ ...form, speciesTag: e.target.value as ArticleSpeciesTag })
            }
          />
        </Field>
        <Field label="Rekomendasi tipe mitra" htmlFor="cms-biz">
          <Select
            id="cms-biz"
            value={form.recommendedBusinessType}
            options={[...CMS_ARTICLE_BUSINESS_TYPE_OPTIONS]}
            onChange={(e) => onChange({ ...form, recommendedBusinessType: e.target.value })}
          />
        </Field>
        <Field
          label="Estimasi baca (menit)"
          htmlFor="cms-min"
          error={errors.readingMinutes}
        >
          <DecimalUnitInput
            id="cms-min"
            unit="mnt"
            maxDecimals={0}
            invalid={Boolean(errors.readingMinutes)}
            value={form.readingMinutes}
            onValueChange={(v) => onChange({ ...form, readingMinutes: v })}
          />
        </Field>
      </div>

      {/* URL Gambar Sampul + Unggah Foto Sampul + Live Thumbnail Preview */}
      <div className="space-y-2.5">
        <Field
          label="Foto Sampul Artikel (opsional)"
          htmlFor="cms-cover-url"
          hint="Unggah langsung (JPG/PNG/WebP maks 5 MB) atau tempel tautan https:// / path lokal."
          error={errors.coverImageUrl}
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              id="cms-cover-url"
              placeholder="https://cdn.pawsnora.id/guides/vaksinasi-kucing.webp"
              value={form.coverImageUrl}
              onChange={(e) => {
                setFailedCoverUrl(null);
                onChange({ ...form, coverImageUrl: e.target.value });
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
                    onChange({ ...form, coverImageUrl: '' });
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
                  alt={form.title || 'Pratinjau gambar sampul artikel'}
                  onError={() => setFailedCoverUrl(coverUrl)}
                  className="h-20 w-32 shrink-0 rounded-lg border border-line object-cover"
                />
                <div className="min-w-0 text-xs">
                  <p className="font-semibold text-ink">Pratinjau Gambar Sampul</p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-ink-mute">{coverUrl}</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-ink-mute">
                <ImageIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Pratinjau gambar belum dapat dimuat. Pastikan tautan gambar valid.</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Isi Artikel Rich Text */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-sm font-medium text-ink">
            Isi Artikel Lengkap <span className="text-danger-600">*</span>
          </label>
          <span className="text-[11px] text-ink-mute">
            Mendukung judul H2/H3, checklist, tabel, kutipan &amp; sisip foto
          </span>
        </div>
        <RichTextEditor
          valueJson={form.contentJson}
          valueHtml={form.contentHtml}
          onChange={({ json, html }) =>
            onChange({ ...form, contentJson: json, contentHtml: html })
          }
        />
        {errors.contentHtml && (
          <p className="text-xs font-medium text-danger-600">{errors.contentHtml}</p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Tautan CTA Direktori"
          htmlFor="cms-cta-href"
          error={errors.targetDiscoverHref}
        >
          <Input
            id="cms-cta-href"
            value={form.targetDiscoverHref}
            onChange={(e) => onChange({ ...form, targetDiscoverHref: e.target.value })}
          />
        </Field>
        <Field
          label="Label tombol CTA"
          htmlFor="cms-cta-label"
          error={errors.targetDiscoverLabel}
        >
          <Input
            id="cms-cta-label"
            value={form.targetDiscoverLabel}
            onChange={(e) => onChange({ ...form, targetDiscoverLabel: e.target.value })}
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Nama Dokter / Penulis" htmlFor="cms-auth-name">
          <Input
            id="cms-auth-name"
            placeholder="drh. Rina Wijaya"
            value={form.authorName}
            onChange={(e) => onChange({ ...form, authorName: e.target.value })}
          />
        </Field>
        <Field label="Peran Penulis" htmlFor="cms-auth-role">
          <Input
            id="cms-auth-role"
            placeholder="Dokter Hewan Mitra"
            value={form.authorRole}
            onChange={(e) => onChange({ ...form, authorRole: e.target.value })}
          />
        </Field>
        <Field label="Slug Klinik Penulis" htmlFor="cms-auth-org">
          <CodeInput
            mode="slug"
            id="cms-auth-org"
            placeholder="klinik-nusantara"
            value={form.authorOrgSlug}
            onValueChange={(v) => onChange({ ...form, authorOrgSlug: v })}
          />
        </Field>
        <Field label="Kode Cabang Penulis" htmlFor="cms-auth-br">
          <CodeInput
            mode="upper"
            id="cms-auth-br"
            placeholder="MAIN"
            value={form.authorBranchCode}
            onValueChange={(v) => onChange({ ...form, authorBranchCode: v })}
          />
        </Field>
      </div>

      <Field
        label="Kata kunci SEO (pisahkan dengan koma, maks 20)"
        htmlFor="cms-kw"
        error={errors.keywordsCsv}
      >
        <Input
          id="cms-kw"
          placeholder="jadwal vaksin kucing, klinik hewan terdekat"
          value={form.keywordsCsv}
          onChange={(e) => onChange({ ...form, keywordsCsv: e.target.value })}
        />
      </Field>

      {/* Mini FAQ Builder (Opsional untuk Schema SEO) */}
      <div className="space-y-3 border-t border-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-ink">
              FAQ Artikel Opsional ({form.faqs.length}/20)
            </p>
            <p className="text-xs text-ink-mute">
              Ditampilkan di bagian bawah artikel &amp; otomatis terindeks sebagai FAQ Schema SEO.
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

        {form.faqs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line-strong bg-paper/30 px-3.5 py-3 text-xs text-ink-mute">
            Belum ada FAQ khusus untuk artikel ini. Klik &ldquo;Tambah FAQ&rdquo; bila ingin
            menambahkan tanya jawab singkat.
          </p>
        ) : (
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
                      onClick={() =>
                        onChange({ ...form, faqs: moveArrayItem(form.faqs, idx, idx - 1) })
                      }
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={idx === form.faqs.length - 1}
                      aria-label={`Pindahkan FAQ ${idx + 1} ke bawah`}
                      onClick={() =>
                        onChange({ ...form, faqs: moveArrayItem(form.faqs, idx, idx + 1) })
                      }
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Hapus FAQ ${idx + 1}`}
                      onClick={() =>
                        onChange({
                          ...form,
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
                  htmlFor={`faq-q-${faq.id}`}
                  required
                  error={errors[`faqs.${idx}.question`]}
                >
                  <Input
                    id={`faq-q-${faq.id}`}
                    placeholder="Contoh: Bolehkah kucing dimandikan setelah vaksin?"
                    value={faq.question}
                    onChange={(e) => updateFaq(idx, { question: e.target.value })}
                  />
                </Field>
                <Field
                  label="Jawaban"
                  htmlFor={`faq-a-${faq.id}`}
                  required
                  error={errors[`faqs.${idx}.answer`]}
                >
                  <Textarea
                    id={`faq-a-${faq.id}`}
                    rows={2}
                    placeholder="Tulis jawaban ringkas & akurat…"
                    value={faq.answer}
                    onChange={(e) => updateFaq(idx, { answer: e.target.value })}
                  />
                </Field>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-line pt-4">
        <CheckboxField
          name="cms-pub"
          label="Publikasikan langsung di halaman /guides"
          description="Jika tidak dicentang, artikel akan tersimpan sebagai Draf internal."
          checked={form.isPublished}
          onChange={(e) => {
            const nextPublished = e.target.checked;
            onChange({
              ...form,
              isPublished: nextPublished,
              notifyUsers: nextPublished ? form.notifyUsers : false,
            });
          }}
        />
        {form.isPublished && (
          <div className="rounded-xl border border-forest-200/80 bg-forest-50/45 p-3">
            <CheckboxField
              name="cms-art-notify-users"
              label="Kirim notifikasi artikel pilihan ke pengguna aktif"
              description="Mengirim pemberitahuan artikel baru ke pusat notifikasi dan push HP pengguna aktif yang menyalakan notifikasi panduan."
              checked={form.notifyUsers}
              onChange={(e) => onChange({ ...form, notifyUsers: e.target.checked })}
            />
          </div>
        )}
      </div>
    </div>
  );
}
