import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import crypto from 'node:crypto';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { decryptAesGcm, encryptAesGcm } from '../../common/security/crypto.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../queue/redis.service';
import { AuditService } from '../audit/audit.service';
import {
  DELETE_USER_CALENDAR_EVENT_LINKS_SQL,
  DISCONNECT_GOOGLE_CALENDAR_SQL,
  FIND_CALENDAR_CONNECTION_BY_USER_SQL,
  INSERT_CALENDAR_CONNECTION_SQL,
  SAVE_GOOGLE_CALENDAR_TOKENS_SQL,
  UPDATE_GOOGLE_ACCESS_TOKEN_SQL,
  UPDATE_GOOGLE_SYNC_RESULT_SQL,
  UPDATE_GOOGLE_SYNC_SETTINGS_SQL,
} from './calendar.queries';
import type {
  CalendarGoogleConnectUrlView,
  UserCalendarConnectionRow,
} from './calendar.types';

const GOOGLE_CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

interface CalendarOAuthState {
  userId: string;
  returnPath: string;
  createdAt: number;
}

interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

/**
 * Fondasi OAuth 2.0 Google Calendar API (Tahap 2 — siap langsung diaktifkan lewat
 * `GOOGLE_CALENDAR_SYNC_ENABLED=true` begitu verifikasi Sensitive Scope Google Cloud disetujui).
 * Token disimpan terenkripsi AES-256-GCM dan dipisahkan dari alur Login Google biasa.
 */
@Injectable()
export class GoogleCalendarOAuthService {
  private readonly logger = new Logger(GoogleCalendarOAuthService.name);
  private readonly fallbackStateStore = new Map<
    string,
    { payload: CalendarOAuthState; expiresAt: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  isFeatureEnabled(): boolean {
    return Boolean(this.config.get('GOOGLE_CALENDAR_SYNC_ENABLED'));
  }

  isOAuthConfigured(): boolean {
    return Boolean(
      this.config.get('GOOGLE_CLIENT_ID')?.trim() &&
        this.config.get('GOOGLE_CLIENT_SECRET')?.trim(),
    );
  }

  getRedirectUri(): string {
    const explicit = this.config.get('GOOGLE_CALENDAR_REDIRECT_URI')?.trim();
    if (explicit) return explicit;
    const base =
      this.config.get('APP_PUBLIC_URL')?.trim() ||
      this.config.get('WEB_BASE_URL') ||
      'http://localhost:3000';
    return `${base.replace(/\/$/, '')}/me/calendar/google/callback`;
  }

  private async saveState(state: string, payload: CalendarOAuthState): Promise<void> {
    const key = `cal:oauth:google:state:${state}`;
    try {
      await this.redis.cacheClient.set(key, JSON.stringify(payload), 'EX', 600);
    } catch {
      const now = Date.now();
      for (const [k, v] of this.fallbackStateStore.entries()) {
        if (v.expiresAt < now) this.fallbackStateStore.delete(k);
      }
      this.fallbackStateStore.set(key, { payload, expiresAt: now + 600_000 });
    }
  }

  private async consumeState(state: string): Promise<CalendarOAuthState | null> {
    const key = `cal:oauth:google:state:${state}`;
    try {
      const raw = await this.redis.cacheClient.get(key);
      if (raw) {
        await this.redis.cacheClient.del(key);
        return JSON.parse(raw) as CalendarOAuthState;
      }
    } catch {
      // fallback ke memori lokal bila Redis cache sementara tidak tersedia
    }
    const local = this.fallbackStateStore.get(key);
    this.fallbackStateStore.delete(key);
    if (!local || local.expiresAt < Date.now()) return null;
    return local.payload;
  }

  async ensureConnectionRow(userId: string): Promise<UserCalendarConnectionRow> {
    const existing = await this.prisma.queryGlobal<UserCalendarConnectionRow>(
      FIND_CALENDAR_CONNECTION_BY_USER_SQL,
      [userId],
    );
    if (existing.rows[0]) {
      return existing.rows[0];
    }
    const feedToken = crypto.randomBytes(32).toString('base64url');
    const inserted = await this.prisma.queryGlobal<UserCalendarConnectionRow>(
      INSERT_CALENDAR_CONNECTION_SQL,
      [userId, feedToken],
    );
    if (inserted.rows[0]) {
      return inserted.rows[0];
    }
    const reread = await this.prisma.queryGlobal<UserCalendarConnectionRow>(
      FIND_CALENDAR_CONNECTION_BY_USER_SQL,
      [userId],
    );
    if (!reread.rows[0]) {
      throw new Error('Gagal membuat profil koneksi kalender pengguna.');
    }
    return reread.rows[0];
  }

  async getConnectUrl(
    auth: AuthContext,
    returnPath?: string,
  ): Promise<CalendarGoogleConnectUrlView> {
    const redirectUri = this.getRedirectUri();
    const enabled = this.isFeatureEnabled();
    const configured = this.isOAuthConfigured();

    if (!enabled) {
      return {
        enabled: false,
        configured,
        authorization_url: null,
        redirect_uri: redirectUri,
        message:
          'Sinkronisasi real-time Google Calendar API (Tahap 2) sedang menunggu aktivasi pasca verifikasi Google Cloud. Gunakan Langganan Feed Kalender (.ics) yang sudah aktif sekarang.',
      };
    }

    if (!configured) {
      return {
        enabled: true,
        configured: false,
        authorization_url: null,
        redirect_uri: redirectUri,
        message: 'GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET belum dikonfigurasi di server.',
      };
    }

    const safeReturn =
      returnPath && returnPath.startsWith('/') && !returnPath.startsWith('//')
        ? returnPath
        : auth.principalType === 'PORTAL_CUSTOMER'
          ? '/portal'
          : '/me/security';

    const state = crypto.randomBytes(24).toString('base64url');
    await this.saveState(state, {
      userId: auth.userId,
      returnPath: safeReturn,
      createdAt: Date.now(),
    });

    const params = new URLSearchParams({
      client_id: this.config.get('GOOGLE_CLIENT_ID')!.trim(),
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: GOOGLE_CALENDAR_SCOPES,
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    });

    return {
      enabled: true,
      configured: true,
      authorization_url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      redirect_uri: redirectUri,
    };
  }

  async handleCallback(
    auth: AuthContext,
    params: { code: string; state: string },
    correlationId?: string,
  ): Promise<{ connected: boolean; google_email: string | null; return_path: string }> {
    if (!this.isFeatureEnabled() || !this.isOAuthConfigured()) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Integrasi real-time Google Calendar API belum diaktifkan pada server ini.',
      });
    }

    const storedState = await this.consumeState(params.state);
    if (!storedState || storedState.userId !== auth.userId) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message:
          'State otorisasi Google Calendar tidak valid atau telah kedaluwarsa. Ulangi proses hubungkan kalender.',
      });
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: params.code,
        client_id: this.config.get('GOOGLE_CLIENT_ID')!.trim(),
        client_secret: this.config.get('GOOGLE_CLIENT_SECRET')!.trim(),
        redirect_uri: this.getRedirectUri(),
        grant_type: 'authorization_code',
      }),
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as GoogleTokenResponse;
    if (!tokenRes.ok || !tokenJson.access_token) {
      this.logger.warn(
        { status: tokenRes.status, error: tokenJson.error },
        'Penukaran kode OAuth Google Calendar gagal',
      );
      throw new DomainException({
        status: HttpStatus.BAD_GATEWAY,
        code: 'DEPENDENCY_UNAVAILABLE',
        message: 'Gagal menukar kode otorisasi Google Calendar. Silakan coba hubungkan ulang.',
      });
    }

    let googleEmail: string | null = null;
    try {
      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { authorization: `Bearer ${tokenJson.access_token}` },
      });
      if (userInfoRes.ok) {
        const info = (await userInfoRes.json()) as { email?: string };
        googleEmail = info.email?.trim() || null;
      }
    } catch {
      googleEmail = null;
    }

    await this.ensureConnectionRow(auth.userId);
    const masterKey = this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64');
    const accessEnc = encryptAesGcm(tokenJson.access_token, masterKey);
    const refreshEnc = tokenJson.refresh_token
      ? encryptAesGcm(tokenJson.refresh_token, masterKey)
      : null;
    const expiresAt = new Date(Date.now() + Math.max(60, tokenJson.expires_in ?? 3500) * 1000);

    await this.prisma.queryGlobal(SAVE_GOOGLE_CALENDAR_TOKENS_SQL, [
      auth.userId,
      googleEmail,
      'primary',
      accessEnc,
      refreshEnc,
      expiresAt,
      tokenJson.scope ?? GOOGLE_CALENDAR_SCOPES,
    ]);

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      action: 'calendar.google.connected',
      resourceType: 'UserCalendarConnection',
      resourceId: auth.userId,
      outcome: 'SUCCESS',
      correlationId,
      metadata: { google_email: googleEmail },
    });

    return {
      connected: true,
      google_email: googleEmail,
      return_path: storedState.returnPath,
    };
  }

  async updateSyncSettings(
    auth: AuthContext,
    syncEnabled: boolean,
    googleCalendarId?: string,
  ): Promise<UserCalendarConnectionRow> {
    await this.ensureConnectionRow(auth.userId);
    const res = await this.prisma.queryGlobal<UserCalendarConnectionRow>(
      UPDATE_GOOGLE_SYNC_SETTINGS_SQL,
      [auth.userId, syncEnabled, googleCalendarId?.trim() ?? null],
    );
    return res.rows[0]!;
  }

  async disconnect(auth: AuthContext, correlationId?: string): Promise<void> {
    const existing = await this.prisma.queryGlobal<UserCalendarConnectionRow>(
      FIND_CALENDAR_CONNECTION_BY_USER_SQL,
      [auth.userId],
    );
    const row = existing.rows[0];
    if (row?.google_refresh_token_encrypted || row?.google_access_token_encrypted) {
      try {
        const masterKey = this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64');
        const tokenToRevoke = row.google_refresh_token_encrypted
          ? decryptAesGcm(row.google_refresh_token_encrypted, masterKey)
          : decryptAesGcm(row.google_access_token_encrypted!, masterKey);
        await fetch('https://oauth2.googleapis.com/revoke', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token: tokenToRevoke }),
        }).catch(() => undefined);
      } catch {
        // tetap bersihkan koneksi lokal meskipun revoke Google gagal
      }
    }

    await this.prisma.queryGlobal(DISCONNECT_GOOGLE_CALENDAR_SQL, [auth.userId]);
    await this.prisma.queryGlobal(DELETE_USER_CALENDAR_EVENT_LINKS_SQL, [auth.userId]);

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      action: 'calendar.google.disconnected',
      resourceType: 'UserCalendarConnection',
      resourceId: auth.userId,
      outcome: 'SUCCESS',
      correlationId,
    });
  }

  /**
   * Memperoleh access token Google Calendar yang masih berlaku (otomatis refresh memakai refresh_token bila mendekati kedaluwarsa).
   */
  async getValidAccessToken(userId: string): Promise<{
    accessToken: string;
    calendarId: string;
  } | null> {
    if (!this.isFeatureEnabled() || !this.isOAuthConfigured()) {
      return null;
    }

    const res = await this.prisma.queryGlobal<UserCalendarConnectionRow>(
      FIND_CALENDAR_CONNECTION_BY_USER_SQL,
      [userId],
    );
    const conn = res.rows[0];
    if (!conn || !conn.google_connected || !conn.sync_enabled) {
      return null;
    }

    const masterKey = this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64');
    const nowPlusBuffer = Date.now() + 2 * 60 * 1000;
    if (
      conn.google_access_token_encrypted &&
      conn.google_token_expires_at &&
      conn.google_token_expires_at.getTime() > nowPlusBuffer
    ) {
      return {
        accessToken: decryptAesGcm(conn.google_access_token_encrypted, masterKey),
        calendarId: conn.google_calendar_id || 'primary',
      };
    }

    if (!conn.google_refresh_token_encrypted) {
      await this.prisma.queryGlobal(UPDATE_GOOGLE_SYNC_RESULT_SQL, [
        userId,
        'Refresh token Google Calendar tidak tersedia. Silakan hubungkan ulang kalender Anda.',
      ]);
      return null;
    }

    const refreshToken = decryptAesGcm(conn.google_refresh_token_encrypted, masterKey);
    const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.config.get('GOOGLE_CLIENT_ID')!.trim(),
        client_secret: this.config.get('GOOGLE_CLIENT_SECRET')!.trim(),
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    });

    const json = (await refreshRes.json().catch(() => ({}))) as GoogleTokenResponse;
    if (!refreshRes.ok || !json.access_token) {
      const errMsg =
        json.error === 'invalid_grant'
          ? 'Akses Google Calendar dicabut atau kedaluwarsa. Hubungkan ulang di pengaturan.'
          : 'Gagal memperbarui token Google Calendar.';
      await this.prisma.queryGlobal(UPDATE_GOOGLE_SYNC_RESULT_SQL, [userId, errMsg]);
      return null;
    }

    const nextAccessEnc = encryptAesGcm(json.access_token, masterKey);
    const nextExpiresAt = new Date(Date.now() + Math.max(60, json.expires_in ?? 3500) * 1000);
    await this.prisma.queryGlobal(UPDATE_GOOGLE_ACCESS_TOKEN_SQL, [
      userId,
      nextAccessEnc,
      nextExpiresAt,
    ]);

    return {
      accessToken: json.access_token,
      calendarId: conn.google_calendar_id || 'primary',
    };
  }
}
