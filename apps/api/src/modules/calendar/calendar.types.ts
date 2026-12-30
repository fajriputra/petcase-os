import type { PrincipalType } from '../../common/auth/auth.types';

export type CalendarEntityType =
  | 'APPOINTMENT'
  | 'GROOMING'
  | 'BOARDING'
  | 'VACCINATION'
  | 'SURGERY'
  | 'PUBLIC_BOOKING';

export type CalendarSyncAction = 'UPSERT' | 'CANCEL';

export interface UserCalendarConnectionRow {
  id: string;
  user_id: string;
  feed_token: string;
  google_connected: boolean;
  google_email: string | null;
  google_calendar_id: string;
  google_access_token_encrypted: string | null;
  google_refresh_token_encrypted: string | null;
  google_token_expires_at: Date | null;
  google_scopes: string | null;
  sync_enabled: boolean;
  last_synced_at: Date | null;
  last_sync_error: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface FeedUserRow {
  user_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  principal_type: PrincipalType;
  email_verified_at: Date | null;
  phone_verified_at: Date | null;
}

export interface CalendarEventLinkRow {
  id: string;
  user_id: string;
  organization_id: string | null;
  entity_type: CalendarEntityType;
  entity_id: string;
  google_calendar_id: string;
  google_event_id: string;
  event_sequence: number;
  last_synced_at: Date;
}

export interface CalendarConnectionStatusView {
  feed_url: string;
  webcal_url: string;
  google_subscribe_url: string;
  google_sync_feature_enabled: boolean;
  google_oauth_configured: boolean;
  google_redirect_uri: string;
  google_connected: boolean;
  google_email: string | null;
  google_calendar_id: string;
  sync_enabled: boolean;
  last_synced_at: string | null;
  last_sync_error: string | null;
}

export interface CalendarGoogleConnectUrlView {
  enabled: boolean;
  configured: boolean;
  authorization_url: string | null;
  redirect_uri: string;
  message?: string;
}

export interface CalendarRecipientTarget {
  userId?: string | null;
  email?: string | null;
  name?: string | null;
  audience: 'CUSTOMER' | 'STAFF';
}

export interface CalendarDispatchPayload {
  organizationId: string;
  entityType: CalendarEntityType;
  entityId: string;
  action: CalendarSyncAction;
  title: string;
  description?: string | null;
  location?: string | null;
  startsAt: Date;
  endsAt: Date;
  allDay?: boolean;
  sequence?: number;
  timezone?: string | null;
  brandName?: string | null;
  actionUrl?: string;
  actionLabel?: string;
  recipients: CalendarRecipientTarget[];
}

export interface GoogleCalendarSyncJobPayload {
  userId: string;
  organizationId: string;
  entityType: CalendarEntityType;
  entityId: string;
  action: CalendarSyncAction;
  title: string;
  description: string | null;
  location: string | null;
  startsAtIso: string;
  endsAtIso: string;
  allDay: boolean;
  sequence: number;
  timeZone?: string | null;
}

export interface CalendarFeedLinkedCustomerRow {
  customer_id: string;
  organization_id: string;
  organization_name: string;
  timezone?: string | null;
}

export interface CalendarFeedMembershipRow {
  organization_id: string;
  timezone?: string | null;
}

export interface CalendarFeedAppointmentRow {
  id: string;
  starts_at: Date;
  ends_at: Date;
  status: string;
  reason: string | null;
  version: number;
  pet_name: string;
  branch_name: string;
  branch_address: string | null;
  branch_city: string | null;
  organization_name: string;
  service_names: string | null;
}

export interface CalendarFeedGroomingRow {
  id: string;
  scheduled_starts_at: Date;
  scheduled_ends_at: Date;
  status: string;
  version: number;
  pet_name: string;
  service_name: string;
  branch_name: string;
  branch_address: string | null;
  branch_city: string | null;
  organization_name: string;
}

export interface CalendarFeedBoardingRow {
  id: string;
  planned_check_in: Date;
  planned_check_out: Date;
  status: string;
  version: number;
  pet_name: string;
  branch_name: string;
  branch_address: string | null;
  branch_city: string | null;
  organization_name: string;
}

export interface CalendarFeedVaccinationRow {
  id: string;
  vaccine_name: string;
  next_due_date: string;
  pet_name: string;
  branch_name: string;
  branch_address: string | null;
  branch_city: string | null;
  organization_name: string;
}

export interface CalendarFeedSurgeryRow {
  id: string;
  procedure_name: string;
  scheduled_at: Date;
  status: string;
  version: number;
  pet_name: string;
  branch_name: string;
  branch_address: string | null;
  branch_city: string | null;
  organization_name: string;
}

export interface CalendarFeedPublicBookingRow {
  id: string;
  booking_code: string;
  service_name_snapshot: string;
  pet_name: string;
  requested_start_at: Date;
  status: string;
  organization_name: string;
}

export interface AppointmentCalendarContextRow {
  id: string;
  starts_at: Date;
  ends_at: Date;
  reason: string | null;
  version: number;
  pet_name: string;
  branch_name: string;
  branch_address: string | null;
  branch_city: string | null;
  organization_name: string;
  organization_slug: string;
  branch_code: string;
  timezone: string | null;
  service_names: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_portal_user_id: string | null;
}

export interface StaffRecipientRow {
  user_id: string;
  email: string;
  full_name: string;
  is_currently_assigned?: boolean;
}

export interface GroomingCalendarContextRow {
  id: string;
  scheduled_starts_at: Date;
  scheduled_ends_at: Date;
  version: number;
  pet_name: string;
  service_name: string;
  branch_name: string;
  branch_address: string | null;
  branch_city: string | null;
  organization_name: string;
  organization_slug: string;
  branch_code: string;
  timezone: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_portal_user_id: string | null;
  groomer_user_id: string | null;
  groomer_email: string | null;
  groomer_name: string | null;
}

export interface BoardingCalendarContextRow {
  id: string;
  planned_check_in: Date;
  planned_check_out: Date;
  version: number;
  pet_name: string;
  branch_name: string;
  branch_address: string | null;
  branch_city: string | null;
  organization_name: string;
  organization_slug: string;
  branch_code: string;
  timezone: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_portal_user_id: string | null;
}

export interface VaccinationCalendarContextRow {
  id: string;
  vaccine_name: string;
  next_due_date: string | null;
  is_shared_with_customer: boolean;
  pet_name: string;
  branch_name: string;
  branch_address: string | null;
  branch_city: string | null;
  organization_name: string;
  timezone: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_portal_user_id: string | null;
}

export interface SurgeryCalendarContextRow {
  id: string;
  procedure_name: string;
  scheduled_at: Date | null;
  version: number;
  pet_name: string;
  branch_name: string;
  branch_address: string | null;
  branch_city: string | null;
  organization_name: string;
  organization_slug: string;
  branch_code: string;
  timezone: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_portal_user_id: string | null;
}
