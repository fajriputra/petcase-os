export interface CalendarConnectionStatus {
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

export interface CalendarGoogleConnectUrlResponse {
  enabled: boolean;
  configured: boolean;
  authorization_url: string | null;
  redirect_uri: string;
  message?: string;
}

export interface CalendarSyncPanelProps {
  audience: 'staff' | 'pet_parent';
  returnPath?: string;
}
