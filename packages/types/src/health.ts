import type { IsoTimestamp, StorageProvider } from './primitives';

export type DependencyHealthState = 'up' | 'down' | 'configured' | 'unconfigured';

export interface DependencyCheckResult {
  status: DependencyHealthState;
  latency_ms?: number;
  detail?: string;
}

export interface HealthLiveData {
  status: 'ok';
  service: string;
  version: string;
  uptime_seconds: number;
  timestamp: IsoTimestamp;
}

export interface HealthReadyData {
  status: 'ready' | 'degraded';
  service: string;
  version: string;
  timestamp: IsoTimestamp;
  storage_provider: StorageProvider;
  dependencies: {
    database: DependencyCheckResult;
    redis_bullmq: DependencyCheckResult;
    redis_cache: DependencyCheckResult;
    object_storage: DependencyCheckResult;
  };
}
