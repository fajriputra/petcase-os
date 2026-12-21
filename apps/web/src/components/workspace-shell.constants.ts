import {
  Activity,
  BarChart3,
  BedDouble,
  Bell,
  BookMarked,
  BookOpen,
  Building2,
  CalendarClock,
  CreditCard,
  FileOutput,
  FlaskConical,
  HeartPulse,
  History,
  LayoutDashboard,
  LayoutGrid,
  ListOrdered,
  MessageSquare,
  Package,
  PawPrint,
  Pill,
  Plug,
  Receipt,
  Scale,
  Scissors,
  ScrollText,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  Store,
  Syringe,
  Users,
  UsersRound,
} from 'lucide-react';

export interface WorkspaceNavItem {
  readonly path: string;
  readonly label: string;
  readonly icon: typeof LayoutDashboard;
  readonly permission: string | readonly string[] | null;
  readonly entitlement?: string;
}

export interface WorkspaceNavGroup {
  readonly label: string | null;
  readonly dynamicLabel: boolean;
  readonly items: readonly WorkspaceNavItem[];
}

export const WORKSPACE_NAV_GROUPS: readonly WorkspaceNavGroup[] = [
  {
    label: null,
    dynamicLabel: false,
    items: [
      { path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: null },
      {
        path: 'overview',
        label: 'Ringkasan Multi-Cabang',
        icon: LayoutGrid,
        permission: 'org.settings.read',
      },
      {
        path: 'notifications',
        label: 'Pusat Notifikasi',
        icon: Bell,
        permission: 'notifications.read',
      },
    ],
  },
  {
    label: 'Operasional',
    dynamicLabel: false,
    items: [
      { path: 'customers', label: 'Pelanggan', icon: UsersRound, permission: 'customer.read' },
      { path: 'patients', label: 'Pasien hewan', icon: PawPrint, permission: 'patient.read' },
      {
        path: 'appointments',
        label: 'Janji temu',
        icon: CalendarClock,
        permission: 'scheduling.appointment.read',
      },
      {
        path: 'queues',
        label: 'Antrean cabang',
        icon: ListOrdered,
        permission: 'scheduling.appointment.read',
      },
      {
        path: 'clinical/encounters',
        label: 'Kunjungan klinis',
        icon: Stethoscope,
        permission: 'clinical.encounter.read',
        entitlement: 'module.clinical',
      },
      {
        path: 'clinical/vaccinations',
        label: 'Vaksinasi & kartu',
        icon: Syringe,
        permission: 'clinical.vaccination.manage',
        entitlement: 'module.clinical',
      },
      {
        path: 'clinical/referrals',
        label: 'Rujukan klinis',
        icon: FileOutput,
        permission: 'clinical.document.manage',
        entitlement: 'module.clinical',
      },
      {
        path: 'clinical/discharges',
        label: 'Ringkasan pulang',
        icon: BookMarked,
        permission: 'clinical.document.manage',
        entitlement: 'module.clinical',
      },
      {
        path: 'pharmacy',
        label: 'Farmasi & racikan',
        icon: Pill,
        permission: [
          'pharmacy.prescription.read',
          'pharmacy.controlled.read',
          'pharmacy.dispensing.confirm',
        ],
        entitlement: 'module.pharmacy',
      },
      {
        path: 'inventory',
        label: 'Inventaris & PO',
        icon: Package,
        permission: [
          'inventory.stock.read',
          'inventory.catalog.read',
          'inventory.count.execute',
          'inventory.count.approve',
          'procurement.po.manage',
          'procurement.po.approve',
          'procurement.receive',
          'procurement.supplier.manage',
        ],
        entitlement: 'module.inventory',
      },
      {
        path: 'pos',
        label: 'Kasir (POS)',
        icon: ShoppingBag,
        permission: 'pos.sale.execute',
        entitlement: 'module.pos',
      },
      {
        path: 'pos/history',
        label: 'Riwayat penjualan POS',
        icon: History,
        permission: 'pos.sale.execute',
        entitlement: 'module.pos',
      },
      {
        path: 'finance',
        label: 'Keuangan & promo',
        icon: Receipt,
        permission: [
          'finance.invoice.read',
          'finance.payment.record',
          'promo.voucher.manage',
          'loyalty.manage',
        ],
        entitlement: 'module.finance',
      },
      {
        path: 'accounting',
        label: 'Buku besar & e-Faktur',
        icon: BookOpen,
        permission: 'accounting.read',
        entitlement: 'module.finance',
      },
      {
        path: 'pet-services',
        label: 'Grooming & boarding',
        icon: Scissors,
        permission: ['grooming.manage', 'boarding.manage'],
      },
      {
        path: 'hospital',
        label: 'Rawat inap & IGD',
        icon: BedDouble,
        permission: [
          'hospital.admission.read',
          'hospital.admission.manage',
          'hospital.care.record',
          'hospital.facility.manage',
        ],
        entitlement: 'module.hospital',
      },
      {
        path: 'hospital-advanced',
        label: 'RS lanjutan (ICU/Darah)',
        icon: HeartPulse,
        permission: 'hospital.advanced.read',
        entitlement: 'module.hospital',
      },
      {
        path: 'surgery',
        label: 'Pembedahan',
        icon: Activity,
        permission: 'surgery.read',
        entitlement: 'module.surgery',
      },
      {
        path: 'laboratory',
        label: 'Laboratorium',
        icon: FlaskConical,
        permission: 'laboratory.read',
        entitlement: 'module.clinical',
      },
      {
        path: 'ecommerce',
        label: 'Toko Online & Booking',
        icon: Store,
        permission: ['ecommerce.read', 'ecommerce.manage'],
      },
      {
        path: 'chat',
        label: 'Chat & Tele-Triage',
        icon: MessageSquare,
        permission: 'chat.read',
      },
      {
        path: 'intelligence',
        label: 'AI, Forecasting & EDI',
        icon: Sparkles,
        permission: 'intelligence.read',
      },
    ],
  },
  {
    label: null,
    dynamicLabel: true,
    items: [
      {
        path: 'settings/general',
        label: 'Profil & lokalisasi',
        icon: Settings2,
        permission: 'org.settings.read',
      },
      {
        path: 'settings/branches',
        label: 'Cabang',
        icon: Building2,
        permission: 'org.branch.manage',
      },
      {
        path: 'settings/catalogs',
        label: 'Katalog master',
        icon: BookOpen,
        permission: [
          'org.settings.read',
          'scheduling.catalog.read',
          'inventory.catalog.read',
          'finance.tax.read',
          'scheduling.resource.read',
          'clinical.catalog.read',
        ],
      },
      { path: 'settings/staff', label: 'Staf', icon: Users, permission: 'org.membership.read' },
      {
        path: 'settings/roles',
        label: 'Peran & izin',
        icon: ShieldCheck,
        permission: 'org.role.read',
      },
      {
        path: 'settings/integrations',
        label: 'Integrasi & webhook',
        icon: Plug,
        permission: [
          'integration.credential.manage',
          'integration.whatsapp.manage',
          'integration.webhook.manage',
        ],
        entitlement: 'module.integrations',
      },
    ],
  },
  {
    label: 'Penagihan',
    dynamicLabel: false,
    items: [
      {
        path: 'settings/subscription',
        label: 'Langganan & modul',
        icon: CreditCard,
        permission: 'org.billing.read',
      },
    ],
  },
  {
    label: 'Tata kelola',
    dynamicLabel: false,
    items: [
      {
        path: 'reports',
        label: 'Laporan BI & Ekspor',
        icon: BarChart3,
        permission: 'reports.read',
      },
      {
        path: 'governance',
        label: 'Tata kelola & SOP',
        icon: Scale,
        permission: [
          'governance.approval.read',
          'governance.approval.act',
          'governance.approval.configure',
          'clinical.protocol.manage',
          'governance.incident.manage',
          'governance.medical_audit.read',
        ],
        entitlement: 'module.governance',
      },
      {
        path: 'audit-logs',
        label: 'Log audit',
        icon: ScrollText,
        permission: 'governance.audit.read',
      },
    ],
  },
] as const;
