'use client';

import {
  AlertTriangle,
  BellRing,
  Clock,
  Maximize2,
  Minimize2,
  MonitorOff,
  Radio,
  Stethoscope,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { formatEnumLabel, formatLongDate } from '@/lib/format';
import {
  QUEUE_SERVICE_LABELS,
  QUEUE_SERVICE_OPTIONS,
  type QueueTriageLevel,
} from './scheduling.constants';
import type { QueueTicketItem } from './scheduling.types';
import { getTriageLevel } from './scheduling.utils';
import type { QueueTvAnnouncementEvent } from './queue-tv-audio';

function TriageIcon({
  levelKey,
  className,
}: {
  levelKey: QueueTriageLevel['key'];
  className?: string;
}) {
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

function resolveTimeZoneLabel(tz: string): string {
  if (tz === 'Asia/Makassar') return 'WITA';
  if (tz === 'Asia/Jayapura') return 'WIT';
  if (tz === 'Asia/Jakarta' || tz === 'Asia/Pontianak') return 'WIB';
  return 'WIB';
}

function formatTvClockAmPm(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZone,
  }).formatToParts(date);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '12';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const second = parts.find((p) => p.type === 'second')?.value ?? '00';
  const dayPeriod = (parts.find((p) => p.type === 'dayPeriod')?.value ?? 'AM').toUpperCase();
  return `${hour}:${minute}:${second} ${dayPeriod}`;
}

function formatCalledTimeAmPm(iso: string | null | undefined, timeZone: string): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).formatToParts(parsed);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '12';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const dayPeriod = (parts.find((p) => p.type === 'dayPeriod')?.value ?? 'AM').toUpperCase();
  return `${hour}:${minute} ${dayPeriod}`;
}

export interface QueueTvDisplayProps {
  open: boolean;
  /** Jika true, dirender langsung memenuhi halaman khusus `/queues/tv` tanpa portal overlay. */
  standalone?: boolean;
  onClose?: () => void;
  orgName?: string;
  branchName?: string;
  timeZone?: string;
  serviceFilter?: string;
  onServiceFilterChange?: (service: string) => void;
  activeTickets: QueueTicketItem[];
  upcomingTickets: QueueTicketItem[];
  audioEnabled?: boolean;
  onToggleAudio?: () => void;
  onTestAudio?: () => void;
  recentAnnouncement?: QueueTvAnnouncementEvent | null;
  isLiveConnected?: boolean;
}

export function QueueTvDisplay({
  open,
  standalone = false,
  onClose,
  orgName,
  branchName,
  timeZone = 'Asia/Jakarta',
  serviceFilter = '',
  onServiceFilterChange,
  activeTickets,
  upcomingTickets,
  audioEnabled = false,
  onToggleAudio,
  onTestAudio,
  recentAnnouncement = null,
  isLiveConnected = true,
}: QueueTvDisplayProps) {
  const [mounted, setMounted] = useState(false);
  const [clock, setClock] = useState(() => new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = !standalone ? document.body.style.overflow : '';
    if (!standalone) {
      document.body.style.overflow = 'hidden';
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !standalone && onClose) onClose();
    };
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFsChange);
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => {
      if (!standalone) {
        document.body.style.overflow = prev;
      }
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFsChange);
      clearInterval(timer);
    };
  }, [open, standalone, onClose]);

  if (!open || !mounted) return null;

  const tzLabel = resolveTimeZoneLabel(timeZone);
  const formattedClock = formatTvClockAmPm(clock, timeZone);

  const calledPrimary =
    activeTickets.find((t) => t.status === 'CALLED') ?? activeTickets[0] ?? null;
  const secondaryActive = calledPrimary
    ? activeTickets.filter((t) => t.id !== calledPrimary.id).slice(0, 3)
    : [];
  const nextFive = upcomingTickets.slice(0, 5);
  const prepareTicketId =
    recentAnnouncement?.kind === 'PREPARE_NEXT' ? recentAnnouncement.ticketId : null;
  const highlightedCallId =
    recentAnnouncement && (recentAnnouncement.kind === 'CALL' || recentAnnouncement.kind === 'RECALL')
      ? recentAnnouncement.ticketId
      : null;

  async function handleToggleFullscreen() {
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Abaikan jika browser menolak fullscreen
    }
  }

  const content = (
    <div
      role={standalone ? 'main' : 'dialog'}
      aria-modal={standalone ? undefined : true}
      aria-label="Mode Layar TV Ruang Tunggu"
      className={cn(
        'flex flex-col bg-[#0d2219] text-paper',
        standalone ? 'min-h-dvh w-full' : 'fixed inset-0 z-[120]',
      )}
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#091812] px-5 py-3.5 sm:px-8 lg:px-10">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest-600/30 ring-1 ring-forest-400/30">
            <Radio
              className={cn(
                'h-5 w-5',
                isLiveConnected ? 'animate-pulse text-emerald-300' : 'text-amber-300',
              )}
              aria-hidden="true"
            />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-300/90">
              {branchName
                ? `${orgName ? `${orgName} · ` : ''}${branchName}`
                : 'Layar Antrean Ruang Tunggu · View Only'}
            </p>
            <h1 className="truncate font-display text-lg font-semibold text-white sm:text-xl lg:text-2xl">
              {formatLongDate(clock, timeZone)}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3.5">
          {onServiceFilterChange && (
            <select
              aria-label="Filter loket layar TV"
              value={serviceFilter}
              onChange={(e) => onServiceFilterChange(e.target.value)}
              className="h-9 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white focus:border-emerald-300 focus:outline-none"
            >
              <option value="" className="bg-[#091812] text-white">
                Semua Loket
              </option>
              {QUEUE_SERVICE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#091812] text-white">
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          {onToggleAudio && (
            <button
              type="button"
              onClick={onToggleAudio}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors',
                audioEnabled
                  ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                  : 'border-amber-300/45 bg-amber-400/20 text-amber-100 hover:bg-amber-400/30',
              )}
            >
              {audioEnabled ? (
                <>
                  <Volume2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                  <span>Suara Aktif</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span>Aktifkan Suara</span>
                </>
              )}
            </button>
          )}

          {audioEnabled && onTestAudio && (
            <button
              type="button"
              onClick={onTestAudio}
              title="Uji nada & pengumuman suara"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              <BellRing className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              <span className="hidden md:inline">Tes Suara</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="hidden xl:inline">{isFullscreen ? 'Normal' : 'Layar Penuh'}</span>
          </button>

          <div className="rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-1.5 text-right">
            <div className="font-mono text-lg font-bold tracking-wider text-white sm:text-2xl">
              {formattedClock}{' '}
              <span className="text-xs font-semibold text-emerald-300">{tzLabel}</span>
            </div>
          </div>

          {!standalone && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              <MonitorOff className="h-4 w-4" aria-hidden="true" />
              Tutup
            </button>
          )}
        </div>
      </header>

      {/* Banner Pengumuman Audio / Unlock Autoplay */}
      {!audioEnabled && onToggleAudio && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300/20 bg-amber-500/15 px-5 py-2 text-xs text-amber-100 sm:px-8 lg:px-10">
          <span>
            Klik <strong>Aktifkan Suara</strong> sekali pada layar TV ini agar bel panggilan dan
            pengumuman suara otomatis berbunyi saat resepsionis memanggil atau menyelesaikan antrean.
          </span>
          <button
            type="button"
            onClick={onToggleAudio}
            className="rounded-lg bg-amber-400 px-3 py-1 text-xs font-bold text-[#091812] hover:bg-amber-300"
          >
            Aktifkan Suara Sekarang
          </button>
        </div>
      )}

      {recentAnnouncement && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            'flex flex-wrap items-center justify-between gap-3 border-b px-5 py-2.5 text-sm font-semibold sm:px-8 lg:px-10',
            recentAnnouncement.kind === 'PREPARE_NEXT'
              ? 'border-amber-300/35 bg-amber-500/20 text-amber-50'
              : 'border-emerald-300/35 bg-emerald-500/25 text-emerald-50',
          )}
        >
          <div className="flex items-center gap-2.5">
            <BellRing className="h-4 w-4 animate-bounce text-emerald-200" aria-hidden="true" />
            <span>{recentAnnouncement.bannerTitle}</span>
            <span className="font-normal text-white/80">— {recentAnnouncement.bannerSubtitle}</span>
          </div>
          <span className="text-[11px] uppercase tracking-widest text-white/75">
            {recentAnnouncement.kind === 'PREPARE_NEXT' ? 'Harap Bersiap' : 'Panggilan Aktif'}
          </span>
        </div>
      )}

      {/* Main Content (100% View Only — Tanpa Tombol Aksi Antrean) */}
      <main className="grid min-h-0 flex-1 gap-6 overflow-y-auto p-5 md:grid-cols-12 sm:p-8 lg:p-10">
        {/* Left: Now Serving */}
        <section className="flex flex-col justify-between gap-5 md:col-span-7 xl:col-span-8">
          <div
            className={cn(
              'flex flex-1 flex-col items-center justify-center rounded-3xl border bg-gradient-to-br from-[#143628] to-[#0f291e] p-6 text-center shadow-2xl transition-all sm:p-10 lg:p-12',
              calledPrimary && highlightedCallId === calledPrimary.id
                ? 'border-emerald-300 ring-4 ring-emerald-400/30'
                : 'border-emerald-400/25',
            )}
          >
            {calledPrimary ? (
              (() => {
                const triage = getTriageLevel(calledPrimary.priority);
                const serviceLabel =
                  QUEUE_SERVICE_LABELS[calledPrimary.service_type] ??
                  formatEnumLabel(calledPrimary.service_type);
                const calledTime = formatCalledTimeAmPm(calledPrimary.called_at, timeZone);
                return (
                  <>
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300/35 bg-emerald-400/15 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-emerald-200 sm:text-sm">
                      <span className="h-2.5 w-2.5 animate-ping rounded-full bg-emerald-300" />
                      {calledPrimary.status === 'CALLED'
                        ? 'Sedang Dipanggil — Silakan Masuk'
                        : 'Sedang Dilayani'}
                    </div>

                    <div className="my-5 font-mono text-6xl font-black tracking-tight text-white sm:text-8xl xl:text-9xl">
                      {calledPrimary.ticket_number}
                    </div>

                    <p className="font-display text-2xl font-semibold text-emerald-50 sm:text-4xl">
                      {calledPrimary.pet_name}
                    </p>
                    {calledPrimary.owner_name && (
                      <p className="mt-1.5 text-base text-emerald-200/80 sm:text-lg">
                        Pemilik: {calledPrimary.owner_name}
                      </p>
                    )}

                    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                      <span className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-sm font-semibold text-white sm:text-base">
                        Loket: {serviceLabel}
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold sm:text-base',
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
                      {calledTime && (
                        <span className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 font-mono text-xs font-medium text-emerald-200 sm:text-sm">
                          Dipanggil {calledTime} {tzLabel}
                        </span>
                      )}
                    </div>
                  </>
                );
              })()
            ) : (
              <div className="space-y-3 py-10">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300/80 sm:text-sm">
                  Menunggu Panggilan Berikutnya
                </p>
                <p className="font-display text-2xl font-semibold text-white/90 sm:text-4xl">
                  Belum ada nomor yang sedang dipanggil
                </p>
                <p className="text-sm text-emerald-100/70">
                  Mohon duduk dengan nyaman. Nomor antrean Anda akan tampil di layar ini secara
                  otomatis.
                </p>
              </div>
            )}
          </div>

          {secondaryActive.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {secondaryActive.map((ticket) => (
                <div
                  key={ticket.id}
                  className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xl font-bold text-white sm:text-2xl">
                      {ticket.ticket_number}
                    </span>
                    <span className="rounded-md bg-emerald-400/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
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
        <aside className="flex flex-col rounded-3xl border border-white/10 bg-[#102b20] p-5 md:col-span-5 xl:col-span-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3.5">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-emerald-300" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-white sm:text-xl">
                Antrean Berikutnya
              </h2>
            </div>
            <span className="rounded-full bg-white/10 px-3 py-1 font-mono text-xs font-bold text-emerald-200">
              {upcomingTickets.length} menunggu
            </span>
          </div>

          {nextFive.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-8 text-center text-sm text-emerald-100/65">
              Tidak ada antrean menunggu saat ini.
            </div>
          ) : (
            <ol className="space-y-3">
              {nextFive.map((ticket, idx) => {
                const triage = getTriageLevel(ticket.priority);
                const isNextUp = idx === 0;
                const isPreparing = prepareTicketId === ticket.id;
                return (
                  <li
                    key={ticket.id}
                    className={cn(
                      'relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl border px-4 py-3.5 pl-6 transition-all',
                      isPreparing
                        ? 'border-amber-300 bg-amber-400/20 ring-2 ring-amber-300/40'
                        : isNextUp
                          ? 'border-emerald-300/35 bg-emerald-400/10'
                          : 'border-white/10 bg-white/[0.06]',
                    )}
                  >
                    <span
                      className={cn('absolute inset-y-0 left-0 w-1.5', triage.stripeClass)}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-emerald-300/80">#{idx + 1}</span>
                        <span className="font-mono text-xl font-bold text-white sm:text-2xl">
                          {ticket.ticket_number}
                        </span>
                        {isNextUp && (
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                              isPreparing
                                ? 'bg-amber-300 text-[#091812]'
                                : 'bg-emerald-300/20 text-emerald-200',
                            )}
                          >
                            Harap Bersiap
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-sm font-medium text-emerald-50 sm:text-base">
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

      {/* Footer Info Strip */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#091812] px-5 py-2.5 text-xs text-emerald-200/75 sm:px-8 lg:px-10">
        <span>
          Layar tampilan ruang tunggu tersinkronisasi otomatis secara real-time dengan meja
          resepsionis.
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-300">
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              isLiveConnected ? 'bg-emerald-400' : 'bg-amber-400',
            )}
          />
          {isLiveConnected ? 'Sinkronisasi Real-Time Aktif' : 'Menghubungkan Ulang…'}
        </span>
      </footer>
    </div>
  );

  if (standalone) {
    return content;
  }

  return createPortal(content, document.body);
}
