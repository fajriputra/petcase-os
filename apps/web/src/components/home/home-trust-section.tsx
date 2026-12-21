import { Badge } from '@/components/ui/panel';
import { HOME_ONBOARDING_STEPS, HOME_TRUST_CARDS } from './home.constants';

export function HomeTrustSection() {
  return (
    <section
      id="kepercayaan"
      className="scroll-mt-20 mx-auto max-w-6xl space-y-14 px-4 py-14 sm:px-6 sm:py-16"
    >
      <div>
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
            Kesiapan Operasional & Keamanan
          </p>
          <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
            Dibangun untuk Realita Operasional Pet Care di Indonesia
          </h2>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {HOME_TRUST_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-xl border border-line bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-50 text-forest-700 ring-1 ring-forest-200/80">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <Badge tone="forest">{card.badge}</Badge>
                </div>
                <h3 className="mt-4 text-base font-semibold text-ink">{card.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{card.description}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3 Langkah Singkat Onboarding */}
      <div className="border-t border-line pt-12">
        <div className="max-w-xl">
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
            Mulai Cepat
          </p>
          <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
            Langsung Jalan dalam 3 Langkah Singkat
          </h2>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {HOME_ONBOARDING_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="rounded-xl border border-line bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-50 text-forest-700 ring-1 ring-forest-200/80">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-xs font-semibold text-ink-mute">{item.step}</span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-ink">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{item.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
