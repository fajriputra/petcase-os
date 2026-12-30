import type {
  CommunityCaseStatus,
  CommunityCategory,
  CommunityFeedMode,
  CommunityReactionType,
  CommunityReportReason,
  CommunityStickerDef,
  CommunityStickerPack,
} from './community.types';

export interface CommunityCategoryMeta {
  readonly code: CommunityCategory;
  readonly label: string;
  readonly shortLabel: string;
  readonly emoji: string;
  readonly description: string;
  readonly pillClass: string;
  readonly activeClass: string;
}

export const COMMUNITY_CATEGORY_LIST: readonly CommunityCategoryMeta[] = [
  {
    code: 'MOMEN_LUCU',
    label: 'Momen Lucu',
    shortLabel: 'Momen Lucu',
    emoji: '🐾',
    description: 'Foto gemas, tingkah anabul, atau cerita keseharian.',
    pillClass: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
    activeClass: 'bg-amber-600 text-white ring-amber-600',
  },
  {
    code: 'TANYA_DOKTER',
    label: 'Tanya Dokter',
    shortLabel: 'Tanya Dokter',
    emoji: '🩺',
    description: 'Diskusi gejala ringan & saran perawatan bersama dokter hewan.',
    pillClass: 'bg-forest-50 text-forest-800 ring-1 ring-inset ring-forest-200',
    activeClass: 'bg-forest-700 text-white ring-forest-700',
  },
  {
    code: 'TIPS_REVIEW',
    label: 'Tips & Review',
    shortLabel: 'Tips & Review',
    emoji: '✨',
    description: 'Ulasan pakan, klinik, grooming, dan tips merawat anabul.',
    pillClass: 'bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200',
    activeClass: 'bg-teal-700 text-white ring-teal-700',
  },
  {
    code: 'HEWAN_HILANG',
    label: 'Hewan Hilang',
    shortLabel: 'Hewan Hilang',
    emoji: '🚨',
    description: 'Bantu sebarkan info anabul hilang atau ditemukan di sekitar Anda.',
    pillClass: 'bg-danger-50 text-danger-600 ring-1 ring-inset ring-danger-100',
    activeClass: 'bg-danger-600 text-white ring-danger-600',
  },
  {
    code: 'ADOPSI',
    label: 'Adopsi',
    shortLabel: 'Adopsi',
    emoji: '🏡',
    description: 'Carikan rumah baru penuh kasih untuk anabul yang siap diadopsi.',
    pillClass: 'bg-clay-50 text-clay-600 ring-1 ring-inset ring-orange-200',
    activeClass: 'bg-clay-600 text-white ring-clay-600',
  },
  {
    code: 'INFO_MITRA',
    label: 'Info Mitra',
    shortLabel: 'Info Mitra',
    emoji: '🏥',
    description: 'Pengumuman vaksinasi, jadwal dokter, atau acara dari mitra resmi.',
    pillClass: 'bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-200',
    activeClass: 'bg-sky-700 text-white ring-sky-700',
  },
];

export const COMMUNITY_CATEGORY_MAP: Record<CommunityCategory, CommunityCategoryMeta> =
  Object.fromEntries(COMMUNITY_CATEGORY_LIST.map((c) => [c.code, c])) as Record<
    CommunityCategory,
    CommunityCategoryMeta
  >;

export interface CommunityReactionMeta {
  readonly type: CommunityReactionType;
  readonly emoji: string;
  readonly label: string;
  readonly activeClass: string;
}

export const COMMUNITY_REACTION_LIST: readonly CommunityReactionMeta[] = [
  {
    type: 'PAW',
    emoji: '🐾',
    label: 'Paw',
    activeClass: 'bg-forest-50 text-forest-800 border-forest-300',
  },
  {
    type: 'LOVE',
    emoji: '❤️',
    label: 'Gemas',
    activeClass: 'bg-rose-50 text-rose-700 border-rose-300',
  },
  {
    type: 'LAUGH',
    emoji: '😂',
    label: 'Lucu',
    activeClass: 'bg-amber-50 text-amber-800 border-amber-300',
  },
  {
    type: 'HELPFUL',
    emoji: '🩺',
    label: 'Bermanfaat',
    activeClass: 'bg-teal-50 text-teal-800 border-teal-300',
  },
  {
    type: 'PRAY',
    emoji: '🙏',
    label: 'Lekas Sembuh',
    activeClass: 'bg-violet-50 text-violet-800 border-violet-300',
  },
];

export const COMMUNITY_REACTION_MAP: Record<CommunityReactionType, CommunityReactionMeta> =
  Object.fromEntries(COMMUNITY_REACTION_LIST.map((r) => [r.type, r])) as Record<
    CommunityReactionType,
    CommunityReactionMeta
  >;

export interface CommunityFeedTabItem {
  readonly mode: CommunityFeedMode;
  readonly label: string;
  readonly description: string;
  readonly requiresAuth?: boolean;
}

export const COMMUNITY_FEED_TABS: readonly CommunityFeedTabItem[] = [
  {
    mode: 'for_you',
    label: 'Untuk Anda',
    description: 'Linimasa terbaru dari seluruh pecinta anabul & dokter hewan.',
  },
  {
    mode: 'following',
    label: 'Mengikuti',
    description: 'Kabar terbaru dari pemilik anabul dan mitra yang Anda ikuti.',
    requiresAuth: true,
  },
  {
    mode: 'vet_qa',
    label: 'Tanya Dokter',
    description: 'Pertanyaan kesehatan anabul dan jawaban dokter terverifikasi.',
  },
  {
    mode: 'lost_found',
    label: 'Hewan Hilang',
    description: 'Info darurat hewan hilang & ditemukan di berbagai kota.',
  },
  {
    mode: 'adoption',
    label: 'Adopsi',
    description: 'Anabul manis yang sedang mencari keluarga baru.',
  },
  {
    mode: 'bookmarks',
    label: 'Tersimpan',
    description: 'Daftar postingan bermanfaat yang telah Anda simpan.',
    requiresAuth: true,
  },
];

export interface CommunityCaseStatusMeta {
  readonly status: CommunityCaseStatus;
  readonly label: string;
  readonly badgeClass: string;
  readonly panelClass: string;
  readonly nextStatus: CommunityCaseStatus;
  readonly toggleLabel: string;
}

export const COMMUNITY_CASE_STATUS_MAP: Record<CommunityCaseStatus, CommunityCaseStatusMeta> = {
  MASIH_HILANG: {
    status: 'MASIH_HILANG',
    label: 'Masih Hilang',
    badgeClass: 'bg-danger-600 text-white',
    panelClass: 'border-danger-200 bg-danger-50/75',
    nextStatus: 'SUDAH_KETEMU',
    toggleLabel: 'Tandai Sudah Ketemu ✓',
  },
  SUDAH_KETEMU: {
    status: 'SUDAH_KETEMU',
    label: 'Sudah Ketemu ✓',
    badgeClass: 'bg-ok-600 text-white',
    panelClass: 'border-emerald-200 bg-ok-50/80',
    nextStatus: 'MASIH_HILANG',
    toggleLabel: 'Kembalikan ke Masih Hilang',
  },
  TERSEDIA: {
    status: 'TERSEDIA',
    label: 'Tersedia untuk Adopsi',
    badgeClass: 'bg-clay-600 text-white',
    panelClass: 'border-orange-200 bg-clay-50/75',
    nextStatus: 'SUDAH_DIADOPSI',
    toggleLabel: 'Tandai Sudah Diadopsi ✓',
  },
  SUDAH_DIADOPSI: {
    status: 'SUDAH_DIADOPSI',
    label: 'Sudah Diadopsi ✓',
    badgeClass: 'bg-ok-600 text-white',
    panelClass: 'border-emerald-200 bg-ok-50/80',
    nextStatus: 'TERSEDIA',
    toggleLabel: 'Buka Kembali untuk Adopsi',
  },
};

export interface CommunityReportReasonMeta {
  readonly code: CommunityReportReason;
  readonly label: string;
  readonly description: string;
}

export const COMMUNITY_REPORT_REASONS: readonly CommunityReportReasonMeta[] = [
  {
    code: 'SPAM_JUDI_PENIPUAN',
    label: 'Spam, Judi Online, atau Penipuan',
    description: 'Promosi ilegal, penipuan adopsi/donasi, atau spam berulang.',
  },
  {
    code: 'KEKERASAN_HEWAN',
    label: 'Kekerasan atau Penelantaran Hewan',
    description: 'Konten yang membahayakan atau menyiksa hewan.',
  },
  {
    code: 'MISINFORMASI_MEDIS',
    label: 'Misinformasi Medis Berbahaya',
    description: 'Anjuran obat/tindakan medis berbahaya yang tidak aman bagi hewan.',
  },
  {
    code: 'KONTEN_TIDAK_PANTAS',
    label: 'Konten Tidak Pantas / Mengganggu',
    description: 'Gambar vulgar, ekstrem tanpa sensor medis, atau kata kasar.',
  },
  {
    code: 'PELECEHAN',
    label: 'Pelecehan atau Ujaran Kebencian',
    description: 'Menyerang, mempermalukan, atau mengintimidasi pengguna lain.',
  },
  {
    code: 'LAINNYA',
    label: 'Pelanggaran Lainnya',
    description: 'Alasan lain yang melanggar kenyamanan Komunitas Pawsnora.',
  },
];

export const COMMUNITY_NOTIFICATION_LABELS: Record<string, string> = {
  MENTION: 'menyebut Anda',
  REPLY: 'membalas komentar Anda',
  COMMENT: 'mengomentari postingan Anda',
  REACTION: 'memberikan reaksi pada postingan Anda',
  FOLLOW: 'mulai mengikuti Anda',
  REPOST: 'membagikan ulang postingan Anda',
  VET_ANSWER: 'memberikan jawaban dokter pada postingan Anda',
};

export interface CommunityStickerPackMeta {
  readonly id: CommunityStickerPack;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: string;
  readonly bgFrom: string;
  readonly bgTo: string;
  readonly border: string;
  readonly accent: string;
  readonly badgeBg: string;
  readonly textColor: string;
}

export const COMMUNITY_STICKER_PACKS: readonly CommunityStickerPackMeta[] = [
  {
    id: 'cat_cute',
    label: 'Kucing Gemas',
    shortLabel: 'Kucing',
    icon: '🐱',
    bgFrom: '#FFF5EB',
    bgTo: '#FFE4CC',
    border: '#F7C699',
    accent: '#D96B27',
    badgeBg: '#FDE7D4',
    textColor: '#8C3B0B',
  },
  {
    id: 'dog_happy',
    label: 'Anjing Ceria',
    shortLabel: 'Anjing',
    icon: '🐶',
    bgFrom: '#FFFBEA',
    bgTo: '#FDEEB8',
    border: '#F2D06B',
    accent: '#B57407',
    badgeBg: '#FEF3C7',
    textColor: '#7A4B04',
  },
  {
    id: 'clinic_care',
    label: 'Klinik & Semangat',
    shortLabel: 'Klinik',
    icon: '🩺',
    bgFrom: '#ECF8F2',
    bgTo: '#D1EFE2',
    border: '#93D3B8',
    accent: '#0F5C4B',
    badgeBg: '#D0E5DC',
    textColor: '#0A3D31',
  },
  {
    id: 'rabbit_exotic',
    label: 'Kelinci & Eksotis',
    shortLabel: 'Eksotis',
    icon: '🐰',
    bgFrom: '#FAF0FA',
    bgTo: '#F2D9F5',
    border: '#DFB1E6',
    accent: '#8E3A9C',
    badgeBg: '#F5E1F8',
    textColor: '#5B1E66',
  },
];

export const COMMUNITY_STICKER_PACK_MAP: Record<CommunityStickerPack, CommunityStickerPackMeta> =
  Object.fromEntries(COMMUNITY_STICKER_PACKS.map((p) => [p.id, p])) as Record<
    CommunityStickerPack,
    CommunityStickerPackMeta
  >;

export const COMMUNITY_STICKERS_FALLBACK: readonly CommunityStickerDef[] = [
  // Pack 1: Kucing Gemas
  { id: 'cat_meow_hi', pack: 'cat_cute', packLabel: 'Kucing Gemas', label: 'Halo Meong!', emoji: '😺' },
  { id: 'cat_purr_love', pack: 'cat_cute', packLabel: 'Kucing Gemas', label: 'Gemas Banget', emoji: '😻' },
  { id: 'cat_sleepy', pack: 'cat_cute', packLabel: 'Kucing Gemas', label: 'Mager Bobo', emoji: '😴' },
  { id: 'cat_hungry', pack: 'cat_cute', packLabel: 'Kucing Gemas', label: 'Minta Whiskas', emoji: '🐟' },
  { id: 'cat_shocked', pack: 'cat_cute', packLabel: 'Kucing Gemas', label: 'Kaget Kucing', emoji: '🙀' },
  { id: 'cat_paw_five', pack: 'cat_cute', packLabel: 'Kucing Gemas', label: 'Tos Paw!', emoji: '🐾' },
  // Pack 2: Anjing Ceria
  { id: 'dog_good_boy', pack: 'dog_happy', packLabel: 'Anjing Ceria', label: 'Good Boy!', emoji: '🐶' },
  { id: 'dog_zoomies', pack: 'dog_happy', packLabel: 'Anjing Ceria', label: 'Lari Zoomies', emoji: '🐕' },
  { id: 'dog_treat', pack: 'dog_happy', packLabel: 'Anjing Ceria', label: 'Minta Snack', emoji: '🦴' },
  { id: 'dog_walkies', pack: 'dog_happy', packLabel: 'Anjing Ceria', label: 'Ayo Jalan!', emoji: '🦮' },
  { id: 'dog_cool', pack: 'dog_happy', packLabel: 'Anjing Ceria', label: 'Keren Parah', emoji: '😎' },
  { id: 'dog_hug', pack: 'dog_happy', packLabel: 'Anjing Ceria', label: 'Peluk Erat', emoji: '🤗' },
  // Pack 3: Klinik & Semangat
  { id: 'vet_get_well', pack: 'clinic_care', packLabel: 'Klinik & Semangat', label: 'Lekas Sembuh', emoji: '🩺' },
  { id: 'vet_vaccine_ok', pack: 'clinic_care', packLabel: 'Klinik & Semangat', label: 'Sudah Vaksin!', emoji: '💉' },
  { id: 'vet_brave', pack: 'clinic_care', packLabel: 'Klinik & Semangat', label: 'Anabul Pemberani', emoji: '🏅' },
  { id: 'vet_pray', pack: 'clinic_care', packLabel: 'Klinik & Semangat', label: 'Doa Terbaik', emoji: '🙏' },
  { id: 'vet_groomed', pack: 'clinic_care', packLabel: 'Klinik & Semangat', label: 'Wangi & Rapi', emoji: '✨' },
  { id: 'vet_thanks', pack: 'clinic_care', packLabel: 'Klinik & Semangat', label: 'Makasih Dok!', emoji: '💚' },
  // Pack 4: Kelinci & Eksotis
  { id: 'exo_bunny_hop', pack: 'rabbit_exotic', packLabel: 'Kelinci & Eksotis', label: 'Lompat Riang', emoji: '🐰' },
  { id: 'exo_hamster', pack: 'rabbit_exotic', packLabel: 'Kelinci & Eksotis', label: 'Pipi Gembul', emoji: '🐹' },
  { id: 'exo_parrot', pack: 'rabbit_exotic', packLabel: 'Kelinci & Eksotis', label: 'Kicau Ceria', emoji: '🦜' },
  { id: 'exo_turtle', pack: 'rabbit_exotic', packLabel: 'Kelinci & Eksotis', label: 'Santai Dulu', emoji: '🐢' },
  { id: 'exo_carrot', pack: 'rabbit_exotic', packLabel: 'Kelinci & Eksotis', label: 'Wortel Enak', emoji: '🥕' },
  { id: 'exo_sparkle', pack: 'rabbit_exotic', packLabel: 'Kelinci & Eksotis', label: 'Lucu Maksimal', emoji: '🌟' },
];

export const COMMUNITY_STICKER_MAP: Record<string, CommunityStickerDef> = Object.fromEntries(
  COMMUNITY_STICKERS_FALLBACK.map((s) => [s.id, s]),
);

export const COMMUNITY_QUICK_EMOJI_GROUPS: ReadonlyArray<{
  readonly id: string;
  readonly label: string;
  readonly emojis: readonly string[];
}> = [
  {
    id: 'pets',
    label: 'Anabul & Hewan',
    emojis: ['🐾', '🐱', '😺', '😻', '🐈', '🐶', '🐕', '🦮', '🐰', '🐹', '🦜', '🐢', '🐠', '🦴', '🐟', '🥕'],
  },
  {
    id: 'feelings',
    label: 'Ekspresi Hangat',
    emojis: ['❤️', '🧡', '💚', '🥰', '😍', '😂', '🤣', '🥹', '🤗', '👏', '🙏', '✨', '🌟', '🎉', '😢', '💪'],
  },
  {
    id: 'care',
    label: 'Perawatan & Klinik',
    emojis: ['🩺', '💉', '💊', '🏥', '🏡', '🛁', '✂️', '📍', '🚨', '📣', '✅', '💬', '📸', '🎥', '☀️', '🌙'],
  },
];

export const COMMUNITY_SPECIES_OPTIONS: readonly string[] = [
  'Kucing',
  'Anjing',
  'Kelinci',
  'Hamster',
  'Burung',
  'Kura-kura',
  'Sugar Glider',
  'Lainnya',
];

export const COMMUNITY_ADOPTION_GENDER_OPTIONS: readonly string[] = [
  'Jantan',
  'Betina',
  'Belum diketahui',
];

export const COMMUNITY_ETHICS_GUIDELINES: readonly {
  readonly title: string;
  readonly detail: string;
}[] = [
  {
    title: 'Hangat & Saling Menjaga',
    detail: 'Gunakan bahasa sopan dan suportif untuk sesama pemilik anabul.',
  },
  {
    title: 'Aktifkan Blur Medis',
    detail: 'Nyalakan sensor medis bila mengunggah foto luka atau kondisi klinis sensitif.',
  },
  {
    title: 'Jaga Privasi & Darurat',
    detail: 'Hindari membagikan alamat rumah lengkap. Untuk kondisi gawat, segera ke IGD 24 jam.',
  },
  {
    title: 'Bebas Spam & Penipuan',
    detail: 'Promosi ilegal, judi online, atau adopsi fiktif akan langsung ditindak moderator.',
  },
];
