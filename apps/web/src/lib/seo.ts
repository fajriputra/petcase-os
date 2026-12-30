import type { PetCareGuide } from '@/components/public/guides.types';
import type { PublicBranchDetail, PublicDirectoryBranch } from '@/components/public/public.types';

export const SITE_NAME = 'Pawsnora';
export const SITE_TAGLINE = 'Direktori Klinik Hewan, Petshop & Platform Operasional Pet Care';
export const SITE_DESCRIPTION =
  'Temukan klinik hewan, IGD 24 jam, petshop, salon grooming & pet hotel terdekat dengan ulasan terverifikasi dan booking 24/7. Sekaligus platform operasional modern untuk bisnis pet care Indonesia.';

export function getSiteUrl(): string {
  const raw =
    process.env.SITE_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://pawsnora.com';
  return raw.replace(/\/+$/, '');
}

export function toAbsoluteSiteUrl(path: string): string {
  const base = getSiteUrl();
  if (!path || path === '/') return base;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

function getApiOriginForSeo(): string {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Abaikan bila NEXT_PUBLIC_API_BASE_URL relatif atau tidak valid; fallback ke getSiteUrl()
    }
  }
  return getSiteUrl();
}

export function toAbsoluteMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('//')) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return null;
  if (trimmed.startsWith('/api/')) {
    return `${getApiOriginForSeo()}${trimmed}`;
  }
  return toAbsoluteSiteUrl(trimmed);
}

export const POPULAR_INDONESIAN_CITIES: readonly string[] = [
  'Jakarta Selatan',
  'Jakarta Pusat',
  'Jakarta Barat',
  'Jakarta Utara',
  'Jakarta Timur',
  'Tangerang Selatan',
  'Bandung',
  'Surabaya',
  'Bekasi',
  'Depok',
  'Bogor',
  'Yogyakarta',
  'Semarang',
  'Medan',
  'Denpasar',
  'Makassar',
];

export interface SeoCategoryDefinition {
  readonly slug: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly businessType?: string;
  readonly keyword?: string;
  readonly emergencyOnly?: boolean;
  readonly open24h?: boolean;
  readonly ecommerceOnly?: boolean;
}

export const SEO_CATEGORY_DEFINITIONS: readonly SeoCategoryDefinition[] = [
  {
    slug: 'klinik-hewan',
    label: 'Klinik & Dokter Hewan',
    shortLabel: 'Klinik Hewan',
    businessType: 'VETERINARY_CLINIC',
    description:
      'Daftar klinik hewan dan praktik dokter hewan terpercaya untuk konsultasi, vaksinasi, sterilisasi, laboratorium, dan penanganan medis anabul.',
  },
  {
    slug: 'rumah-sakit-hewan',
    label: 'Rumah Sakit Hewan',
    shortLabel: 'RS Hewan',
    businessType: 'ANIMAL_HOSPITAL',
    description:
      'Rumah sakit hewan dengan fasilitas rawat inap, ICU, bedah, laboratorium, dan kesiapsiagaan dokter hewan berpengalaman.',
  },
  {
    slug: 'petshop',
    label: 'Petshop & Toko Pakan',
    shortLabel: 'Petshop',
    businessType: 'PETSHOP',
    ecommerceOnly: true,
    description:
      'Belanja pakan kucing, pakan anjing, pasir, vitamin, dan perlengkapan hewan langsung dari petshop cabang terdekat dengan kurir cepat.',
  },
  {
    slug: 'grooming',
    label: 'Salon Grooming & Spa Hewan',
    shortLabel: 'Grooming',
    keyword: 'grooming',
    description:
      'Layanan mandi sehat, mandi jamur/kutu, potong bulu, dan perawatan kuku kucing & anjing dengan jadwal booking online 24/7.',
  },
  {
    slug: 'pet-hotel',
    label: 'Pet Hotel & Penitipan Hewan',
    shortLabel: 'Pet Hotel',
    keyword: 'hotel',
    description:
      'Penitipan kucing dan anjing aman dengan ruang nyaman, jadwal pakan teratur, dan laporan foto harian langsung ke pemilik.',
  },
  {
    slug: 'igd-24-jam',
    label: 'IGD Hewan Darurat 24 Jam',
    shortLabel: 'IGD 24 Jam',
    emergencyOnly: true,
    open24h: true,
    description:
      'Daftar klinik dan rumah sakit hewan siaga IGD 24 jam untuk pertolongan darurat medis kucing dan anjing kapan saja.',
  },
];

export function slugifyCity(city: string): string {
  return city
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function humanizeCitySlug(slug: string): string {
  const normalized = slugifyCity(decodeURIComponent(slug));
  const popular = POPULAR_INDONESIAN_CITIES.find((c) => slugifyCity(c) === normalized);
  if (popular) return popular;
  return normalized
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function findSeoCategory(slug: string): SeoCategoryDefinition | undefined {
  const normalized = slug.trim().toLowerCase();
  return SEO_CATEGORY_DEFINITIONS.find((cat) => cat.slug === normalized);
}

const SCHEMA_DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export function buildOrganizationJsonLd(profile?: {
  brand_name?: string;
  support_email?: string;
  description?: string;
  country_served?: string;
}): Record<string, unknown> {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: profile?.brand_name || SITE_NAME,
    url: siteUrl,
    logo: `${siteUrl}/opengraph-image`,
    email: profile?.support_email || 'hellopawsnora@gmail.com',
    description: profile?.description || SITE_DESCRIPTION,
    areaServed: {
      '@type': 'Country',
      name: profile?.country_served || 'Indonesia',
    },
  };
}

export function buildWebsiteJsonLd(profile?: {
  brand_name?: string;
  tagline?: string;
  description?: string;
}): Record<string, unknown> {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: profile?.brand_name?.trim() || SITE_NAME,
    description: profile?.description?.trim() || SITE_DESCRIPTION,
    url: siteUrl,
    inLanguage: 'id-ID',
    potentialAction: {
      '@type': 'SearchAction',
      target: `${siteUrl}/discover?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildSoftwareApplicationJsonLd(
  plans?: ReadonlyArray<{ price_amount: string }>,
): Record<string, unknown> {
  const prices = (plans ?? [])
    .map((p) => Math.round(Number(p.price_amount)))
    .filter((n) => Number.isFinite(n) && n > 0);
  const lowPrice = prices.length > 0 ? String(Math.min(...prices)) : '299000';
  const highPrice = prices.length > 0 ? String(Math.max(...prices)) : '1999000';
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Pawsnora Pet Care OS',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web, Android, iOS',
    inLanguage: 'id-ID',
    description:
      'Aplikasi kasir POS, rekam medis SOAP, grooming, pet hotel, stok FEFO, toko online & WhatsApp otomatis untuk klinik hewan dan petshop di Indonesia.',
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'IDR',
      lowPrice,
      highPrice,
      offerCount: String(prices.length || 3),
    },
  };
}

export function buildBreadcrumbJsonLd(
  items: ReadonlyArray<{ name: string; path: string }>,
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: toAbsoluteSiteUrl(item.path),
    })),
  };
}

export function buildFaqJsonLd(
  items: ReadonlyArray<{ question: string; answer: string }>,
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}

function resolveSchemaBusinessType(businessType: string): string | string[] {
  if (
    businessType === 'VETERINARY_CLINIC' ||
    businessType === 'ANIMAL_HOSPITAL' ||
    businessType === 'VETERINARY_PRACTICE'
  ) {
    return 'VeterinaryCare';
  }
  if (businessType === 'PETSHOP') {
    return 'PetStore';
  }
  return ['LocalBusiness', 'PetStore'];
}

function buildSameAsLinks(profile: PublicDirectoryBranch): string[] {
  const links: string[] = [];
  if (profile.website_url) {
    links.push(profile.website_url);
  }
  if (profile.instagram_handle) {
    const clean = profile.instagram_handle.replace(/^@/, '').trim();
    if (clean) {
      links.push(clean.startsWith('http') ? clean : `https://instagram.com/${clean}`);
    }
  }
  if (profile.tiktok_handle) {
    const clean = profile.tiktok_handle.replace(/^@/, '').trim();
    if (clean) {
      links.push(clean.startsWith('http') ? clean : `https://tiktok.com/@${clean}`);
    }
  }
  return links;
}

export function buildBranchJsonLd(detail: PublicBranchDetail): Record<string, unknown> {
  const { profile, operating_hours, reviews, services, products } = detail;
  const pageUrl = toAbsoluteSiteUrl(`/stores/${profile.org_slug}/${profile.branch_code}`);
  const images = [
    toAbsoluteMediaUrl(profile.cover_image_url),
    ...(profile.gallery_photos ?? []).map((p) => toAbsoluteMediaUrl(p.url)),
  ].filter((v): v is string => Boolean(v));
  const uniqueImages = Array.from(new Set(images));

  const openingHoursSpecification = operating_hours
    .filter((h) => !h.is_closed)
    .map((h) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: SCHEMA_DAY_NAMES[h.day_of_week] ?? 'Monday',
      opens: h.open_time ?? '08:00',
      closes: h.close_time ?? '17:00',
    }));

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': resolveSchemaBusinessType(profile.business_type),
    name: `${profile.branch_name} — ${profile.org_name}`,
    description:
      profile.description ||
      profile.headline ||
      `${profile.branch_name} (${profile.org_name}) melayani booking online, belanja produk petshop, dan perawatan hewan terpercaya di ${profile.city ?? 'Indonesia'}.`,
    url: pageUrl,
    image: uniqueImages.length > 0 ? uniqueImages : [`${pageUrl}/opengraph-image`],
    telephone: profile.phone ?? undefined,
    priceRange: 'Rp',
    address: {
      '@type': 'PostalAddress',
      streetAddress: profile.address ?? undefined,
      addressLocality: profile.city ?? undefined,
      addressRegion: profile.province ?? undefined,
      addressCountry: 'ID',
    },
  };

  if (profile.latitude && profile.longitude) {
    jsonLd.geo = {
      '@type': 'GeoCoordinates',
      latitude: Number(profile.latitude),
      longitude: Number(profile.longitude),
    };
  }

  if (openingHoursSpecification.length > 0) {
    jsonLd.openingHoursSpecification = openingHoursSpecification;
  }

  const sameAs = buildSameAsLinks(profile);
  if (sameAs.length > 0) {
    jsonLd.sameAs = sameAs;
  }

  if (profile.review_count > 0 && Number(profile.average_rating) > 0) {
    jsonLd.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(profile.average_rating).toFixed(1),
      reviewCount: profile.review_count,
      bestRating: 5,
      worstRating: 1,
    };
  }

  if (reviews.length > 0) {
    jsonLd.review = reviews.slice(0, 5).map((rev) => ({
      '@type': 'Review',
      author: {
        '@type': 'Person',
        name: rev.customer_name,
      },
      datePublished: rev.created_at,
      reviewBody: rev.comment ?? 'Pelayanan ramah dan profesional.',
      reviewRating: {
        '@type': 'Rating',
        ratingValue: rev.rating,
        bestRating: 5,
        worstRating: 1,
      },
    }));
  }

  const offerItems = [
    ...services.slice(0, 6).map((svc) => ({
      '@type': 'Offer',
      itemOffered: {
        '@type': 'Service',
        name: svc.name,
      },
      price: Number(svc.base_price),
      priceCurrency: 'IDR',
    })),
    ...products.slice(0, 6).map((prod) => ({
      '@type': 'Offer',
      itemOffered: {
        '@type': 'Product',
        name: `${prod.product_name} (${prod.variant_name})`,
        sku: prod.sku,
      },
      price: Number(prod.sell_price),
      priceCurrency: 'IDR',
      availability:
        Number(prod.available_stock) > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
    })),
  ];

  if (offerItems.length > 0) {
    jsonLd.hasOfferCatalog = {
      '@type': 'OfferCatalog',
      name: `Layanan & Produk ${profile.branch_name}`,
      itemListElement: offerItems,
    };
  }

  return jsonLd;
}

export function buildCityDirectoryJsonLd(
  cityName: string,
  categoryLabel: string | null,
  branches: PublicDirectoryBranch[],
  canonicalPath: string,
): Record<string, unknown> {
  const title = categoryLabel
    ? `${categoryLabel} Terbaik di ${cityName}`
    : `Klinik Hewan, Petshop & Grooming di ${cityName}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: title,
    url: toAbsoluteSiteUrl(canonicalPath),
    inLanguage: 'id-ID',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: branches.length,
      itemListElement: branches.slice(0, 12).map((b, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: `${b.branch_name} (${b.org_name})`,
        url: toAbsoluteSiteUrl(`/stores/${b.org_slug}/${b.branch_code}`),
      })),
    },
  };
}

export function buildGuideArticleJsonLd(
  guide: PetCareGuide,
  reviewerClinic?: PublicDirectoryBranch | null,
): Record<string, unknown> {
  const url = toAbsoluteSiteUrl(`/guides/${guide.slug}`);
  const authorName = guide.authorName?.trim();
  const article: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: guide.title,
    description: guide.summary,
    datePublished: guide.publishedAt,
    dateModified: guide.updatedAt,
    inLanguage: 'id-ID',
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
    author: authorName
      ? {
          '@type': 'Person',
          name: authorName,
          ...(guide.authorRole?.trim() ? { jobTitle: guide.authorRole.trim() } : {}),
        }
      : {
          '@type': 'Organization',
          name: 'Tim Editorial Medis Pawsnora',
          url: getSiteUrl(),
        },
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      logo: {
        '@type': 'ImageObject',
        url: toAbsoluteSiteUrl('/opengraph-image'),
      },
    },
    keywords: guide.keywords.join(', '),
  };

  if (reviewerClinic) {
    article.reviewedBy = {
      '@type': 'VeterinaryCare',
      name: `${reviewerClinic.branch_name} (${reviewerClinic.org_name})`,
      url: toAbsoluteSiteUrl(`/stores/${reviewerClinic.org_slug}/${reviewerClinic.branch_code}`),
    };
  }

  return article;
}
