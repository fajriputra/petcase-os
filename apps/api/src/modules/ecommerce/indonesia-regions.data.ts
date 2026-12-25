/**
 * Katalog referensi wilayah administratif Indonesia (38 provinsi + kota/kabupaten utama + sampel kecamatan/kode pos)
 * yang dipakai sebagai sumber berjenjang standar dan fallback saat Biteship Maps Area API belum terkonfigurasi.
 */
export interface IndonesiaRegionAreaEntry {
  readonly area_id: string | null;
  readonly province: string;
  readonly city: string;
  readonly district: string;
  readonly subdistrict: string | null;
  readonly postal_code: string | null;
  readonly label: string;
  readonly source: 'BITESHIP' | 'MASTER_ID';
}

export const INDONESIA_PROVINCES_AND_CITIES: Readonly<Record<string, readonly string[]>> = {
  'DKI Jakarta': [
    'Jakarta Selatan',
    'Jakarta Pusat',
    'Jakarta Barat',
    'Jakarta Utara',
    'Jakarta Timur',
    'Kepulauan Seribu',
  ],
  'Jawa Barat': [
    'Bandung',
    'Kabupaten Bandung',
    'Bandung Barat',
    'Bekasi',
    'Kabupaten Bekasi',
    'Bogor',
    'Kabupaten Bogor',
    'Depok',
    'Cimahi',
    'Cirebon',
    'Sukabumi',
    'Tasikmalaya',
    'Karawang',
    'Purwakarta',
    'Garut',
  ],
  Banten: [
    'Tangerang Selatan',
    'Tangerang',
    'Kabupaten Tangerang',
    'Serang',
    'Cilegon',
    'Lebak',
    'Pandeglang',
  ],
  'Jawa Tengah': [
    'Semarang',
    'Surakarta',
    'Magelang',
    'Salatiga',
    'Pekalongan',
    'Tegal',
    'Banyumas',
    'Kudus',
    'Klaten',
    'Cilacap',
  ],
  'DI Yogyakarta': ['Yogyakarta', 'Sleman', 'Bantul', 'Kulon Progo', 'Gunungkidul'],
  'Jawa Timur': [
    'Surabaya',
    'Malang',
    'Kabupaten Malang',
    'Sidoarjo',
    'Gresik',
    'Kediri',
    'Jember',
    'Banyuwangi',
    'Madiun',
    'Mojokerto',
    'Pasuruan',
    'Blitar',
    'Batu',
  ],
  Bali: [
    'Denpasar',
    'Badung',
    'Gianyar',
    'Tabanan',
    'Buleleng',
    'Klungkung',
    'Bangli',
    'Karangasem',
  ],
  'Sumatera Utara': ['Medan', 'Binjai', 'Deli Serdang', 'Pematangsiantar', 'Tebing Tinggi'],
  'Sumatera Barat': ['Padang', 'Bukittinggi', 'Payakumbuh', 'Pariaman'],
  'Sumatera Selatan': ['Palembang', 'Lubuklinggau', 'Prabumulih', 'Banyuasin'],
  Riau: ['Pekanbaru', 'Dumai', 'Kampar', 'Siak'],
  'Kepulauan Riau': ['Batam', 'Tanjungpinang', 'Bintan', 'Karimun'],
  Lampung: ['Bandar Lampung', 'Metro', 'Lampung Selatan'],
  Aceh: ['Banda Aceh', 'Lhokseumawe', 'Langsa', 'Sabang'],
  Jambi: ['Jambi', 'Sungai Penuh', 'Muaro Jambi'],
  Bengkulu: ['Bengkulu', 'Rejang Lebong'],
  'Kepulauan Bangka Belitung': ['Pangkalpinang', 'Bangka', 'Belitung'],
  'Kalimantan Barat': ['Pontianak', 'Singkawang', 'Kubu Raya'],
  'Kalimantan Tengah': ['Palangka Raya', 'Kotawaringin Timur'],
  'Kalimantan Selatan': ['Banjarmasin', 'Banjarbaru', 'Banjar'],
  'Kalimantan Timur': ['Balikpapan', 'Samarinda', 'Bontang', 'Kutai Kartanegara'],
  'Kalimantan Utara': ['Tarakan', 'Bulungan'],
  'Sulawesi Selatan': ['Makassar', 'Gowa', 'Maros', 'Parepare', 'Palopo'],
  'Sulawesi Utara': ['Manado', 'Bitung', 'Tomohon', 'Minahasa'],
  'Sulawesi Tengah': ['Palu', 'Donggala', 'Sigi'],
  'Sulawesi Tenggara': ['Kendari', 'Baubau', 'Konawe'],
  'Sulawesi Barat': ['Mamuju', 'Polewali Mandar'],
  Gorontalo: ['Gorontalo', 'Bone Bolango'],
  'Nusa Tenggara Barat': ['Mataram', 'Lombok Barat', 'Lombok Tengah', 'Bima'],
  'Nusa Tenggara Timur': ['Kupang', 'Manggarai Barat', 'Sikka', 'Ende'],
  Maluku: ['Ambon', 'Tual', 'Maluku Tengah'],
  'Maluku Utara': ['Ternate', 'Tidore Kepulauan'],
  Papua: ['Jayapura', 'Biak Numfor'],
  'Papua Barat': ['Manokwari', 'Fakfak'],
  'Papua Barat Daya': ['Sorong', 'Raja Ampat'],
  'Papua Tengah': ['Nabire', 'Mimika'],
  'Papua Pegunungan': ['Jayawijaya'],
  'Papua Selatan': ['Merauke'],
};

export const INDONESIA_SAMPLE_DISTRICTS: readonly {
  province: string;
  city: string;
  district: string;
  subdistricts: readonly { name: string; postal_code: string }[];
}[] = [
  {
    province: 'DKI Jakarta',
    city: 'Jakarta Selatan',
    district: 'Mampang Prapatan',
    subdistricts: [
      { name: 'Bangka', postal_code: '12730' },
      { name: 'Pela Mampang', postal_code: '12720' },
      { name: 'Kuningan Barat', postal_code: '12710' },
    ],
  },
  {
    province: 'DKI Jakarta',
    city: 'Jakarta Selatan',
    district: 'Kebayoran Baru',
    subdistricts: [
      { name: 'Senayan', postal_code: '12190' },
      { name: 'Cipete Utara', postal_code: '12150' },
      { name: 'Gandaria Utara', postal_code: '12140' },
    ],
  },
  {
    province: 'DKI Jakarta',
    city: 'Jakarta Selatan',
    district: 'Cilandak',
    subdistricts: [
      { name: 'Cipete Selatan', postal_code: '12410' },
      { name: 'Cilandak Barat', postal_code: '12430' },
      { name: 'Lebak Bulus', postal_code: '12440' },
    ],
  },
  {
    province: 'DKI Jakarta',
    city: 'Jakarta Pusat',
    district: 'Menteng',
    subdistricts: [
      { name: 'Menteng', postal_code: '10310' },
      { name: 'Gondangdia', postal_code: '10350' },
    ],
  },
  {
    province: 'DKI Jakarta',
    city: 'Jakarta Barat',
    district: 'Kebon Jeruk',
    subdistricts: [
      { name: 'Kebon Jeruk', postal_code: '11530' },
      { name: 'Kedoya Selatan', postal_code: '11520' },
    ],
  },
  {
    province: 'DKI Jakarta',
    city: 'Jakarta Utara',
    district: 'Kelapa Gading',
    subdistricts: [
      { name: 'Kelapa Gading Barat', postal_code: '14240' },
      { name: 'Kelapa Gading Timur', postal_code: '14240' },
    ],
  },
  {
    province: 'Banten',
    city: 'Tangerang Selatan',
    district: 'Pondok Aren',
    subdistricts: [
      { name: 'Pondok Jaya', postal_code: '15224' },
      { name: 'Pondok Karya', postal_code: '15225' },
      { name: 'Jurang Mangu Barat', postal_code: '15223' },
    ],
  },
  {
    province: 'Banten',
    city: 'Tangerang Selatan',
    district: 'Serpong',
    subdistricts: [
      { name: 'Rawa Buntu', postal_code: '15318' },
      { name: 'Lengkong Gudang', postal_code: '15321' },
    ],
  },
  {
    province: 'Jawa Barat',
    city: 'Bandung',
    district: 'Coblong',
    subdistricts: [
      { name: 'Dago', postal_code: '40135' },
      { name: 'Lebakgede', postal_code: '40132' },
    ],
  },
  {
    province: 'Jawa Barat',
    city: 'Depok',
    district: 'Beji',
    subdistricts: [
      { name: 'Beji', postal_code: '16421' },
      { name: 'Pondok Cina', postal_code: '16424' },
    ],
  },
  {
    province: 'Jawa Barat',
    city: 'Bekasi',
    district: 'Bekasi Selatan',
    subdistricts: [
      { name: 'Pekayon Jaya', postal_code: '17148' },
      { name: 'Jakasetia', postal_code: '17147' },
    ],
  },
  {
    province: 'Jawa Barat',
    city: 'Bogor',
    district: 'Bogor Tengah',
    subdistricts: [
      { name: 'Babakan', postal_code: '16128' },
      { name: 'Paledang', postal_code: '16122' },
    ],
  },
  {
    province: 'Jawa Timur',
    city: 'Surabaya',
    district: 'Gubeng',
    subdistricts: [
      { name: 'Gubeng', postal_code: '60281' },
      { name: 'Airlangga', postal_code: '60286' },
    ],
  },
  {
    province: 'DI Yogyakarta',
    city: 'Sleman',
    district: 'Depok',
    subdistricts: [
      { name: 'Caturtunggal', postal_code: '55281' },
      { name: 'Condongcatur', postal_code: '55283' },
    ],
  },
  {
    province: 'Bali',
    city: 'Badung',
    district: 'Kuta Utara',
    subdistricts: [
      { name: 'Canggu', postal_code: '80361' },
      { name: 'Kerobokan Kelod', postal_code: '80361' },
    ],
  },
];
