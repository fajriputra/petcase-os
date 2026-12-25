import type { SVGProps } from 'react';

/**
 * Emblem eksklusif Pawsnora ("Nora Crest"):
 * Monogram geometris huruf "P" yang menyatu dengan siluet telinga anabul yang ramah,
 * membingkai bintang penunjuk arah keemasan ("Nora") di ruang negatif tengah dan aksen
 * kilau aurora — unik, modern, dan tajam di segala ukuran.
 */
export function LogoMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className} {...props}>
      <rect width="40" height="40" rx="11" fill="currentColor" />
      <rect
        x="1.25"
        y="1.25"
        width="37.5"
        height="37.5"
        rx="9.75"
        stroke="#D8F3DC"
        strokeOpacity="0.24"
        strokeWidth="1.25"
      />
      {/* Monogram "P" berpadu siluet telinga anabul */}
      <path
        d="M11.2 8.4V30.2A2.6 2.6 0 0 0 16.4 30.2V24.75A8.8 8.8 0 1 0 17.2 10.3L13 7.4Q11.2 6.3 11.2 8.4Z"
        fill="#F7F5F0"
      />
      {/* Ruang negatif tengah monogram "P" */}
      <circle cx="21.8" cy="17.8" r="4.5" fill="currentColor" />
      {/* Bintang kompas aurora "Nora" keemasan */}
      <path
        d="M21.8 14.35Q22.35 17.25 25.25 17.8Q22.35 18.35 21.8 21.25Q21.25 18.35 18.35 17.8Q21.25 17.25 21.8 14.35Z"
        fill="#F59E0B"
      />
      {/* Aksen kilau aurora lembut di kanan atas */}
      <circle cx="30.8" cy="9.6" r="1.65" fill="#A7F3D0" />
    </svg>
  );
}
