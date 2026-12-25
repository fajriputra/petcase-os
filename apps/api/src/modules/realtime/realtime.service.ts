import {
  HttpStatus,
  Injectable,
  Logger,
  type MessageEvent,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import Redis from 'ioredis';
import { filter, interval, map, merge, Observable, Subject } from 'rxjs';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { VERIFY_BRANCH_STREAM_ACCESS_SQL } from './realtime.queries';
import type {
  RealtimeEventPayload,
  RealtimeEventType,
  RealtimeToastTone,
  VerifyBranchStreamAccessRow,
} from './realtime.types';

const REDIS_REALTIME_CHANNEL = 'petcare:realtime:events';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class RealtimeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeService.name);
  private readonly localBus = new Subject<RealtimeEventPayload>();
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;

  constructor(
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.config.get('NODE_ENV') === 'test') {
      return;
    }
    try {
      const redisUrl = this.config.get('REDIS_CACHE_URL');
      this.pubClient = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
      this.subClient = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
      this.pubClient.on('error', (err) =>
        this.logger.warn({ err: err.message }, 'Redis Pub client realtime error'),
      );
      this.subClient.on('error', (err) =>
        this.logger.warn({ err: err.message }, 'Redis Sub client realtime error'),
      );
      await Promise.all([this.pubClient.connect(), this.subClient.connect()]);
      await this.subClient.subscribe(REDIS_REALTIME_CHANNEL);
      this.subClient.on('message', (_channel, raw) => {
        try {
          const parsed = JSON.parse(raw) as RealtimeEventPayload;
          this.localBus.next(parsed);
        } catch {
          // abaikan pesan tidak valid
        }
      });
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Redis Pub/Sub tidak tersedia; Realtime SSE berjalan pada mode lokal single-node.',
      );
      await this.closeRedisClients();
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.localBus.complete();
    await this.closeRedisClients();
  }

  publishBranchEvent(params: {
    organizationId: string;
    branchId?: string;
    eventType: RealtimeEventType;
    title?: string;
    message?: string;
    toastTone?: RealtimeToastTone;
    invalidateKeys: string[];
  }): void {
    const payload: RealtimeEventPayload = {
      event_type: params.eventType,
      organization_id: params.organizationId,
      branch_id: params.branchId,
      title: params.title,
      message: params.message,
      toast_tone: params.toastTone,
      invalidate_keys: params.invalidateKeys,
      occurred_at: new Date().toISOString(),
    };
    this.dispatch(payload);
  }

  publishPortalEvent(params: {
    userId: string;
    eventType: RealtimeEventType;
    title?: string;
    message?: string;
    toastTone?: RealtimeToastTone;
    invalidateKeys: string[];
  }): void {
    const payload: RealtimeEventPayload = {
      event_type: params.eventType,
      user_id: params.userId,
      title: params.title,
      message: params.message,
      toast_tone: params.toastTone,
      invalidate_keys: params.invalidateKeys,
      occurred_at: new Date().toISOString(),
    };
    this.dispatch(payload);
  }

  async streamForBranch(
    auth: AuthContext,
    organizationId: string,
    branchId: string,
  ): Promise<Observable<MessageEvent>> {
    const orgId = organizationId.trim();
    const brId = branchId.trim();
    if (!orgId || !brId || !UUID_REGEX.test(orgId) || !UUID_REGEX.test(brId)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message:
          'Parameter organization_id dan branch_id harus berupa UUID yang valid untuk stream realtime cabang.',
      });
    }

    const allowed = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<VerifyBranchStreamAccessRow>(VERIFY_BRANCH_STREAM_ACCESS_SQL, [
        orgId,
        auth.userId,
        brId,
      ]);
      const row = res.rows[0];
      return Boolean(row && row.has_branch_access);
    });

    if (!allowed) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message: 'Anda tidak memiliki akses realtime pada cabang ini.',
      });
    }

    const events$ = this.localBus.asObservable().pipe(
      filter((evt) => evt.organization_id === orgId && (!evt.branch_id || evt.branch_id === brId)),
      map((evt): MessageEvent => ({
        type: 'petcare_event',
        data: evt,
      })),
    );

    const heartbeat$ = interval(25_000).pipe(
      map((): MessageEvent => ({
        type: 'keepalive',
        data: { ts: new Date().toISOString() },
      })),
    );

    return merge(events$, heartbeat$);
  }

  streamForPortal(auth: AuthContext): Observable<MessageEvent> {
    const events$ = this.localBus.asObservable().pipe(
      filter((evt) => evt.user_id === auth.userId),
      map((evt): MessageEvent => ({
        type: 'petcare_event',
        data: evt,
      })),
    );

    const heartbeat$ = interval(25_000).pipe(
      map((): MessageEvent => ({
        type: 'keepalive',
        data: { ts: new Date().toISOString() },
      })),
    );

    return merge(events$, heartbeat$);
  }

  private dispatch(payload: RealtimeEventPayload): void {
    if (this.pubClient && this.pubClient.status === 'ready') {
      void this.pubClient
        .publish(REDIS_REALTIME_CHANNEL, JSON.stringify(payload))
        .catch(() => this.localBus.next(payload));
      return;
    }
    this.localBus.next(payload);
  }

  private async closeRedisClients(): Promise<void> {
    const tasks: Array<Promise<unknown>> = [];
    if (this.subClient) {
      const s = this.subClient;
      this.subClient = null;
      tasks.push(s.quit().catch(() => s.disconnect()));
    }
    if (this.pubClient) {
      const p = this.pubClient;
      this.pubClient = null;
      tasks.push(p.quit().catch(() => p.disconnect()));
    }
    await Promise.all(tasks);
  }
}
