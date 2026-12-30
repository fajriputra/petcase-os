import { BookOpen, HeartHandshake, MessagesSquare } from 'lucide-react';

export const PUBLIC_MOBILE_DRAWER_EXTRA_LINKS = [
  { href: '/community', label: 'Komunitas Hewan', icon: MessagesSquare },
  { href: '/guides', label: 'Panduan Kesehatan Anabul', icon: BookOpen },
  { href: '/app', label: 'Aplikasi Pemilik Hewan', icon: HeartHandshake },
] as const;
