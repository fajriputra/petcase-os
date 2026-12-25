'use client';

import { ArrowRight, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import { HOME_MODULE_TABS } from './home.constants';
import type { HomeModuleTab } from './home.types';

export function HomeModuleShowcaseSection() {
  const [activeId, setActiveId] = useState<HomeModuleTab['id']>('grooming');
  const activeTab = HOME_MODULE_TABS.find((t) => t.id === activeId) ?? HOME_MODULE_TABS[0];
  if (!activeTab) return null;

  return (
    <section id="module" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-10 sm:px-6 sm:py-12">
      <div className="max-w-2xl">
        <p className="font-mono text-xs uppercase tracking-[0.12em] text-clay-600">
          Eksplorasi Ruang Kerja Modular
        </p>
        <h2 className="mt-1.5 font-display text-2xl tracking-tight text-ink sm:text-3xl">
          Aktifkan modul sesuai skala bisnis — dari petshop tunggal hingga rumah sakit hewan
        </h2>
      </div>

      {/* 6 Tab Interaktif */}
      <div
        role="tablist"
        aria-label="Pilih modul operasional"
        className="no-scrollbar mt-6 flex items-center gap-2 overflow-x-auto pb-2"
      >
        {HOME_MODULE_TABS.map((tab) => {
          const Icon = tab.icon;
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
          <p className="mt-2.5 text-sm leading-relaxed text-ink-soft">{activeTab.summary}</p>
          <ul className="mt-4 space-y-2.5 text-sm text-ink sm:mt-5">
            {activeTab.bullets.map((bullet) => (
              <li key={bullet} className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-forest-700"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">{bullet}</span>
              </li>
            ))}
          </ul>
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
              {activeTab.previewTitle}
            </p>
            <Badge tone="ok">{activeTab.previewBadge}</Badge>
          </div>

          {/* Metrik: 1 kolom horizontal rapi di layar < md agar kata tidak terpotong tengah kata */}
          <div className="mt-3.5 grid grid-cols-1 gap-2 md:grid-cols-3 md:gap-2.5">
            {activeTab.previewMetrics.map((m) => (
              <div
                key={m.label}
                className="flex items-center justify-between gap-3 rounded-lg border border-line bg-white px-3.5 py-2.5 md:block md:p-3"
              >
                <p className="text-xs text-ink-mute md:text-[11px]">{m.label}</p>
                <p className="shrink-0 whitespace-nowrap font-mono text-sm font-semibold text-ink md:mt-1">
                  {m.value}
                </p>
              </div>
            ))}
          </div>

          {/* Baris jadwal: tanpa truncate agar nama hewan & layanan terbaca penuh di mobile */}
          <div className="mt-3.5 space-y-2">
            {activeTab.previewRows.map((row) => (
              <div
                key={row.title}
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
        </div>
      </div>
    </section>
  );
}
