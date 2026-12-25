export interface AppointmentServiceView {
  id: string;
  service_id: string;
  service_code: string;
  service_name: string;
  duration_minutes: number;
  quoted_price: string;
}

export interface AppointmentResourceView {
  id: string;
  resource_id: string;
  resource_code: string;
  resource_name: string;
  resource_type: string;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
}

export interface BookingChangeView {
  id: string;
  change_type: string;
  previous_starts_at: string | null;
  previous_ends_at: string | null;
  new_starts_at: string | null;
  new_ends_at: string | null;
  reason: string | null;
  changed_by_user_id: string;
  changed_by_name: string | null;
  changed_at: string;
}

export interface AppointmentView {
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
  deposit_invoice_id: string | null;
  checked_in_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  version: number;
  services: AppointmentServiceView[];
  resources: AppointmentResourceView[];
  changes?: BookingChangeView[];
  queue_ticket?: QueueTicketView | null;
  created_at: string;
  updated_at: string;
}

export interface QueueTicketView {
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

export interface ListAppointmentsQueryRow {
  id: string;
}

export interface CreateAppointmentQueryRow {
  id: string;
  duration_minutes: number;
  default_price: string;
}

export interface CreateAppointmentQueryRow2 {
  id: string;
  branch_id: string;
  is_active: boolean;
}

export interface RescheduleAppointmentQueryRow {
  id: string;
  branch_id: string;
  is_active: boolean;
}

export interface RescheduleAppointmentQueryRow2 {
  resource_id: string;
}

export interface ListQueuesQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  pet_name: string;
  customer_id?: string | null;
  owner_name: string | null;
  owner_phone?: string | null;
  appointment_id: string | null;
  queue_date: Date;
  ticket_number: string;
  service_type: string;
  priority: number;
  status: string;
  called_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
}

export interface TransitionQueueTicketQueryRow {
  id: string;
  branch_id: string;
  status: string;
}

export interface LockAppointmentForBranchInTxQueryRow {
  id: string;
  branch_id: string;
  pet_id: string;
  status: string;
  deposit_status: string;
  starts_at: Date;
  ends_at: Date;
  version: number;
}

export interface InsertQueueTicketInTxQueryRow {
  id: string;
  queue_date: Date;
  ticket_number: string;
  service_type: string;
  priority: number;
  status: string;
  called_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
}

export interface InsertQueueTicketInTxQueryRow2 {
  pet_name: string;
  owner_name: string | null;
}

export interface LoadAppointmentInTxQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  pet_name: string;
  species_name: string;
  owner_name: string | null;
  owner_phone: string | null;
  status: string;
  starts_at: Date;
  ends_at: Date;
  reason: string | null;
  notes: string | null;
  deposit_status: string;
  deposit_invoice_id: string | null;
  checked_in_at: Date | null;
  cancelled_at: Date | null;
  cancel_reason: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export interface LoadAppointmentInTxQueryRow2 {
  id: string;
  service_id: string;
  service_code: string;
  service_name: string;
  duration_minutes: number;
  quoted_price: string;
}

export interface LoadAppointmentInTxQueryRow3 {
  id: string;
  resource_id: string;
  resource_code: string;
  resource_name: string;
  resource_type: string;
  starts_at: Date;
  ends_at: Date;
  is_active: boolean;
}

export interface LoadAppointmentInTxQueryRow4 {
  id: string;
  change_type: string;
  previous_starts_at: Date | null;
  previous_ends_at: Date | null;
  new_starts_at: Date | null;
  new_ends_at: Date | null;
  reason: string | null;
  changed_by_user_id: string;
  changed_by_name: string | null;
  changed_at: Date;
}
