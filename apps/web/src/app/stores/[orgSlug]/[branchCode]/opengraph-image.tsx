import { ImageResponse } from 'next/og';
import { businessTypeLabel } from '@/lib/format';
import { fetchPublicBranchDetailServer } from '@/lib/public-server-api';

export const runtime = 'nodejs';
export const alt = 'Profil Cabang Mitra Pawsnora';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function BranchOpengraphImage({
  params,
}: {
  params: Promise<{ orgSlug: string; branchCode: string }>;
}) {
  const { orgSlug, branchCode } = await params;
  const detail = await fetchPublicBranchDetailServer(orgSlug, branchCode);
  const profile = detail?.profile;

  const branchName = profile?.branch_name ?? `Cabang ${branchCode}`;
  const orgName = profile?.org_name ?? 'Mitra Resmi Pawsnora';
  const typeLabel = profile ? businessTypeLabel(profile.business_type) : 'Layanan Pet Care';
  const location = [profile?.city, profile?.province].filter(Boolean).join(', ') || 'Indonesia';
  const ratingText =
    profile && profile.review_count > 0
      ? `Rating ${Number(profile.average_rating).toFixed(1)}/5 (${profile.review_count} ulasan)`
      : 'Mitra Terverifikasi Pawsnora';

  return new ImageResponse(
    <div
      style={{
        height: '100%',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: 'linear-gradient(135deg, #102a20 0%, #1b4332 60%, #2d6a4f 100%)',
        padding: '60px',
        color: '#f7f5f0',
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              background: '#143326',
              border: '2px solid rgba(216, 243, 220, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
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
          <span style={{ fontSize: '28px', fontWeight: 700 }}>Pawsnora</span>
        </div>
        <div
          style={{
            padding: '8px 18px',
            borderRadius: '999px',
            background: profile?.is_featured ? '#f59e0b' : 'rgba(216, 243, 220, 0.16)',
            color: profile?.is_featured ? '#102a20' : '#d8f3dc',
            fontSize: '18px',
            fontWeight: 700,
          }}
        >
          {profile?.is_featured ? 'Mitra Unggulan' : typeLabel}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ fontSize: '24px', color: '#b7e4c7', fontWeight: 600 }}>{orgName}</div>
        <div style={{ fontSize: '56px', fontWeight: 800, lineHeight: 1.12 }}>{branchName}</div>
        <div style={{ fontSize: '24px', color: '#d8f3dc' }}>
          {location} · {ratingText}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '12px', fontSize: '18px' }}>
        <span
          style={{
            padding: '10px 18px',
            borderRadius: '12px',
            background: 'rgba(255,255,255,0.14)',
          }}
        >
          Booking Online 24/7
        </span>
        {profile?.accepts_ecommerce && (
          <span
            style={{
              padding: '10px 18px',
              borderRadius: '12px',
              background: 'rgba(255,255,255,0.14)',
            }}
          >
            Toko Online & Kurir
          </span>
        )}
        {profile?.is_emergency_ready && (
          <span
            style={{
              padding: '10px 18px',
              borderRadius: '12px',
              background: '#dc2626',
              color: '#ffffff',
              fontWeight: 700,
            }}
          >
            IGD Siaga Darurat
          </span>
        )}
      </div>
    </div>,
    size,
  );
}
