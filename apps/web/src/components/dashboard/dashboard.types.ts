export interface UsageSummary {
  branches: { used: number; limit: number | null };
  staff: { used: number; limit: number | null };
}

export interface SubscriptionBrief {
  status: string;
  plan: { code: string; name: string };
}

export interface AuditEntry {
  id: string;
  action: string;
  resource_type: string;
  outcome: string;
  created_at: string;
}
