import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Clock,
  Eye,
  MapPin,
  Star,
} from 'lucide-react';
import Link from 'next/link';
import { RichTextRenderer } from '@/components/rich-text/rich-text-renderer';
import {
  injectHeadingIdsAndExtractToc,
  legacySectionsToHtml,
} from '@/components/rich-text/rich-text.utils';
import { Badge } from '@/components/ui/panel';
import {
  GuideAuthorAttribution,
  GuideAuthorBottomCard,
  GuideDisclaimerBox,
} from './guide-author-attribution';
import { GuideInteractionsBar } from './guide-interactions-bar';
import { GuideTocNav } from './guide-toc-nav';
import { getSpeciesLabel, PET_CARE_GUIDES, resolveSafeGuideUrl } from './guides.constants';
import type { GuideDetailViewProps } from './guides.types';
import { PublicNavbar } from './public-navbar';

function resolveSafeDiscoverHref(href: string | null | undefined): string {
  return resolveSafeGuideUrl(href) ?? '/discover';
}

export function GuideDetailView({
  guide,
  recommendedBranches,
  relatedGuides: relatedGuidesProp,
}: GuideDetailViewProps) {
  const reviewerClinic = recommendedBranches[0] ?? null;
  const coverImageUrl = resolveSafeGuideUrl(guide.coverImageUrl);
  const safeDiscoverHref = resolveSafeDiscoverHref(guide.targetDiscoverHref);
  const relatedGuides =
    relatedGuidesProp && relatedGuidesProp.length > 0
      ? relatedGuidesProp
      : PET_CARE_GUIDES.filter((g) => g.slug !== guide.slug).slice(0, 3);

  const effectiveHtml =
    (guide.contentHtml ?? '').trim() ||
    (guide.sections.length > 0 ? legacySectionsToHtml(guide.sections) : '');
  const { headings: tocHeadings } = injectHeadingIdsAndExtractToc(effectiveHtml);

  const showSpeciesBadge = Boolean(guide.speciesTag && guide.speciesTag !== 'ALL');

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-ink-soft"
          >
            <Link href="/" className="hover:text-forest-700 hover:underline">
              Beranda
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
            <Link href="/guides" className="hover:text-forest-700 hover:underline">
              Panduan
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
            <span className="font-medium text-ink">{guide.category}</span>
          </nav>

          <Link
            href="/guides"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Semua panduan</span>
          </Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <article className="space-y-6 rounded-2xl border border-line bg-white p-6 shadow-xs sm:p-8">
            <header className="space-y-4 border-b border-line pb-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={guide.category === 'Darurat IGD' ? 'danger' : 'forest'}>
                  {guide.category}
                </Badge>
                {showSpeciesBadge && (
                  <Badge tone="neutral">{getSpeciesLabel(guide.speciesTag)}</Badge>
                )}
                <span className="inline-flex items-center gap-1 text-xs text-ink-mute">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {guide.readingMinutes} menit baca · Diperbarui {guide.updatedAt}
                </span>
                {typeof guide.viewsCount === 'number' && guide.viewsCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs tabular-nums text-ink-mute">
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    {guide.viewsCount.toLocaleString('id-ID')} dibaca
                  </span>
                )}
              </div>

              <h1 className="font-display text-2xl leading-tight tracking-tight text-ink sm:text-3xl">
                {guide.title}
              </h1>
              <p className="text-sm leading-relaxed text-ink-soft">{guide.summary}</p>

              {/* Atribusi Penulis / Bisnis / Cabang / Pemilik Anabul */}
              <GuideAuthorAttribution guide={guide} fallbackClinic={reviewerClinic} />

              {/* Bar Interaksi: Suka, Simpan, Bagikan, Laporkan */}
              <GuideInteractionsBar
                slug={guide.slug}
                title={guide.title}
                initialLikesCount={guide.likesCount ?? 0}
                initialBookmarksCount={guide.bookmarksCount ?? 0}
                initialLiked={guide.viewerLiked}
                initialBookmarked={guide.viewerBookmarked}
              />
            </header>

            {coverImageUrl && (
              <figure className="overflow-hidden rounded-xl border border-line bg-paper/40">
                <img
                  src={coverImageUrl}
                  alt={guide.title}
                  className="max-h-96 w-full object-cover"
                />
              </figure>
            )}

            {/* Konten Rich Text (Tiptap HTML atau fallback Sections lama) + Lightbox Gambar */}
            <RichTextRenderer html={guide.contentHtml} legacySections={guide.sections} />

            {guide.faqs.length > 0 && (
              <section className="space-y-3 border-t border-line pt-6">
                <h2 className="font-display text-xl font-medium text-ink">
                  Pertanyaan yang Sering Diajukan
                </h2>
                <div className="space-y-3">
                  {guide.faqs.map((faq, faqIdx) => (
                    <div
                      key={`${faqIdx}-${faq.question}`}
                      className="rounded-xl border border-line bg-paper/40 p-4"
                    >
                      <h3 className="text-sm font-semibold text-ink">{faq.question}</h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">{faq.answer}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Disclaimer Otomatis sesuai Tipe Penulis */}
            <GuideDisclaimerBox authorType={guide.authorType} />

            {/* Kartu Profil Mitra Bisnis & Tombol Booking Online (khusus penulis BUSINESS) */}
            <GuideAuthorBottomCard guide={guide} />
          </article>

          <aside className="space-y-4">
            {/* Daftar Isi (otomatis tampil jika ≥ 2 heading H2/H3) */}
            {tocHeadings.length >= 2 && <GuideTocNav headings={tocHeadings} />}

            <div className="rounded-2xl border border-forest-200 bg-forest-50/70 p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-forest-800">
                Layanan Terkait
              </p>
              <h2 className="mt-1 font-display text-lg font-medium text-ink">
                Butuh bantuan profesional untuk anabul?
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
                Bandingkan jarak GPS, foto fasilitas, promo aktif &amp; ulasan terverifikasi dari
                mitra resmi Pawsnora.
              </p>
              <Link
                href={safeDiscoverHref}
                className="mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-forest-700 px-4 text-xs font-semibold text-white hover:bg-forest-800"
              >
                <span>{guide.targetDiscoverLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {recommendedBranches.length > 0 && (
              <div className="rounded-2xl border border-line bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  Mitra Terverifikasi Pilihan
                </p>
                <div className="mt-3 space-y-3">
                  {recommendedBranches.slice(0, 3).map((b) => (
                    <Link
                      key={b.id}
                      href={`/stores/${b.org_slug}/${b.branch_code}`}
                      className="block rounded-xl border border-line bg-paper/35 p-3 transition-colors hover:border-forest-600 hover:bg-white"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-ink">{b.branch_name}</p>
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-ink">
                          <Star
                            className="h-3 w-3 fill-amber-500 text-amber-500"
                            aria-hidden="true"
                          />
                          {Number(b.average_rating).toFixed(1)}
                        </span>
                      </div>
                      {b.city && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-ink-soft">
                          <MapPin className="h-3 w-3 text-ink-mute" aria-hidden="true" />
                          <span>{b.city}</span>
                        </p>
                      )}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-line bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                Panduan Lainnya
              </p>
              <ul className="mt-3 space-y-2.5">
                {relatedGuides.map((rel) => (
                  <li key={rel.slug}>
                    <Link
                      href={`/guides/${rel.slug}`}
                      className="block text-xs font-medium leading-snug text-ink-soft hover:text-forest-700 hover:underline"
                    >
                      {rel.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
