export interface GoogleReviewsStatus {
  configured: boolean;
  api_key_configured: boolean;
  google_place_id: string | null;
  google_maps_url: string | null;
  google_rating: number | null;
  google_review_count: number | null;
  last_synced_at: string | null;
  mode: 'LIVE' | 'READY' | 'PENDING_API_KEY';
  message: string;
}
