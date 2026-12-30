'use client';

import { Code2, Copy, Printer, QrCode, Star } from 'lucide-react';
import { useState } from 'react';
import type { PublicDirectoryBranch } from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/panel';
import { QrCodeImage } from '@/components/ui/qr-code-image';
import { cn } from '@/lib/cn';
import { printBranchQrPoster } from '@/lib/print-document';
import { getSiteUrl } from '@/lib/seo';
import { toast } from '@/stores/toast.store';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function BranchPromoKitPanel({ profile }: { profile: PublicDirectoryBranch }) {
  const [posterMode, setPosterMode] = useState<'STORE' | 'REVIEW'>('STORE');
  const [printing, setPrinting] = useState(false);

  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : getSiteUrl();
  const baseStoreUrl = `${origin}/stores/${encodeURIComponent(profile.org_slug)}/${encodeURIComponent(profile.branch_code)}`;
  const targetQrUrl = posterMode === 'REVIEW' ? `${baseStoreUrl}?tab=reviews` : baseStoreUrl;
  const escapedBaseStoreUrl = escapeHtml(baseStoreUrl);
  const escapedBranchName = escapeHtml(profile.branch_name);

  const embedSnippet = `<a href="${escapedBaseStoreUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:10px;padding:10px 16px;border-radius:12px;background:#1b4332;color:#f7f5f0;font-family:system-ui,-apple-system,sans-serif;font-size:13px;font-weight:600;text-decoration:none;box-shadow:0 2px 8px rgba(0,0,0,0.12);"><span>★ ${Number(profile.average_rating).toFixed(1)} · Booking &amp; Belanja di ${escapedBranchName}</span><span style="padding:3px 8px;border-radius:999px;background:#d8f3dc;color:#1b4332;font-size:11px;">Pawsnora</span></a>`;

  async function handlePrint(preset: 'a5' | 'a4') {
    try {
      setPrinting(true);
      await printBranchQrPoster({
        branchName: profile.branch_name,
        orgName: profile.org_name,
        targetUrl: targetQrUrl,
        mode: posterMode,
        address: [profile.address, profile.city, profile.province].filter(Boolean).join(', '),
        phone: profile.phone,
        preset,
      });
    } catch {
      toast.error('Gagal menyiapkan dokumen cetak poster QR.');
    } finally {
      setPrinting(false);
    }
  }

  function copyText(text: string, label: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      toast.success(`${label} berhasil disalin ke clipboard.`);
    }
  }

  return (
    <div className="space-y-6">
      {/* Poster Cetak QR Fisik A5 / A4 */}
      <Panel
        title="Poster Cetak QR Cabang (Meja Kasir & Pintu Toko)"
        description="Cetak atau simpan sebagai PDF siap cetak ukuran A5 (standee meja kasir) atau A4 (pintu masuk) agar pelanggan langsung memindai untuk booking, belanja, atau memberi ulasan bintang ★."
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPosterMode('STORE')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                posterMode === 'STORE'
                  ? 'border-forest-700 bg-forest-700 text-white'
                  : 'border-line-strong bg-white text-ink-soft hover:text-ink',
              )}
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>QR Etalase & Booking 24/7</span>
            </button>
            <button
              type="button"
              onClick={() => setPosterMode('REVIEW')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                posterMode === 'REVIEW'
                  ? 'border-forest-700 bg-forest-700 text-white'
                  : 'border-line-strong bg-white text-ink-soft hover:text-ink',
              )}
            >
              <Star className="h-3.5 w-3.5" aria-hidden="true" />
              <span>QR Khusus Minta Ulasan ★</span>
            </button>
          </div>

          <div className="flex flex-col items-center gap-4 rounded-xl border border-line bg-paper/50 p-4 sm:flex-row">
            <QrCodeImage value={targetQrUrl} size={136} alt={`QR ${profile.branch_name}`} />
            <div className="space-y-2 text-center sm:text-left">
              <p className="text-sm font-semibold text-ink">
                {posterMode === 'REVIEW'
                  ? 'Poster Ajakan Ulasan Bintang ★'
                  : 'Poster Etalase, Promo & Booking'}
              </p>
              <p className="text-xs leading-relaxed text-ink-soft">
                Taruh di meja kasir, ruang tunggu grooming, atau tempel di kaca pintu toko.
                Pelanggan cukup memindai lewat kamera HP.
              </p>
              <p className="break-all font-mono text-[11px] text-forest-700">{targetQrUrl}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              loading={printing}
              iconLeft={<Printer className="h-3.5 w-3.5" />}
              onClick={() => void handlePrint('a5')}
            >
              Cetak / PDF A5 (Meja Kasir)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={printing}
              iconLeft={<Printer className="h-3.5 w-3.5" />}
              onClick={() => void handlePrint('a4')}
            >
              Cetak / PDF A4 (Pintu Toko)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<Copy className="h-3.5 w-3.5" />}
              onClick={() => copyText(targetQrUrl, 'Tautan QR cabang')}
            >
              Salin Tautan
            </Button>
          </div>
        </div>
      </Panel>

      {/* Widget Embed Lencana untuk Website / Bio Link */}
      <Panel
        title="Widget Embed Website & Backlink SEO"
        description="Pasang tombol lencana terverifikasi ini di website resmi klinik/petshop, Linktree, atau blog cabang untuk meningkatkan kepercayaan sekaligus memperkuat peringkat SEO di Google."
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-paper/50 p-4">
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
              Pratinjau Lencana Publik
            </p>
            <a
              href={baseStoreUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 rounded-xl bg-forest-800 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95"
            >
              <span>
                ★ {Number(profile.average_rating).toFixed(1)} · Booking &amp; Belanja di{' '}
                {profile.branch_name}
              </span>
              <span className="rounded-full bg-forest-100 px-2 py-0.5 text-[10px] font-bold text-forest-900">
                Pawsnora
              </span>
            </a>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink">
                <Code2 className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                Kode HTML Siap Tempel
              </span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                iconLeft={<Copy className="h-3.5 w-3.5" />}
                onClick={() => copyText(embedSnippet, 'Kode HTML Widget Embed')}
              >
                Salin HTML
              </Button>
            </div>
            <pre className="max-h-32 overflow-x-auto rounded-lg border border-line bg-ink p-3 font-mono text-[11px] leading-relaxed text-forest-100">
              {embedSnippet}
            </pre>
          </div>
        </div>
      </Panel>
    </div>
  );
}
