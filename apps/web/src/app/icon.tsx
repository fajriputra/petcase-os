import { ImageResponse } from 'next/og';

export const runtime = 'nodejs';
export const size = { width: 64, height: 64 };
export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#143d2c',
        borderRadius: '18px',
      }}
    >
      <svg width="56" height="56" viewBox="0 0 40 40" fill="none">
        <path
          d="M11.2 8.4V30.2A2.6 2.6 0 0 0 16.4 30.2V24.75A8.8 8.8 0 1 0 17.2 10.3L13 7.4Q11.2 6.3 11.2 8.4Z"
          fill="#F7F5F0"
        />
        <circle cx="21.8" cy="17.8" r="4.5" fill="#143d2c" />
        <path
          d="M21.8 14.35Q22.35 17.25 25.25 17.8Q22.35 18.35 21.8 21.25Q21.25 18.35 18.35 17.8Q21.25 17.25 21.8 14.35Z"
          fill="#F59E0B"
        />
        <circle cx="30.8" cy="9.6" r="1.65" fill="#A7F3D0" />
      </svg>
    </div>,
    size,
  );
}
