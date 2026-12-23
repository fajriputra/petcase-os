import { ImageResponse } from 'next/og';

export const runtime = 'nodejs';
export const alt = 'Pawsnora — Direktori Klinik Hewan, Petshop & Platform Pet Care Indonesia';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        height: '100%',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: 'linear-gradient(135deg, #102a20 0%, #1b4332 55%, #2d6a4f 100%)',
        padding: '64px',
        color: '#f7f5f0',
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <div
          style={{
            width: '56px',
            height: '56px',
            borderRadius: '16px',
            background: '#143326',
            border: '2px solid rgba(216, 243, 220, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <svg width="38" height="38" viewBox="0 0 36 36" fill="none">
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
        </div>
        <span style={{ fontSize: '32px', fontWeight: 700, letterSpacing: '-0.02em' }}>
          Pawsnora
        </span>
        <span
          style={{
            marginLeft: 'auto',
            padding: '8px 18px',
            borderRadius: '999px',
            background: 'rgba(216, 243, 220, 0.16)',
            border: '1px solid rgba(216, 243, 220, 0.35)',
            fontSize: '18px',
            color: '#d8f3dc',
          }}
        >
          pawsnora.com
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '960px' }}>
        <div style={{ fontSize: '54px', fontWeight: 800, lineHeight: 1.15 }}>
          Direktori Klinik Hewan, Petshop & Platform Operasional Pet Care Indonesia
        </div>
        <div style={{ fontSize: '24px', color: '#d8f3dc', lineHeight: 1.45 }}>
          Temukan dokter hewan, IGD 24 jam, grooming, pet hotel & toko pakan terdekat dengan ulasan
          terverifikasi dan booking online 24/7.
        </div>
      </div>

      <div style={{ display: 'flex', gap: '14px', fontSize: '18px', color: '#f7f5f0' }}>
        <span
          style={{
            padding: '10px 18px',
            borderRadius: '12px',
            background: 'rgba(255,255,255,0.12)',
          }}
        >
          Klinik & IGD 24 Jam
        </span>
        <span
          style={{
            padding: '10px 18px',
            borderRadius: '12px',
            background: 'rgba(255,255,255,0.12)',
          }}
        >
          Petshop & Grooming
        </span>
        <span
          style={{
            padding: '10px 18px',
            borderRadius: '12px',
            background: 'rgba(255,255,255,0.12)',
          }}
        >
          Ulasan Terverifikasi
        </span>
      </div>
    </div>,
    size,
  );
}
