import { Badge } from '@/components/ui/panel';
import { HOME_ADVANTAGE_CARDS } from './home.constants';

export function HomeAdvantageGridSection() {
  return (
    <section id="unggulan" className="scroll-mt-20 border-y border-line bg-white">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-clay-600">
            Kapabilitas Ekosistem PetCare OS
          </p>
          <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
            Dua belas fondasi modern untuk operasional klinik, petshop & pelayanan pelanggan
          </h2>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {HOME_ADVANTAGE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-xl border border-line bg-paper/35 p-5 transition-colors hover:border-forest-600/50 hover:bg-white"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest-50 text-forest-700 ring-1 ring-forest-200/80">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <Badge tone="forest">{card.badge}</Badge>
                </div>
                <h3 className="mt-3.5 text-base font-semibold text-ink">{card.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{card.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
