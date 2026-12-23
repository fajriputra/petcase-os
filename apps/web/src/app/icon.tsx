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
        background: '#1b4332',
        borderRadius: '16px',
      }}
    >
      <svg width="48" height="48" viewBox="0 0 36 36" fill="none">
        <ellipse cx="9.6" cy="14.9" rx="2.5" ry="3.3" fill="#F7F5F0" />
        <ellipse cx="14.9" cy="10.4" rx="2.5" ry="3.4" fill="#F7F5F0" />
        <ellipse cx="21.1" cy="10.4" rx="2.5" ry="3.4" fill="#F7F5F0" />
        <ellipse cx="26.4" cy="14.9" rx="2.5" ry="3.3" fill="#F7F5F0" />
        <path
          d="M18 15.8c-3.9 0-7.2 3.2-7.2 6.6 0 2.6 2 4.4 4.5 4.4 1.1 0 2-.4 2.7-.9.7.5 1.6.9 2.7.9 2.5 0 4.5-1.8 4.5-4.4 0-3.4-3.3-6.6-7.2-6.6Z"
          fill="#F7F5F0"
        />
        <path
          d="M18 18.2l.88 2.22 2.22.88-2.22.88L18 24.4l-.88-2.22-2.22-.88 2.22-.88L18 18.2Z"
          fill="#F59E0B"
        />
      </svg>
    </div>,
    size,
  );
}
