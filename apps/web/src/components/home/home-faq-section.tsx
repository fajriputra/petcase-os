'use client';

import { ChevronDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { cn } from '@/lib/cn';
import { HOME_FAQ_ITEMS } from './home.constants';

export function HomeFaqSection() {
  const siteConfigQuery = usePublicSiteConfig();
  const faqItems = useMemo(() => {
    const live = siteConfigQuery.data?.home_faqs;
    return live && live.length > 0 ? live : HOME_FAQ_ITEMS;
  }, [siteConfigQuery.data?.home_faqs]);

  const [openIds, setOpenIds] = useState<string[]>([HOME_FAQ_ITEMS[0]?.id ?? 'trial']);
  const allOpen = faqItems.length > 0 && openIds.length >= faqItems.length;

  function toggleOne(id: string) {
    setOpenIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function toggleAll() {
    setOpenIds(allOpen ? [] : faqItems.map((item) => item.id));
  }

  return (
    <section id="faq" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
            Pertanyaan Umum
          </p>
          <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
            Jawaban Cepat Sebelum Anda Memulai
          </h2>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={toggleAll}>
          {allOpen ? 'Tutup Semua' : 'Buka Semua'}
        </Button>
      </div>

      <div className="mt-6 space-y-2.5">
        {faqItems.map((item) => {
          const isOpen = openIds.includes(item.id);
          return (
            <div
              key={item.id}
              className="overflow-hidden rounded-xl border border-line bg-white transition-colors"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleOne(item.id)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
              >
                <span className="text-sm font-semibold text-ink sm:text-[15px]">
                  {item.question}
                </span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 shrink-0 text-ink-mute transition-transform',
                    isOpen && 'rotate-180 text-forest-700',
                  )}
                  aria-hidden="true"
                />
              </button>
              {isOpen && (
                <div className="border-t border-line/70 bg-paper/30 px-5 py-3.5 text-sm leading-relaxed text-ink-soft">
                  {item.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
