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
              background: '#d8f3dc',
              color: '#1b4332',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '26px',
              fontWeight: 800,
            }}
          >
            P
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
