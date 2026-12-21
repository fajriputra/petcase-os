export interface RoleDashboardPerspective {
  readonly code: string;
  readonly label: string;
  readonly focus: string;
  readonly actions: readonly {
    readonly label: string;
    readonly path: string;
    readonly permission?: string;
  }[];
}

export const ROLE_DASHBOARD_PERSPECTIVES: readonly RoleDashboardPerspective[] = [
  {
    code: 'OWNER',
    label: 'Pemilik Bisnis',
    focus: 'Pantau omzet multi-cabang, utilisasi paket, akuntansi buku besar & tata kelola.',
    actions: [
      { label: 'Ringkasan Multi-Cabang', path: 'overview', permission: 'org.branch.read' },
      { label: 'Laporan BI & Excel', path: 'reports', permission: 'reports.read' },
      { label: 'Buku Besar & e-Faktur', path: 'accounting', permission: 'accounting.read' },
    ],
  },
  {
    code: 'BRANCH_MANAGER',
    label: 'Manajer Cabang',
    focus: 'Awasi operasional harian cabang, persetujuan opname/PO, toko online & chat.',
    actions: [
      { label: 'Toko Online & Booking', path: 'ecommerce', permission: 'ecommerce.read' },
      { label: 'Chat & Tele-Triage', path: 'chat', permission: 'chat.read' },
      { label: 'AI, Forecasting & EDI', path: 'intelligence', permission: 'intelligence.read' },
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
      },
      { label: 'Laboratorium', path: 'laboratory', permission: 'laboratory.read' },
      {
        label: 'RS Lanjutan (ICU/Darah)',
        path: 'hospital-advanced',
        permission: 'hospital.advanced.read',
      },
    ],
  },
  {
    code: 'VET_NURSE',
    label: 'Perawat Veteriner',
    focus: 'Tanda vital pasien, pemantauan bangsal rawat inap, ventilator ICU & persiapan bedah.',
    actions: [
      { label: 'Rawat Inap & IGD', path: 'hospital', permission: 'hospital.admission.read' },
      { label: 'Pembedahan', path: 'surgery', permission: 'surgery.read' },
      {
        label: 'Kartu Vaksinasi',
        path: 'clinical/vaccinations',
        permission: 'clinical.vaccination.manage',
      },
    ],
  },
  {
    code: 'PHARMACIST',
    label: 'Apoteker / Farmasi',
    focus: 'Tinjauan resep, dispensing FEFO, obat racikan (compounding) & obat terkendali.',
    actions: [
      { label: 'Farmasi & Racikan', path: 'pharmacy', permission: 'pharmacy.prescription.read' },
      { label: 'Inventaris & PO', path: 'inventory', permission: 'inventory.stock.read' },
    ],
  },
  {
    code: 'CASHIER',
    label: 'Kasir / POS',
    focus:
      'Sesi kasir shift, transaksi POS (termasuk mode offline), pembayaran QRIS & riwayat nota.',
    actions: [
      { label: 'Kasir (POS)', path: 'pos', permission: 'pos.sale.execute' },
      { label: 'Riwayat Penjualan POS', path: 'pos/history', permission: 'pos.sale.execute' },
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
      { label: 'Grooming & Boarding', path: 'pet-services', permission: 'grooming.manage' },
      { label: 'Chat Cabang', path: 'chat', permission: 'chat.read' },
    ],
  },
  {
    code: 'INVENTORY_MANAGER',
    label: 'Manajer Inventaris',
    focus: 'Kontrol stok FEFO, valuasi FIFO/WAC, blind stock opname, PO & demand forecasting.',
    actions: [
      { label: 'Inventaris & PO', path: 'inventory', permission: 'inventory.stock.read' },
      { label: 'Forecasting & EDI', path: 'intelligence', permission: 'intelligence.read' },
      { label: 'Laporan BI & Valuasi', path: 'reports', permission: 'reports.read' },
    ],
  },
];
