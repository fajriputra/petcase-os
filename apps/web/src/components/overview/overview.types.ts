export interface OrganizationOverviewData {
  organization: {
    id: string;
    name: string;
    slug: string;
    business_type: string;
    currency_code: string;
    timezone: string;
  };
  subscription: {
    id: string;
    status: string;
    plan_code: string;
    plan_name: string;
    billing_interval: string;
    current_period_end: string;
    trial_ends_at: string | null;
  } | null;
  utilization: {
    branches_used: number;
    branches_limit: number | null;
    staff_used: number;
    staff_limit: number | null;
    whatsapp_channels_count: number;
    active_webhooks_count: number;
  };
  branches: Array<{
    branch_id: string;
    branch_code: string;
    branch_name: string;
    is_active: boolean;
    is_emergency_ready: boolean;
    appointments_today: number;
    open_invoices_count: number;
    revenue_30d: string;
    low_stock_variants_count: number;
  }>;
  totals: {
    appointments_today: number;
    open_invoices_count: number;
    revenue_30d: string;
    low_stock_variants_count: number;
  };
}
