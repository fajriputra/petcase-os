import { QUEUE_SERVICE_LABELS } from './scheduling.constants';
import type { QueueTicketItem } from './scheduling.types';

export type QueueTvAnnouncementKind = 'CALL' | 'RECALL' | 'PREPARE_NEXT';

export interface QueueTvAnnouncementEvent {
  readonly kind: QueueTvAnnouncementKind;
  readonly ticketId: string;
  readonly ticketNumber: string;
  readonly petName: string;
  readonly serviceLabel: string;
  readonly spokenText: string;
  readonly bannerTitle: string;
  readonly bannerSubtitle: string;
}

export interface QueueTicketAudioSnapshot {
  readonly status: string;
  readonly called_at: string | null;
}

/**
 * Mengubah kode tiket seperti `A-001` atau `G-012` menjadi pelafalan Bahasa Indonesia
 * yang jelas untuk Text-to-Speech ruang tunggu ("A, nol nol satu" / "A, dua belas").
 */
export function formatTicketNumberForSpeech(ticketNumber: string): string {
  const cleaned = ticketNumber.trim().toUpperCase();
  if (!cleaned) return '';
  const match = cleaned.match(/^([A-Z]+)[-\s]?(\d+)$/);
  if (!match) {
    return cleaned.split('').join(' ');
  }
  const [, prefix, digits] = match;
  const spacedPrefix = (prefix ?? '').split('').join(' ');
  const num = Number(digits);
  if (Number.isFinite(num) && num > 0 && digits && digits.startsWith('0')) {
    const leadingZeros = digits.match(/^0+/)?.[0].length ?? 0;
    const zeroWords = Array.from({ length: leadingZeros }, () => 'kosong').join(' ');
    return `${spacedPrefix}, ${zeroWords} ${num}`;
  }
  return `${spacedPrefix}, ${Number.isFinite(num) ? num : digits}`;
}

export function buildQueueTvSnapshotMap(
  tickets: readonly QueueTicketItem[],
): Map<string, QueueTicketAudioSnapshot> {
  const map = new Map<string, QueueTicketAudioSnapshot>();
  for (const t of tickets) {
    map.set(t.id, { status: t.status, called_at: t.called_at });
  }
  return map;
}

/**
 * Membandingkan snapshot antrean sebelumnya vs terbaru untuk menentukan pengumuman audio:
 * 1. `CALL`: tiket berpindah status ke `CALLED`.
 * 2. `RECALL`: tiket tetap `CALLED`, tetapi `called_at` diperbarui (panggil ulang).
 * 3. `PREPARE_NEXT`: ada tiket yang baru selesai (`COMPLETED`) dan ada antrean `WAITING` urutan terdepan
 *    (bila belum ada tiket baru yang langsung dipanggil pada siklus yang sama).
 */
export function detectQueueTvAnnouncements(
  prevSnapshot: ReadonlyMap<string, QueueTicketAudioSnapshot>,
  nextTickets: readonly QueueTicketItem[],
): QueueTvAnnouncementEvent[] {
  if (prevSnapshot.size === 0) {
    return [];
  }

  const events: QueueTvAnnouncementEvent[] = [];
  let hasCompletedTransition = false;

  for (const ticket of nextTickets) {
    const prev = prevSnapshot.get(ticket.id);
    const serviceLabel = QUEUE_SERVICE_LABELS[ticket.service_type] ?? ticket.service_type;
    const spokenCode = formatTicketNumberForSpeech(ticket.ticket_number);

    if (ticket.status === 'CALLED') {
      if (!prev || prev.status !== 'CALLED') {
        events.push({
          kind: 'CALL',
          ticketId: ticket.id,
          ticketNumber: ticket.ticket_number,
          petName: ticket.pet_name,
          serviceLabel,
          bannerTitle: `Memanggil ${ticket.ticket_number}`,
          bannerSubtitle: `${ticket.pet_name} · Silakan menuju loket ${serviceLabel}`,
          spokenText: `Nomor antrean ${spokenCode}, pasien ${ticket.pet_name}, silakan menuju loket ${serviceLabel}.`,
        });
      } else if (ticket.called_at && ticket.called_at !== prev.called_at) {
        events.push({
          kind: 'RECALL',
          ticketId: ticket.id,
          ticketNumber: ticket.ticket_number,
          petName: ticket.pet_name,
          serviceLabel,
          bannerTitle: `Panggilan Ulang ${ticket.ticket_number}`,
          bannerSubtitle: `${ticket.pet_name} · Mohon segera menuju loket ${serviceLabel}`,
          spokenText: `Panggilan ulang, nomor antrean ${spokenCode}, pasien ${ticket.pet_name}, mohon segera menuju loket ${serviceLabel}.`,
        });
      }
    }

    if (ticket.status === 'COMPLETED' && prev && prev.status !== 'COMPLETED') {
      hasCompletedTransition = true;
    }
  }

  if (hasCompletedTransition && events.length === 0) {
    const nextWaiting = [...nextTickets]
      .filter((t) => t.status === 'WAITING')
      .sort((a, b) => {
        if (b.priority !== a.priority) return b.priority - a.priority;
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      })[0];

    if (nextWaiting) {
      const serviceLabel = QUEUE_SERVICE_LABELS[nextWaiting.service_type] ?? nextWaiting.service_type;
      const spokenCode = formatTicketNumberForSpeech(nextWaiting.ticket_number);
      events.push({
        kind: 'PREPARE_NEXT',
        ticketId: nextWaiting.id,
        ticketNumber: nextWaiting.ticket_number,
        petName: nextWaiting.pet_name,
        serviceLabel,
        bannerTitle: `Antrean Berikutnya Bersiap: ${nextWaiting.ticket_number}`,
        bannerSubtitle: `${nextWaiting.pet_name} · Layanan ${serviceLabel}`,
        spokenText: `Perhatian, antrean berikutnya nomor ${spokenCode}, pasien ${nextWaiting.pet_name}, harap bersiap untuk loket ${serviceLabel}.`,
      });
    }
  }

  return events;
}

class QueueTvAudioEngine {
  private ctx: AudioContext | null = null;
  private queue: QueueTvAnnouncementEvent[] = [];
  private speaking = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Dipanggil dari interaksi klik pengguna pada Layar TV untuk membuka kunci autoplay audio browser. */
  async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended') {
        await Promise.race([
          ctx.resume(),
          new Promise<void>((resolve) => {
            window.setTimeout(resolve, 600);
          }),
        ]);
      }
      await this.playToneSequence([
        { freq: 523.25, duration: 0.14, delay: 0, gain: 0.16 },
        { freq: 659.25, duration: 0.18, delay: 0.13, gain: 0.16 },
      ]);
      return true;
    } catch {
      return false;
    }
  }

  async playChime(kind: QueueTvAnnouncementKind): Promise<void> {
    if (kind === 'PREPARE_NEXT') {
      // Nada lembut 2-not (G4 -> C5) untuk tanda "Harap Bersiap"
      await this.playToneSequence([
        { freq: 392.0, duration: 0.22, delay: 0, gain: 0.18 },
        { freq: 523.25, duration: 0.34, delay: 0.2, gain: 0.2 },
      ]);
      return;
    }
    // Nada 3-not hospital/airport chime (C5 -> E5 -> G5) untuk panggilan masuk / recall
    await this.playToneSequence([
      { freq: 523.25, duration: 0.2, delay: 0, gain: 0.22 },
      { freq: 659.25, duration: 0.2, delay: 0.18, gain: 0.22 },
      { freq: 783.99, duration: 0.42, delay: 0.36, gain: 0.24 },
    ]);
  }

  private playToneSequence(
    notes: Array<{ freq: number; duration: number; delay: number; gain: number }>,
  ): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return Promise.resolve();

    const startBase = ctx.currentTime + 0.03;
    let totalDuration = 0;

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, startBase + note.delay);

      gainNode.gain.setValueAtTime(0.0001, startBase + note.delay);
      gainNode.gain.exponentialRampToValueAtTime(note.gain, startBase + note.delay + 0.025);
      gainNode.gain.exponentialRampToValueAtTime(
        0.0001,
        startBase + note.delay + note.duration,
      );

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(startBase + note.delay);
      osc.stop(startBase + note.delay + note.duration + 0.02);
      totalDuration = Math.max(totalDuration, note.delay + note.duration);
    }

    return new Promise((resolve) => {
      window.setTimeout(resolve, Math.round(totalDuration * 1000) + 90);
    });
  }

  private speakIndonesian(text: string): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      try {
        const synth = window.speechSynthesis;
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'id-ID';
        utter.rate = 0.94;
        utter.pitch = 1.0;

        const voices = synth.getVoices();
        const idVoice =
          voices.find((v) => v.lang.toLowerCase().startsWith('id')) ??
          voices.find((v) => v.lang.toLowerCase().includes('indones'));
        if (idVoice) {
          utter.voice = idVoice;
        }

        const safetyTimeout = window.setTimeout(() => resolve(), 9000);
        utter.onend = () => {
          window.clearTimeout(safetyTimeout);
          resolve();
        };
        utter.onerror = () => {
          window.clearTimeout(safetyTimeout);
          resolve();
        };
        synth.speak(utter);
      } catch {
        resolve();
      }
    });
  }

  enqueue(events: readonly QueueTvAnnouncementEvent[], speakVoice = true): void {
    if (events.length === 0) return;
    this.queue.push(...events);
    if (!this.speaking) {
      void this.drain(speakVoice);
    }
  }

  clear(): void {
    this.queue = [];
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // abaikan
      }
    }
  }

  private async drain(speakVoice: boolean): Promise<void> {
    this.speaking = true;
    try {
      while (this.queue.length > 0) {
        const next = this.queue.shift()!;
        await this.playChime(next.kind);
        if (speakVoice) {
          await this.speakIndonesian(next.spokenText);
        }
      }
    } finally {
      this.speaking = false;
    }
  }
}

export const queueTvAudioEngine = new QueueTvAudioEngine();
