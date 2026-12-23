import type { SVGProps } from 'react';

/**
 * Emblem resmi Pawsnora:
 * Siluet jejak kaki anabul (Paws) berpadu bintang penunjuk arah keemasan (Nora) di tengah telapak,
 * melambangkan perawatan hangat dan panduan terpercaya bagi pemilik hewan & klinik Indonesia.
 */
export function LogoMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" className={className} {...props}>
      <rect width="36" height="36" rx="10" fill="currentColor" />
      <rect
        x="1.25"
        y="1.25"
        width="33.5"
        height="33.5"
        rx="8.75"
        stroke="#D8F3DC"
        strokeOpacity="0.24"
        strokeWidth="1.2"
      />
      {/* Empat jari paw simetris */}
      <ellipse
        cx="9.6"
        cy="14.9"
        rx="2.4"
        ry="3.2"
        transform="rotate(-18 9.6 14.9)"
        fill="#F7F5F0"
      />
      <ellipse
        cx="14.9"
        cy="10.4"
        rx="2.4"
        ry="3.3"
        transform="rotate(-7 14.9 10.4)"
        fill="#F7F5F0"
      />
      <ellipse
        cx="21.1"
        cy="10.4"
        rx="2.4"
        ry="3.3"
        transform="rotate(7 21.1 10.4)"
        fill="#F7F5F0"
      />
      <ellipse
        cx="26.4"
        cy="14.9"
        rx="2.4"
        ry="3.2"
        transform="rotate(18 26.4 14.9)"
        fill="#F7F5F0"
      />
      {/* Telapak utama berbentuk hati lembut */}
      <path
        d="M18 15.8c-3.9 0-7.2 3.2-7.2 6.6 0 2.6 2 4.4 4.5 4.4 1.1 0 2-.4 2.7-.9.7.5 1.6.9 2.7.9 2.5 0 4.5-1.8 4.5-4.4 0-3.4-3.3-6.6-7.2-6.6Z"
        fill="#F7F5F0"
      />
      {/* Bintang kompas Nora (emas hangat) di pusat telapak */}
      <path
        d="M18 18.2l.88 2.22 2.22.88-2.22.88L18 24.4l-.88-2.22-2.22-.88 2.22-.88L18 18.2Z"
        fill="#F59E0B"
      />
    </svg>
  );
}
