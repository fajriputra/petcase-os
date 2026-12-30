'use client';

import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Building2,
  Clock,
  Heart,
  PenSquare,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import {
  getSpeciesLabel,
  PET_CARE_GUIDES,
  resolveSafeGuideUrl,
} from '@/components/public/guides.constants';
import {
  type GuideAuthorType,
  mapCmsArticleToGuide,
  type PetCareGuide,
} from '@/components/public/guides.types';
import { Badge } from '@/components/ui/panel';
import { usePublicCmsArticles } from '@/hooks/use-public-site-config';

interface GuideAuthorSummary {
  readonly kind: GuideAuthorType;
  readonly name: string;
  readonly subline: string;
  readonly badgeLabel: string;
}

function resolveGuideAuthorSummary(guide: PetCareGuide): GuideAuthorSummary {
  const kind: GuideAuthorType = guide.authorType ?? 'PLATFORM';

  if (kind === 'BUSINESS') {
    const name = guide.authorName?.trim() || guide.authorOrgName?.trim() || 'Mitra Pawsnora';
    const branchLabel = guide.authorBranchName?.trim() || guide.authorOrgName?.trim() || null;
    const sublineParts = [
      branchLabel && branchLabel.toLowerCase() !== name.toLowerCase() ? branchLabel : null,
      guide.authorBranchCity?.trim() || null,
    ].filter((part): part is string => Boolean(part));
    return {
      kind,
      name,
      subline: sublineParts.join(' · ') || 'Mitra Terverifikasi',
      badgeLabel: guide.authorRole?.trim() || 'Mitra Cabang',
    };
  }

  if (kind === 'PET_PARENT') {
    const name = guide.authorName?.trim() || 'Komunitas Pemilik Anabul';
    const petName = guide.authorPetName?.trim();
    return {
      kind,
      name,
      subline: petName ? `Komunitas Pemilik Anabul · ${petName}` : 'Komunitas Pemilik Anabul',
      badgeLabel: 'Komunitas',
    };
  }

  const name = guide.authorName?.trim() || 'Tim Editorial Pawsnora';
  return {
    kind: 'PLATFORM',
    name,
    subline:
      name === 'Tim Editorial Pawsnora'
        ? 'Kurasi Kesehatan Hewan'
        : 'Tim Editorial Pawsnora',
    badgeLabel: 'Resmi Pawsnora',
  };
}

export function HomeGuidesPreviewSection() {
  const cmsQuery = usePublicCmsArticles();
  const featuredGuides = useMemo<readonly PetCareGuide[]>(() => {
    if (cmsQuery.data && cmsQuery.data.length > 0) {
      return cmsQuery.data.slice(0, 3).map(mapCmsArticleToGuide);
    }
    return PET_CARE_GUIDES.slice(0, 3);
  }, [cmsQuery.data]);

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Panduan Kesehatan &amp; Perawatan Anabul
          </p>
          <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
            Artikel terkurasi untuk pemilik kucing &amp; anjing
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/portal?tab=articles"
            className="touch-press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-forest-700/25 bg-forest-50 px-3.5 text-xs font-semibold text-forest-800 transition-colors hover:bg-forest-100"
          >
            <PenSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tulis Panduan</span>
          </Link>
          <Link
            href="/guides"
            className="touch-press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3.5 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
          >
            <span>Lihat Semua Panduan</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="mt-6 grid gap-5 md:grid-cols-3">
        {featuredGuides.map((guide) => {
          const coverUrl = resolveSafeGuideUrl(guide.coverImageUrl);
          const speciesLabel = getSpeciesLabel(guide.speciesTag);
          const author = resolveGuideAuthorSummary(guide);

          return (
            <article
              key={guide.slug}
              className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-white transition-all hover:border-forest-600/60 hover:shadow-sm"
            >
              <div>
                <Link
                  href={`/guides/${guide.slug}`}
                  className="block aspect-[16/9] w-full overflow-hidden border-b border-line bg-paper/55"
                >
                  {coverUrl ? (
                    <img
                      src={coverUrl}
                      alt={guide.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-forest-50 via-paper to-amber-50/75 px-4 text-center">
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-forest-700/15 bg-white/90 text-forest-700 shadow-2xs transition-transform duration-300 group-hover:scale-105">
                        <BookOpen className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-forest-800/75">
                        {guide.category}
                      </span>
                    </div>
                  )}
                </Link>

                <div className="p-5 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={guide.category === 'Darurat IGD' ? 'danger' : 'forest'}>
                        {guide.category}
                      </Badge>
                      <Badge tone="neutral">{speciesLabel}</Badge>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-ink-mute">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {guide.readingMinutes} mnt baca
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-medium leading-snug text-ink">
                    <Link
                      href={`/guides/${guide.slug}`}
                      className="hover:text-forest-700 hover:underline"
                    >
                      {guide.title}
                    </Link>
                  </h3>
                  <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-ink-soft">
                    {guide.summary}
                  </p>
                </div>
              </div>

              <div className="space-y-3 px-5 pb-5">
                <div className="flex items-start gap-2.5 rounded-xl border border-line/80 bg-paper/45 px-3 py-2.5 text-xs">
                  <span
                    className={
                      author.kind === 'PET_PARENT'
                        ? 'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800 ring-1 ring-inset ring-amber-400/40'
                        : 'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-forest-700 text-white'
                    }
                  >
                    {author.kind === 'BUSINESS' ? (
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : author.kind === 'PET_PARENT' ? (
                      <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-semibold text-ink">{author.name}</span>
                      <span
                        className={
                          author.kind === 'PET_PARENT'
                            ? 'inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-inset ring-amber-400/40'
                            : 'inline-flex items-center gap-0.5 rounded-full bg-forest-50 px-1.5 py-0.5 text-[10px] font-medium text-forest-800 ring-1 ring-inset ring-forest-700/15'
                        }
                      >
                        {author.kind === 'BUSINESS' ? (
                          <BadgeCheck className="h-2.5 w-2.5 text-forest-700" aria-hidden="true" />
                        ) : author.kind === 'PET_PARENT' ? (
                          <Heart
                            className="h-2.5 w-2.5 fill-amber-500 text-amber-600"
                            aria-hidden="true"
                          />
                        ) : (
                          <ShieldCheck className="h-2.5 w-2.5 text-forest-700" aria-hidden="true" />
                        )}
                        <span>{author.badgeLabel}</span>
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-ink-soft">{author.subline}</p>
                  </div>
                </div>

                <div className="border-t border-line pt-3">
                  <Link
                    href={`/guides/${guide.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-forest-700 hover:underline"
                  >
                    <span>Baca panduan lengkap</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
