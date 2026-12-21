'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Clock, MapPin, Phone, Siren, Star } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { TabBar } from '@/components/ui/tab-bar';
import { apiRequest } from '@/lib/api-client';
import { businessTypeLabel } from '@/lib/format';
import { BranchStorefrontBookingTab } from './branch-storefront-booking-tab';
import { BranchStorefrontReviewsTab } from './branch-storefront-reviews-tab';
import { BranchStorefrontShopTab } from './branch-storefront-shop-tab';
import { DAY_NAMES_ID, STOREFRONT_TABS, type StorefrontTabId } from './public.constants';
import type { PublicBranchDetail } from './public.types';
import { PublicNavbar } from './public-navbar';

export function BranchStorefrontView({
  orgSlug,
  branchCode,
}: {
  orgSlug: string;
  branchCode: string;
}) {
  const [activeTab, setActiveTab] = useState<StorefrontTabId>('shop');

  const query = useQuery({
    queryKey: ['public', 'branch', orgSlug, branchCode],
    queryFn: async () =>
      (await apiRequest<PublicBranchDetail>(`/public/branches/${orgSlug}/${branchCode}`)).data,
  });

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <Link
          href="/discover"
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-soft hover:bg-paper-deep hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke direktori</span>
        </Link>

        {query.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        ) : query.isError || !query.data ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <>
            <Panel>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-ink-mute">{query.data.profile.org_name}</p>
                  <h1 className="font-display text-3xl tracking-tight text-ink">
                    {query.data.profile.branch_name}
                  </h1>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="neutral">
                      {businessTypeLabel(query.data.profile.business_type)}
                    </Badge>
                    {query.data.profile.is_emergency_ready && (
                      <Badge tone="danger">
                        <Siren className="mr-1 h-3 w-3" aria-hidden="true" />
                        IGD Siaga
                      </Badge>
                    )}
                    {query.data.profile.is_24_hours && (
                      <Badge tone="forest">
                        <Clock className="mr-1 h-3 w-3" aria-hidden="true" />
                        24 Jam
                      </Badge>
                    )}
                    <Badge tone="warn">
                      <Star className="mr-1 h-3 w-3 fill-current" aria-hidden="true" />
                      {Number(query.data.profile.average_rating).toFixed(1)} (
                      {query.data.profile.review_count} ulasan)
                    </Badge>
                  </div>
                  {query.data.profile.description && (
                    <p className="max-w-2xl text-sm leading-relaxed text-ink-soft">
                      {query.data.profile.description}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-1 text-xs text-ink-soft">
                    {(query.data.profile.address || query.data.profile.city) && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
                        {[
                          query.data.profile.address,
                          query.data.profile.city,
                          query.data.profile.province,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    )}
                    {query.data.profile.phone && (
                      <span className="inline-flex items-center gap-1.5 font-mono">
                        <Phone className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
                        {query.data.profile.phone}
                      </span>
                    )}
                  </div>
                </div>

                {query.data.operating_hours.length > 0 && (
                  <div className="w-full rounded-xl border border-line bg-paper/45 p-4 lg:w-72">
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                      Jam Operasional
                    </p>
                    <dl className="mt-2 space-y-1 text-xs">
                      {query.data.operating_hours.map((h) => (
                        <div key={h.day_of_week} className="flex justify-between gap-2">
                          <dt className="text-ink-soft">
                            {DAY_NAMES_ID[h.day_of_week] ?? h.day_of_week}
                          </dt>
                          <dd className="font-mono text-ink">
                            {h.is_closed
                              ? 'Tutup'
                              : `${h.open_time ?? '08:00'}–${h.close_time ?? '17:00'}`}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
            </Panel>

            <TabBar tabs={STOREFRONT_TABS} activeTab={activeTab} onChange={setActiveTab} />

            {activeTab === 'shop' && (
              <BranchStorefrontShopTab
                profile={query.data.profile}
                products={query.data.products}
              />
            )}
            {activeTab === 'booking' && (
              <BranchStorefrontBookingTab
                profile={query.data.profile}
                services={query.data.services}
              />
            )}
            {activeTab === 'reviews' && (
              <BranchStorefrontReviewsTab
                profile={query.data.profile}
                reviews={query.data.reviews}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
