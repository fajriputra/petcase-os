'use client';

import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CheckboxField, Field, Input, Select, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import {
  CMS_ARTICLE_BUSINESS_TYPE_OPTIONS,
  CMS_ARTICLE_CATEGORY_OPTIONS,
} from './platform-console.constants';
import type { PlatformCmsArticleEditorProps } from './platform-console.types';

export function PlatformCmsArticleEditor({
  form,
  saving,
  onChange,
  onCancel,
  onSave,
}: PlatformCmsArticleEditorProps) {
  return (
    <Panel
      title={form.id ? 'Ubah Artikel Panduan' : 'Tulis Artikel Panduan Baru'}
      description="Gunakan awalan '## Judul Bagian' untuk subjudul dan '- poin' untuk daftar checklist. Artikel tayang otomatis masuk sitemap SEO."
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Judul artikel" htmlFor="cms-title" required>
            <Input
              id="cms-title"
              value={form.title}
              onChange={(e) => onChange({ ...form, title: e.target.value })}
            />
          </Field>
          <Field label="Slug URL (kosongkan untuk otomatis)" htmlFor="cms-slug">
            <Input
              id="cms-slug"
              placeholder="jadwal-vaksinasi-kucing-terbaru"
              value={form.slug}
              onChange={(e) => onChange({ ...form, slug: e.target.value.toLowerCase() })}
            />
          </Field>
        </div>

        <Field label="Ringkasan SEO (Meta Description)" htmlFor="cms-summary" required>
          <Textarea
            id="cms-summary"
            rows={2}
            value={form.summary}
            onChange={(e) => onChange({ ...form, summary: e.target.value })}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Kategori" htmlFor="cms-cat">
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
          <Field label="Estimasi baca (menit)" htmlFor="cms-min">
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

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tautan CTA Direktori" htmlFor="cms-cta-href">
            <Input
              id="cms-cta-href"
              value={form.targetDiscoverHref}
              onChange={(e) => onChange({ ...form, targetDiscoverHref: e.target.value })}
            />
          </Field>
          <Field label="Label tombol CTA" htmlFor="cms-cta-label">
            <Input
              id="cms-cta-label"
              value={form.targetDiscoverLabel}
              onChange={(e) => onChange({ ...form, targetDiscoverLabel: e.target.value })}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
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
          <Field label="Slug Klinik Penulis (opsional)" htmlFor="cms-auth-org">
            <Input
              id="cms-auth-org"
              placeholder="klinik-nusantara"
              value={form.authorOrgSlug}
              onChange={(e) => onChange({ ...form, authorOrgSlug: e.target.value })}
            />
          </Field>
          <Field label="Kode Cabang Penulis (opsional)" htmlFor="cms-auth-br">
            <Input
              id="cms-auth-br"
              placeholder="MAIN"
              value={form.authorBranchCode}
              onChange={(e) => onChange({ ...form, authorBranchCode: e.target.value })}
            />
          </Field>
        </div>

        <Field label="Kata kunci SEO (pisahkan dengan koma)" htmlFor="cms-kw">
          <Input
            id="cms-kw"
            placeholder="jadwal vaksin kucing, klinik hewan terdekat"
            value={form.keywordsCsv}
            onChange={(e) => onChange({ ...form, keywordsCsv: e.target.value })}
          />
        </Field>

        <Field
          label="Isi Bagian Artikel (pisah antar bagian dengan 1 baris kosong)"
          htmlFor="cms-body"
        >
          <Textarea
            id="cms-body"
            rows={8}
            value={form.bodyMarkdown}
            onChange={(e) => onChange({ ...form, bodyMarkdown: e.target.value })}
          />
        </Field>

        <Field label="FAQ Artikel (format: Q: Pertanyaan baris baru A: Jawaban)" htmlFor="cms-faq">
          <Textarea
            id="cms-faq"
            rows={4}
            placeholder={'Q: Kapan kucing mulai divaksin?\nA: Mulai usia 8-9 minggu saat sehat.'}
            value={form.faqText}
            onChange={(e) => onChange({ ...form, faqText: e.target.value })}
          />
        </Field>

        <CheckboxField
          name="cms-pub"
          label="Publikasikan langsung di halaman /guides"
          checked={form.isPublished}
          onChange={(e) => onChange({ ...form, isPublished: e.target.checked })}
        />

        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            Batal
          </Button>
          <Button
            size="sm"
            iconLeft={<Save className="h-3.5 w-3.5" />}
            loading={saving}
            onClick={onSave}
          >
            Simpan Artikel
          </Button>
        </div>
      </div>
    </Panel>
  );
}
