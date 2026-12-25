'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Edit3, ExternalLink, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import { PlatformCmsArticleEditor } from './platform-cms-article-editor';
import { EMPTY_CMS_ARTICLE_FORM } from './platform-console.constants';
import type { CmsArticleFormState, PlatformCmsArticleItem } from './platform-console.types';
import { articleToFormState, textToFaqs, textToSections } from './platform-console.utils';

export function PlatformCmsArticlesTab() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CmsArticleFormState | null>(null);

  const articlesQuery = useQuery({
    queryKey: ['platform', 'cms', 'articles'],
    queryFn: async () =>
      (await apiRequest<PlatformCmsArticleItem[]>('/platform/cms/articles')).data,
    retry: false,
  });

  const saveMutation = useMutation({
    mutationFn: (state: CmsArticleFormState) => {
      const payload = {
        slug: state.slug.trim() || undefined,
        title: state.title.trim(),
        summary: state.summary.trim(),
        category: state.category,
        reading_minutes: Math.max(1, Number(state.readingMinutes) || 5),
        target_discover_href: state.targetDiscoverHref.trim() || '/discover',
        target_discover_label: state.targetDiscoverLabel.trim() || 'Cari Mitra Terdekat',
        recommended_business_type: state.recommendedBusinessType,
        keywords: state.keywordsCsv
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
        sections: textToSections(state.bodyMarkdown),
        faqs: textToFaqs(state.faqText),
        author_name: state.authorName.trim() || null,
        author_role: state.authorRole.trim() || null,
        author_org_slug: state.authorOrgSlug.trim() || null,
        author_branch_code: state.authorBranchCode.trim() || null,
        is_published: state.isPublished,
      };
      if (state.id) {
        return apiRequest<PlatformCmsArticleItem>(`/platform/cms/articles/${state.id}`, {
          method: 'PATCH',
          body: payload,
        });
      }
      return apiRequest<PlatformCmsArticleItem>('/platform/cms/articles', {
        method: 'POST',
        body: payload,
      });
    },
    onSuccess: () => {
      toast.success('Artikel panduan berhasil disimpan & otomatis tersinkron ke /guides.');
      setForm(null);
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'articles'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'cms-articles'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan artikel panduan.')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/platform/cms/articles/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Artikel panduan berhasil dihapus.');
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'articles'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'cms-articles'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menghapus artikel panduan.')),
  });

  return (
    <div className="space-y-5">
      {form && (
        <PlatformCmsArticleEditor
          form={form}
          saving={saveMutation.isPending}
          onChange={setForm}
          onCancel={() => setForm(null)}
          onSave={() => saveMutation.mutate(form)}
        />
      )}

      <Panel
        title="Daftar Artikel Panduan (/guides)"
        description="Kelola artikel edukasi SEO & atribusi dokter mitra tanpa perlu deploy ulang kode."
        actions={
          <Button
            size="sm"
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setForm({ ...EMPTY_CMS_ARTICLE_FORM })}
          >
            Tulis Artikel Baru
          </Button>
        }
      >
        {articlesQuery.isLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : articlesQuery.isError ? (
          <ErrorState error={articlesQuery.error} onRetry={() => void articlesQuery.refetch()} />
        ) : (articlesQuery.data ?? []).length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada artikel panduan"
            description="Tambahkan artikel pertama untuk mulai mengisi portal /guides."
          />
        ) : (
          <div className="space-y-2.5">
            {(articlesQuery.data ?? []).map((art) => (
              <div
                key={art.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper/35 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={art.is_published ? 'ok' : 'neutral'}>
                      {art.is_published ? 'Tayang' : 'Draf'}
                    </Badge>
                    <Badge tone="forest">{art.category}</Badge>
                    <span className="font-mono text-[11px] text-ink-mute">/guides/{art.slug}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-ink">{art.title}</p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {art.author_name ? `Penulis: ${art.author_name}` : 'Redaksi Pawsnora'} ·{' '}
                    {art.reading_minutes} menit baca
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {art.is_published && (
                    <Link
                      href={`/guides/${art.slug}`}
                      target="_blank"
                      className="inline-flex h-8 items-center rounded-lg border border-line bg-white px-2.5 text-xs text-ink-soft hover:bg-paper-deep hover:text-ink"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    iconLeft={<Edit3 className="h-3.5 w-3.5" />}
                    onClick={() => setForm(articleToFormState(art))}
                  >
                    Ubah
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    iconLeft={<Trash2 className="h-3.5 w-3.5 text-clay-600" />}
                    loading={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(art.id)}
                  >
                    Hapus
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
