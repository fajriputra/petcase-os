export const CUSTOMER_DOC_TYPE = 'CUSTOMER';
export const CUSTOMER_CODE_PREFIX = 'CUST';
export const CUSTOMER_SORT_FIELDS = ['created_at', 'full_name'] as const;
export type CustomerSortField = (typeof CUSTOMER_SORT_FIELDS)[number];

export const CUSTOMER_CONTACT_TYPES = ['PHONE', 'WHATSAPP', 'EMAIL', 'EMERGENCY_CONTACT'] as const;
export const CUSTOMER_ADDRESS_LABELS = ['HOME', 'WORK', 'BILLING'] as const;
