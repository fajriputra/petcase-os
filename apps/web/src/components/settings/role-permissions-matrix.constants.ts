import type { RoleMenuPermissionGroup } from './role-permissions-matrix.types';

export const ROLE_PERMISSION_SECTION_ORDER: readonly RoleMenuPermissionGroup['section'][] = [
  'Operasional',
  'Klinis & Medis',
  'Bisnis & Pengaturan',
  'Tata Kelola & Lainnya',
];

/**
 * Matriks visual Menu -> Tab -> Aksi dalam Bahasa Indonesia.
 * Terhubung 1:1 dengan sidebar navigasi & filter TabBar pada seluruh modul workspace.
 */
export const ROLE_PERMISSION_MENU_MATRIX: readonly RoleMenuPermissionGroup[] = [
  // ===================== OPERASIONAL =====================
  {
    id: 'customers',
    section: 'Operasional',
    label: 'Pelanggan',
    description: 'Data pemilik hewan, kontak, alamat, dan privasi pelanggan.',
    actions: [
      { code: 'customer.read', label: 'Lihat daftar & profil pelanggan' },
      { code: 'customer.manage', label: 'Tambah & ubah data pelanggan' },
      { code: 'customer.privacy.pseudonymize', label: 'Anonimisasi data pribadi (UU PDP)' },
    ],
  },
  {
    id: 'patients',
    section: 'Operasional',
    label: 'Pasien Hewan (Pasien 360)',
    description: 'Profil anabul, alergi, berat badan, kepemilikan, dan linimasa lintas cabang.',
    tabs: [
      {
        id: 'overview-weights',
        label: 'Tab: Ringkasan, Alergi & Berat Badan',
        actions: [
          { code: 'patient.read', label: 'Lihat data pasien, alergi & berat badan' },
          { code: 'patient.manage', label: 'Tambah & ubah profil, alergi & berat badan' },
        ],
      },
      {
        id: 'owners',
        label: 'Tab: Kepemilikan',
        actions: [{ code: 'patient.owner.manage', label: 'Atur & transfer pemilik hewan' }],
      },
      {
        id: 'timeline',
        label: 'Tab: Linimasa Lintas Cabang',
        actions: [
          { code: 'patient.timeline.read', label: 'Lihat riwayat kunjungan lintas cabang' },
        ],
      },
    ],
  },
  {
    id: 'appointments-queues',
    section: 'Operasional',
    label: 'Janji Temu & Antrean Cabang',
    description: 'Kalender jadwal dokter/grooming, check-in, dan panggilan antrean walk-in.',
    actions: [
      { code: 'scheduling.appointment.read', label: 'Lihat jadwal janji temu & antrean' },
      { code: 'scheduling.appointment.manage', label: 'Buat, ubah, check-in & panggil antrean' },
    ],
  },
  {
    id: 'pos',
    section: 'Operasional',
    label: 'Kasir (POS) & Riwayat Penjualan',
    description: 'Transaksi kasir harian, buka/tutup shift kas, dan riwayat struk.',
    entitlement: 'module.pos',
    actions: [
      { code: 'pos.sale.execute', label: 'Jalankan transaksi kasir & lihat riwayat' },
      { code: 'pos.session.manage', label: 'Buka, mutasi & tutup shift kas' },
    ],
  },
  {
    id: 'finance',
    section: 'Operasional',
    label: 'Keuangan & Promo',
    description: 'Atur akses terpisah per tab: Faktur, Biaya Operasional, serta Promo & Loyalitas.',
    tabs: [
      {
        id: 'invoices',
        label: 'Tab: Faktur & Tagihan',
        actions: [
          { code: 'finance.invoice.read', label: 'Lihat daftar & rincian faktur' },
          { code: 'finance.invoice.manage', label: 'Buat & terbitkan faktur tagihan' },
          { code: 'finance.invoice.void', label: 'Batalkan faktur (Void)' },
          { code: 'finance.credit_note.issue', label: 'Terbitkan nota kredit' },
          { code: 'finance.refund.manage', label: 'Proses pengembalian dana (Refund)' },
        ],
      },
      {
        id: 'expenses',
        label: 'Tab: Biaya Operasional & Pembayaran',
        actions: [
          { code: 'finance.payment.record', label: 'Catat pembayaran & biaya operasional' },
        ],
      },
      {
        id: 'promo-loyalty',
        label: 'Tab: Promo & Loyalitas',
        entitlement: 'module.loyalty',
        actions: [
          { code: 'promo.voucher.manage', label: 'Kelola promo & voucher diskon' },
          { code: 'loyalty.manage', label: 'Kelola program & poin loyalitas' },
        ],
      },
    ],
  },
  {
    id: 'accounting',
    section: 'Operasional',
    label: 'Buku Besar & e-Faktur',
    description: 'Bagan akun, jurnal akuntansi, neraca saldo, dan ekspor e-Faktur DJP.',
    entitlement: 'module.hospital',
    actions: [
      { code: 'accounting.read', label: 'Lihat buku besar, neraca & e-Faktur' },
      { code: 'accounting.manage', label: 'Kelola akun, jurnal & periode tutup buku' },
    ],
  },
  {
    id: 'inventory',
    section: 'Operasional',
    label: 'Inventaris & Pengadaan (PO)',
    description: 'Atur akses terpisah per tab: Produk, Stok, Opname, dan Pengadaan Pemasok.',
    entitlement: 'module.inventory',
    tabs: [
      {
        id: 'products',
        label: 'Tab: Produk & Varian',
        actions: [
          { code: 'inventory.catalog.read', label: 'Lihat katalog produk & varian' },
          { code: 'inventory.catalog.manage', label: 'Tambah & ubah produk/varian' },
        ],
      },
      {
        id: 'stock',
        label: 'Tab: Saldo, Pergerakan & Reservasi Stok',
        actions: [
          { code: 'inventory.stock.read', label: 'Lihat saldo, mutasi & reservasi stok' },
          { code: 'inventory.movement.adjust', label: 'Lakukan penyesuaian stok manual' },
        ],
      },
      {
        id: 'warehouses',
        label: 'Tab: Gudang & Lokasi Rak',
        actions: [
          { code: 'inventory.warehouse.manage', label: 'Kelola gudang cabang & lokasi rak' },
          { code: 'inventory.central.operate', label: 'Operasional gudang pusat' },
        ],
      },
      {
        id: 'transfers',
        label: 'Tab: Pindah Stok Antar-Cabang',
        actions: [
          { code: 'inventory.transfer.manage', label: 'Buat, kirim & terima pindah stok cabang' },
        ],
      },
      {
        id: 'opname',
        label: 'Tab: Opname Stok',
        actions: [
          { code: 'inventory.count.execute', label: 'Hitung opname stok fisik' },
          { code: 'inventory.count.approve', label: 'Setujui hasil & selisih opname' },
        ],
      },
      {
        id: 'procurement',
        label: 'Tab: Pengadaan & Pemasok',
        entitlement: 'module.procurement',
        actions: [
          { code: 'procurement.supplier.manage', label: 'Kelola data pemasok' },
          { code: 'procurement.po.manage', label: 'Buat & kelola Purchase Order (PO)' },
          { code: 'procurement.po.approve', label: 'Setujui Purchase Order (PO)' },
          { code: 'procurement.receive', label: 'Terima barang (GRN) & retur pemasok' },
        ],
      },
    ],
  },
  {
    id: 'pet-services',
    section: 'Operasional',
    label: 'Grooming & Penitipan (Boarding)',
    description: 'Atur akses terpisah antara tim Grooming dan tim Pet Hotel / Boarding.',
    tabs: [
      {
        id: 'grooming',
        label: 'Tab: Antrean Grooming',
        entitlement: 'module.grooming',
        actions: [{ code: 'grooming.manage', label: 'Kelola antrean, ceklis & foto grooming' }],
      },
      {
        id: 'boarding',
        label: 'Tab: Boarding & Kamar Pet Hotel',
        entitlement: 'module.boarding',
        actions: [{ code: 'boarding.manage', label: 'Kelola kamar, reservasi & log harian hotel' }],
      },
    ],
  },
  {
    id: 'ecommerce',
    section: 'Operasional',
    label: 'Toko Online & Booking Publik',
    description: 'Pesanan etalase kurir, konfirmasi booking online, ulasan, dan profil publik.',
    tabs: [
      {
        id: 'orders-bookings-reviews',
        label: 'Tab: Pesanan, Booking & Ulasan',
        actions: [{ code: 'ecommerce.read', label: 'Lihat pesanan, booking masuk & ulasan' }],
      },
      {
        id: 'manage-store',
        label: 'Tab: Kelola & Pengaturan Direktori Toko',
        actions: [
          {
            code: 'ecommerce.manage',
            label: 'Proses pesanan, konfirmasi booking, balas ulasan & atur profil toko',
          },
        ],
      },
    ],
  },
  {
    id: 'chat',
    section: 'Operasional',
    label: 'Chat & Tele-Triage Cabang',
    description: 'Kotak masuk percakapan pemilik hewan per cabang.',
    actions: [
      { code: 'chat.read', label: 'Lihat percakapan masuk cabang' },
      { code: 'chat.manage', label: 'Balas & selesaikan percakapan pelanggan' },
    ],
  },

  // ===================== KLINIS & MEDIS =====================
  {
    id: 'clinical',
    section: 'Klinis & Medis',
    label: 'Kunjungan Klinis (SOAP, Vaksin, Rujukan & Pulang)',
    description: 'Rekam medis dokter hewan, finalisasi SOAP, vaksinasi, dan dokumen klinis.',
    entitlement: 'module.clinical',
    actions: [
      { code: 'clinical.encounter.read', label: 'Lihat rekam medis kunjungan' },
      { code: 'clinical.encounter.draft', label: 'Buat & ubah draf catatan SOAP' },
      { code: 'clinical.encounter.finalize', label: 'Finalisasi & kunci rekam medis' },
      { code: 'clinical.encounter.amend', label: 'Tambah amandemen rekam medis terkunci' },
      { code: 'clinical.medication.administer', label: 'Catat pemberian obat pasien' },
      { code: 'clinical.vaccination.manage', label: 'Kelola vaksinasi & buku vaksin' },
      { code: 'clinical.consent.manage', label: 'Kelola formulir persetujuan tindakan' },
      { code: 'clinical.document.manage', label: 'Buat surat rujukan & ringkasan pulang' },
    ],
  },
  {
    id: 'pharmacy',
    section: 'Klinis & Medis',
    label: 'Farmasi & Racikan',
    description: 'Atur akses terpisah per tab: Resep/Racikan dan FEFO/Obat Terkontrol.',
    entitlement: 'module.pharmacy',
    tabs: [
      {
        id: 'prescriptions',
        label: 'Tab: Resep, Racikan & Etiket Obat',
        actions: [
          { code: 'pharmacy.prescription.read', label: 'Lihat resep & daftar racikan' },
          { code: 'pharmacy.prescription.create', label: 'Buat resep obat' },
          { code: 'pharmacy.prescription.authorize', label: 'Otorisasi resep dokter' },
          { code: 'pharmacy.dispensing.create', label: 'Siapkan penyerahan obat & racikan' },
        ],
      },
      {
        id: 'mar',
        label: 'Tab: MAR Pemberian Obat',
        actions: [
          { code: 'clinical.medication.administer', label: 'Catat & lihat lembar MAR pasien' },
        ],
      },
      {
        id: 'drug-catalog',
        label: 'Tab: Profil & Interaksi Obat',
        actions: [
          { code: 'pharmacy.catalog.manage', label: 'Kelola profil obat & aturan interaksi' },
        ],
      },
      {
        id: 'expiry-controlled',
        label: 'Tab: FEFO Kedaluwarsa & Obat Terkontrol',
        actions: [
          { code: 'pharmacy.dispensing.confirm', label: 'Konfirmasi serah obat FEFO' },
          { code: 'pharmacy.controlled.read', label: 'Lihat buku besar obat terkontrol' },
          { code: 'pharmacy.recall.manage', label: 'Kelola penarikan batch obat (Recall)' },
        ],
      },
    ],
  },
  {
    id: 'laboratory',
    section: 'Klinis & Medis',
    label: 'Laboratorium',
    description: 'Order pemeriksaan lab, sampel, input hasil, dan verifikasi dokter.',
    entitlement: 'module.clinical',
    actions: [
      { code: 'laboratory.read', label: 'Lihat order & hasil laboratorium' },
      { code: 'laboratory.manage', label: 'Buat order lab & catat sampel/hasil' },
      { code: 'laboratory.verify', label: 'Verifikasi hasil akhir laboratorium' },
    ],
  },
  {
    id: 'hospital',
    section: 'Klinis & Medis',
    label: 'Rawat Inap & IGD',
    description: 'Atur akses terpisah per tab: Papan Bangsal Rawat Inap dan Gawat Darurat.',
    entitlement: 'module.hospital',
    tabs: [
      {
        id: 'ward-board',
        label: 'Tab: Papan Bangsal & Rawat Inap',
        actions: [
          { code: 'hospital.admission.read', label: 'Lihat pasien rawat inap & okupansi' },
          { code: 'hospital.care.record', label: 'Catat grafik pemantauan & visite' },
          { code: 'hospital.facility.manage', label: 'Kelola bangsal, kamar & tempat tidur' },
        ],
      },
      {
        id: 'emergency',
        label: 'Tab: Gawat Darurat & Triase',
        actions: [
          { code: 'hospital.admission.manage', label: 'Daftar masuk, triase IGD & pemulangan' },
        ],
      },
    ],
  },
  {
    id: 'hospital-advanced',
    section: 'Klinis & Medis',
    label: 'RS Lanjutan (ICU, Bank Darah & Radiologi)',
    description: 'Pemantauan ICU intensif, stok donor darah, dan catatan radiologi.',
    entitlement: 'module.hospital',
    actions: [
      { code: 'hospital.advanced.read', label: 'Lihat data ICU, bank darah & radiologi' },
      { code: 'hospital.advanced.manage', label: 'Kelola ICU, transfusi & studi radiologi' },
    ],
  },
  {
    id: 'surgery',
    section: 'Klinis & Medis',
    label: 'Pembedahan',
    description: 'Jadwal operasi 8-langkah, pemantauan anestesi, dan catatan bedah.',
    entitlement: 'module.surgery',
    actions: [
      { code: 'surgery.read', label: 'Lihat jadwal & catatan pembedahan' },
      { code: 'surgery.manage', label: 'Jadwalkan operasi & lengkapi ceklis pra-op' },
      { code: 'surgery.anesthesia.record', label: 'Catat pemantauan anestesi' },
      { code: 'surgery.operate', label: 'Catat tindakan bedah & selesaikan operasi' },
    ],
  },

  // ===================== BISNIS & PENGATURAN =====================
  {
    id: 'settings-general',
    section: 'Bisnis & Pengaturan',
    label: 'Profil Bisnis, Cabang & Ringkasan Multi-Cabang',
    description: 'Pengaturan profil bisnis, cabang, jam operasional, dan departemen.',
    actions: [
      { code: 'org.settings.read', label: 'Lihat profil bisnis & ringkasan multi-cabang' },
      { code: 'org.settings.update', label: 'Ubah profil & lokalisasi bisnis' },
      { code: 'org.branch.read', label: 'Lihat daftar cabang' },
      { code: 'org.branch.manage', label: 'Tambah & ubah cabang, jam buka & QRIS statis' },
      { code: 'org.department.read', label: 'Lihat departemen cabang' },
      { code: 'org.department.manage', label: 'Kelola departemen cabang' },
    ],
  },
  {
    id: 'settings-catalogs',
    section: 'Bisnis & Pengaturan',
    label: 'Katalog Master',
    description: 'Atur akses terpisah per tab katalog referensi bisnis.',
    tabs: [
      {
        id: 'services',
        label: 'Tab: Layanan',
        actions: [
          { code: 'scheduling.catalog.read', label: 'Lihat daftar layanan' },
          { code: 'scheduling.catalog.manage', label: 'Tambah & ubah layanan' },
        ],
      },
      {
        id: 'resources',
        label: 'Tab: Sumber Daya Cabang',
        actions: [
          { code: 'scheduling.resource.read', label: 'Lihat dokter/ruang/stasiun' },
          { code: 'scheduling.resource.manage', label: 'Kelola sumber daya & ketersediaan' },
        ],
      },
      {
        id: 'tax-rates',
        label: 'Tab: Tarif Pajak',
        actions: [
          { code: 'finance.tax.read', label: 'Lihat tarif pajak' },
          { code: 'finance.tax.manage', label: 'Atur tarif pajak' },
        ],
      },
      {
        id: 'clinical-catalog',
        label: 'Tab: Diagnosis & Prosedur Klinis',
        entitlement: 'module.clinical',
        actions: [
          { code: 'clinical.catalog.read', label: 'Lihat katalog diagnosis & prosedur' },
          { code: 'clinical.catalog.manage', label: 'Kelola katalog diagnosis & prosedur' },
        ],
      },
    ],
  },
  {
    id: 'settings-staff-roles',
    section: 'Bisnis & Pengaturan',
    label: 'Staf, Peran & Izin',
    description: 'Undang anggota tim, atur akses cabang, dan kelola peran.',
    actions: [
      { code: 'org.membership.read', label: 'Lihat daftar staf' },
      { code: 'org.membership.manage', label: 'Undang, ubah akses cabang & nonaktifkan staf' },
      { code: 'org.role.read', label: 'Lihat daftar peran & izin' },
      { code: 'org.role.manage', label: 'Buat & ubah peran bisnis' },
    ],
  },
  {
    id: 'settings-integrations',
    section: 'Bisnis & Pengaturan',
    label: 'Integrasi & Koneksi',
    description: 'Atur akses terpisah per tab: Kunci Integrasi, WhatsApp Bisnis, dan Webhook.',
    tabs: [
      {
        id: 'credentials',
        label: 'Tab: Kunci Integrasi (Payment/SMTP)',
        actions: [{ code: 'integration.credential.manage', label: 'Kelola kunci integrasi' }],
      },
      {
        id: 'whatsapp',
        label: 'Tab: WhatsApp Bisnis & Re-Engagement',
        entitlement: 'module.whatsapp',
        actions: [
          { code: 'integration.whatsapp.manage', label: 'Kelola gateway WA & kampanye pengingat' },
        ],
      },
      {
        id: 'webhooks',
        label: 'Tab: Notifikasi Sistem (Webhook)',
        entitlement: 'module.webhooks',
        actions: [{ code: 'integration.webhook.manage', label: 'Kelola endpoint webhook sistem' }],
      },
    ],
  },
  {
    id: 'billing',
    section: 'Bisnis & Pengaturan',
    label: 'Langganan & Modul',
    description: 'Informasi paket aktif, kuota cabang/staf, dan pembayaran langganan.',
    actions: [
      { code: 'org.billing.read', label: 'Lihat status langganan & kuota' },
      { code: 'org.billing.manage', label: 'Checkout pembayaran & ubah paket langganan' },
    ],
  },

  // ===================== TATA KELOLA & LAINNYA =====================
  {
    id: 'reports',
    section: 'Tata Kelola & Lainnya',
    label: 'Laporan BI & Ekspor',
    description: 'Analitik omzet, margin, retensi pelanggan, dan ekspor laporan.',
    actions: [
      { code: 'reports.read', label: 'Lihat dasbor laporan BI' },
      { code: 'reports.export', label: 'Ekspor laporan CSV / Excel' },
    ],
  },
  {
    id: 'intelligence',
    section: 'Tata Kelola & Lainnya',
    label: 'AI, Forecasting & EDI',
    description: 'Prediksi stok, asisten draf klinis, dan integrasi EDI.',
    entitlement: 'module.hospital',
    actions: [
      { code: 'intelligence.read', label: 'Lihat analisis & prediksi AI' },
      { code: 'intelligence.manage', label: 'Kelola prediksi & integrasi EDI' },
    ],
  },
  {
    id: 'governance',
    section: 'Tata Kelola & Lainnya',
    label: 'Tata Kelola & SOP',
    description: 'Atur akses terpisah per tab: Persetujuan, SOP, Insiden, dan Akses Medis.',
    tabs: [
      {
        id: 'approvals',
        label: 'Tab: Persetujuan Berjenjang',
        actions: [
          { code: 'governance.approval.read', label: 'Lihat kotak masuk persetujuan' },
          { code: 'governance.approval.act', label: 'Setujui / tolak permintaan' },
          { code: 'governance.approval.configure', label: 'Atur aturan persetujuan' },
        ],
      },
      {
        id: 'protocols',
        label: 'Tab: Protokol & SOP',
        entitlement: 'module.clinical',
        actions: [{ code: 'clinical.protocol.manage', label: 'Kelola pustaka SOP & protokol' }],
      },
      {
        id: 'incidents',
        label: 'Tab: Laporan Insiden',
        actions: [{ code: 'governance.incident.manage', label: 'Catat & tindak lanjuti insiden' }],
      },
      {
        id: 'medical-access',
        label: 'Tab: Riwayat Akses Medis',
        entitlement: 'module.clinical',
        actions: [{ code: 'governance.medical_audit.read', label: 'Lihat log akses rekam medis' }],
      },
    ],
  },
  {
    id: 'notifications-files',
    section: 'Tata Kelola & Lainnya',
    label: 'Notifikasi & Berkas',
    description: 'Kotak notifikasi operasional dan unggah dokumen/foto cabang.',
    actions: [
      { code: 'notifications.read', label: 'Lihat pusat notifikasi' },
      { code: 'file.upload', label: 'Unggah foto & lampiran berkas' },
      { code: 'file.delete', label: 'Hapus berkas yang belum terkunci' },
    ],
  },
];
