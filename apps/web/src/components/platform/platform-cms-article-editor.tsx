'use client';

import { ImageIcon } from 'lucide-react';
import { useState } from 'react';
import { CheckboxField, Field, Input, Select, Textarea } from '@/components/ui/field';
import { PlatformCmsArticleSectionsBuilder } from './platform-cms-article-sections-builder';
import {
  CMS_ARTICLE_BUSINESS_TYPE_OPTIONS,
  CMS_ARTICLE_CATEGORY_OPTIONS,
} from './platform-console.constants';
import type { PlatformCmsArticleEditorProps } from './platform-console.types';

const SAFE_COVER_PREVIEW_RE = /^(\/(?![/\\])[^\s\\]*|https:\/\/[^\s\\]+)$/i;

export function PlatformCmsArticleEditor({
  form,
  errors,
  onChange,
}: PlatformCmsArticleEditorProps) {
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const coverUrl = form.coverImageUrl.trim();
  const canPreviewCover =
    Boolean(coverUrl) && failedCoverUrl !== coverUrl && SAFE_COVER_PREVIEW_RE.test(coverUrl);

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
          <Input
            id="cms-slug"
            placeholder="jadwal-vaksinasi-kucing-terbaru"
            value={form.slug}
            onChange={(e) => onChange({ ...form, slug: e.target.value.toLowerCase() })}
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

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Kategori" htmlFor="cms-cat" error={errors.category}>
          <Select
            id="cms-cat"
            value={form.category}
            options={[...CMS_ARTICLE_CATEGORY_OPTIONS]}
            onChange={(e) => onChange({ ...form, category: e.target.value })}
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
          <Input
            id="cms-min"
            type="number"
            min={1}
            max={60}
            value={form.readingMinutes}
            onChange={(e) => onChange({ ...form, readingMinutes: e.target.value })}
          />
        </Field>
      </div>

      {/* URL Gambar Sampul + Live Thumbnail Preview */}
      <div className="space-y-2.5">
        <Field
          label="URL Gambar Sampul (opsional)"
          htmlFor="cms-cover-url"
          hint="Gunakan tautan https:// publik atau path lokal (/images/...) untuk thumbnail artikel."
          error={errors.coverImageUrl}
        >
          <Input
            id="cms-cover-url"
            placeholder="https://cdn.pawsnora.id/guides/vaksinasi-kucing.webp"
            value={form.coverImageUrl}
            onChange={(e) => onChange({ ...form, coverImageUrl: e.target.value })}
          />
        </Field>
        {coverUrl && (
          <div className="overflow-hidden rounded-xl border border-line bg-paper/45 p-2.5">
            {canPreviewCover ? (
              <div className="flex items-center gap-3">
                <img
                  src={coverUrl}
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
                <span>Pratinjau gambar belum dapat dimuat. Pastikan URL https:// valid.</span>
              </div>
            )}
          </div>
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
          <Input
            id="cms-auth-org"
            placeholder="klinik-nusantara"
            value={form.authorOrgSlug}
            onChange={(e) => onChange({ ...form, authorOrgSlug: e.target.value })}
          />
        </Field>
        <Field label="Kode Cabang Penulis" htmlFor="cms-auth-br">
          <Input
            id="cms-auth-br"
            placeholder="MAIN"
            value={form.authorBranchCode}
            onChange={(e) => onChange({ ...form, authorBranchCode: e.target.value })}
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

      <PlatformCmsArticleSectionsBuilder
        sections={form.sections}
        faqs={form.faqs}
        errors={errors}
        onChangeSections={(sections) => onChange({ ...form, sections })}
        onChangeFaqs={(faqs) => onChange({ ...form, faqs })}
      />

      <div className="border-t border-line pt-4">
        <CheckboxField
          name="cms-pub"
          label="Publikasikan langsung di halaman /guides"
          description="Jika tidak dicentang, artikel akan tersimpan sebagai Draf internal."
          checked={form.isPublished}
          onChange={(e) => onChange({ ...form, isPublished: e.target.checked })}
        />
      </div>
    </div>
  );
}
