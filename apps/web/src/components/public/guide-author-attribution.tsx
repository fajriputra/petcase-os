import {
  AlertTriangle,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CalendarCheck,
  Heart,
  Info,
  MapPin,
  PawPrint,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
import { resolveSafeGuideUrl } from './guides.constants';
import type { GuideAuthorType, PetCareGuide } from './guides.types';
import type { PublicDirectoryBranch } from './public.types';

function formatBusinessIdentityLabel(guide: PetCareGuide): string | null {
  const org = guide.authorOrgName?.trim();
  const branch = guide.authorBranchName?.trim();
  const city = guide.authorBranchCity?.trim();

  const branchWithCity = branch ? (city ? `${branch} (${city})` : branch) : null;
  if (org && branchWithCity) {
    if (org.toLowerCase() === branch?.toLowerCase()) {
      return branchWithCity;
    }
    return `${org} · ${branchWithCity}`;
  }
  if (org) return city ? `${org} (${city})` : org;
  if (branchWithCity) return branchWithCity;
  return null;
}

function resolveAuthorBranchHref(guide: PetCareGuide): string | null {
  if (!guide.authorBranchIsListed) return null;
  if (!guide.authorOrgSlug || !guide.authorBranchCode) return null;
  return `/stores/${encodeURIComponent(guide.authorOrgSlug)}/${encodeURIComponent(guide.authorBranchCode)}`;
}

function AuthorAvatar({
  src,
  fallbackName,
  variant,
  compact,
}: {
  src: string | null;
  fallbackName: string;
  variant: GuideAuthorType;
  compact?: boolean;
}) {
  const sizeClass = compact ? 'h-7 w-7 text-[11px]' : 'h-10 w-10 text-xs';
  if (src) {
    return (
      <img
        src={src}
        alt={fallbackName}
        className={cn(
          sizeClass,
          'shrink-0 rounded-full border border-line object-cover bg-white',
        )}
      />
    );
  }

  if (variant === 'PLATFORM') {
    return (
      <span
        className={cn(
          sizeClass,
          'flex shrink-0 items-center justify-center rounded-full bg-forest-700 text-white shadow-2xs',
        )}
      >
        <Stethoscope className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
      </span>
    );
  }

  if (variant === 'PET_PARENT') {
    return (
      <span
        className={cn(
          sizeClass,
          'flex shrink-0 items-center justify-center rounded-full bg-amber-100 font-semibold text-amber-900 ring-1 ring-inset ring-amber-400/50',
        )}
      >
        {initials(fallbackName) || <PawPrint className="h-3.5 w-3.5" aria-hidden="true" />}
      </span>
    );
  }

  return (
    <span
      className={cn(
        sizeClass,
        'flex shrink-0 items-center justify-center rounded-full bg-forest-700 font-semibold text-white ring-2 ring-forest-100',
      )}
    >
      {initials(fallbackName) || <Building2 className="h-3.5 w-3.5" aria-hidden="true" />}
    </span>
  );
}

export interface GuideAuthorAttributionProps {
  guide: PetCareGuide;
  compact?: boolean;
  fallbackClinic?: PublicDirectoryBranch | null;
}

export function GuideAuthorAttribution({
  guide,
  compact = false,
  fallbackClinic,
}: GuideAuthorAttributionProps) {
  const authorType: GuideAuthorType = guide.authorType ?? 'PLATFORM';
  const avatarUrl =
    resolveSafeGuideUrl(guide.authorAvatarUrl) ?? resolveSafeGuideUrl(guide.authorOrgLogoUrl);

  if (authorType === 'BUSINESS') {
    const authorDisplayName =
      guide.authorName?.trim() || guide.authorOrgName?.trim() || 'Mitra Pawsnora';
    const roleLabel = guide.authorRole?.trim() || 'Mitra Terverifikasi';
    const businessIdentity = formatBusinessIdentityLabel(guide);
    const branchHref = resolveAuthorBranchHref(guide);

    if (compact) {
      return (
        <div className="flex items-start gap-2 text-xs">
          <AuthorAvatar
            src={avatarUrl}
            fallbackName={authorDisplayName}
            variant="BUSINESS"
            compact
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate font-semibold text-ink">{authorDisplayName}</span>
              <span className="inline-flex items-center gap-0.5 rounded-full bg-forest-50 px-1.5 py-0.5 text-[10px] font-medium text-forest-800 ring-1 ring-inset ring-forest-700/15">
                <BadgeCheck className="h-2.5 w-2.5 text-forest-700" aria-hidden="true" />
                {roleLabel}
              </span>
            </div>
            {businessIdentity && (
              <p className="mt-0.5 truncate text-[11px] text-ink-soft">
                {branchHref ? (
                  <Link
                    href={branchHref}
                    className="inline-flex items-center gap-0.5 font-medium text-forest-700 hover:underline"
                  >
                    <Building2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{businessIdentity}</span>
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-0.5">
                    <Building2 className="h-3 w-3 shrink-0 text-ink-mute" aria-hidden="true" />
                    <span className="truncate">{businessIdentity}</span>
                  </span>
                )}
              </p>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-forest-200 bg-forest-50/55 p-3.5 text-xs">
        <div className="flex min-w-0 items-start gap-3">
          <AuthorAvatar src={avatarUrl} fallbackName={authorDisplayName} variant="BUSINESS" />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-sm font-semibold text-ink">{authorDisplayName}</p>
              <Badge tone="forest">
                <BadgeCheck className="mr-1 h-3 w-3 text-forest-700" aria-hidden="true" />
                {roleLabel}
              </Badge>
            </div>
            {businessIdentity && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                {branchHref ? (
                  <Link
                    href={branchHref}
                    className="inline-flex items-center gap-1 font-medium text-forest-800 underline-offset-2 hover:text-forest-900 hover:underline"
                  >
                    <span>{businessIdentity}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </Link>
                ) : (
                  <span className="font-medium text-ink-soft">{businessIdentity}</span>
                )}
              </div>
            )}
          </div>
        </div>
        {branchHref && (
          <Link
            href={branchHref}
            className="inline-flex items-center gap-1 rounded-lg border border-forest-200 bg-white px-3 py-1.5 text-xs font-semibold text-forest-800 transition-colors hover:border-forest-600 hover:bg-forest-50"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
            <span>Profil Cabang</span>
          </Link>
        )}
      </div>
    );
  }

  if (authorType === 'PET_PARENT') {
    const authorDisplayName = guide.authorName?.trim() || 'Pemilik Anabul';
    const petName = guide.authorPetName?.trim() || null;

    if (compact) {
      return (
        <div className="flex items-start gap-2 text-xs">
          <AuthorAvatar
            src={avatarUrl}
            fallbackName={authorDisplayName}
            variant="PET_PARENT"
            compact
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate font-semibold text-ink">{authorDisplayName}</span>
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-inset ring-amber-400/40">
                <Heart className="h-2.5 w-2.5 fill-amber-500 text-amber-600" aria-hidden="true" />
                Pemilik Anabul
              </span>
            </div>
            {petName && (
              <p className="mt-0.5 truncate text-[11px] text-amber-900/80">🐾 {petName}</p>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/90 bg-amber-50/55 p-3.5 text-xs">
        <div className="flex min-w-0 items-center gap-3">
          <AuthorAvatar src={avatarUrl} fallbackName={authorDisplayName} variant="PET_PARENT" />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-sm font-semibold text-ink">{authorDisplayName}</p>
              <Badge tone="ochre">
                <Heart
                  className="mr-1 h-3 w-3 fill-amber-500 text-amber-600"
                  aria-hidden="true"
                />
                Pemilik Anabul
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-ink-soft">
              {petName ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/70 bg-white px-2.5 py-0.5 text-[11px] font-medium text-amber-950">
                  <span aria-hidden="true">🐾</span>
                  <span>{petName}</span>
                </span>
              ) : (
                <span>Berbagi pengalaman merawat anabul di komunitas Pawsnora</span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // PLATFORM (Resmi Pawsnora)
  const platformAuthorName = guide.authorName?.trim() || 'Tim Editorial Pawsnora';
  const platformSubline =
    guide.authorRole?.trim() ||
    (fallbackClinic
      ? `Didukung jaringan mitra klinik terverifikasi termasuk ${fallbackClinic.branch_name}`
      : 'Tim Editorial Pawsnora · Standar edukasi perawatan hewan Indonesia');
  const fallbackClinicHref =
    guide.authorOrgSlug && guide.authorBranchCode && guide.authorBranchIsListed
      ? `/stores/${encodeURIComponent(guide.authorOrgSlug)}/${encodeURIComponent(guide.authorBranchCode)}`
      : fallbackClinic
        ? `/stores/${encodeURIComponent(fallbackClinic.org_slug)}/${encodeURIComponent(fallbackClinic.branch_code)}`
        : null;

  if (compact) {
    return (
      <div className="flex items-center gap-2 text-xs">
        <AuthorAvatar
          src={avatarUrl}
          fallbackName={platformAuthorName}
          variant="PLATFORM"
          compact
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate font-semibold text-ink">{platformAuthorName}</span>
            <span className="inline-flex items-center gap-0.5 rounded-full bg-forest-50 px-1.5 py-0.5 text-[10px] font-medium text-forest-800 ring-1 ring-inset ring-forest-700/15">
              <ShieldCheck className="h-2.5 w-2.5 text-forest-700" aria-hidden="true" />
              Resmi Pawsnora
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-forest-200 bg-forest-50/55 p-3.5 text-xs">
      <div className="flex min-w-0 items-center gap-3">
        <AuthorAvatar src={avatarUrl} fallbackName={platformAuthorName} variant="PLATFORM" />
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-sm font-semibold text-ink">{platformAuthorName}</p>
            <Badge tone="forest">
              <ShieldCheck className="mr-1 h-3 w-3 text-forest-700" aria-hidden="true" />
              Resmi Pawsnora
            </Badge>
          </div>
          <p className="text-ink-soft">{platformSubline}</p>
        </div>
      </div>
      {fallbackClinicHref && (
        <Link
          href={fallbackClinicHref}
          className="inline-flex items-center gap-1 font-medium text-forest-700 hover:underline"
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Lihat Profil Mitra</span>
        </Link>
      )}
    </div>
  );
}

export function GuideAuthorBottomCard({ guide }: { guide: PetCareGuide }) {
  if (guide.authorType !== 'BUSINESS') return null;

  const authorDisplayName =
    guide.authorName?.trim() || guide.authorOrgName?.trim() || 'Mitra Pawsnora';
  const roleLabel = guide.authorRole?.trim() || 'Mitra Terverifikasi';
  const businessIdentity = formatBusinessIdentityLabel(guide);
  const branchHref = resolveAuthorBranchHref(guide);
  const avatarUrl =
    resolveSafeGuideUrl(guide.authorOrgLogoUrl) ?? resolveSafeGuideUrl(guide.authorAvatarUrl);

  return (
    <section
      aria-label="Profil penulis mitra bisnis"
      className="rounded-2xl border border-forest-200 bg-gradient-to-br from-forest-50/80 via-white to-paper/60 p-5 sm:p-6"
    >
      <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-forest-700">
        Ditulis oleh Mitra Bisnis Terverifikasi
      </p>

      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <AuthorAvatar src={avatarUrl} fallbackName={authorDisplayName} variant="BUSINESS" />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-lg font-medium text-ink">{authorDisplayName}</h3>
              <Badge tone="forest">
                <BadgeCheck className="mr-1 h-3 w-3 text-forest-700" aria-hidden="true" />
                {roleLabel}
              </Badge>
            </div>
            {businessIdentity && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-ink-soft">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                <span>{businessIdentity}</span>
              </p>
            )}
            <p className="text-xs leading-relaxed text-ink-soft">
              Ingin berkonsultasi langsung atau menjadwalkan layanan untuk anabul Anda? Lihat jam
              buka, layanan, ulasan pelanggan, dan pesan slot kunjungan secara online.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-forest-200/70 pt-4">
        {branchHref ? (
          <>
            <Link
              href={`${branchHref}?tab=booking`}
              className="touch-press inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-forest-700 px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-forest-800"
            >
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              <span>Booking Online Sekarang</span>
            </Link>
            <Link
              href={branchHref}
              className="touch-press inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-forest-300 bg-white px-4 text-xs font-semibold text-forest-800 transition-colors hover:bg-forest-50"
            >
              <Building2 className="h-4 w-4" aria-hidden="true" />
              <span>Kunjungi Profil Cabang</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-soft">
            <span>Cabang ini belum mengaktifkan halaman profil publik direktori.</span>
            <Link
              href="/discover"
              className="inline-flex items-center gap-1 font-semibold text-forest-700 hover:underline"
            >
              <span>Jelajahi Mitra Terdekat</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

export function GuideDisclaimerBox({ authorType = 'PLATFORM' }: { authorType?: GuideAuthorType }) {
  if (authorType === 'PET_PARENT') {
    return (
      <aside
        role="note"
        className="flex items-start gap-3 rounded-xl border border-amber-300/80 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-950"
      >
        <AlertTriangle
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold text-amber-950">
            Catatan Pengalaman Komunitas Pemilik Anabul
          </p>
          <p className="mt-1 text-amber-900/90">
            Artikel ini berisi cerita dan pengalaman pribadi sesama pemilik hewan, bukan nasihat
            medis dokter hewan. Setiap anabul memiliki kondisi kesehatan yang unik—selalu
            konsultasikan gejala penyakit, diet khusus, atau keluhan fisik secara langsung kepada
            dokter hewan berizin.
          </p>
        </div>
      </aside>
    );
  }

  return (
    <aside
      role="note"
      className="flex items-start gap-3 rounded-xl border border-line bg-paper/65 p-4 text-xs leading-relaxed text-ink-soft"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
      <div>
        <p className="font-semibold text-ink">Catatan Edukasi Medis</p>
        <p className="mt-1 text-ink-mute">
          Artikel ini disusun sebagai panduan edukasi umum dan tidak menggantikan pemeriksaan fisik
          langsung oleh dokter hewan berizin. Jika anabul menunjukkan gejala darurat atau kondisi
          memburuk, segera kunjungi klinik hewan atau{' '}
          <Link href="/emergency" className="font-medium text-forest-700 underline">
            IGD Hewan 24 Jam terdekat
          </Link>
          .
        </p>
      </div>
    </aside>
  );
}
