import { describe, expect, it } from 'vitest';
import {
  clusterBranchesByZoom,
  formatApproxDistanceKm,
} from '@/components/public/branch-interactive-map.utils';
import type { PublicDirectoryBranch } from '@/components/public/public.types';

function makeBranch(id: string, lat: string, lng: string): PublicDirectoryBranch {
  return {
    id,
    organization_id: 'org-1',
    branch_id: id,
    org_slug: 'klinik-test',
    org_name: 'Klinik Test',
    business_type: 'VETERINARY_CLINIC',
    branch_code: id.toUpperCase(),
    branch_name: `Cabang ${id}`,
    address: 'Jl. Test',
    city: 'Jakarta',
    province: 'DKI Jakarta',
    phone: '0812345',
    latitude: lat,
    longitude: lng,
    distance_km: 2.34,
    is_24_hours: false,
    is_emergency_ready: false,
    is_listed: true,
    headline: null,
    description: null,
    accepts_online_booking: true,
    accepts_ecommerce: true,
    delivery_radius_km: '10',
    supported_couriers: ['SELF_PICKUP'],
    base_shipping_fee: '10000',
    average_rating: '4.8',
    review_count: 12,
  };
}

describe('branch-interactive-map.utils', () => {
  it('memformat estimasi jarak garis lurus dengan tanda ± dan koma Indonesia', () => {
    expect(formatApproxDistanceKm(2.34)).toBe('±2,3 km');
    expect(formatApproxDistanceKm(null)).toBeNull();
  });

  it('mengelompokkan cabang berdekatan saat zoom jauh dan memecahnya saat zoom dekat', () => {
    const branches = Array.from({ length: 8 }).map((_, idx) =>
      makeBranch(
        `b-${idx}`,
        (-6.208 + idx * 0.0005).toFixed(5),
        (106.845 + idx * 0.0005).toFixed(5),
      ),
    );

    const farClusters = clusterBranchesByZoom(branches, 10, null);
    expect(farClusters.length).toBeLessThan(branches.length);

    const nearPins = clusterBranchesByZoom(branches, 14, null);
    expect(nearPins).toHaveLength(branches.length);
  });

  it('mempertahankan cabang aktif terpilih sebagai pin terpisah saat clustering', () => {
    const branches = Array.from({ length: 8 }).map((_, idx) =>
      makeBranch(
        `b-${idx}`,
        (-6.208 + idx * 0.0002).toFixed(5),
        (106.845 + idx * 0.0002).toFixed(5),
      ),
    );

    const clusters = clusterBranchesByZoom(branches, 10, 'b-3');
    const activeBucket = clusters.find((c) => c.id === 'b-3');
    expect(activeBucket).toBeDefined();
    expect(activeBucket?.branches).toHaveLength(1);
  });
});
