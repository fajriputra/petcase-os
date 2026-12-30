import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  MapPin,
  ShieldCheck,
  Star,
  Stethoscope,
} from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/panel';
import { PET_CARE_GUIDES } from './guides.constants';
import type { GuideDetailViewProps } from './guides.types';
import { PublicNavbar } from './public-navbar';

const SAFE_RELATIVE_OR_HTTPS_RE = /^(\/(?![/\\])[^\s\\]*|https:\/\/[^\s\\]+)$/i;

function resolveSafeUrl(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  return SAFE_RELATIVE_OR_HTTPS_RE.test(trimmed) ? trimmed : null;
}

function resolveSafeCoverUrl(guide: GuideDetailViewProps['guide']): string | null {
  return resolveSafeUrl(guide.coverImageUrl);
}

function resolveSafeDiscoverHref(href: string | null | undefined): string {
  return resolveSafeUrl(href) ?? '/discover';
}

export function GuideDetailView({
  guide,
  recommendedBranches,
  relatedGuides: relatedGuidesProp,
}: GuideDetailViewProps) {
  const reviewerClinic = recommendedBranches[0] ?? null;
  const coverImageUrl = resolveSafeCoverUrl(guide);
  const safeDiscoverHref = resolveSafeDiscoverHref(guide.targetDiscoverHref);
  const relatedGuides =
    relatedGuidesProp && relatedGuidesProp.length > 0
      ? relatedGuidesProp
      : PET_CARE_GUIDES.filter((g) => g.slug !== guide.slug).slice(0, 3);
  const authorBranchHref =
    guide.authorOrgSlug && guide.authorBranchCode
      ? `/stores/${guide.authorOrgSlug}/${guide.authorBranchCode}`
      : reviewerClinic
        ? `/stores/${reviewerClinic.org_slug}/${reviewerClinic.branch_code}`
        : null;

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
            <header className="space-y-3 border-b border-line pb-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={guide.category === 'Darurat IGD' ? 'danger' : 'forest'}>
                  {guide.category}
                </Badge>
                <span className="inline-flex items-center gap-1 text-xs text-ink-mute">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {guide.readingMinutes} menit baca · Diperbarui {guide.updatedAt}
                </span>
              </div>
              <h1 className="font-display text-2xl leading-tight tracking-tight text-ink sm:text-3xl">
                {guide.title}
              </h1>
              <p className="text-sm leading-relaxed text-ink-soft">{guide.summary}</p>

              {/* Atribusi E-E-A-T Editorial & Klinik Mitra */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-forest-200 bg-forest-50/55 p-3.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-700 text-white">
                    <Stethoscope className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold text-ink">
                      {guide.authorName || 'Tim Editorial Edukasi Pawsnora'}
                    </p>
                    <p className="text-ink-soft">
                      {guide.authorRole
                        ? guide.authorRole
                        : reviewerClinic
                          ? `Didukung jaringan mitra klinik terverifikasi termasuk ${reviewerClinic.branch_name}`
                          : 'Disusun sesuai standar perawatan hewan & edukasi veteriner Indonesia'}
                    </p>
                  </div>
                </div>
                {authorBranchHref && (
                  <Link
                    href={authorBranchHref}
                    className="inline-flex items-center gap-1 font-medium text-forest-700 hover:underline"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Lihat Profil Mitra</span>
                  </Link>
                )}
              </div>
            </header>

            {coverImageUrl && (
              <figure className="overflow-hidden rounded-xl border border-line bg-paper/40">
                <img
                  src={coverImageUrl}
                  alt={guide.title}
                  className="max-h-80 w-full object-cover"
                />
              </figure>
            )}

            <div className="space-y-6">
              {guide.sections.map((section, idx) => (
                <section key={`${idx}-${section.heading}`} className="space-y-3">
                  <h2 className="font-display text-xl font-medium text-ink">{section.heading}</h2>
                  {section.paragraphs.map((p, pIdx) => (
                    <p key={`${idx}-p-${pIdx}`} className="text-sm leading-relaxed text-ink-soft">
                      {p}
                    </p>
                  ))}
                  {section.checklist && section.checklist.length > 0 && (
                    <ul className="space-y-2 rounded-xl border border-line bg-paper/45 p-4">
                      {section.checklist.map((item, itemIdx) => (
                        <li
                          key={`${idx}-c-${itemIdx}-${item}`}
                          className="flex items-start gap-2.5 text-sm leading-relaxed text-ink"
                        >
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-forest-700"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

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

            <p className="rounded-xl border border-line bg-paper/60 p-3.5 text-[11px] leading-relaxed text-ink-mute">
              Catatan medis: Artikel ini ditujukan sebagai panduan edukasi umum dan tidak
              menggantikan pemeriksaan fisik langsung oleh dokter hewan berizin. Jika anabul
              menunjukkan gejala memburuk, segera kunjungi klinik hewan atau IGD 24 jam terdekat.
            </p>
          </article>

          <aside className="space-y-4">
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
                            className="h-3 w-3 fill-warn-500 text-warn-500"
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
