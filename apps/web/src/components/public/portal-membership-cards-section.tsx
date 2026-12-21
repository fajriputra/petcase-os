'use client';

import { Award, QrCode } from 'lucide-react';
import { Badge, Panel } from '@/components/ui/panel';
import { QrCodeImage } from '@/components/ui/qr-code-image';
import type { PortalMembershipCardItem } from './portal.types';

export function PortalMembershipCardsSection({ cards }: { cards: PortalMembershipCardItem[] }) {
  if (cards.length === 0) {
    return null;
  }

  return (
    <Panel
      title="Kartu Member QR & Poin Loyalitas"
      description="Tunjukkan kode QR di bawah ini kepada kasir cabang agar diskon level member & penambahan poin otomatis aktif."
    >
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map((card) => (
          <div
            key={`${card.organization_id}-${card.customer_id}`}
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-forest-700/25 bg-gradient-to-br from-forest-900 to-forest-800 p-5 text-white shadow-sm"
          >
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                  <Award className="h-3 w-3" />
                  Level {card.tier_name}
                </span>
                {card.discount_percent > 0 && (
                  <Badge tone="ok">Diskon Member {card.discount_percent}%</Badge>
                )}
              </div>
              <div>
                <p className="text-xs text-white/75">{card.organization_name}</p>
                <p className="truncate font-display text-lg text-white">{card.customer_name}</p>
                <p className="font-mono text-[11px] text-white/70">
                  {card.customer_code} · {card.qr_token}
                </p>
              </div>
              <div className="pt-1">
                <p className="font-mono text-xl font-bold text-amber-300">
                  {card.loyalty_points_balance.toLocaleString('id-ID')} Poin
                </p>
                {card.perk_label && <p className="text-[11px] text-white/80">{card.perk_label}</p>}
                {card.next_tier_name && card.points_to_next_tier !== null && (
                  <p className="mt-1 text-[11px] text-amber-200/90">
                    Butuh {card.points_to_next_tier.toLocaleString('id-ID')} poin lagi menuju level{' '}
                    {card.next_tier_name}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-col items-center rounded-xl bg-white p-2.5 text-ink">
              <QrCodeImage
                value={card.qr_token}
                size={108}
                alt={`QR Member ${card.customer_name}`}
              />
              <span className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-ink-soft">
                <QrCode className="h-3 w-3" />
                Scan Kasir
              </span>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
