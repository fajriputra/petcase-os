import type { NotificationChannelType } from './notifications.types';

export const NOTIFICATION_PREFERENCE_MATRIX: readonly {
  readonly channel: NotificationChannelType;
  readonly category: string;
  readonly label: string;
}[] = [
  { channel: 'IN_APP', category: 'APPOINTMENT', label: 'In-App · Janji Temu & Booking Baru' },
  { channel: 'IN_APP', category: 'ECOMMERCE', label: 'In-App · Pesanan Toko Online' },
  { channel: 'IN_APP', category: 'INVENTORY', label: 'In-App · Stok Kritis & Kedaluwarsa FEFO' },
  { channel: 'EMAIL', category: 'BILLING', label: 'Email · Langganan & Tagihan' },
  { channel: 'WHATSAPP', category: 'REMINDER', label: 'WhatsApp · Pengingat Operasional Cabang' },
];
