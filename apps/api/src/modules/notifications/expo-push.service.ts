import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';

const EXPO_PUSH_ENDPOINT = 'https://exp.host/--/api/v2/push/send';
const EXPO_PUSH_CHUNK_SIZE = 100;
const EXPO_PUSH_TIMEOUT_MS = 8_000;
const EXPO_PUSH_TOKEN_REGEX = /^Expo(?:nent)?PushToken\[[^\]]+\]$/;

export type ExpoPushCategory =
  | 'mentions_replies'
  | 'reactions_follows'
  | 'following_posts'
  | 'articles'
  | 'lost_pet'
  | 'transactional';

export interface SendExpoPushParams {
  userIds: string[];
  title: string;
  body: string;
  data?: Record<string, unknown>;
  category: ExpoPushCategory;
}

export interface SendExpoPushResult {
  attempted: number;
  sent: number;
  deactivated: number;
}

interface ExpoTicketItem {
  status?: string;
  id?: string;
  message?: string;
  details?: {
    error?: string;
  };
}

interface ExpoPushApiResponse {
  data?: ExpoTicketItem[];
}

export function isValidExpoPushToken(token: string): boolean {
  return typeof token === 'string' && EXPO_PUSH_TOKEN_REGEX.test(token);
}

function buildPreferenceFilterSql(category: ExpoPushCategory): string {
  switch (category) {
    case 'mentions_replies':
      return 'COALESCE(p.push_mentions_replies, true) = true';
    case 'reactions_follows':
      return 'COALESCE(p.push_reactions_follows, false) = true';
    case 'following_posts':
      return 'COALESCE(p.push_following_posts, true) = true';
    case 'articles':
      return 'COALESCE(p.push_articles, true) = true';
    case 'lost_pet':
      return 'COALESCE(p.lost_pet_alerts_enabled, false) = true AND COALESCE(p.lost_pet_push_enabled, true) = true';
    case 'transactional':
      return 'COALESCE(p.push_transactional, true) = true';
  }
}

/**
 * Pengirim Push Notification mobile via Expo Push API.
 * Selalu bersifat fail-open (tidak pernah melempar error ke caller) dan otomatis
 * menonaktifkan token perangkat yang melaporkan `DeviceNotRegistered`.
 */
@Injectable()
export class ExpoPushService {
  private readonly logger = new Logger(ExpoPushService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async sendToUsers(params: SendExpoPushParams): Promise<SendExpoPushResult> {
    const uniqueUserIds = [
      ...new Set(params.userIds.map((id) => id?.trim()).filter((id): id is string => Boolean(id))),
    ];
    if (uniqueUserIds.length === 0) {
      return { attempted: 0, sent: 0, deactivated: 0 };
    }

    let attempted = 0;
    let sent = 0;
    let deactivated = 0;

    try {
      const prefClause = buildPreferenceFilterSql(params.category);
      const tokenRes = await this.prisma.queryGlobal<{ push_token: string }>(
        `SELECT DISTINCT t.push_token
         FROM user_device_tokens t
         LEFT JOIN user_social_notification_preferences p
           ON p.user_id = t.user_id
         WHERE t.provider = 'EXPO'
           AND t.is_active = true
           AND t.user_id = ANY($1::uuid[])
           AND ${prefClause}`,
        [uniqueUserIds],
      );

      const validTokens = [
        ...new Set(
          tokenRes.rows
            .map((r) => (typeof r.push_token === 'string' ? r.push_token.trim() : ''))
            .filter((token) => isValidExpoPushToken(token)),
        ),
      ];

      if (validTokens.length === 0) {
        return { attempted: 0, sent: 0, deactivated: 0 };
      }

      attempted = validTokens.length;

      if (this.config.get('NODE_ENV') === 'test' || process.env['EXPO_PUSH_DISABLED'] === 'true') {
        return { attempted, sent: 0, deactivated: 0 };
      }

      const accessToken = process.env['EXPO_ACCESS_TOKEN']?.trim();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      };

      const title = params.title.trim().slice(0, 120);
      const body = params.body.trim().slice(0, 240);
      const data = params.data ?? {};
      const invalidTokens: string[] = [];

      for (let i = 0; i < validTokens.length; i += EXPO_PUSH_CHUNK_SIZE) {
        const chunkTokens = validTokens.slice(i, i + EXPO_PUSH_CHUNK_SIZE);
        const payload = chunkTokens.map((to) => ({
          to,
          sound: 'default',
          title,
          body,
          data,
        }));

        try {
          const response = await fetch(EXPO_PUSH_ENDPOINT, {
            method: 'POST',
            headers,
            signal: AbortSignal.timeout(EXPO_PUSH_TIMEOUT_MS),
            body: JSON.stringify(payload),
          });

          if (!response.ok) {
            this.logger.warn(
              { status: response.status, category: params.category, chunkSize: chunkTokens.length },
              'Expo Push API mengembalikan status non-OK',
            );
            continue;
          }

          const json = (await response.json()) as ExpoPushApiResponse;
          const tickets = Array.isArray(json?.data) ? json.data : [];

          for (let idx = 0; idx < tickets.length; idx++) {
            const ticket = tickets[idx];
            if (!ticket) continue;
            if (ticket.status === 'ok') {
              sent += 1;
            } else if (
              ticket.status === 'error' &&
              ticket.details?.error === 'DeviceNotRegistered'
            ) {
              const badToken = chunkTokens[idx];
              if (badToken) {
                invalidTokens.push(badToken);
              }
            }
          }
        } catch (chunkErr) {
          this.logger.warn(
            {
              err: chunkErr instanceof Error ? chunkErr.message : String(chunkErr),
              category: params.category,
              chunkSize: chunkTokens.length,
            },
            'Gagal mengirim batch push notification ke Expo',
          );
        }
      }

      if (invalidTokens.length > 0) {
        const uniqueInvalid = [...new Set(invalidTokens)];
        try {
          const upd = await this.prisma.queryGlobal(
            `UPDATE user_device_tokens
             SET is_active = false, updated_at = NOW()
             WHERE push_token = ANY($1::text[])`,
            [uniqueInvalid],
          );
          deactivated = upd.rowCount ?? uniqueInvalid.length;
        } catch (deactivateErr) {
          this.logger.warn(
            {
              err: deactivateErr instanceof Error ? deactivateErr.message : String(deactivateErr),
              count: uniqueInvalid.length,
            },
            'Gagal menonaktifkan Expo push token yang sudah tidak terdaftar',
          );
        }
      }

      return { attempted, sent, deactivated };
    } catch (err) {
      this.logger.warn(
        {
          err: err instanceof Error ? err.message : String(err),
          category: params.category,
        },
        'ExpoPushService.sendToUsers gagal (fail-open)',
      );
      return { attempted, sent, deactivated };
    }
  }
}
