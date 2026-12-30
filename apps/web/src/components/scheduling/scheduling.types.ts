export interface AppointmentServiceItem {
  id: string;
  service_id: string;
  service_code: string;
  service_name: string;
  duration_minutes: number;
  quoted_price: string;
}

export interface AppointmentResourceItem {
  id: string;
  resource_id: string;
  resource_code: string;
  resource_name: string;
  resource_type: string;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
}

export interface QueueTicketItem {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  pet_name: string;
  customer_id?: string | null;
  owner_name: string | null;
  owner_phone?: string | null;
  appointment_id: string | null;
  queue_date: string;
  ticket_number: string;
  service_type: string;
  priority: number;
  status: string;
  called_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface AppointmentItem {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  pet_name: string;
  species_name: string;
  owner_name: string | null;
  owner_phone: string | null;
  status: string;
  starts_at: string;
  ends_at: string;
  reason: string | null;
  notes: string | null;
  deposit_status: string;
  checked_in_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  version: number;
  services: AppointmentServiceItem[];
  resources: AppointmentResourceItem[];
  queue_ticket?: QueueTicketItem | null;
  created_at: string;
  updated_at: string;
}

export interface OrgServiceItem {
  id: string;
  name: string;
  category: string;
  is_active: boolean;
}

export interface QueueTicketCreateFormProps {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
}
