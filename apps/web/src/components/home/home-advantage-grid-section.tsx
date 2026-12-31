'use client';

import { Skeleton } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/panel';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { resolveCmsIcon } from '@/lib/cms-icon.registry';

export function HomeAdvantageGridSection() {
  const siteConfig = usePublicSiteConfig();
  const landing = siteConfig.data?.home_landing_sections;
  const advantages = landing?.advantages ?? [];

  const eyebrow = landing?.advantages_eyebrow?.trim() || 'Kapabilitas Ekosistem Pawsnora';
  const headline =
    landing?.advantages_headline?.trim() ||
    'Dua belas fondasi modern untuk operasional klinik, petshop & pelayanan pelanggan';

  if (!siteConfig.isLoading && advantages.length === 0) {
    return null;
  }

  return (
    <section id="unggulan" className="scroll-mt-20 border-y border-line bg-white">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-clay-600">{eyebrow}</p>
          <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
            {headline}
          </h2>
        </div>

        {siteConfig.isLoading && advantages.length === 0 ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-40 w-full rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {advantages.map((card, idx) => {
              const Icon = resolveCmsIcon(card.icon_key);
              return (
                <div
                  key={card.id || `${card.title}-${idx}`}
                  className="rounded-xl border border-line bg-paper/35 p-5 transition-colors hover:border-forest-600/50 hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest-50 text-forest-700 ring-1 ring-forest-200/80">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    {card.badge && <Badge tone="forest">{card.badge}</Badge>}
                  </div>
                  <h3 className="mt-3.5 text-base font-semibold text-ink">{card.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                    {card.description}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
