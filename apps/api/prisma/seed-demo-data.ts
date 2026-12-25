export const DEMO_PASSWORD = 'PetCare#2026';

export interface DemoBranchSeed {
  code: string;
  name: string;
  address: string;
  province: string;
  city: string;
  district: string;
  subdistrict: string;
  postalCode: string;
  latitude: number;
  longitude: number;
  phone: string;
  timezone: string;
  isPrimary: boolean;
  is24Hours: boolean;
  isEmergencyReady: boolean;
  emergencyPhone: string | null;
  headline: string;
  description: string;
  supportedCouriers: string[];
  baseShippingFee: string;
  isFeatured?: boolean;
  featuredTagline?: string;
  departments: Array<{ code: string; name: string }>;
  rooms: Array<{ code: string; name: string; tier: string; dailyRate: string }>;
  resources: Array<{
    code: string;
    name: string;
    type: 'EXAM_ROOM' | 'GROOMING_STATION' | 'OPERATING_ROOM';
  }>;
}

export interface DemoStaffSeed {
  email: string;
  fullName: string;
  phone: string;
  roleCode: string;
  branchScopeMode: 'ALL_BRANCHES' | 'EXPLICIT';
  branchCodes: string[];
}

export interface DemoProductSeed {
  sku: string;
  name: string;
  kind: 'RETAIL' | 'DRUG';
  variantName: string;
  baseUnit: string;
  sellPrice: string;
  initialStock: number;
}

export interface DemoServiceSeed {
  code: string;
  name: string;
  category: 'CONSULTATION' | 'VACCINATION' | 'GROOMING' | 'SURGERY' | 'DIAGNOSTIC';
  durationMinutes: number;
  defaultPrice: string;
}

export interface DemoBusinessSeed {
  slug: string;
  name: string;
  businessType: 'VETERINARY_CLINIC' | 'ANIMAL_HOSPITAL' | 'PETSHOP' | 'MIXED';
  planCode: 'PETSHOP_STARTER' | 'CLINIC_PRO' | 'HOSPITAL_ENTERPRISE';
  subscriptionStatus: 'ACTIVE' | 'TRIALING';
  taxRegNo: string;
  customRoomTiers?: Array<{ code: string; name: string; defaultDailyRate: string }>;
  branches: DemoBranchSeed[];
  staff: DemoStaffSeed[];
  services: DemoServiceSeed[];
  products: DemoProductSeed[];
  reviews: Array<{
    branchCode: string;
    customerName: string;
    rating: number;
    comment: string;
    verifiedSourceType: string;
  }>;
}

export interface DemoPawrentSeed {
  email: string;
  fullName: string;
  phone: string;
  linkedOrgs: Array<{
    orgSlug: string;
    customerCode: string;
    loyaltyPoints: number;
    loyaltyTier: string;
    pets: Array<{
      name: string;
      speciesCode: 'CAT' | 'DOG';
      gender: 'MALE' | 'FEMALE';
      color: string;
    }>;
  }>;
}

export const DEMO_BUSINESSES: readonly DemoBusinessSeed[] = [
  {
    slug: 'klinik-nusantara',
    name: 'Klinik Hewan Nusantara',
    businessType: 'VETERINARY_CLINIC',
    planCode: 'CLINIC_PRO',
    subscriptionStatus: 'ACTIVE',
    taxRegNo: '01.234.567.8-012.000',
    branches: [
      {
        code: 'MAIN',
        name: 'Cabang Kemang Utama',
        address: 'Jl. Kemang Raya No. 88, Mampang Prapatan, Jakarta Selatan',
        province: 'DKI Jakarta',
        city: 'Jakarta Selatan',
        district: 'Mampang Prapatan',
        subdistrict: 'Bangka',
        postalCode: '12730',
        latitude: -6.2607187,
        longitude: 106.8130198,
        phone: '+62217190001',
        timezone: 'Asia/Jakarta',
        isPrimary: true,
        is24Hours: true,
        isEmergencyReady: true,
        emergencyPhone: '+62217190024',
        headline: 'Klinik & IGD Hewan 24 Jam Kemang',
        description:
          'Layanan dokter hewan umum, vaksinasi lengkap, laboratorium darah, bedah minor, grooming, serta toko pakan & obat resmi.',
        supportedCouriers: ['SELF_PICKUP', 'BRANCH_DRIVER', 'GOSEND', 'GRABEXPRESS', 'JNE', 'JNT'],
        baseShippingFee: '15000.0000',
        isFeatured: true,
        featuredTagline: 'IGD 24 Jam & Diskon Vaksinasi 15%',
        departments: [
          { code: 'POLI', name: 'Poliklinik Umum' },
          { code: 'IGD', name: 'Unit Gawat Darurat 24 Jam' },
          { code: 'FARM', name: 'Farmasi Klinik' },
        ],
        rooms: [
          {
            code: 'KMG-CAT-01',
            name: 'Cat Condo Kemang 01',
            tier: 'CAT_CONDO',
            dailyRate: '165000',
          },
          { code: 'KMG-VIP-01', name: 'VIP Suite Kemang 01', tier: 'VIP', dailyRate: '275000' },
        ],
        resources: [
          { code: 'RM-POLI-1', name: 'Ruang Periksa 1 (Kemang)', type: 'EXAM_ROOM' },
          { code: 'GRM-TBL-1', name: 'Meja Grooming 1 (Kemang)', type: 'GROOMING_STATION' },
        ],
      },
      {
        code: 'BNT',
        name: 'Cabang Bintaro',
        address: 'Jl. Bintaro Utama 3A No. 12, Pondok Aren, Tangerang Selatan',
        province: 'Banten',
        city: 'Tangerang Selatan',
        district: 'Pondok Aren',
        subdistrict: 'Pondok Karya',
        postalCode: '15225',
        latitude: -6.274112,
        longitude: 106.74351,
        phone: '+62217450002',
        timezone: 'Asia/Jakarta',
        isPrimary: false,
        is24Hours: false,
        isEmergencyReady: false,
        emergencyPhone: null,
        headline: 'Poliklinik, Grooming & Petshop Bintaro',
        description:
          'Pemeriksaan rutin, grooming higienis, hotel kucing/anjing, serta pengiriman pakan kilat area Bintaro.',
        supportedCouriers: ['SELF_PICKUP', 'BRANCH_DRIVER', 'GOSEND', 'JNT'],
        baseShippingFee: '12000.0000',
        departments: [
          { code: 'POLI', name: 'Poliklinik Umum' },
          { code: 'GRM', name: 'Grooming & Perawatan' },
        ],
        rooms: [
          {
            code: 'BNT-STD-01',
            name: 'Standard Room Bintaro 01',
            tier: 'STANDARD',
            dailyRate: '135000',
          },
        ],
        resources: [
          { code: 'RM-BNT-1', name: 'Ruang Periksa Bintaro 1', type: 'EXAM_ROOM' },
          { code: 'GRM-BNT-1', name: 'Meja Grooming Bintaro 1', type: 'GROOMING_STATION' },
        ],
      },
      {
        code: 'BDG',
        name: 'Cabang Dago Bandung',
        address: 'Jl. Ir. H. Juanda No. 142, Coblong, Kota Bandung',
        province: 'Jawa Barat',
        city: 'Kota Bandung',
        district: 'Coblong',
        subdistrict: 'Dago',
        postalCode: '40135',
        latitude: -6.885124,
        longitude: 107.613412,
        phone: '+62222501103',
        timezone: 'Asia/Jakarta',
        isPrimary: false,
        is24Hours: false,
        isEmergencyReady: true,
        emergencyPhone: '+62222501124',
        headline: 'Klinik Hewan, Grooming & Hotel Dago',
        description:
          'Cabang Bandung dengan dokter hewan berpengalaman, vaksinasi lengkap, salon grooming, dan pengiriman cepat.',
        supportedCouriers: ['SELF_PICKUP', 'BRANCH_DRIVER', 'GOSEND', 'JNE', 'SICEPAT'],
        baseShippingFee: '14000.0000',
        departments: [
          { code: 'POLI', name: 'Poliklinik Bandung' },
          { code: 'FARM', name: 'Farmasi Bandung' },
        ],
        rooms: [
          { code: 'BDG-CAT-01', name: 'Cat Suite Dago 01', tier: 'CAT_CONDO', dailyRate: '150000' },
        ],
        resources: [
          { code: 'RM-BDG-1', name: 'Ruang Periksa Dago 1', type: 'EXAM_ROOM' },
          { code: 'GRM-BDG-1', name: 'Meja Grooming Dago 1', type: 'GROOMING_STATION' },
        ],
      },
    ],
    staff: [
      {
        email: 'pemilik@demo.petcare.test',
        fullName: 'Sari Wulandari',
        phone: '+6281210000001',
        roleCode: 'ORG_OWNER',
        branchScopeMode: 'ALL_BRANCHES',
        branchCodes: [],
      },
      {
        email: 'manajer.kemang@demo.petcare.test',
        fullName: 'Hendra Wijaya',
        phone: '+6281210000011',
        roleCode: 'BRANCH_MANAGER',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['MAIN', 'BNT'],
      },
      {
        email: 'drh.rina@demo.petcare.test',
        fullName: 'drh. Rina Pratama',
        phone: '+6281210000002',
        roleCode: 'VETERINARIAN',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['MAIN'],
      },
      {
        email: 'perawat.kemang@demo.petcare.test',
        fullName: 'Nisa Kartika',
        phone: '+6281210000012',
        roleCode: 'VET_NURSE',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['MAIN'],
      },
      {
        email: 'apoteker.klinik@demo.petcare.test',
        fullName: 'apt. Farhan Hakim',
        phone: '+6281210000013',
        roleCode: 'PHARMACIST',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['MAIN', 'BDG'],
      },
      {
        email: 'resepsionis@demo.petcare.test',
        fullName: 'Budi Santoso',
        phone: '+6281210000003',
        roleCode: 'RECEPTIONIST',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['MAIN', 'BNT'],
      },
      {
        email: 'kasir.bintaro@demo.petcare.test',
        fullName: 'Dewi Lestari',
        phone: '+6281210000014',
        roleCode: 'CASHIER',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['BNT'],
      },
      {
        email: 'groomer.bandung@demo.petcare.test',
        fullName: 'Rizky Ramadhan',
        phone: '+6281210000015',
        roleCode: 'GROOMER',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['BDG'],
      },
    ],
    services: [
      {
        code: 'SVC-KONSUL',
        name: 'Konsultasi Dokter Hewan Umum',
        category: 'CONSULTATION',
        durationMinutes: 30,
        defaultPrice: '150000',
      },
      {
        code: 'SVC-VAKSIN-F3',
        name: 'Vaksinasi Kucing Tricat (F3)',
        category: 'VACCINATION',
        durationMinutes: 30,
        defaultPrice: '235000',
      },
      {
        code: 'SVC-GRM-FULL',
        name: 'Grooming Full Spa Anti-Jamur',
        category: 'GROOMING',
        durationMinutes: 90,
        defaultPrice: '145000',
      },
      {
        code: 'SVC-LAB-CBC',
        name: 'Cek Hematologi Darah Lengkap',
        category: 'DIAGNOSTIC',
        durationMinutes: 45,
        defaultPrice: '275000',
      },
    ],
    products: [
      {
        sku: 'KHN-RC-HS2',
        name: 'Royal Canin Hair & Skin Care',
        kind: 'RETAIL',
        variantName: 'Kemasan 2 kg',
        baseUnit: 'BAG',
        sellPrice: '315000',
        initialStock: 40,
      },
      {
        sku: 'KHN-VIT-OMEGA',
        name: 'Vitamin Bulu Omega-3 Anabul',
        kind: 'RETAIL',
        variantName: 'Botol 60 Softgel',
        baseUnit: 'BTL',
        sellPrice: '145000',
        initialStock: 35,
      },
      {
        sku: 'KHN-MED-AMOX',
        name: 'Amoxicillin Clavulanate Vet',
        kind: 'DRUG',
        variantName: 'Strip 10 Tablet 250mg',
        baseUnit: 'TAB',
        sellPrice: '85000',
        initialStock: 60,
      },
    ],
    reviews: [
      {
        branchCode: 'MAIN',
        customerName: 'Nadia Kusuma',
        rating: 5,
        comment:
          'Penanganan IGD malam hari sangat cepat, dokter ramah menjelaskan kondisi kucing saya.',
        verifiedSourceType: 'CLINIC_VISIT',
      },
      {
        branchCode: 'MAIN',
        customerName: 'Dimas Pratama',
        rating: 5,
        comment: 'Pesan pakan via toko online dikirim kurir cabang dalam 1 jam, segel rapi.',
        verifiedSourceType: 'ONLINE_ORDER',
      },
      {
        branchCode: 'BNT',
        customerName: 'Rara Wijaya',
        rating: 5,
        comment: 'Grooming sangat bersih dan wangi, staf telaten menangani anjing pemalu.',
        verifiedSourceType: 'ONLINE_BOOKING',
      },
      {
        branchCode: 'BDG',
        customerName: 'Yoga Prakoso',
        rating: 5,
        comment: 'Cabang Dago nyaman banget, parkir luas dan jadwal tepat waktu.',
        verifiedSourceType: 'POS_SALE',
      },
    ],
  },
  {
    slug: 'rs-hewan-sentosa',
    name: 'RS Hewan Sentosa Medika',
    businessType: 'ANIMAL_HOSPITAL',
    planCode: 'HOSPITAL_ENTERPRISE',
    subscriptionStatus: 'ACTIVE',
    taxRegNo: '02.889.412.1-051.000',
    branches: [
      {
        code: 'JKT-PST',
        name: 'RS Sentosa Menteng Pusat',
        address: 'Jl. Cikini Raya No. 65, Menteng, Jakarta Pusat',
        province: 'DKI Jakarta',
        city: 'Jakarta Pusat',
        district: 'Menteng',
        subdistrict: 'Cikini',
        postalCode: '10330',
        latitude: -6.19165,
        longitude: 106.83985,
        phone: '+62213908801',
        timezone: 'Asia/Jakarta',
        isPrimary: true,
        is24Hours: true,
        isEmergencyReady: true,
        emergencyPhone: '+62213908899',
        headline: 'Rumah Sakit Hewan 24 Jam · ICU, Bedah & Bank Darah',
        description:
          'Rumah sakit hewan rujukan 24 jam dengan ruang bedah steril, ICU oksigen intensif, bank darah, radiologi X-Ray/USG, serta apotek lengkap.',
        supportedCouriers: [
          'SELF_PICKUP',
          'BRANCH_DRIVER',
          'GOSEND',
          'GRABEXPRESS',
          'JNE',
          'SICEPAT',
        ],
        baseShippingFee: '18000.0000',
        isFeatured: true,
        featuredTagline: 'RS Rujukan 24 Jam · ICU & Bedah Spesialis',
        departments: [
          { code: 'IGD', name: 'Instalasi Gawat Darurat 24 Jam' },
          { code: 'ICU', name: 'Rawat Inap & ICU Intensif' },
          { code: 'OK', name: 'Kamar Operasi Bedah' },
          { code: 'FARM', name: 'Instalasi Farmasi RS' },
        ],
        rooms: [
          { code: 'SNT-VIP-01', name: 'Medical Boarding VIP 01', tier: 'VIP', dailyRate: '320000' },
        ],
        resources: [
          { code: 'OK-SENTOSA-1', name: 'Kamar Operasi 1 (Menteng)', type: 'OPERATING_ROOM' },
          { code: 'RM-IGD-1', name: 'Ruang Triase IGD 1', type: 'EXAM_ROOM' },
        ],
      },
      {
        code: 'SBY-TMR',
        name: 'RS Sentosa Surabaya Timur',
        address: 'Jl. Raya Dharmahusada Indah No. 28, Mulyorejo, Kota Surabaya',
        province: 'Jawa Timur',
        city: 'Kota Surabaya',
        district: 'Mulyorejo',
        subdistrict: 'Mulyorejo',
        postalCode: '60115',
        latitude: -7.26925,
        longitude: 112.7798,
        phone: '+62315912202',
        timezone: 'Asia/Jakarta',
        isPrimary: false,
        is24Hours: true,
        isEmergencyReady: true,
        emergencyPhone: '+62315912299',
        headline: 'RS Hewan & IGD 24 Jam Surabaya Timur',
        description:
          'Layanan gawat darurat 24 jam, rawat inap terpisah anjing/kucing, bedah ortopedi & jaringan lunak, serta laboratorium klinis.',
        supportedCouriers: ['SELF_PICKUP', 'BRANCH_DRIVER', 'GOSEND', 'JNT', 'JNE'],
        baseShippingFee: '15000.0000',
        departments: [
          { code: 'IGD', name: 'IGD Surabaya 24 Jam' },
          { code: 'LAB', name: 'Laboratorium & Radiologi' },
        ],
        rooms: [
          {
            code: 'SBY-STD-01',
            name: 'Pet Hotel Surabaya 01',
            tier: 'STANDARD',
            dailyRate: '140000',
          },
        ],
        resources: [
          { code: 'OK-SBY-1', name: 'Kamar Operasi Surabaya 1', type: 'OPERATING_ROOM' },
          { code: 'RM-SBY-1', name: 'Ruang Periksa Surabaya 1', type: 'EXAM_ROOM' },
        ],
      },
      {
        code: 'DPS-SNR',
        name: 'RS Sentosa Bali Sanur',
        address: 'Jl. Bypass Ngurah Rai No. 110, Denpasar Selatan, Kota Denpasar',
        province: 'Bali',
        city: 'Kota Denpasar',
        district: 'Denpasar Selatan',
        subdistrict: 'Sanur',
        postalCode: '80228',
        latitude: -8.6912,
        longitude: 115.2554,
        phone: '+62361288303',
        timezone: 'Asia/Makassar',
        isPrimary: false,
        is24Hours: false,
        isEmergencyReady: true,
        emergencyPhone: '+62361288399',
        headline: 'Klinik & RS Hewan Sanur Bali (WITA)',
        description:
          'Pelayanan dokter hewan multibahasa, vaksinasi perjalanan, rawat inap nyaman, dan etalase nutrisi khusus area Bali.',
        supportedCouriers: ['SELF_PICKUP', 'BRANCH_DRIVER', 'GOSEND', 'JNE'],
        baseShippingFee: '16000.0000',
        departments: [
          { code: 'POLI', name: 'Poliklinik Sanur' },
          { code: 'ICU', name: 'Rawat Inap Bali' },
        ],
        rooms: [
          {
            code: 'DPS-DOG-01',
            name: 'Large Dog Suite Sanur 01',
            tier: 'LARGE_DOG',
            dailyRate: '240000',
          },
        ],
        resources: [{ code: 'RM-DPS-1', name: 'Ruang Periksa Sanur 1', type: 'EXAM_ROOM' }],
      },
    ],
    staff: [
      {
        email: 'direktur@rs-sentosa.test',
        fullName: 'drh. Agus Suryanto',
        phone: '+6281220000001',
        roleCode: 'ORG_OWNER',
        branchScopeMode: 'ALL_BRANCHES',
        branchCodes: [],
      },
      {
        email: 'manajer.sby@rs-sentosa.test',
        fullName: 'Ratna Puspita',
        phone: '+6281220000002',
        roleCode: 'BRANCH_MANAGER',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['SBY-TMR'],
      },
      {
        email: 'drh.bedah@rs-sentosa.test',
        fullName: 'drh. Kevin Mahendra',
        phone: '+6281220000003',
        roleCode: 'VETERINARIAN',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['JKT-PST', 'SBY-TMR'],
      },
      {
        email: 'perawat.icu@rs-sentosa.test',
        fullName: 'Siti Aisyah',
        phone: '+6281220000004',
        roleCode: 'VET_NURSE',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['JKT-PST'],
      },
      {
        email: 'apoteker.rs@rs-sentosa.test',
        fullName: 'apt. Clara Gunawan',
        phone: '+6281220000005',
        roleCode: 'PHARMACIST',
        branchScopeMode: 'ALL_BRANCHES',
        branchCodes: [],
      },
      {
        email: 'gudang.rs@rs-sentosa.test',
        fullName: 'Taufik Hidayat',
        phone: '+6281220000006',
        roleCode: 'INVENTORY_MANAGER',
        branchScopeMode: 'ALL_BRANCHES',
        branchCodes: [],
      },
      {
        email: 'kasir.rs@rs-sentosa.test',
        fullName: 'Putri Maharani',
        phone: '+6281220000007',
        roleCode: 'CASHIER',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['JKT-PST'],
      },
      {
        email: 'resepsionis.bali@rs-sentosa.test',
        fullName: 'I Made Arya',
        phone: '+6281220000008',
        roleCode: 'RECEPTIONIST',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['DPS-SNR'],
      },
    ],
    services: [
      {
        code: 'RS-IGD-TRIASE',
        name: 'Konsultasi & Triase IGD 24 Jam',
        category: 'CONSULTATION',
        durationMinutes: 30,
        defaultPrice: '250000',
      },
      {
        code: 'RS-BEDAH-STERIL',
        name: 'Bedah Sterilisasi (Ovariohisterektomi)',
        category: 'SURGERY',
        durationMinutes: 120,
        defaultPrice: '1450000',
      },
      {
        code: 'RS-LAB-KIMIA',
        name: 'Panel Kimia Darah Ginjal & Hati',
        category: 'DIAGNOSTIC',
        durationMinutes: 45,
        defaultPrice: '485000',
      },
      {
        code: 'RS-VAKSIN-RABIES',
        name: 'Vaksinasi Rabies + Sertifikat Resmi',
        category: 'VACCINATION',
        durationMinutes: 30,
        defaultPrice: '195000',
      },
    ],
    products: [
      {
        sku: 'SNT-RC-REC',
        name: 'Royal Canin Recovery Wet Food',
        kind: 'RETAIL',
        variantName: 'Kaleng 195 g',
        baseUnit: 'CAN',
        sellPrice: '68000',
        initialStock: 50,
      },
      {
        sku: 'SNT-HILLS-ID',
        name: 'Hill’s Prescription Diet i/d Digestive',
        kind: 'RETAIL',
        variantName: 'Kemasan 1.5 kg',
        baseUnit: 'BAG',
        sellPrice: '420000',
        initialStock: 25,
      },
      {
        sku: 'SNT-MED-MELOX',
        name: 'Meloxicam Oral Suspension Vet',
        kind: 'DRUG',
        variantName: 'Botol 15 ml',
        baseUnit: 'BTL',
        sellPrice: '165000',
        initialStock: 40,
      },
    ],
    reviews: [
      {
        branchCode: 'JKT-PST',
        customerName: 'Dimas Pratama',
        rating: 5,
        comment: 'ICU dan dokter bedahnya luar biasa sigap menyelamatkan Golden Retriever saya.',
        verifiedSourceType: 'CLINIC_VISIT',
      },
      {
        branchCode: 'SBY-TMR',
        customerName: 'Lestari Handayani',
        rating: 5,
        comment: 'Hasil lab cepat keluar dan rekam medis jelas di Portal Anabul.',
        verifiedSourceType: 'CLINIC_VISIT',
      },
      {
        branchCode: 'DPS-SNR',
        customerName: 'Kadek Mahendra',
        rating: 5,
        comment: 'Staf sangat ramah dan fasilitas rawat inap bersih.',
        verifiedSourceType: 'ONLINE_BOOKING',
      },
    ],
  },
  {
    slug: 'meow-woof-petshop',
    name: 'Meow & Woof Petshop',
    businessType: 'PETSHOP',
    planCode: 'PETSHOP_STARTER',
    subscriptionStatus: 'ACTIVE',
    taxRegNo: '03.445.110.2-041.000',
    customRoomTiers: [
      { code: 'KITTEN_NURSERY', name: 'Kitten Nursery', defaultDailyRate: '185000' },
    ],
    branches: [
      {
        code: 'JKT-PIK',
        name: 'Meow & Woof PIK Avenue',
        address: 'Ruko Cordoba Blok C No. 19, Pantai Indah Kapuk, Jakarta Utara',
        province: 'DKI Jakarta',
        city: 'Jakarta Utara',
        district: 'Penjaringan',
        subdistrict: 'Kamal Muara',
        postalCode: '14470',
        latitude: -6.10955,
        longitude: 106.74085,
        phone: '+62215698101',
        timezone: 'Asia/Jakarta',
        isPrimary: true,
        is24Hours: false,
        isEmergencyReady: false,
        emergencyPhone: null,
        headline: 'Petshop Lengkap, Salon Grooming & Cat Hotel PIK',
        description:
          'Pakan premium impor, snack sehat, pasir kucing, salon grooming anti-stres, dan kamar Kitten Nursery ber-AC dengan laporan foto harian.',
        supportedCouriers: ['SELF_PICKUP', 'BRANCH_DRIVER', 'GOSEND', 'GRABEXPRESS', 'JNT'],
        baseShippingFee: '12000.0000',
        departments: [
          { code: 'POS', name: 'Kasir & Ritel Petshop' },
          { code: 'GRM', name: 'Salon Grooming & Hotel' },
        ],
        rooms: [
          {
            code: 'PIK-KIT-01',
            name: 'Kitten Nursery 01',
            tier: 'KITTEN_NURSERY',
            dailyRate: '185000',
          },
          { code: 'PIK-STD-01', name: 'Cozy Cat Cabin 01', tier: 'STANDARD', dailyRate: '125000' },
        ],
        resources: [
          { code: 'GRM-PIK-1', name: 'Meja Grooming PIK 1', type: 'GROOMING_STATION' },
          { code: 'GRM-PIK-2', name: 'Meja Grooming PIK 2', type: 'GROOMING_STATION' },
        ],
      },
    ],
    staff: [
      {
        email: 'owner@meowwoof.test',
        fullName: 'Jessica Tan',
        phone: '+6281230000001',
        roleCode: 'ORG_OWNER',
        branchScopeMode: 'ALL_BRANCHES',
        branchCodes: [],
      },
      {
        email: 'kasir@meowwoof.test',
        fullName: 'Andi Saputra',
        phone: '+6281230000002',
        roleCode: 'CASHIER',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['JKT-PIK'],
      },
      {
        email: 'groomer@meowwoof.test',
        fullName: 'Maya Putri',
        phone: '+6281230000003',
        roleCode: 'GROOMER',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['JKT-PIK'],
      },
      {
        email: 'inventaris@meowwoof.test',
        fullName: 'Deni Kurniawan',
        phone: '+6281230000004',
        roleCode: 'INVENTORY_MANAGER',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['JKT-PIK'],
      },
    ],
    services: [
      {
        code: 'MW-GRM-CAT',
        name: 'Grooming Kucing Spa & Potong Kuku',
        category: 'GROOMING',
        durationMinutes: 75,
        defaultPrice: '130000',
      },
      {
        code: 'MW-GRM-DOG',
        name: 'Grooming Anjing Small/Medium Full Styling',
        category: 'GROOMING',
        durationMinutes: 90,
        defaultPrice: '175000',
      },
    ],
    products: [
      {
        sku: 'MW-PROPLAN-25',
        name: 'Purina Pro Plan Kitten Salmon',
        kind: 'RETAIL',
        variantName: 'Kemasan 2.5 kg',
        baseUnit: 'BAG',
        sellPrice: '345000',
        initialStock: 45,
      },
      {
        sku: 'MW-TOFU-7L',
        name: 'Pasir Kucing Tofu Lavender Flushable',
        kind: 'RETAIL',
        variantName: 'Karung 7 Liter',
        baseUnit: 'BAG',
        sellPrice: '78000',
        initialStock: 60,
      },
      {
        sku: 'MW-CHURU-4P',
        name: 'Snack Cair Inaba Churu Tuna',
        kind: 'RETAIL',
        variantName: 'Isi 4 Sachet',
        baseUnit: 'PACK',
        sellPrice: '36000',
        initialStock: 80,
      },
    ],
    reviews: [
      {
        branchCode: 'JKT-PIK',
        customerName: 'Nadia Kusuma',
        rating: 5,
        comment: 'Kamar Kitten Nursery super bersih dan foto harian anabul rutin dikirim!',
        verifiedSourceType: 'ONLINE_ORDER',
      },
    ],
  },
  {
    slug: 'pawtopia-hotel',
    name: 'Pawtopia Hotel & Spa',
    businessType: 'MIXED',
    planCode: 'CLINIC_PRO',
    subscriptionStatus: 'TRIALING',
    taxRegNo: '04.772.901.5-542.000',
    customRoomTiers: [
      { code: 'PRIVATE_GARDEN', name: 'Private Garden Suite', defaultDailyRate: '310000' },
    ],
    branches: [
      {
        code: 'YGY-SLM',
        name: 'Pawtopia Sleman Utama',
        address: 'Jl. Palagan Tentara Pelajar KM 7, Ngaglik, Kab. Sleman',
        province: 'DI Yogyakarta',
        city: 'Kab. Sleman',
        district: 'Ngaglik',
        subdistrict: 'Sariharjo',
        postalCode: '55581',
        latitude: -7.73215,
        longitude: 110.3764,
        phone: '+62274880101',
        timezone: 'Asia/Jakarta',
        isPrimary: true,
        is24Hours: false,
        isEmergencyReady: false,
        emergencyPhone: null,
        headline: 'Pet Hotel Resort, Grooming & Klinik Sleman',
        description:
          'Resort penitipan anabul dengan taman bermain pribadi, layanan grooming spa, pemeriksaan dokter berkala, dan toko kebutuhan hewan.',
        supportedCouriers: ['SELF_PICKUP', 'BRANCH_DRIVER', 'GOSEND', 'JNT'],
        baseShippingFee: '10000.0000',
        departments: [
          { code: 'HTL', name: 'Pet Hotel & Playground' },
          { code: 'GRM', name: 'Salon Grooming' },
        ],
        rooms: [
          {
            code: 'YGY-GRD-01',
            name: 'Private Garden Suite 01',
            tier: 'PRIVATE_GARDEN',
            dailyRate: '310000',
          },
          {
            code: 'YGY-CAT-01',
            name: 'Cat Villa Sleman 01',
            tier: 'CAT_CONDO',
            dailyRate: '145000',
          },
        ],
        resources: [
          { code: 'GRM-YGY-1', name: 'Meja Spa Jogja 1', type: 'GROOMING_STATION' },
          { code: 'RM-YGY-1', name: 'Ruang Cek Kesehatan Jogja 1', type: 'EXAM_ROOM' },
        ],
      },
      {
        code: 'SMG-TGH',
        name: 'Pawtopia Semarang Tengah',
        address: 'Jl. Pemuda No. 118, Semarang Tengah, Kota Semarang',
        province: 'Jawa Tengah',
        city: 'Kota Semarang',
        district: 'Semarang Tengah',
        subdistrict: 'Sekayu',
        postalCode: '50132',
        latitude: -6.98145,
        longitude: 110.4148,
        phone: '+62243510202',
        timezone: 'Asia/Jakarta',
        isPrimary: false,
        is24Hours: false,
        isEmergencyReady: false,
        emergencyPhone: null,
        headline: 'Pet Hotel, Grooming & Petshop Semarang',
        description:
          'Cabang Semarang untuk grooming cepat, penitipan kucing & anjing ber-AC, serta belanja pakan online.',
        supportedCouriers: ['SELF_PICKUP', 'BRANCH_DRIVER', 'GOSEND', 'JNE'],
        baseShippingFee: '11000.0000',
        departments: [
          { code: 'HTL', name: 'Pet Hotel Semarang' },
          { code: 'POS', name: 'Kasir & Toko' },
        ],
        rooms: [
          { code: 'SMG-VIP-01', name: 'VIP Suite Semarang 01', tier: 'VIP', dailyRate: '240000' },
        ],
        resources: [
          { code: 'GRM-SMG-1', name: 'Meja Grooming Semarang 1', type: 'GROOMING_STATION' },
        ],
      },
    ],
    staff: [
      {
        email: 'owner@pawtopia.test',
        fullName: 'Fajar Nugroho',
        phone: '+6281240000001',
        roleCode: 'ORG_OWNER',
        branchScopeMode: 'ALL_BRANCHES',
        branchCodes: [],
      },
      {
        email: 'manajer@pawtopia.test',
        fullName: 'Lina Marlina',
        phone: '+6281240000002',
        roleCode: 'BRANCH_MANAGER',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['YGY-SLM', 'SMG-TGH'],
      },
      {
        email: 'groomer.jogja@pawtopia.test',
        fullName: 'Dina Oktavia',
        phone: '+6281240000003',
        roleCode: 'GROOMER',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['YGY-SLM'],
      },
      {
        email: 'kasir.semarang@pawtopia.test',
        fullName: 'Bagas Pratama',
        phone: '+6281240000004',
        roleCode: 'CASHIER',
        branchScopeMode: 'EXPLICIT',
        branchCodes: ['SMG-TGH'],
      },
    ],
    services: [
      {
        code: 'PWT-SPA-LUX',
        name: 'Luxury Pet Spa & Aromaterapi',
        category: 'GROOMING',
        durationMinutes: 90,
        defaultPrice: '195000',
      },
      {
        code: 'PWT-HEALTH-CHK',
        name: 'Cek Kesehatan Pra-Check-In Hotel',
        category: 'CONSULTATION',
        durationMinutes: 20,
        defaultPrice: '75000',
      },
    ],
    products: [
      {
        sku: 'PWT-BOLT-800',
        name: 'Bolt Cat Food Salmon',
        kind: 'RETAIL',
        variantName: 'Kemasan 800 g',
        baseUnit: 'BAG',
        sellPrice: '28000',
        initialStock: 75,
      },
      {
        sku: 'PWT-SHAMP-OAT',
        name: 'Sampo Oatmeal Hypoallergenic',
        kind: 'RETAIL',
        variantName: 'Botol 250 ml',
        baseUnit: 'BTL',
        sellPrice: '115000',
        initialStock: 30,
      },
    ],
    reviews: [
      {
        branchCode: 'YGY-SLM',
        customerName: 'Anisa Rahma',
        rating: 5,
        comment: 'Taman bermain Private Garden bikin anjing saya betah saat ditinggal mudik!',
        verifiedSourceType: 'ONLINE_BOOKING',
      },
      {
        branchCode: 'SMG-TGH',
        customerName: 'Haryo Wibowo',
        rating: 5,
        comment: 'Pelayanan cabang Semarang cepat dan transparan.',
        verifiedSourceType: 'POS_SALE',
      },
    ],
  },
];

export const DEMO_PAWRENTS: readonly DemoPawrentSeed[] = [
  {
    email: 'nadia.pawrent@demo.petcare.test',
    fullName: 'Nadia Kusuma',
    phone: '+6281390000001',
    linkedOrgs: [
      {
        orgSlug: 'klinik-nusantara',
        customerCode: 'CUST-DEMO-001',
        loyaltyPoints: 350,
        loyaltyTier: 'Gold',
        pets: [
          { name: 'Mochi', speciesCode: 'CAT', gender: 'FEMALE', color: 'Putih Krim' },
          { name: 'Ciko', speciesCode: 'DOG', gender: 'MALE', color: 'Cokelat Muda' },
        ],
      },
      {
        orgSlug: 'meow-woof-petshop',
        customerCode: 'CUST-MW-001',
        loyaltyPoints: 180,
        loyaltyTier: 'Silver',
        pets: [{ name: 'Mochi', speciesCode: 'CAT', gender: 'FEMALE', color: 'Putih Krim' }],
      },
    ],
  },
  {
    email: 'dimas.pawrent@demo.petcare.test',
    fullName: 'Dimas Pratama',
    phone: '+6281390000002',
    linkedOrgs: [
      {
        orgSlug: 'rs-hewan-sentosa',
        customerCode: 'CUST-RS-001',
        loyaltyPoints: 520,
        loyaltyTier: 'Platinum',
        pets: [{ name: 'Bruno', speciesCode: 'DOG', gender: 'MALE', color: 'Keemasan' }],
      },
      {
        orgSlug: 'pawtopia-hotel',
        customerCode: 'CUST-PWT-001',
        loyaltyPoints: 120,
        loyaltyTier: 'Bronze',
        pets: [{ name: 'Luna', speciesCode: 'CAT', gender: 'FEMALE', color: 'Abu-Abu' }],
      },
    ],
  },
];

export interface DemoBranchGalleryPhoto {
  id: string;
  url: string;
  caption: string;
  category: 'EXTERIOR' | 'INTERIOR' | 'GROOMING' | 'CLINIC' | 'HOTEL' | 'PRODUCTS' | 'TEAM';
  is_cover: boolean;
  created_at: string;
}

export interface DemoBranchShowcaseSeed {
  photos: DemoBranchGalleryPhoto[];
  video_url: string;
  instagram_handle: string;
  tiktok_handle: string;
  is_featured: boolean;
  featured_tagline: string | null;
  featured_until: string | null;
}

const DEMO_GALLERY_MEDIA = {
  clinicPrimary:
    'https://images.unsplash.com/photo-1628009368231-7bb7cfcb0def?auto=format&fit=crop&w=1200&q=80',
  dogCare:
    'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=1200&q=80',
  groomingSpa:
    'https://images.unsplash.com/photo-1516734212186-a967f81ad0d7?auto=format&fit=crop&w=1200&q=80',
  dogPortrait:
    'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&w=1200&q=80',
  catSuite:
    'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=1200&q=80',
  petLobby:
    'https://images.unsplash.com/photo-1601758228041-f3b2795255f1?auto=format&fit=crop&w=1200&q=80',
  vetCheck:
    'https://images.unsplash.com/photo-1576201836106-db1758fd1c97?auto=format&fit=crop&w=1200&q=80',
  happyPet:
    'https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&w=1200&q=80',
} as const;

const DEMO_TOUR_VIDEO_URL = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';

export function resolveDemoProductImageUrl(prod: {
  sku: string;
  name: string;
  kind: 'RETAIL' | 'DRUG' | 'CONSUMABLE';
}): string {
  const lower = `${prod.sku} ${prod.name}`.toLowerCase();
  if (prod.kind === 'DRUG' || lower.includes('vaksin') || lower.includes('antibiotik')) {
    return DEMO_GALLERY_MEDIA.vetCheck;
  }
  if (lower.includes('shampoo') || lower.includes('groom') || lower.includes('sabun')) {
    return DEMO_GALLERY_MEDIA.groomingSpa;
  }
  if (lower.includes('kucing') || lower.includes('cat') || lower.includes('pasir')) {
    return DEMO_GALLERY_MEDIA.catSuite;
  }
  if (lower.includes('anjing') || lower.includes('dog')) {
    return DEMO_GALLERY_MEDIA.dogPortrait;
  }
  return DEMO_GALLERY_MEDIA.petLobby;
}

export function buildDemoBranchShowcase(
  orgSlug: string,
  businessType: DemoBusinessSeed['businessType'],
  branch: DemoBranchSeed,
): DemoBranchShowcaseSeed {
  const slugKey = `${orgSlug}-${branch.code}`.toLowerCase();
  const handleBase = orgSlug.replace(/-/g, '');
  const ts = '2026-12-01T08:00:00.000Z';

  if (businessType === 'PETSHOP') {
    return {
      photos: [
        {
          id: `${slugKey}-1`,
          url: DEMO_GALLERY_MEDIA.petLobby,
          caption: `Area lobi & rak pakan premium ${branch.name}`,
          category: 'PRODUCTS',
          is_cover: true,
          created_at: ts,
        },
        {
          id: `${slugKey}-2`,
          url: DEMO_GALLERY_MEDIA.groomingSpa,
          caption: `Ruang salon grooming & spa higienis ${branch.name}`,
          category: 'GROOMING',
          is_cover: false,
          created_at: ts,
        },
        {
          id: `${slugKey}-3`,
          url: DEMO_GALLERY_MEDIA.catSuite,
          caption: `Kitten Nursery & kamar hotel kucing ber-AC`,
          category: 'HOTEL',
          is_cover: false,
          created_at: ts,
        },
        {
          id: `${slugKey}-4`,
          url: DEMO_GALLERY_MEDIA.happyPet,
          caption: `Area bermain & sambutan anabul di ${branch.name}`,
          category: 'EXTERIOR',
          is_cover: false,
          created_at: ts,
        },
      ],
      video_url: DEMO_TOUR_VIDEO_URL,
      instagram_handle: `${handleBase}.official`,
      tiktok_handle: `${handleBase}.id`,
      is_featured: Boolean(branch.isFeatured),
      featured_tagline: branch.isFeatured
        ? (branch.featuredTagline ?? 'Mitra Unggulan Pawsnora')
        : null,
      featured_until: null,
    };
  }

  if (businessType === 'MIXED') {
    return {
      photos: [
        {
          id: `${slugKey}-1`,
          url: DEMO_GALLERY_MEDIA.catSuite,
          caption: `Cat Villa & suite penitipan eksklusif ${branch.name}`,
          category: 'HOTEL',
          is_cover: true,
          created_at: ts,
        },
        {
          id: `${slugKey}-2`,
          url: DEMO_GALLERY_MEDIA.groomingSpa,
          caption: `Stasiun grooming anti-stres & aromaterapi`,
          category: 'GROOMING',
          is_cover: false,
          created_at: ts,
        },
        {
          id: `${slugKey}-3`,
          url: DEMO_GALLERY_MEDIA.dogCare,
          caption: `Taman bermain outdoor & area interaksi harian`,
          category: 'EXTERIOR',
          is_cover: false,
          created_at: ts,
        },
        {
          id: `${slugKey}-4`,
          url: DEMO_GALLERY_MEDIA.dogPortrait,
          caption: `Ruang tunggu pemilik anabul & etalase camilan sehat`,
          category: 'INTERIOR',
          is_cover: false,
          created_at: ts,
        },
      ],
      video_url: DEMO_TOUR_VIDEO_URL,
      instagram_handle: `${handleBase}.official`,
      tiktok_handle: `${handleBase}.id`,
      is_featured: Boolean(branch.isFeatured),
      featured_tagline: branch.isFeatured
        ? (branch.featuredTagline ?? 'Mitra Unggulan Pawsnora')
        : null,
      featured_until: null,
    };
  }

  return {
    photos: [
      {
        id: `${slugKey}-1`,
        url: DEMO_GALLERY_MEDIA.clinicPrimary,
        caption: `Ruang pemeriksaan dokter hewan & diagnosa ${branch.name}`,
        category: 'CLINIC',
        is_cover: true,
        created_at: ts,
      },
      {
        id: `${slugKey}-2`,
        url: DEMO_GALLERY_MEDIA.vetCheck,
        caption: `Tim medis & penanganan vaksinasi ramah anabul`,
        category: 'TEAM',
        is_cover: false,
        created_at: ts,
      },
      {
        id: `${slugKey}-3`,
        url: DEMO_GALLERY_MEDIA.petLobby,
        caption: `Area resepsionis, ruang tunggu nyaman & apotek hewan`,
        category: 'INTERIOR',
        is_cover: false,
        created_at: ts,
      },
      {
        id: `${slugKey}-4`,
        url: DEMO_GALLERY_MEDIA.groomingSpa,
        caption: `Fasilitas perawatan grooming medis & pemulihan`,
        category: 'GROOMING',
        is_cover: false,
        created_at: ts,
      },
    ],
    video_url: DEMO_TOUR_VIDEO_URL,
    instagram_handle: `${handleBase}.official`,
    tiktok_handle: `${handleBase}.id`,
    is_featured: Boolean(branch.isFeatured),
    featured_tagline: branch.isFeatured
      ? (branch.featuredTagline ?? 'Mitra Unggulan Pawsnora')
      : null,
    featured_until: null,
  };
}
