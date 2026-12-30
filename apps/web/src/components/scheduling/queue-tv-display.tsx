'use client';

import {
  AlertTriangle,
  Clock,
  MonitorOff,
  Radio,
  Stethoscope,
  Users,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { formatEnumLabel, formatLongDate } from '@/lib/format';
import { QUEUE_SERVICE_LABELS, type QueueTriageLevel } from './scheduling.constants';
import type { QueueTicketItem } from './scheduling.types';
import { getTriageLevel } from './scheduling.utils';

function TriageIcon({ levelKey, className }: { levelKey: QueueTriageLevel['key']; className?: string }) {
  switch (levelKey) {
    case 'CRITICAL':
      return <AlertTriangle className={className} aria-hidden="true" />;
    case 'URGENT':
      return <Zap className={className} aria-hidden="true" />;
    case 'REGULAR':
      return <Stethoscope className={className} aria-hidden="true" />;
    default:
      return <Clock className={className} aria-hidden="true" />;
  }
}

interface QueueTvDisplayProps {
  open: boolean;
  onClose: () => void;
  activeTickets: QueueTicketItem[];
  upcomingTickets: QueueTicketItem[];
}

export function QueueTvDisplay({
  open,
  onClose,
  activeTickets,
  upcomingTickets,
}: QueueTvDisplayProps) {
  const [mounted, setMounted] = useState(false);
  const [clock, setClock] = useState(() => new Date());

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
      clearInterval(timer);
    };
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const wibTime = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(clock);

  const calledPrimary =
    activeTickets.find((t) => t.status === 'CALLED') ?? activeTickets[0] ?? null;
  const secondaryActive = calledPrimary
    ? activeTickets.filter((t) => t.id !== calledPrimary.id).slice(0, 3)
    : [];
  const nextFive = upcomingTickets.slice(0, 5);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mode Layar TV Ruang Tunggu"
      className="fixed inset-0 z-[120] flex flex-col bg-[#0d2219] text-paper"
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#091812] px-6 py-4 sm:px-10">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-forest-600/30 ring-1 ring-forest-400/30">
            <Radio className="h-5 w-5 animate-pulse text-emerald-300" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300/90">
              Layar Antrean Ruang Tunggu
            </p>
            <h1 className="font-display text-xl font-semibold text-white sm:text-2xl">
              {formatLongDate(clock, 'Asia/Jakarta')}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-5">
          <div className="text-right">
            <div className="font-mono text-2xl font-bold tracking-wider text-white sm:text-3xl">
              {wibTime} <span className="text-sm font-medium text-emerald-300">WIB</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
          >
            <MonitorOff className="h-4 w-4" aria-hidden="true" />
            Keluar Mode TV
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="grid min-h-0 flex-1 gap-6 overflow-y-auto p-6 lg:grid-cols-12 sm:p-10">
        {/* Left: Now Serving */}
        <section className="flex flex-col justify-between gap-6 lg:col-span-7 xl:col-span-8">
          <div className="flex flex-1 flex-col items-center justify-center rounded-3xl border border-emerald-400/25 bg-gradient-to-br from-[#143628] to-[#0f291e] p-8 text-center shadow-2xl sm:p-12">
            {calledPrimary ? (
              (() => {
                const triage = getTriageLevel(calledPrimary.priority);
                const serviceLabel =
                  QUEUE_SERVICE_LABELS[calledPrimary.service_type] ??
                  formatEnumLabel(calledPrimary.service_type);
                return (
                  <>
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300/35 bg-emerald-400/15 px-4 py-1.5 text-sm font-bold uppercase tracking-widest text-emerald-200">
                      <span className="h-2.5 w-2.5 animate-ping rounded-full bg-emerald-300" />
                      {calledPrimary.status === 'CALLED'
                        ? 'Sedang Dipanggil — Silakan Masuk'
                        : 'Sedang Dilayani'}
                    </div>

                    <div className="my-6 font-mono text-7xl font-black tracking-tight text-white sm:text-8xl xl:text-9xl">
                      {calledPrimary.ticket_number}
                    </div>

                    <p className="font-display text-3xl font-semibold text-emerald-50 sm:text-4xl">
                      {calledPrimary.pet_name}
                    </p>
                    {calledPrimary.owner_name && (
                      <p className="mt-1.5 text-lg text-emerald-200/80">
                        Pemilik: {calledPrimary.owner_name}
                      </p>
                    )}

                    <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                      <span className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-base font-semibold text-white">
                        Loket: {serviceLabel}
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-base font-semibold',
                          triage.key === 'CRITICAL'
                            ? 'bg-danger-600 text-white'
                            : triage.key === 'URGENT'
                              ? 'bg-warn-500 text-ink'
                              : 'bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-300/30',
                        )}
                      >
                        <TriageIcon levelKey={triage.key} className="h-4 w-4" />
                        {triage.label}
                      </span>
                    </div>
                  </>
                );
              })()
            ) : (
              <div className="space-y-3 py-12">
                <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-300/80">
                  Menunggu Panggilan Berikutnya
                </p>
                <p className="font-display text-3xl font-semibold text-white/90 sm:text-4xl">
                  Belum ada nomor yang sedang dipanggil
                </p>
                <p className="text-sm text-emerald-100/70">
                  Mohon duduk dengan nyaman. Nomor antrean Anda akan tampil di layar ini.
                </p>
              </div>
            )}
          </div>

          {secondaryActive.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {secondaryActive.map((ticket) => (
                <div
                  key={ticket.id}
                  className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-2xl font-bold text-white">
                      {ticket.ticket_number}
                    </span>
                    <span className="text-xs font-medium text-emerald-300">
                      {ticket.status === 'CALLED' ? 'Dipanggil' : 'Dilayani'}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm font-medium text-emerald-50">
                    {ticket.pet_name}
                  </p>
                  <p className="truncate text-xs text-emerald-200/70">
                    {QUEUE_SERVICE_LABELS[ticket.service_type] ??
                      formatEnumLabel(ticket.service_type)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: Next 5 Waiting */}
        <aside className="flex flex-col rounded-3xl border border-white/10 bg-[#102b20] p-6 lg:col-span-5 xl:col-span-4">
          <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-4">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-emerald-300" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-white">
                5 Antrean Berikutnya
              </h2>
            </div>
            <span className="rounded-full bg-white/10 px-3 py-1 font-mono text-xs font-bold text-emerald-200">
              {upcomingTickets.length} menunggu
            </span>
          </div>

          {nextFive.length === 0 ? (
            <div className="flex flex-1 items-center justify-center text-center text-sm text-emerald-100/65">
              Tidak ada antrean menunggu saat ini.
            </div>
          ) : (
            <ol className="space-y-3">
              {nextFive.map((ticket, idx) => {
                const triage = getTriageLevel(ticket.priority);
                return (
                  <li
                    key={ticket.id}
                    className="relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06] px-5 py-4 pl-6"
                  >
                    <span
                      className={cn('absolute inset-y-0 left-0 w-1.5', triage.stripeClass)}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xs font-bold text-emerald-300/80">#{idx + 1}</span>
                        <span className="font-mono text-2xl font-bold text-white">
                          {ticket.ticket_number}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-base font-medium text-emerald-50">
                        {ticket.pet_name}
                        {ticket.owner_name ? ` · ${ticket.owner_name}` : ''}
                      </p>
                      <p className="text-xs text-emerald-200/70">
                        {QUEUE_SERVICE_LABELS[ticket.service_type] ??
                          formatEnumLabel(ticket.service_type)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold',
                        triage.key === 'CRITICAL'
                          ? 'bg-danger-600 text-white'
                          : triage.key === 'URGENT'
                            ? 'bg-warn-500 text-ink'
                            : 'bg-white/10 text-emerald-100',
                      )}
                    >
                      <TriageIcon levelKey={triage.key} className="h-3.5 w-3.5" />
                      {triage.shortLabel}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </aside>
      </main>
    </div>,
    document.body,
  );
}
