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
          <svg width="42" height="42" viewBox="0 0 40 40" fill="none">
            <path
              d="M11.2 8.4V30.2A2.6 2.6 0 0 0 16.4 30.2V24.75A8.8 8.8 0 1 0 17.2 10.3L13 7.4Q11.2 6.3 11.2 8.4Z"
              fill="#F7F5F0"
            />
            <circle cx="21.8" cy="17.8" r="4.5" fill="#143326" />
            <path
              d="M21.8 14.35Q22.35 17.25 25.25 17.8Q22.35 18.35 21.8 21.25Q21.25 18.35 18.35 17.8Q21.25 17.25 21.8 14.35Z"
              fill="#F59E0B"
            />
            <circle cx="30.8" cy="9.6" r="1.65" fill="#A7F3D0" />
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
