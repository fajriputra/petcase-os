import type { CustomerDbRow, CustomerView } from './customers.types';

export function mapCustomerRow(row: CustomerDbRow): CustomerView {
  return {
    id: row.id,
    organization_id: row.organization_id,
    code: row.code,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    notes: row.notes,
    is_active: row.is_active,
    is_pseudonymized: row.is_pseudonymized,
    pseudonymized_at: row.pseudonymized_at ? row.pseudonymized_at.toISOString() : null,
    loyalty_points_balance: row.loyalty_points_balance,
    loyalty_tier: row.loyalty_tier,
    ...(row.pet_count !== undefined ? { pet_count: Number(row.pet_count) } : {}),
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}
