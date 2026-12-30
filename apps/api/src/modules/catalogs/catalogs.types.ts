export type SpeciesItem = {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  breed_count: number;
};

export type BreedItem = {
  id: string;
  species_id: string;
  name: string;
  is_active: boolean;
};

export type CurrencyItem = {
  code: string;
  name: string;
  symbol: string;
  decimal_places: number;
  is_active: boolean;
};

export interface DiagnosisCatalogItem {
  id: string;
  organization_id: string | null;
  is_global: boolean;
  code_system: string | null;
  code: string;
  display_name: string;
  is_active: boolean;
}

export interface ObservationTypeItem {
  id: string;
  organization_id: string | null;
  is_global: boolean;
  code: string;
  display_name: string;
  default_unit: string | null;
  value_kind: string;
  is_active: boolean;
}

export interface ProcedureCatalogItem {
  id: string;
  code: string;
  name: string;
  category: string | null;
  default_price: string;
  currency_code: string;
  is_active: boolean;
}

export interface ServiceCatalogItem {
  id: string;
  code: string;
  name: string;
  category: string;
  duration_minutes: number;
  default_price: string;
  currency_code: string;
  tax_rate_id: string | null;
  tax_rate_code?: string | null;
  tax_rate_name?: string | null;
  tax_rate_percent?: string | null;
  is_active: boolean;
}

export interface ResourceItem {
  id: string;
  branch_id: string;
  type: string;
  code: string;
  name: string;
  staff_user_id: string | null;
  staff_name?: string | null;
  is_active: boolean;
}

export interface ResourceStaffOptionItem {
  user_id: string;
  full_name: string;
  email: string;
}

export interface ResourceAvailabilityItem {
  id: string;
  resource_id: string;
  day_of_week: number | null;
  specific_date: string | null;
  start_time: string;
  end_time: string;
  is_available: boolean;
}

export interface UnitOfMeasureItem {
  id: string;
  code: string;
  name: string;
  is_fractional: boolean;
}

export interface ProductCategoryItem {
  id: string;
  parent_id: string | null;
  parent_code?: string | null;
  parent_name?: string | null;
  code: string;
  name: string;
  is_active: boolean;
}

export interface TaxRateItem {
  id: string;
  code: string;
  name: string;
  country_code: string;
  rate_percent: string;
  is_inclusive: boolean;
  effective_from: string;
  effective_until: string | null;
  is_active: boolean;
}

export interface CatalogDeleteResult {
  deleted: true;
  id: string;
}

export interface ListDiagnosesQueryRow {
  id: string;
  organization_id: string | null;
  code_system: string | null;
  code: string;
  display_name: string;
  is_active: boolean;
}

export interface CreateDiagnosisQueryRow {
  id: string;
}

export interface ActiveStatusRow {
  id: string;
  is_active: boolean;
}

export interface UomExistingRow {
  id: string;
  is_fractional: boolean;
}

export interface ResourceExistingRow {
  id: string;
  type: string;
  code: string;
  name: string;
  staff_user_id: string | null;
  is_active: boolean;
}

export interface ServiceExistingRow {
  id: string;
  tax_rate_id: string | null;
}

export interface UsageCheckQueryRow {
  used: number;
}

export interface ListObservationTypesQueryRow {
  id: string;
  organization_id: string | null;
  code: string;
  display_name: string;
  default_unit: string | null;
  value_kind: string;
  is_active: boolean;
}

export interface GetResourceAvailabilityQueryRow {
  id: string;
  resource_id: string;
  day_of_week: number | null;
  specific_date: Date | null;
  start_time: string;
  end_time: string;
  is_available: boolean;
}

export interface ListTaxRatesQueryRow {
  id: string;
  code: string;
  name: string;
  country_code: string;
  rate_percent: string;
  is_inclusive: boolean;
  effective_from: Date;
  effective_until: Date | null;
  is_active: boolean;
}
