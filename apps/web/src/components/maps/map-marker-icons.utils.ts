import type * as LeafletNs from 'leaflet';

export type BranchPinVariant = 'default' | 'emergency' | 'featured' | 'selected';

/**
 * Titik biru berdenyut untuk menampilkan posisi GPS / lokasi pilihan pengguna.
 */
export function createUserPulseIcon(L: typeof LeafletNs): LeafletNs.DivIcon {
  return L.divIcon({
    className: 'pawsnora-user-marker-wrapper',
    html: `<div class="pawsnora-user-pulse"><span class="pawsnora-user-pulse-ring"></span><span class="pawsnora-user-pulse-dot"></span></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

/**
 * Pin cabang Pawsnora berbasis SVG murni agar bebas dari error path gambar bawaan Leaflet di Next.js.
 */
export function createBranchPinIcon(
  L: typeof LeafletNs,
  options: { variant: BranchPinVariant; badgeText?: string },
): LeafletNs.DivIcon {
  const colorMap: Record<BranchPinVariant, { bg: string; ring: string; scale: string }> = {
    default: { bg: '#0f5132', ring: '#ffffff', scale: 'scale(1)' },
    emergency: { bg: '#dc2626', ring: '#fee2e2', scale: 'scale(1.06)' },
    featured: { bg: '#b45309', ring: '#fef3c7', scale: 'scale(1.06)' },
    selected: { bg: '#0b3d26', ring: '#d1fae5', scale: 'scale(1.22)' },
  };
  const style = colorMap[options.variant];
  const inner =
    options.badgeText ??
    (options.variant === 'emergency' ? '!' : options.variant === 'featured' ? '★' : '•');

  return L.divIcon({
    className: 'pawsnora-branch-marker-wrapper',
    html: `<div style="transform:${style.scale};transition:transform 150ms ease;" class="pawsnora-pin-root">
      <div style="background:${style.bg};border:2.5px solid ${style.ring};" class="pawsnora-pin-head">${inner}</div>
      <div style="border-top-color:${style.bg};" class="pawsnora-pin-tip"></div>
    </div>`,
    iconSize: [32, 40],
    iconAnchor: [16, 38],
    popupAnchor: [0, -34],
  });
}

/**
 * Pin cluster sederhana ketika banyak cabang saling berdekatan pada zoom jauh.
 */
export function createClusterPinIcon(L: typeof LeafletNs, count: number): LeafletNs.DivIcon {
  return L.divIcon({
    className: 'pawsnora-cluster-marker-wrapper',
    html: `<div class="pawsnora-cluster-badge">${count}</div>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
  });
}

/**
 * Pin khusus yang bisa digeser (draggable) pada form pemilihan lokasi cabang & ubah lokasi manual.
 */
export function createPickerPinIcon(L: typeof LeafletNs): LeafletNs.DivIcon {
  return L.divIcon({
    className: 'pawsnora-picker-marker-wrapper',
    html: `<div class="pawsnora-pin-root" style="transform:scale(1.18);">
      <div style="background:#0f5132;border:3px solid #ffffff;" class="pawsnora-pin-head">📍</div>
      <div style="border-top-color:#0f5132;" class="pawsnora-pin-tip"></div>
    </div>`,
    iconSize: [34, 42],
    iconAnchor: [17, 40],
  });
}
