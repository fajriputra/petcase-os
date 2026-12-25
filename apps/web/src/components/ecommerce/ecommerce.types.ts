import type { CourierProvider } from '@/components/public/public.types';

export interface CourierCatalogEntry {
  provider: CourierProvider;
  courier_name: string;
  service_label: string;
  eta_label: string;
  live_from_biteship: boolean;
}

export interface EcommerceStoreProfileTabProps {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  branchCode: string | undefined;
  canManage: boolean;
}

export interface EcommerceOrdersTabProps {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}

export interface EcommerceOrderPaymentProofPanelProps {
  orderNumber: string;
  proofUrl: string;
  uploadedAt?: string | null;
  note?: string | null;
  canVerifyPaid: boolean;
  verifying: boolean;
  onConfirmPaid: () => void;
}
