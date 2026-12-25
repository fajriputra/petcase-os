import type { CatalogTabId } from './catalogs.types';

export interface CatalogTabMeta {
  readonly id: CatalogTabId;
  readonly label: string;
  readonly permission: string;
  readonly entitlement?: string;
}

export const CATALOG_TABS: readonly CatalogTabMeta[] = [
  { id: 'services', label: 'Layanan', permission: 'scheduling.catalog.read' },
  { id: 'inventory', label: 'Kategori & satuan', permission: 'inventory.catalog.read' },
  { id: 'tax-rates', label: 'Tarif pajak', permission: 'finance.tax.read' },
  { id: 'resources', label: 'Sumber daya cabang', permission: 'scheduling.resource.read' },
  {
    id: 'clinical',
    label: 'Diagnosis & prosedur',
    permission: 'clinical.catalog.read',
    entitlement: 'module.clinical',
  },
  { id: 'species', label: 'Spesies & ras', permission: 'org.branch.read' },
];

export const SERVICE_CATEGORY_OPTIONS = [
  { value: 'CONSULTATION', label: 'Konsultasi' },
  { value: 'VACCINATION', label: 'Vaksinasi' },
  { value: 'GROOMING', label: 'Grooming' },
  { value: 'BOARDING', label: 'Boarding' },
  { value: 'SURGERY', label: 'Bedah' },
  { value: 'DIAGNOSTIC', label: 'Diagnostik' },
  { value: 'OTHER', label: 'Lainnya' },
] as const;

export const SERVICE_CATEGORY_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  SERVICE_CATEGORY_OPTIONS.map((o) => [o.value, o.label]),
);

export const RESOURCE_TYPE_OPTIONS = [
  { value: 'STAFF', label: 'Tenaga / Dokter / Groomer' },
  { value: 'EXAM_ROOM', label: 'Ruang Periksa' },
  { value: 'OPERATING_ROOM', label: 'Ruang Operasi' },
  { value: 'GROOMING_STATION', label: 'Meja Grooming' },
  { value: 'EQUIPMENT', label: 'Peralatan Medis' },
] as const;

export const RESOURCE_TYPE_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  RESOURCE_TYPE_OPTIONS.map((o) => [o.value, o.label]),
);

export const CATALOG_CREATE_META: Record<string, { title: string; permission: string }> = {
  service: { title: 'Tambah layanan', permission: 'scheduling.catalog.manage' },
  category: { title: 'Tambah kategori produk', permission: 'inventory.catalog.manage' },
  uom: { title: 'Tambah satuan ukuran', permission: 'inventory.catalog.manage' },
  'tax-rate': { title: 'Tambah tarif pajak', permission: 'finance.tax.manage' },
  resource: { title: 'Tambah sumber daya', permission: 'scheduling.resource.manage' },
  diagnosis: { title: 'Tambah diagnosis', permission: 'clinical.catalog.manage' },
  procedure: { title: 'Tambah prosedur', permission: 'clinical.catalog.manage' },
};
