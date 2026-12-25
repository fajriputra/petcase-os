export interface RoleDashboardPerspective {
  readonly code: string;
  readonly label: string;
  readonly focus: string;
  readonly actions: readonly {
    readonly label: string;
    readonly path: string;
    readonly permission?: string;
    readonly entitlement?: string;
  }[];
}

export const ROLE_DASHBOARD_PERSPECTIVES: readonly RoleDashboardPerspective[] = [
  {
    code: 'OWNER',
    label: 'Pemilik Bisnis',
    focus: 'Pantau omzet multi-cabang, utilisasi paket, akuntansi buku besar & tata kelola.',
    actions: [
      { label: 'Ringkasan Multi-Cabang', path: 'overview', permission: 'org.settings.read' },
      { label: 'Laporan BI & Excel', path: 'reports', permission: 'reports.read' },
      {
        label: 'Buku Besar & e-Faktur',
        path: 'accounting',
        permission: 'accounting.read',
        entitlement: 'module.hospital',
      },
    ],
  },
  {
    code: 'BRANCH_MANAGER',
    label: 'Manajer Cabang',
    focus: 'Awasi operasional harian cabang, persetujuan opname/PO, toko online & chat.',
    actions: [
      { label: 'Toko Online & Booking', path: 'ecommerce', permission: 'ecommerce.read' },
      { label: 'Chat & Tele-Triage', path: 'chat', permission: 'chat.read' },
      {
        label: 'AI, Forecasting & EDI',
        path: 'intelligence',
        permission: 'intelligence.read',
        entitlement: 'module.hospital',
      },
    ],
  },
  {
    code: 'VETERINARIAN',
    label: 'Dokter Hewan',
    focus: 'Antrean konsultasi, rekam medis SOAP, verifikasi lab, rawat inap ICU & bedah.',
    actions: [
      {
        label: 'Kunjungan Klinis',
        path: 'clinical/encounters',
        permission: 'clinical.encounter.read',
        entitlement: 'module.clinical',
      },
      {
        label: 'Laboratorium',
        path: 'laboratory',
        permission: 'laboratory.read',
        entitlement: 'module.clinical',
      },
      {
        label: 'RS Lanjutan (ICU/Darah)',
        path: 'hospital-advanced',
        permission: 'hospital.advanced.read',
        entitlement: 'module.hospital',
      },
    ],
  },
  {
    code: 'VET_NURSE',
    label: 'Perawat Veteriner',
    focus: 'Tanda vital pasien, pemantauan bangsal rawat inap, ventilator ICU & persiapan bedah.',
    actions: [
      {
        label: 'Rawat Inap & IGD',
        path: 'hospital',
        permission: 'hospital.admission.read',
        entitlement: 'module.hospital',
      },
      {
        label: 'Pembedahan',
        path: 'surgery',
        permission: 'surgery.read',
        entitlement: 'module.surgery',
      },
      {
        label: 'Kartu Vaksinasi',
        path: 'clinical/vaccinations',
        permission: 'clinical.vaccination.manage',
        entitlement: 'module.clinical',
      },
    ],
  },
  {
    code: 'PHARMACIST',
    label: 'Apoteker / Farmasi',
    focus: 'Tinjauan resep, dispensing FEFO, obat racikan (compounding) & obat terkendali.',
    actions: [
      {
        label: 'Farmasi & Racikan',
        path: 'pharmacy',
        permission: 'pharmacy.prescription.read',
        entitlement: 'module.pharmacy',
      },
      {
        label: 'Inventaris & PO',
        path: 'inventory',
        permission: 'inventory.stock.read',
        entitlement: 'module.inventory',
      },
    ],
  },
  {
    code: 'CASHIER',
    label: 'Kasir / POS',
    focus:
      'Sesi kasir shift, transaksi POS (termasuk mode offline), pembayaran QRIS & riwayat nota.',
    actions: [
      {
        label: 'Kasir (POS)',
        path: 'pos',
        permission: 'pos.sale.execute',
        entitlement: 'module.pos',
      },
      {
        label: 'Riwayat Penjualan POS',
        path: 'pos/history',
        permission: 'pos.sale.execute',
        entitlement: 'module.pos',
      },
      { label: 'Keuangan & Promo', path: 'finance', permission: 'finance.invoice.read' },
    ],
  },
  {
    code: 'RECEPTIONIST',
    label: 'Resepsionis',
    focus: 'Registrasi pemilik & anabul, antrean walk-in, konversi booking online & chat cabang.',
    actions: [
      { label: 'Antrean Cabang', path: 'queues', permission: 'scheduling.appointment.read' },
      { label: 'Janji Temu', path: 'appointments', permission: 'scheduling.appointment.read' },
      { label: 'Toko Online & Booking', path: 'ecommerce', permission: 'ecommerce.read' },
    ],
  },
  {
    code: 'GROOMER',
    label: 'Groomer & Pet Care',
    focus: 'Jadwal salon grooming, checklist penerimaan & log harian kamar pet hotel.',
    actions: [
      {
        label: 'Grooming & Boarding',
        path: 'pet-services',
        permission: 'grooming.manage',
        entitlement: 'module.grooming',
      },
      { label: 'Chat Cabang', path: 'chat', permission: 'chat.read' },
    ],
  },
  {
    code: 'INVENTORY_MANAGER',
    label: 'Manajer Inventaris',
    focus: 'Kontrol stok FEFO, valuasi FIFO/WAC, blind stock opname, PO & demand forecasting.',
    actions: [
      {
        label: 'Inventaris & PO',
        path: 'inventory',
        permission: 'inventory.stock.read',
        entitlement: 'module.inventory',
      },
      {
        label: 'Forecasting & EDI',
        path: 'intelligence',
        permission: 'intelligence.read',
        entitlement: 'module.hospital',
      },
      { label: 'Laporan BI & Valuasi', path: 'reports', permission: 'reports.read' },
    ],
  },
];
