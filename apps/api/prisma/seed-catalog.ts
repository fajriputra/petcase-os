/**
 * Katalog Referensi Sistem Kanonis M08 (Pawsnora).
 * Selaras dengan schema.prisma (161 model), docs/api/API-PERMISSION-MATRIX.md (92 izin, 14 entitlement, 9 peran sistem),
 * dan ADR-0008 / ADR-0014.
 */

export interface CurrencySeed {
  readonly code: string;
  readonly name: string;
  readonly symbol: string;
  readonly decimalPlaces: number;
}

export interface CountrySeed {
  readonly countryCode: string;
  readonly name: string;
  readonly defaultCurrencyCode: string;
  readonly defaultLocale: string;
  readonly defaultTimezone: string;
  readonly taxSystemMetadata: Record<string, unknown>;
}

export interface SpeciesSeed {
  readonly code: string;
  readonly name: string;
  readonly breeds: readonly string[];
}

export interface PermissionSeed {
  readonly code: string;
  readonly moduleCode: string;
  readonly description: string;
}

export interface PlanEntitlementSeed {
  readonly featureCode: string;
  readonly entitlementType: 'BOOLEAN' | 'LIMIT';
  readonly isEnabled: boolean;
  readonly limitValue: number | null;
}

export interface PlanSeed {
  readonly code: string;
  readonly name: string;
  readonly description: string;
  readonly billingInterval: 'MONTHLY' | 'ANNUAL';
  readonly currencyCode: string;
  readonly priceAmount: string;
  readonly entitlements: readonly PlanEntitlementSeed[];
}

export interface SystemRoleTemplate {
  readonly code:
    | 'ORG_OWNER'
    | 'BRANCH_MANAGER'
    | 'VETERINARIAN'
    | 'VET_NURSE'
    | 'PHARMACIST'
    | 'CASHIER'
    | 'RECEPTIONIST'
    | 'INVENTORY_MANAGER'
    | 'GROOMER';
  readonly name: string;
  readonly description: string;
  readonly permissions: readonly string[];
}

export const SEED_CURRENCIES: readonly CurrencySeed[] = [
  { code: 'IDR', name: 'Rupiah Indonesia', symbol: 'Rp', decimalPlaces: 0 },
  { code: 'USD', name: 'US Dollar', symbol: '$', decimalPlaces: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimalPlaces: 2 },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', decimalPlaces: 2 },
];

export const SEED_COUNTRIES: readonly CountrySeed[] = [
  {
    countryCode: 'ID',
    name: 'Indonesia',
    defaultCurrencyCode: 'IDR',
    defaultLocale: 'id-ID',
    defaultTimezone: 'Asia/Jakarta',
    taxSystemMetadata: {
      tax_label: 'PPN',
      default_rate_percent: 11,
      tax_review_gate: 'OQ-24',
    },
  },
  {
    countryCode: 'SG',
    name: 'Singapore',
    defaultCurrencyCode: 'SGD',
    defaultLocale: 'en-SG',
    defaultTimezone: 'Asia/Singapore',
    taxSystemMetadata: { tax_label: 'GST', default_rate_percent: 9 },
  },
  {
    countryCode: 'MY',
    name: 'Malaysia',
    defaultCurrencyCode: 'MYR',
    defaultLocale: 'ms-MY',
    defaultTimezone: 'Asia/Kuala_Lumpur',
    taxSystemMetadata: { tax_label: 'SST', default_rate_percent: 8 },
  },
];

export const SEED_SPECIES_AND_BREEDS: readonly SpeciesSeed[] = [
  {
    code: 'CAT',
    name: 'Kucing',
    breeds: [
      'Domestik / Kampung',
      'Persia',
      'British Shorthair',
      'Scottish Fold',
      'Maine Coon',
      'Anggora',
      'Ragdoll',
    ],
  },
  {
    code: 'DOG',
    name: 'Anjing',
    breeds: [
      'Campuran / Lokal',
      'Poodle',
      'Pomeranian',
      'Shih Tzu',
      'Golden Retriever',
      'Labrador Retriever',
      'Chihuahua',
      'Siberian Husky',
      'Welsh Corgi',
      'French Bulldog',
    ],
  },
  {
    code: 'BIRD',
    name: 'Burung',
    breeds: ['Lovebird', 'Cockatiel', 'Parkit / Budgie', 'Kenari'],
  },
  {
    code: 'RABBIT',
    name: 'Kelinci',
    breeds: ['Holland Lop', 'Netherland Dwarf', 'Rex', 'Angora'],
  },
  {
    code: 'HAMSTER',
    name: 'Hamster',
    breeds: ['Syrian', 'Campbell', 'Winter White', 'Roborovski'],
  },
  {
    code: 'REPTILE',
    name: 'Reptil',
    breeds: ['Leopard Gecko', 'Bearded Dragon', 'Kura-Kura Sulcata', 'Ball Python'],
  },
  {
    code: 'FISH',
    name: 'Ikan Hias',
    breeds: ['Koi', 'Cupang', 'Arwana', 'Goldfish'],
  },
  {
    code: 'EXOTIC_OTHER',
    name: 'Hewan Eksotik Lainnya',
    breeds: ['Sugar Glider', 'Guinea Pig', 'Landak Mini', 'Lainnya'],
  },
];

const RAW_PERMISSION_CODES: readonly string[] = [
  'boarding.manage',
  'clinical.catalog.manage',
  'clinical.catalog.read',
  'clinical.consent.manage',
  'clinical.document.manage',
  'clinical.encounter.amend',
  'clinical.encounter.draft',
  'clinical.encounter.finalize',
  'clinical.encounter.read',
  'clinical.medication.administer',
  'clinical.protocol.manage',
  'clinical.vaccination.manage',
  'customer.manage',
  'customer.privacy.pseudonymize',
  'customer.read',
  'file.delete',
  'file.upload',
  'finance.credit_note.issue',
  'finance.invoice.manage',
  'finance.invoice.read',
  'finance.invoice.void',
  'finance.payment.record',
  'finance.refund.manage',
  'finance.tax.manage',
  'finance.tax.read',
  'governance.approval.act',
  'governance.approval.configure',
  'governance.approval.read',
  'governance.audit.read',
  'governance.incident.manage',
  'governance.medical_audit.read',
  'grooming.manage',
  'hospital.admission.manage',
  'hospital.admission.read',
  'hospital.care.record',
  'hospital.facility.manage',
  'integration.credential.manage',
  'integration.webhook.manage',
  'integration.whatsapp.manage',
  'inventory.catalog.manage',
  'inventory.catalog.read',
  'inventory.central.operate',
  'inventory.count.approve',
  'inventory.count.execute',
  'inventory.movement.adjust',
  'inventory.stock.read',
  'inventory.transfer.manage',
  'inventory.warehouse.manage',
  'loyalty.manage',
  'org.billing.manage',
  'org.billing.read',
  'org.branch.manage',
  'org.branch.read',
  'org.department.manage',
  'org.department.read',
  'org.membership.manage',
  'org.membership.read',
  'org.role.manage',
  'org.role.read',
  'org.settings.read',
  'org.settings.update',
  'patient.manage',
  'patient.owner.manage',
  'patient.read',
  'patient.timeline.read',
  'pharmacy.catalog.manage',
  'pharmacy.controlled.read',
  'pharmacy.dispensing.confirm',
  'pharmacy.dispensing.create',
  'pharmacy.prescription.authorize',
  'pharmacy.prescription.create',
  'pharmacy.prescription.read',
  'pharmacy.recall.manage',
  'platform.break_glass.manage',
  'platform.diagnostics.read',
  'pos.sale.execute',
  'pos.session.manage',
  'procurement.po.approve',
  'procurement.po.manage',
  'procurement.receive',
  'procurement.supplier.manage',
  'promo.voucher.manage',
  'scheduling.appointment.manage',
  'scheduling.appointment.read',
  'scheduling.catalog.manage',
  'scheduling.catalog.read',
  'scheduling.resource.manage',
  'scheduling.resource.read',
  'surgery.anesthesia.record',
  'surgery.manage',
  'surgery.operate',
  'surgery.read',
  'ecommerce.read',
  'ecommerce.manage',
  'laboratory.read',
  'laboratory.manage',
  'laboratory.verify',
  'reports.read',
  'reports.export',
  'notifications.read',
  'chat.read',
  'chat.manage',
  'accounting.read',
  'accounting.manage',
  'hospital.advanced.read',
  'hospital.advanced.manage',
  'intelligence.read',
  'intelligence.manage',
  'content.article.write',
  'community.post.as_business',
];

export const SEED_PERMISSIONS: readonly PermissionSeed[] = RAW_PERMISSION_CODES.map((code) => {
  const [moduleCode] = code.split('.');
  return {
    code,
    moduleCode: moduleCode ?? 'core',
    description: `Izin kanonis ${code}`,
  };
});

export const CANONICAL_ENTITLEMENT_CODES = [
  'limit.max_branches',
  'limit.max_staff',
  'module.clinical',
  'module.pharmacy',
  'module.inventory',
  'module.procurement',
  'module.hospital',
  'module.surgery',
  'module.pos',
  'module.grooming',
  'module.boarding',
  'module.webhooks',
  'module.whatsapp',
  'module.loyalty',
] as const;

export const SEED_PLANS: readonly PlanSeed[] = [
  {
    code: 'PETSHOP_STARTER',
    name: 'Petshop & Grooming Starter',
    description: 'Paket awal untuk petshop, salon grooming, dan pet hotel cabang tunggal.',
    billingInterval: 'MONTHLY',
    currencyCode: 'IDR',
    priceAmount: '299000.0000',
    entitlements: [
      {
        featureCode: 'limit.max_branches',
        entitlementType: 'LIMIT',
        isEnabled: true,
        limitValue: 1,
      },
      { featureCode: 'limit.max_staff', entitlementType: 'LIMIT', isEnabled: true, limitValue: 5 },
      {
        featureCode: 'module.clinical',
        entitlementType: 'BOOLEAN',
        isEnabled: false,
        limitValue: null,
      },
      {
        featureCode: 'module.pharmacy',
        entitlementType: 'BOOLEAN',
        isEnabled: false,
        limitValue: null,
      },
      {
        featureCode: 'module.inventory',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.procurement',
        entitlementType: 'BOOLEAN',
        isEnabled: false,
        limitValue: null,
      },
      {
        featureCode: 'module.hospital',
        entitlementType: 'BOOLEAN',
        isEnabled: false,
        limitValue: null,
      },
      {
        featureCode: 'module.surgery',
        entitlementType: 'BOOLEAN',
        isEnabled: false,
        limitValue: null,
      },
      { featureCode: 'module.pos', entitlementType: 'BOOLEAN', isEnabled: true, limitValue: null },
      {
        featureCode: 'module.grooming',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.boarding',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.webhooks',
        entitlementType: 'BOOLEAN',
        isEnabled: false,
        limitValue: null,
      },
      {
        featureCode: 'module.whatsapp',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.loyalty',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
    ],
  },
  {
    code: 'CLINIC_PRO',
    name: 'Klinik Hewan Pro',
    description:
      'Paket lengkap untuk praktik & klinik dokter hewan hingga 3 cabang (SOAP, laboratorium, farmasi FEFO, pengadaan & webhook).',
    billingInterval: 'MONTHLY',
    currencyCode: 'IDR',
    priceAmount: '799000.0000',
    entitlements: [
      {
        featureCode: 'limit.max_branches',
        entitlementType: 'LIMIT',
        isEnabled: true,
        limitValue: 3,
      },
      { featureCode: 'limit.max_staff', entitlementType: 'LIMIT', isEnabled: true, limitValue: 25 },
      {
        featureCode: 'module.clinical',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.pharmacy',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.inventory',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.procurement',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.hospital',
        entitlementType: 'BOOLEAN',
        isEnabled: false,
        limitValue: null,
      },
      {
        featureCode: 'module.surgery',
        entitlementType: 'BOOLEAN',
        isEnabled: false,
        limitValue: null,
      },
      { featureCode: 'module.pos', entitlementType: 'BOOLEAN', isEnabled: true, limitValue: null },
      {
        featureCode: 'module.grooming',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.boarding',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.webhooks',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.whatsapp',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.loyalty',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
    ],
  },
  {
    code: 'HOSPITAL_ENTERPRISE',
    name: 'Rumah Sakit & Jaringan',
    description:
      'Paket penuh untuk rumah sakit hewan 24 jam & grup multi-cabang hingga 25 cabang (rawat inap, bedah & seluruh modul).',
    billingInterval: 'MONTHLY',
    currencyCode: 'IDR',
    priceAmount: '1999000.0000',
    entitlements: [
      {
        featureCode: 'limit.max_branches',
        entitlementType: 'LIMIT',
        isEnabled: true,
        limitValue: 25,
      },
      {
        featureCode: 'limit.max_staff',
        entitlementType: 'LIMIT',
        isEnabled: true,
        limitValue: 200,
      },
      {
        featureCode: 'module.clinical',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.pharmacy',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.inventory',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.procurement',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.hospital',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.surgery',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      { featureCode: 'module.pos', entitlementType: 'BOOLEAN', isEnabled: true, limitValue: null },
      {
        featureCode: 'module.grooming',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.boarding',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.webhooks',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.whatsapp',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
      {
        featureCode: 'module.loyalty',
        entitlementType: 'BOOLEAN',
        isEnabled: true,
        limitValue: null,
      },
    ],
  },
];

const TENANT_PERMISSIONS = RAW_PERMISSION_CODES.filter(
  (code) => !code.startsWith('platform.') && code !== 'governance.audit.read',
);

/**
 * 9 Templat Peran Sistem Kanonis (Role.isSystem = true) yang dikloning ke setiap Organization saat onboarding.
 * Selaras dengan docs/api/API-PERMISSION-MATRIX.md §4.
 */
export const SYSTEM_ROLE_TEMPLATES: readonly SystemRoleTemplate[] = [
  {
    code: 'ORG_OWNER',
    name: 'Pemilik Bisnis',
    description:
      'Akses penuh pengaturan bisnis, cabang, staf, peran, penagihan, tata kelola, dan operasional.',
    permissions: TENANT_PERMISSIONS,
  },
  {
    code: 'BRANCH_MANAGER',
    name: 'Manajer Cabang',
    description:
      'Pengelolaan jadwal cabang, staf, persetujuan operasional, keuangan cabang, inventaris, dan insiden.',
    permissions: [
      'org.branch.read',
      'org.branch.manage',
      'org.department.read',
      'org.department.manage',
      'org.membership.read',
      'file.upload',
      'file.delete',
      'customer.read',
      'customer.manage',
      'patient.read',
      'patient.manage',
      'patient.owner.manage',
      'patient.timeline.read',
      'scheduling.catalog.read',
      'scheduling.catalog.manage',
      'scheduling.resource.read',
      'scheduling.resource.manage',
      'scheduling.appointment.read',
      'scheduling.appointment.manage',
      'inventory.catalog.read',
      'inventory.warehouse.manage',
      'inventory.stock.read',
      'inventory.movement.adjust',
      'inventory.count.execute',
      'inventory.count.approve',
      'inventory.transfer.manage',
      'procurement.supplier.manage',
      'procurement.po.manage',
      'procurement.po.approve',
      'procurement.receive',
      'hospital.facility.manage',
      'hospital.admission.read',
      'pos.session.manage',
      'pos.sale.execute',
      'finance.tax.read',
      'finance.invoice.read',
      'finance.invoice.manage',
      'finance.invoice.void',
      'finance.payment.record',
      'finance.credit_note.issue',
      'finance.refund.manage',
      'promo.voucher.manage',
      'loyalty.manage',
      'grooming.manage',
      'boarding.manage',
      'governance.approval.read',
      'governance.approval.act',
      'governance.incident.manage',
      'ecommerce.read',
      'ecommerce.manage',
      'laboratory.read',
      'laboratory.manage',
      'reports.read',
      'reports.export',
      'notifications.read',
      'chat.read',
      'chat.manage',
      'accounting.read',
      'accounting.manage',
      'hospital.advanced.read',
      'hospital.advanced.manage',
      'intelligence.read',
      'intelligence.manage',
    ],
  },
  {
    code: 'VETERINARIAN',
    name: 'Dokter Hewan',
    description:
      'Konsultasi klinis, SOAP draft/finalisasi/amandemen, diagnosis, vaksinasi, resep, rawat inap, dan bedah.',
    permissions: [
      'org.branch.read',
      'file.upload',
      'customer.read',
      'patient.read',
      'patient.manage',
      'patient.timeline.read',
      'scheduling.appointment.read',
      'scheduling.appointment.manage',
      'clinical.catalog.read',
      'clinical.encounter.read',
      'clinical.encounter.draft',
      'clinical.encounter.finalize',
      'clinical.encounter.amend',
      'clinical.vaccination.manage',
      'clinical.consent.manage',
      'clinical.document.manage',
      'clinical.medication.administer',
      'pharmacy.prescription.read',
      'pharmacy.prescription.create',
      'pharmacy.prescription.authorize',
      'hospital.admission.read',
      'hospital.admission.manage',
      'hospital.care.record',
      'surgery.read',
      'surgery.manage',
      'surgery.operate',
      'surgery.anesthesia.record',
      'governance.incident.manage',
      'laboratory.read',
      'laboratory.manage',
      'laboratory.verify',
      'notifications.read',
      'chat.read',
      'chat.manage',
      'hospital.advanced.read',
      'hospital.advanced.manage',
      'intelligence.read',
      'intelligence.manage',
    ],
  },
  {
    code: 'VET_NURSE',
    name: 'Perawat / Paramedis Veteriner',
    description:
      'Tanda vital/observasi, draf klinis, pemantauan rawat inap, handover shift, pemberian obat, dan persiapan bedah.',
    permissions: [
      'org.branch.read',
      'file.upload',
      'customer.read',
      'patient.read',
      'patient.manage',
      'patient.timeline.read',
      'scheduling.appointment.read',
      'clinical.catalog.read',
      'clinical.encounter.read',
      'clinical.encounter.draft',
      'clinical.consent.manage',
      'clinical.medication.administer',
      'pharmacy.prescription.read',
      'hospital.admission.read',
      'hospital.care.record',
      'surgery.read',
      'surgery.anesthesia.record',
      'laboratory.read',
      'laboratory.manage',
      'notifications.read',
      'chat.read',
      'hospital.advanced.read',
      'hospital.advanced.manage',
    ],
  },
  {
    code: 'PHARMACIST',
    name: 'Apoteker / Farmasi',
    description:
      'Katalog obat, tinjauan resep, dispensing FEFO, laporan kedaluwarsa, log obat terkontrol, dan recall.',
    permissions: [
      'org.branch.read',
      'file.upload',
      'customer.read',
      'patient.read',
      'patient.timeline.read',
      'pharmacy.catalog.manage',
      'pharmacy.prescription.read',
      'pharmacy.prescription.authorize',
      'pharmacy.dispensing.create',
      'pharmacy.dispensing.confirm',
      'pharmacy.controlled.read',
      'pharmacy.recall.manage',
      'inventory.catalog.read',
      'inventory.stock.read',
      'notifications.read',
    ],
  },
  {
    code: 'CASHIER',
    name: 'Kasir / POS',
    description:
      'Sesi kas, penjualan POS, pembuatan faktur, pencatatan pembayaran, voucher, dan poin loyalitas.',
    permissions: [
      'org.branch.read',
      'file.upload',
      'customer.read',
      'customer.manage',
      'patient.read',
      'scheduling.catalog.read',
      'inventory.catalog.read',
      'inventory.stock.read',
      'pos.session.manage',
      'pos.sale.execute',
      'finance.tax.read',
      'finance.invoice.read',
      'finance.invoice.manage',
      'finance.payment.record',
      'loyalty.manage',
      'ecommerce.read',
      'ecommerce.manage',
      'notifications.read',
      'chat.read',
      'chat.manage',
    ],
  },
  {
    code: 'RECEPTIONIST',
    name: 'Resepsionis / Front Desk',
    description:
      'Registrasi pelanggan & hewan, penjadwalan, check-in, antrean walk-in, grooming/boarding, dan lihat faktur.',
    permissions: [
      'org.branch.read',
      'file.upload',
      'customer.read',
      'customer.manage',
      'patient.read',
      'patient.manage',
      'patient.owner.manage',
      'scheduling.catalog.read',
      'scheduling.resource.read',
      'scheduling.appointment.read',
      'scheduling.appointment.manage',
      'finance.invoice.read',
      'grooming.manage',
      'boarding.manage',
      'ecommerce.read',
      'ecommerce.manage',
      'notifications.read',
      'chat.read',
      'chat.manage',
    ],
  },
  {
    code: 'INVENTORY_MANAGER',
    name: 'Manajer Inventaris & Pengadaan',
    description:
      'Katalog produk/varian, gudang, penyesuaian & opname stok, transfer antar-gudang, pemasok, PO, dan penerimaan.',
    permissions: [
      'org.branch.read',
      'file.upload',
      'inventory.catalog.read',
      'inventory.catalog.manage',
      'inventory.warehouse.manage',
      'inventory.stock.read',
      'inventory.movement.adjust',
      'inventory.count.execute',
      'inventory.count.approve',
      'inventory.transfer.manage',
      'inventory.central.operate',
      'procurement.supplier.manage',
      'procurement.po.manage',
      'procurement.receive',
      'notifications.read',
      'intelligence.read',
      'intelligence.manage',
    ],
  },
  {
    code: 'GROOMER',
    name: 'Groomer & Pet Care Staff',
    description:
      'Eksekusi jadwal grooming, daftar periksa penerimaan/penyelesaian, foto sebelum/sesudah, dan log harian boarding.',
    permissions: [
      'org.branch.read',
      'file.upload',
      'customer.read',
      'patient.read',
      'scheduling.appointment.read',
      'grooming.manage',
      'boarding.manage',
      'notifications.read',
      'chat.read',
      'chat.manage',
    ],
  },
];
