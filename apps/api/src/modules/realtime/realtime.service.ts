import {
  HttpStatus,
  Injectable,
  Logger,
  type MessageEvent,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import Redis from 'ioredis';
import {
  filter,
  finalize,
  interval,
  map,
  merge,
  Observable,
  of,
  Subject,
  takeUntil,
  takeWhile,
  timer,
} from 'rxjs';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { ExpoPushService } from '../notifications/expo-push.service';
import { VERIFY_BRANCH_STREAM_ACCESS_SQL } from './realtime.queries';
import type {
  RealtimeEventPayload,
  RealtimeEventType,
  RealtimeToastTone,
  VerifyBranchStreamAccessRow,
} from './realtime.types';

const REDIS_REALTIME_CHANNEL = 'petcare:realtime:events';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PUBLIC_SSE_MAX_GLOBAL = 250;
const PUBLIC_SSE_MAX_PER_IP = 5;
const PUBLIC_SSE_TTL_MS = 30 * 60_000;
const TRANSACTIONAL_PUSH_EVENT_TYPES = new Set<RealtimeEventType>([
  'chat.reply.received',
  'grooming.updated',
  'boarding.updated',
  'ecommerce.updated',
]);

@Injectable()
export class RealtimeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeService.name);
  private readonly localBus = new Subject<RealtimeEventPayload>();
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;
  private publicSseGlobalCount = 0;
  private readonly publicSseByIp = new Map<string, number>();

  constructor(
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
    private readonly expoPush: ExpoPushService,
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

    if (
      TRANSACTIONAL_PUSH_EVENT_TYPES.has(params.eventType) &&
      params.title &&
      params.message
    ) {
      void this.expoPush
        .sendToUsers({
          userIds: [params.userId],
          title: params.title,
          body: params.message,
          category: 'transactional',
          data: {
            event_type: params.eventType,
            target_href:
              params.eventType === 'chat.reply.received' ? '/(tabs)/chat' : '/(tabs)/portal',
          },
        })
        .catch(() => undefined);
    }
  }

  publishPublicOrderPaymentEvent(params: {
    orderNumber: string;
    orderStatus: string;
    paymentStatus: string;
    message?: string;
  }): void {
    const cleanOrderNo = params.orderNumber.trim().toUpperCase();
    if (!cleanOrderNo) return;
    const payload: RealtimeEventPayload = {
      event_type: 'storefront.order.payment_updated',
      order_number: cleanOrderNo,
      order_status: params.orderStatus,
      payment_status: params.paymentStatus,
      message: params.message,
      invalidate_keys: ['storefront-payment-status'],
      occurred_at: new Date().toISOString(),
    };
    this.dispatch(payload);
  }

  assertPublicSseCapacity(ipAddress?: string | null): void {
    const ipKey = (ipAddress || 'unknown').trim() || 'unknown';
    const currentIpCount = this.publicSseByIp.get(ipKey) ?? 0;
    if (
      this.publicSseGlobalCount >= PUBLIC_SSE_MAX_GLOBAL ||
      currentIpCount >= PUBLIC_SSE_MAX_PER_IP
    ) {
      throw new DomainException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: 'RATE_LIMITED',
        message: 'Terlalu banyak koneksi pemantauan pembayaran aktif. Silakan coba sesaat lagi.',
      });
    }
  }

  streamForPublicOrderPayment(
    orderNumber: string,
    opts?: { ipAddress?: string | null; currentStatus?: string | null },
  ): Observable<MessageEvent> {
    const cleanOrderNo = orderNumber.trim().toUpperCase();
    if (!cleanOrderNo || cleanOrderNo.length > 64 || !/^[A-Z0-9-]+$/.test(cleanOrderNo)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Nomor pesanan tidak valid untuk stream status pembayaran.',
      });
    }

    // Jika status pesanan sudah final, kirim 1 snapshot status lalu tutup stream segera.
    if (opts?.currentStatus && opts.currentStatus !== 'PENDING_PAYMENT') {
      const terminalPaymentStatus = opts.currentStatus === 'CANCELLED' ? 'FAILED' : 'PAID';
      return of<MessageEvent>({
        type: 'payment_status',
        data: {
          order_number: cleanOrderNo,
          order_status: opts.currentStatus,
          payment_status: terminalPaymentStatus,
          message: null,
          occurred_at: new Date().toISOString(),
        },
      });
    }

    const ipKey = (opts?.ipAddress || 'unknown').trim() || 'unknown';
    this.assertPublicSseCapacity(ipKey);
    const currentIpCount = this.publicSseByIp.get(ipKey) ?? 0;

    this.publicSseGlobalCount += 1;
    this.publicSseByIp.set(ipKey, currentIpCount + 1);
    let released = false;
    const releaseSlot = () => {
      if (released) return;
      released = true;
      this.publicSseGlobalCount = Math.max(0, this.publicSseGlobalCount - 1);
      const prev = this.publicSseByIp.get(ipKey) ?? 1;
      if (prev <= 1) {
        this.publicSseByIp.delete(ipKey);
      } else {
        this.publicSseByIp.set(ipKey, prev - 1);
      }
    };

    const terminalSignal$ = new Subject<void>();
    const events$ = this.localBus.asObservable().pipe(
      filter(
        (evt) =>
          evt.event_type === 'storefront.order.payment_updated' &&
          evt.order_number === cleanOrderNo,
      ),
      map((evt): MessageEvent => {
        const isTerminal = evt.order_status !== 'PENDING_PAYMENT';
        if (isTerminal) {
          queueMicrotask(() => {
            terminalSignal$.next();
            terminalSignal$.complete();
          });
        }
        return {
          type: 'payment_status',
          data: {
            order_number: evt.order_number,
            order_status: evt.order_status,
            payment_status: evt.payment_status,
            message: evt.message ?? null,
            occurred_at: evt.occurred_at,
          },
        };
      }),
      takeWhile((msg) => {
        const data = msg.data as { order_status?: string };
        return data.order_status === 'PENDING_PAYMENT';
      }, true),
    );

    const initialSnapshot$ = of<MessageEvent>({
      type: 'payment_status',
      data: {
        order_number: cleanOrderNo,
        order_status: 'PENDING_PAYMENT',
        payment_status: 'PENDING',
        message: null,
        occurred_at: new Date().toISOString(),
      },
    });

    const heartbeat$ = interval(25_000).pipe(
      takeUntil(terminalSignal$),
      map((): MessageEvent => ({
        type: 'keepalive',
        data: { ts: new Date().toISOString() },
      })),
    );

    return merge(initialSnapshot$, events$, heartbeat$).pipe(
      takeUntil(timer(PUBLIC_SSE_TTL_MS)),
      finalize(() => {
        terminalSignal$.complete();
        releaseSlot();
      }),
    );
  }

  async verifyBranchStreamAccess(
    auth: AuthContext,
    organizationId: string,
    branchId: string,
  ): Promise<{ organizationId: string; branchId: string }> {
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

    return { organizationId: orgId, branchId: brId };
  }

  createVerifiedBranchStream(organizationId: string, branchId: string): Observable<MessageEvent> {
    const orgId = organizationId.trim();
    const brId = branchId.trim();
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

  async streamForBranch(
    auth: AuthContext,
    organizationId: string,
    branchId: string,
  ): Promise<Observable<MessageEvent>> {
    const verified = await this.verifyBranchStreamAccess(auth, organizationId, branchId);
    return this.createVerifiedBranchStream(verified.organizationId, verified.branchId);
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
