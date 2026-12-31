'use client';

import { Skeleton } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/panel';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { resolveCmsIcon } from '@/lib/cms-icon.registry';

export function HomeTrustSection() {
  const siteConfig = usePublicSiteConfig();
  const landing = siteConfig.data?.home_landing_sections;
  const trustCards = landing?.trust_cards ?? [];
  const onboardingSteps = landing?.onboarding_steps ?? [];

  const trustEyebrow = landing?.trust_eyebrow?.trim() || 'Kesiapan Operasional & Keamanan';
  const trustHeadline =
    landing?.trust_headline?.trim() || 'Dibangun untuk Realita Operasional Pet Care di Indonesia';
  const onboardingEyebrow = landing?.onboarding_eyebrow?.trim() || 'Mulai Cepat';
  const onboardingHeadline =
    landing?.onboarding_headline?.trim() || 'Langsung Jalan dalam 3 Langkah Singkat';

  if (!siteConfig.isLoading && trustCards.length === 0 && onboardingSteps.length === 0) {
    return null;
  }

  return (
    <section
      id="kepercayaan"
      className="scroll-mt-20 mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 sm:py-12"
    >
      {(siteConfig.isLoading || trustCards.length > 0) && (
        <div>
          <div className="max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
              {trustEyebrow}
            </p>
            <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
              {trustHeadline}
            </h2>
          </div>

          {siteConfig.isLoading && trustCards.length === 0 ? (
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} className="h-36 w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {trustCards.map((card, idx) => {
                const Icon = resolveCmsIcon(card.icon_key);
                return (
                  <div
                    key={card.id || `${card.title}-${idx}`}
                    className="rounded-xl border border-line bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-50 text-forest-700 ring-1 ring-forest-200/80">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      {card.badge && <Badge tone="forest">{card.badge}</Badge>}
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-ink">{card.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                      {card.description}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Langkah Singkat Onboarding */}
      {(siteConfig.isLoading || onboardingSteps.length > 0) && (
        <div className="border-t border-line pt-9">
          <div className="max-w-xl">
            <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
              {onboardingEyebrow}
            </p>
            <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
              {onboardingHeadline}
            </h2>
          </div>

          {siteConfig.isLoading && onboardingSteps.length === 0 ? (
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Skeleton key={idx} className="h-40 w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {onboardingSteps.map((item, idx) => {
                const Icon = resolveCmsIcon(item.icon_key);
                return (
                  <div
                    key={`${item.step}-${idx}`}
                    className="rounded-xl border border-line bg-white p-5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-50 text-forest-700 ring-1 ring-forest-200/80">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="font-mono text-xs font-semibold text-ink-mute">
                        {item.step}
                      </span>
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-ink">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
