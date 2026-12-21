'use client';

import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

export function QrCodeImage({
  value,
  size = 180,
  alt = 'Kode QR',
  className,
}: {
  value: string;
  size?: number;
  alt?: string;
  className?: string;
}) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!value.trim()) {
      setDataUrl('');
      return;
    }
    void QRCode.toDataURL(value, {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#14241B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-xl border border-line bg-paper text-xs text-ink-mute',
          className,
        )}
        style={{ width: size, height: size }}
      >
        Memuat QR…
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={alt}
      width={size}
      height={size}
      className={cn('rounded-xl border border-line bg-white p-2', className)}
    />
  );
}
