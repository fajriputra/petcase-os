import type { NotificationChannelType } from './notifications.types';

export const NOTIFICATION_PREFERENCE_MATRIX: readonly {
  readonly channel: NotificationChannelType;
  readonly category: string;
  readonly label: string;
}[] = [
  {
    channel: 'IN_APP',
    category: 'APPOINTMENT',
    label: 'In-App · Janji Temu & Booking Online Baru',
  },
  { channel: 'IN_APP', category: 'ECOMMERCE', label: 'In-App · Pesanan Toko Online & Kurir' },
  { channel: 'IN_APP', category: 'CHAT', label: 'In-App · Pesan Chat & Tele-Triage Pelanggan' },
  { channel: 'IN_APP', category: 'INVENTORY', label: 'In-App · Stok Kritis & Kedaluwarsa FEFO' },
  { channel: 'IN_APP', category: 'CLINICAL', label: 'In-App · Hasil Lab, Resep & Rawat Inap' },
  { channel: 'IN_APP', category: 'BOARDING', label: 'In-App · Check-In/Out Grooming & Pet Hotel' },
  {
    channel: 'IN_APP',
    category: 'SUBSCRIPTION_REMINDER',
    label: 'In-App · Pengingat Masa Aktif & Uji Coba Langganan',
  },
  {
    channel: 'EMAIL',
    category: 'BILLING',
    label: 'Email · Faktur, Pelunasan & Kuitansi Langganan',
  },
  {
    channel: 'EMAIL',
    category: 'SUBSCRIPTION_REMINDER',
    label: 'Email · Pengingat H-3 & H-1 Masa Aktif Berakhir',
  },
  {
    channel: 'WHATSAPP',
    category: 'REMINDER',
    label: 'WhatsApp · Pengingat Jadwal & Operasional Cabang',
  },
  {
    channel: 'WHATSAPP',
    category: 'SUBSCRIPTION_REMINDER',
    label: 'WhatsApp · Pengingat H-3 & H-1 Langganan SaaS',
  },
  { channel: 'WHATSAPP', category: 'CHAT', label: 'WhatsApp · Eskalasi Pesan Darurat Pelanggan' },
];
