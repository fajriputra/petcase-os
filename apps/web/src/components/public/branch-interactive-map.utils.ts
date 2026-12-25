import type { BranchClusterBucket } from './branch-interactive-map.types';
import type { PublicDirectoryBranch } from './public.types';

export function formatApproxDistanceKm(km: number | null): string | null {
  if (km === null || !Number.isFinite(km)) return null;
  return `±${km.toFixed(1).replace('.', ',')} km`;
}

/**
 * Pengelompokan (clustering) ringan berbasis grid derajat ketika pengguna melakukan zoom jauh
 * sehingga puluhan pin tidak saling menumpuk, lalu terpecah otomatis saat diperbesar.
 */
export function clusterBranchesByZoom(
  branches: PublicDirectoryBranch[],
  zoom: number,
  activeBranchId: string | null,
): BranchClusterBucket[] {
  if (zoom >= 13 || branches.length <= 6) {
    return branches.map((branch) => ({
      id: branch.id,
      lat: Number(branch.latitude),
      lng: Number(branch.longitude),
      branches: [branch],
    }));
  }

  // Ukuran sel grid mengecil eksponensial seiring peningkatan zoom
  const cellSizeDeg = Math.max(0.015, 22 / 2 ** zoom);
  const buckets = new Map<string, BranchClusterBucket>();

  for (const branch of branches) {
    const lat = Number(branch.latitude);
    const lng = Number(branch.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    // Cabang yang sedang dipilih selalu ditampilkan sebagai pin tersendiri agar jelas
    if (branch.id === activeBranchId) {
      buckets.set(`active:${branch.id}`, {
        id: branch.id,
        lat,
        lng,
        branches: [branch],
      });
      continue;
    }

    const row = Math.floor(lat / cellSizeDeg);
    const col = Math.floor(lng / cellSizeDeg);
    const key = `${row}:${col}`;
    const existing = buckets.get(key);
    if (existing) {
      const n = existing.branches.length;
      existing.lat = (existing.lat * n + lat) / (n + 1);
      existing.lng = (existing.lng * n + lng) / (n + 1);
      existing.branches.push(branch);
    } else {
      buckets.set(key, {
        id: key,
        lat,
        lng,
        branches: [branch],
      });
    }
  }

  return Array.from(buckets.values());
}
