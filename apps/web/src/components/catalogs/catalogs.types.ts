export type CatalogTabId =
  | 'services'
  | 'categories'
  | 'units'
  | 'inventory'
  | 'tax-rates'
  | 'resources'
  | 'diagnoses'
  | 'procedures'
  | 'clinical'
  | 'species';

export interface ServiceCatalogRow {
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

export interface ProductCategoryRow {
  id: string;
  parent_id: string | null;
  parent_code?: string | null;
  parent_name?: string | null;
  code: string;
  name: string;
  is_active: boolean;
}

export interface UnitOfMeasureRow {
  id: string;
  code: string;
  name: string;
  is_fractional: boolean;
}

export interface TaxRateRow {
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

export interface ResourceRow {
  id: string;
  branch_id: string;
  type: string;
  code: string;
  name: string;
  staff_user_id: string | null;
  staff_name?: string | null;
  is_active: boolean;
}

export interface ResourceStaffOptionRow {
  user_id: string;
  full_name: string;
  email: string;
}

export interface ResourceAvailabilityRow {
  id: string;
  resource_id: string;
  day_of_week: number | null;
  specific_date: string | null;
  start_time: string;
  end_time: string;
  is_available: boolean;
}

export interface DiagnosisCatalogRow {
  id: string;
  organization_id: string | null;
  is_global: boolean;
  code_system: string | null;
  code: string;
  display_name: string;
  is_active: boolean;
}

export interface ObservationTypeRow {
  id: string;
  organization_id: string | null;
  is_global: boolean;
  code: string;
  display_name: string;
  default_unit: string | null;
  value_kind: 'NUMERIC' | 'TEXT' | 'BOOLEAN' | string;
  is_active: boolean;
}

export interface ProcedureCatalogRow {
  id: string;
  code: string;
  name: string;
  category: string | null;
  default_price: string;
  currency_code: string;
  is_active: boolean;
}

export interface SpeciesRow {
  id: string;
  code: string;
  name: string;
  breed_count?: number;
}

export interface BreedRow {
  id: string;
  species_id: string;
  name: string;
}
