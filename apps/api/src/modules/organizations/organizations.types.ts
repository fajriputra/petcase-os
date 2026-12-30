export interface OrganizationProfileView {
  id: string;
  name: string;
  slug: string;
  status: string;
  business_type: string;
  country_code: string;
  locale: string;
  timezone: string;
  currency_code: string;
  logo_file_asset_id: string | null;
  created_at: string;
  updated_at?: string;
}

export interface BranchView {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  postal_code: string | null;
  latitude: number | null;
  longitude: number | null;
  is_24_hours: boolean;
  is_emergency_ready: boolean;
  max_daily_grooming_bookings: number | null;
  is_active: boolean;
  static_qris_file_asset_id: string | null;
  static_qris_merchant_name: string | null;
  created_at: string;
}

export interface BranchOperatingHourView {
  day_of_week: number;
  open_time: string | null;
  close_time: string | null;
  is_closed: boolean;
}

export interface BranchHolidayView {
  id: string;
  branch_id: string;
  holiday_date: string;
  name: string;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
}

export interface DepartmentView {
  id: string;
  branch_id: string;
  code: string;
  name: string;
  is_active: boolean;
  created_at: string;
}

export interface OrganizationOverviewSubscriptionView {
  id: string;
  status: string;
  plan_code: string;
  plan_name: string;
  billing_interval: string;
  current_period_end: string;
  trial_ends_at: string | null;
}

export interface OrganizationUtilizationView {
  branches_used: number;
  branches_limit: number | null;
  staff_used: number;
  staff_limit: number | null;
  whatsapp_channels_count: number;
  active_webhooks_count: number;
}

export interface BranchOperationalRollupView {
  branch_id: string;
  branch_code: string;
  branch_name: string;
  is_active: boolean;
  is_emergency_ready: boolean;
  appointments_today: number;
  open_invoices_count: number;
  revenue_30d: string;
  low_stock_variants_count: number;
}

export interface OrganizationOverviewResponse {
  organization: OrganizationProfileView;
  subscription: OrganizationOverviewSubscriptionView | null;
  utilization: OrganizationUtilizationView;
  branches: BranchOperationalRollupView[];
  totals: {
    appointments_today: number;
    open_invoices_count: number;
    revenue_30d: string;
    low_stock_variants_count: number;
  };
}

export interface CreateOrganizationQueryRow {
  id: string;
}

export interface CreateOrganizationQueryRow2 {
  id: string;
  created_at: Date;
}

export interface CreateOrganizationQueryRow3 {
  id: string;
  code: string;
  name: string;
}

export interface GetCurrentOrganizationQueryRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  business_type: string;
  country_code: string;
  locale: string;
  timezone: string;
  currency_code: string;
  logo_file_asset_id: string | null;
  blind_stock_opname: boolean | null;
  is_tax_registered: boolean | null;
  tax_registration_no: string | null;
  date_format: string | null;
  time_format: string | null;
  created_at: Date;
}

export interface CheckOrgTransactionsRow {
  has_transactions: boolean;
}

export interface UpdateOrganizationLogoRow {
  logo_file_asset_id: string | null;
}

export interface ListBranchesQueryRow {
  id: string;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  latitude: string | null;
  longitude: string | null;
  province_code: string | null;
  city_code: string | null;
  district_code: string | null;
  village_code: string | null;
  postal_code: string | null;
  biteship_area_id: string | null;
  timezone: string | null;
  currency_code: string | null;
  is_24_hours: boolean;
  is_emergency_ready: boolean;
  emergency_phone: string | null;
  is_public_listed: boolean;
  max_daily_grooming_bookings: number | null;
  static_qris_file_asset_id: string | null;
  static_qris_merchant_name: string | null;
  is_active: boolean;
  is_primary: boolean;
  created_at: Date;
}

export interface UpdateBranchExistingRow {
  id: string;
  is_active: boolean;
}

export interface PrimaryBranchIdRow {
  id: string;
}

export interface CreateBranchQueryRow {
  limit_value: number | null;
  is_enabled: boolean;
}

export interface CreateBranchQueryRow2 {
  count: string;
}

export interface CreateBranchQueryRow3 {
  id: string;
  code: string;
  name: string;
  is_24_hours: boolean;
  is_emergency_ready: boolean;
  is_public_listed: boolean;
  max_daily_grooming_bookings: number | null;
  is_active: boolean;
  created_at: Date;
}

export interface UpdateBranchQueryRow {
  id: string;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  province_code?: string | null;
  city_code?: string | null;
  district_code?: string | null;
  village_code?: string | null;
  postal_code?: string | null;
  biteship_area_id?: string | null;
  is_24_hours: boolean;
  is_emergency_ready: boolean;
  emergency_phone: string | null;
  is_public_listed: boolean;
  max_daily_grooming_bookings: number | null;
  is_active: boolean;
  is_primary?: boolean;
}

export interface UpdateBranchStaticQrisQueryRow {
  id: string;
  code: string;
  name: string;
  static_qris_file_asset_id: string | null;
  static_qris_merchant_name: string | null;
}

export interface GetOperatingHoursQueryRow {
  id: string;
  day_of_week: number;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
}

export interface ListHolidaysQueryRow {
  id: string;
  holiday_date: Date;
  name: string;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
}

export interface ListDepartmentsQueryRow {
  id: string;
  branch_id: string;
  code: string;
  name: string;
  is_active: boolean;
}

export interface UpdateDepartmentQueryRow {
  id: string;
  branch_id: string;
}

export interface GetOrganizationOverviewQueryRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  business_type: string;
  country_code: string;
  locale: string;
  timezone: string;
  currency_code: string;
  logo_file_asset_id: string | null;
  created_at: Date;
}

export interface GetOrganizationOverviewQueryRow2 {
  id: string;
  status: string;
  current_period_end: Date;
  trial_ends_at: Date | null;
  plan_code: string;
  plan_name: string;
  billing_interval: string;
}

export interface GetOrganizationOverviewQueryRow3 {
  count: number;
}

export interface GetOrganizationOverviewQueryRow4 {
  feature_code: string;
  limit_value: number | null;
}

export interface GetOrganizationOverviewQueryRow5 {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  is_emergency_ready: boolean;
}

export interface GetOrganizationOverviewQueryRow6 {
  branch_id: string;
  count: number;
}

export interface GetOrganizationOverviewQueryRow7 {
  branch_id: string;
  total: string;
}
