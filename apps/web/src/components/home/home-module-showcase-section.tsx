'use client';

import { ArrowRight, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { RichTextRenderer } from '@/components/rich-text/rich-text-renderer';
import { Skeleton } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/panel';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { resolveCmsIcon } from '@/lib/cms-icon.registry';
import { cn } from '@/lib/cn';

export function HomeModuleShowcaseSection() {
  const siteConfig = usePublicSiteConfig();
  const landing = siteConfig.data?.home_landing_sections;
  const modules = landing?.modules ?? [];
  const [activeId, setActiveId] = useState<string>('');

  const eyebrow = landing?.modules_eyebrow?.trim() || 'Eksplorasi Ruang Kerja Modular';
  const headline =
    landing?.modules_headline?.trim() ||
    'Aktifkan modul sesuai skala bisnis — dari petshop tunggal hingga rumah sakit hewan';
  const subheadline = landing?.modules_subheadline?.trim() || '';

  if (siteConfig.isLoading && modules.length === 0) {
    return (
      <section id="module" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-10 sm:px-6 sm:py-12">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-clay-600">{eyebrow}</p>
          <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
            {headline}
          </h2>
        </div>
        <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-10 w-36 shrink-0 rounded-xl" />
          ))}
        </div>
        <div className="mt-5 grid grid-cols-1 gap-6 rounded-2xl border border-line bg-white p-6 lg:grid-cols-2">
          <div className="space-y-3">
            <Skeleton className="h-6 w-28 rounded-full" />
            <Skeleton className="h-7 w-4/5" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-5 w-5/6" />
          </div>
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </section>
    );
  }

  const activeTab = modules.find((t) => t.id === activeId) ?? modules[0];
  if (!activeTab) return null;

  const summaryHtml = activeTab.summary_rich?.html?.trim() ?? '';

  return (
    <section id="module" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-10 sm:px-6 sm:py-12">
      <div className="max-w-2xl">
        <p className="font-mono text-xs uppercase tracking-[0.12em] text-clay-600">{eyebrow}</p>
        <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
          {headline}
        </h2>
        {subheadline && (
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{subheadline}</p>
        )}
      </div>

      {/* Tab Interaktif */}
      <div
        role="tablist"
        aria-label="Pilih modul operasional"
        className="no-scrollbar mt-6 flex items-center gap-2 overflow-x-auto pb-2"
      >
        {modules.map((tab) => {
          const Icon = resolveCmsIcon(tab.icon_key);
          const active = tab.id === activeTab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveId(tab.id)}
              className={cn(
                'touch-press inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-medium transition-all duration-200 sm:px-4 sm:py-2.5 sm:text-sm',
                active
                  ? 'border-forest-700 bg-forest-700 text-white shadow-sm'
                  : 'border-line-strong bg-white text-ink-soft hover:border-forest-600 hover:text-ink',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Konten Tab + Panel Preview UI */}
      <div
        key={activeTab.id}
        className="mt-5 grid grid-cols-1 animate-fade-up gap-5 overflow-hidden rounded-2xl border border-line bg-white p-4 shadow-sm sm:gap-6 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center lg:p-8"
      >
        <div className="min-w-0">
          <Badge tone="forest">{activeTab.label}</Badge>
          <h3 className="mt-3 font-display text-xl leading-snug text-ink sm:text-2xl">
            {activeTab.headline}
          </h3>
          {summaryHtml ? (
            <RichTextRenderer
              html={summaryHtml}
              className="mt-2.5 !text-sm !leading-relaxed !text-ink-soft [&>*+*]:!mt-2"
            />
          ) : activeTab.summary ? (
            <p className="mt-2.5 text-sm leading-relaxed text-ink-soft">{activeTab.summary}</p>
          ) : null}

          {activeTab.bullets && activeTab.bullets.length > 0 && (
            <ul className="mt-4 space-y-2.5 text-sm text-ink sm:mt-5">
              {activeTab.bullets.map((bullet, idx) => (
                <li key={`${activeTab.id}-b-${idx}`} className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-forest-700"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">{bullet}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 flex flex-col gap-2 sm:mt-6 sm:flex-row sm:flex-wrap sm:gap-2.5">
            <Link
              href="/auth/register?type=business"
              className="touch-press inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white transition-colors hover:bg-forest-800"
            >
              <span>Coba Gratis 14 Hari</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
            <a
              href="#pricing"
              className="touch-press inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border border-line-strong bg-paper/50 px-4 text-sm font-medium text-ink hover:bg-paper-deep"
            >
              Lihat Paket Harga
            </a>
          </div>
        </div>

        {/* Simulasi Panel Operasional */}
        <div className="min-w-0 overflow-hidden rounded-xl border border-line bg-paper/55 p-3.5 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <p className="min-w-0 text-sm font-semibold leading-snug text-ink">
              {activeTab.preview_title}
            </p>
            {activeTab.preview_badge && <Badge tone="ok">{activeTab.preview_badge}</Badge>}
          </div>

          {/* Metrik: 1 kolom horizontal rapi di layar < md agar kata tidak terpotong tengah kata */}
          {activeTab.preview_metrics && activeTab.preview_metrics.length > 0 && (
            <div className="mt-3.5 grid grid-cols-1 gap-2 md:grid-cols-3 md:gap-2.5">
              {activeTab.preview_metrics.map((m, idx) => (
                <div
                  key={`${activeTab.id}-m-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-line bg-white px-3.5 py-2.5 md:block md:p-3"
                >
                  <p className="text-xs text-ink-mute md:text-[11px]">{m.label}</p>
                  <p className="shrink-0 whitespace-nowrap font-mono text-sm font-semibold text-ink md:mt-1">
                    {m.value}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Baris jadwal: tanpa truncate agar nama hewan & layanan terbaca penuh di mobile */}
          {activeTab.preview_rows && activeTab.preview_rows.length > 0 && (
            <div className="mt-3.5 space-y-2">
              {activeTab.preview_rows.map((row, idx) => (
                <div
                  key={`${activeTab.id}-r-${idx}`}
                  className="flex flex-col gap-2 rounded-lg border border-line bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-snug text-ink">{row.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">{row.detail}</p>
                  </div>
                  <span className="w-fit shrink-0 whitespace-nowrap rounded-full bg-forest-50 px-2.5 py-0.5 text-[11px] font-semibold text-forest-800">
                    {row.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
