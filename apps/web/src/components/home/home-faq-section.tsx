'use client';

import { ChevronDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { RichTextRenderer } from '@/components/rich-text/rich-text-renderer';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/feedback';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { cn } from '@/lib/cn';

export function HomeFaqSection() {
  const siteConfigQuery = usePublicSiteConfig();
  const faqItems = useMemo(
    () => siteConfigQuery.data?.home_faqs ?? [],
    [siteConfigQuery.data?.home_faqs],
  );

  const [openIds, setOpenIds] = useState<string[] | null>(null);
  const effectiveOpenIds = useMemo(
    () => (openIds !== null ? openIds : faqItems[0] ? [faqItems[0].id] : []),
    [openIds, faqItems],
  );
  const allOpen = faqItems.length > 0 && effectiveOpenIds.length >= faqItems.length;

  function toggleOne(id: string) {
    setOpenIds((prev) => {
      const current = prev !== null ? prev : faqItems[0] ? [faqItems[0].id] : [];
      return current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    });
  }

  function toggleAll() {
    setOpenIds(allOpen ? [] : faqItems.map((item) => item.id));
  }

  if (!siteConfigQuery.isLoading && faqItems.length === 0) {
    return null;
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
        {faqItems.length > 0 && (
          <Button type="button" variant="secondary" size="sm" onClick={toggleAll}>
            {allOpen ? 'Tutup Semua' : 'Buka Semua'}
          </Button>
        )}
      </div>

      {siteConfigQuery.isLoading && faqItems.length === 0 ? (
        <div className="mt-6 space-y-2.5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="mt-6 space-y-2.5">
          {faqItems.map((item) => {
            const isOpen = effectiveOpenIds.includes(item.id);
            const answerHtml = item.answer_rich?.html?.trim() ?? '';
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
                    {answerHtml ? (
                      <RichTextRenderer
                        html={answerHtml}
                        className="!text-sm !leading-relaxed !text-ink-soft [&>*+*]:!mt-2"
                      />
                    ) : (
                      item.answer
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
