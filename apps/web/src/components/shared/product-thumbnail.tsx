'use client';

import { ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { resolveApiMediaUrl } from '@/lib/media-url';
import type { ProductThumbnailProps } from './product-thumbnail.types';

/**
 * Thumbnail gambar produk reusable dengan fallback ikon rapi bila produk belum memiliki foto
 * atau tautan gambar gagal dimuat.
 */
export function ProductThumbnail({
  imageUrl,
  alt,
  className,
  iconClassName,
}: ProductThumbnailProps) {
  const resolved = resolveApiMediaUrl(imageUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  if (!resolved || failed) {
    return (
      <div
        className={cn(
          'flex items-center justify-center overflow-hidden rounded-lg border border-line bg-paper-deep/60 text-ink-mute',
          className,
        )}
        aria-hidden="true"
      >
        <ShoppingBag className={cn('h-5 w-5 opacity-70', iconClassName)} />
      </div>
    );
  }

  return (
    <div className={cn('overflow-hidden rounded-lg border border-line bg-paper', className)}>
      <img
        src={resolved}
        alt={alt}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
