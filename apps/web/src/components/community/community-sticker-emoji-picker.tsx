'use client';

import { useQuery } from '@tanstack/react-query';
import { Smile, Sticker } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import {
  COMMUNITY_QUICK_EMOJI_GROUPS,
  COMMUNITY_STICKER_PACKS,
  COMMUNITY_STICKERS_FALLBACK,
} from './community.constants';
import type { CommunityStickerDef, CommunityStickerPack } from './community.types';
import { CommunityStickerCard } from './community-sticker-artwork';

export interface CommunityStickerEmojiPickerProps {
  /** Aktifkan tab Stiker Hewan (true di komentar, false di composer post yang hanya menyisipkan emoji). */
  showStickers?: boolean;
  selectedStickerId?: string | null;
  onSelectSticker?: (sticker: CommunityStickerDef) => void;
  onSelectEmoji: (emoji: string) => void;
  trigger: ReactNode;
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'bottom' | 'left' | 'right';
}

/**
 * Popover pemilih Stiker Hewan Resmi Pawsnora (4 pack ilustrasi berwarna) & Emoji Cepat.
 */
export function CommunityStickerEmojiPicker({
  showStickers = true,
  selectedStickerId = null,
  onSelectSticker,
  onSelectEmoji,
  trigger,
  align = 'start',
  side = 'top',
}: CommunityStickerEmojiPickerProps) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'stickers' | 'emoji'>(
    showStickers ? 'stickers' : 'emoji',
  );
  const [activePack, setActivePack] = useState<CommunityStickerPack>('cat_cute');

  const stickersQuery = useQuery<CommunityStickerDef[]>({
    queryKey: ['public', 'community', 'stickers'],
    enabled: showStickers && open,
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const res = await apiRequest<CommunityStickerDef[]>('/public/community/stickers');
      return Array.isArray(res.data) && res.data.length > 0
        ? res.data
        : [...COMMUNITY_STICKERS_FALLBACK];
    },
  });

  const allStickers =
    stickersQuery.data && stickersQuery.data.length > 0
      ? stickersQuery.data
      : COMMUNITY_STICKERS_FALLBACK;

  const packStickers = useMemo(
    () => allStickers.filter((s) => s.pack === activePack),
    [allStickers, activePack],
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align={align}
        side={side}
        className="w-[336px] max-w-[calc(100vw-1.5rem)] p-0"
      >
        {showStickers ? (
          <div className="flex items-center border-b border-line bg-paper/75 p-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('stickers')}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors',
                activeTab === 'stickers'
                  ? 'bg-white text-forest-800 shadow-xs ring-1 ring-line'
                  : 'text-ink-soft hover:text-ink',
              )}
            >
              <Sticker className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Stiker Pawsnora</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('emoji')}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors',
                activeTab === 'emoji'
                  ? 'bg-white text-forest-800 shadow-xs ring-1 ring-line'
                  : 'text-ink-soft hover:text-ink',
              )}
            >
              <Smile className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Emoji Cepat</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 border-b border-line bg-paper/75 px-3 py-2 text-xs font-semibold text-ink">
            <Smile className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
            <span>Sisipkan Emoji Anabul & Ekspresi</span>
          </div>
        )}

        {showStickers && activeTab === 'stickers' ? (
          <div className="flex flex-col">
            <div className="flex items-center gap-1 overflow-x-auto border-b border-line/80 bg-white px-2 py-2 no-scrollbar">
              {COMMUNITY_STICKER_PACKS.map((pack) => {
                const isActive = activePack === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => setActivePack(pack.id)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all',
                      isActive
                        ? 'bg-forest-700 text-white shadow-2xs'
                        : 'bg-paper text-ink-soft hover:bg-paper-deep hover:text-ink',
                    )}
                  >
                    <span>{pack.icon}</span>
                    <span>{pack.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <div className="max-h-[264px] overflow-y-auto bg-paper/35 p-2.5">
              <div className="grid grid-cols-3 gap-2">
                {packStickers.map((sticker) => (
                  <button
                    key={sticker.id}
                    type="button"
                    onClick={() => {
                      onSelectSticker?.(sticker);
                      setOpen(false);
                    }}
                    className="flex justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600"
                    title={sticker.label}
                  >
                    <CommunityStickerCard
                      stickerId={sticker.id}
                      sticker={sticker}
                      size="sm"
                      interactive
                      selected={selectedStickerId === sticker.id}
                      className="w-full"
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="max-h-[280px] space-y-3 overflow-y-auto p-3">
            {COMMUNITY_QUICK_EMOJI_GROUPS.map((group) => (
              <div key={group.id}>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
                  {group.label}
                </p>
                <div className="grid grid-cols-8 gap-1">
                  {group.emojis.map((emoji) => (
                    <button
                      key={`${group.id}-${emoji}`}
                      type="button"
                      onClick={() => {
                        onSelectEmoji(emoji);
                        if (!showStickers) {
                          setOpen(false);
                        }
                      }}
                      className="touch-press flex h-9 w-9 items-center justify-center rounded-lg text-lg transition-colors hover:bg-forest-50"
                      aria-label={`Sisipkan emoji ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
