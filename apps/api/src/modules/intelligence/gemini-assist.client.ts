import { Injectable, Logger } from '@nestjs/common';
import type { AiAssistKind } from './intelligence.types';

export const CONTROLLED_AI_WATERMARK =
  '[DRAF AI TERKENDALI — WAJIB VERIFIKASI DOKTER HEWAN / STAF SEBELUM DIGUNAKAN]';

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_GEMINI_TIMEOUT_MS = 12_000;
const GEMINI_ENDPOINT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export interface GeneratedAiDraft {
  text: string;
  model: string;
  source: 'gemini' | 'template';
}

export function buildControlledTemplateDraft(kind: AiAssistKind, inputSummary: string): string {
  const clean = inputSummary.trim();
  switch (kind) {
    case 'SOAP_DRAFT':
      return [
        CONTROLLED_AI_WATERMARK,
        '',
        'S (Subjective):',
        `- Ringkasan keluhan berdasarkan catatan masuk: ${clean}`,
        '',
        'O (Objective):',
        '- [Lengkapi suhu tubuh, berat badan, frekuensi nadi/napas, dan temuan pemeriksaan fisik dokter hewan]',
        '',
        'A (Assessment):',
        '- [Diisi dokter hewan pemeriksa berdasarkan temuan klinis & hasil penunjang]',
        '',
        'P (Plan):',
        '- [Tentukan rencana terapi, dosis obat terverifikasi, edukasi pemilik, serta jadwal kontrol]',
      ].join('\n');
    case 'DISCHARGE_SUMMARY':
      return [
        CONTROLLED_AI_WATERMARK,
        '',
        'Ringkasan Pulang Pasien:',
        `- Kondisi & latar belakang kunjungan: ${clean}`,
        '- Instruksi perawatan rumah: pastikan anabul cukup minum, istirahat di ruang tenang, dan ikuti jadwal obat sesuai resep resmi dokter hewan.',
        '- Tanda bahaya: segera hubungi klinik IGD 24 jam bila muncul muntah berulang, lemas berat, atau sesak napas.',
        '- Jadwal kontrol ulang: [Isi tanggal kontrol oleh dokter hewan].',
      ].join('\n');
    case 'ADMIN_REPLY':
      return [
        CONTROLLED_AI_WATERMARK,
        '',
        `Halo Kak, terima kasih telah menghubungi cabang kami terkait: "${clean}".`,
        'Tim kami siap membantu pengecekan jadwal layanan / ketersediaan produk tersebut. Mohon konfirmasi nama anabul serta waktu kunjungan yang diinginkan agar dapat langsung kami bantu jadwalkan.',
      ].join('\n');
    case 'CLINICAL_SUMMARY':
      return [
        CONTROLLED_AI_WATERMARK,
        '',
        'Ikhtisar Kronologis Kasus:',
        `- Pokok catatan klinis: ${clean}`,
        '- Poin tindak lanjut: konfirmasi kelengkapan hasil lab, kepatuhan terapi, dan jadwal evaluasi berikutnya bersama dokter hewan penanggung jawab.',
      ].join('\n');
  }
}

function buildSystemInstruction(kind: AiAssistKind): string {
  const baseRules = [
    'Anda adalah asisten penulisan draf untuk klinik dan rumah sakit hewan di Indonesia.',
    'Tulis jawaban dalam Bahasa Indonesia yang rapi, singkat, dan profesional.',
    'ATURAN KEAMANAN KLINIS WAJIB:',
    '1. Dilarang mengarang nilai tanda vital, hasil laboratorium, diagnosis definitif, atau dosis obat yang tidak ada di masukan pengguna.',
    '2. Untuk data klinis yang belum tersedia, tulis placeholder jelas dalam tanda kurung siku seperti [Lengkapi dokter hewan].',
    '3. Jangan menggunakan format markdown berlebih (cukup teks polos terstruktur dengan poin "-" yang mudah dibaca di catatan medis).',
  ];

  switch (kind) {
    case 'SOAP_DRAFT':
      baseRules.push(
        'Susun draf catatan medis dengan 4 bagian baku: S (Subjective), O (Objective), A (Assessment), dan P (Plan).',
      );
      break;
    case 'DISCHARGE_SUMMARY':
      baseRules.push(
        'Susun Ringkasan Pulang Pasien untuk pemilik hewan meliputi: Kondisi Singkat, Instruksi Perawatan di Rumah, Tanda Bahaya ke IGD, dan Jadwal Kontrol.',
      );
      break;
    case 'ADMIN_REPLY':
      baseRules.push(
        'Susun draf balasan WhatsApp/Chat yang ramah, empatik, dan sopan dari resepsionis klinik hewan kepada pemilik anabul tanpa menjanjikan diagnosis medis.',
      );
      break;
    case 'CLINICAL_SUMMARY':
      baseRules.push(
        'Susun Ikhtisar Kronologis Kasus secara ringkas mencakup Pokok Temuan dan Poin Tindak Lanjut untuk tim dokter hewan.',
      );
      break;
  }

  return baseRules.join('\n');
}

function ensureWatermark(rawText: string): string {
  const cleaned = rawText.trim();
  if (cleaned.startsWith(CONTROLLED_AI_WATERMARK)) {
    return cleaned;
  }
  return `${CONTROLLED_AI_WATERMARK}\n\n${cleaned}`;
}

/**
 * Klien REST Google Gemini untuk Asisten AI Klinis & Admin Terkendali (/intelligence).
 * - Mengirim kunci API lewat header `x-goog-api-key` (tidak pernah lewat query URL agar aman dari log).
 * - Jika `GEMINI_API_KEY` kosong atau layanan Gemini sedang timeout/error, otomatis fallback halus
 *   ke template terkendali lokal tanpa pernah menimbulkan HTTP 500 pada staf rumah sakit.
 */
@Injectable()
export class GeminiAssistClient {
  private readonly logger = new Logger(GeminiAssistClient.name);

  isConfigured(): boolean {
    return Boolean(process.env['GEMINI_API_KEY']?.trim());
  }

  getConfiguredModel(): string {
    const raw = (process.env['GEMINI_MODEL'] || process.env['AI_ASSIST_MODEL'] || '').trim();
    if (raw && /^[a-zA-Z0-9._-]{3,80}$/.test(raw) && raw.startsWith('gemini-')) {
      return raw;
    }
    return DEFAULT_GEMINI_MODEL;
  }

  async generateDraft(kind: AiAssistKind, inputSummary: string): Promise<GeneratedAiDraft> {
    const apiKey = process.env['GEMINI_API_KEY']?.trim() ?? '';
    const fallbackModel = process.env['AI_ASSIST_MODEL']?.trim() || 'pawsnora-controlled-template-v1';

    if (!apiKey) {
      return {
        text: buildControlledTemplateDraft(kind, inputSummary),
        model: fallbackModel,
        source: 'template',
      };
    }

    const model = this.getConfiguredModel();
    const timeoutRaw = Number(process.env['GEMINI_TIMEOUT_MS'] ?? DEFAULT_GEMINI_TIMEOUT_MS);
    const timeoutMs =
      Number.isFinite(timeoutRaw) && timeoutRaw >= 2000 && timeoutRaw <= 45_000
        ? timeoutRaw
        : DEFAULT_GEMINI_TIMEOUT_MS;

    const url = `${GEMINI_ENDPOINT_BASE}/${encodeURIComponent(model)}:generateContent`;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: buildSystemInstruction(kind) }],
          },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Jenis draf: ${kind}\nRingkasan masukan staf/dokter:\n${inputSummary.trim()}`,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 700,
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        this.logger.warn(
          `Gemini API merespons HTTP ${res.status} untuk model ${model}; fallback ke template terkendali.`,
        );
        return {
          text: buildControlledTemplateDraft(kind, inputSummary),
          model: `${fallbackModel} (fallback)`,
          source: 'template',
        };
      }

      const payload = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
        }>;
      };
      const generatedText = (payload.candidates?.[0]?.content?.parts ?? [])
        .map((p) => p.text ?? '')
        .join('')
        .trim();

      if (!generatedText) {
        this.logger.warn(
          `Gemini API mengembalikan kandidat kosong untuk model ${model}; fallback ke template terkendali.`,
        );
        return {
          text: buildControlledTemplateDraft(kind, inputSummary),
          model: `${fallbackModel} (fallback)`,
          source: 'template',
        };
      }

      return {
        text: ensureWatermark(generatedText),
        model,
        source: 'gemini',
      };
    } catch (err) {
      const reason = err instanceof Error ? err.name : 'UnknownError';
      this.logger.warn(
        `Gemini API gagal dihubungi (${reason}); fallback ke template terkendali lokal.`,
      );
      return {
        text: buildControlledTemplateDraft(kind, inputSummary),
        model: `${fallbackModel} (fallback)`,
        source: 'template',
      };
    }
  }
}
