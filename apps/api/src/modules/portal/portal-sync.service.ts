import { Injectable, Logger } from '@nestjs/common';
import { normalizeIndonesianPhone } from '../../common/utils/phone-normalize.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';

export interface ClaimCustomersForVerifiedUserParams {
  userId: string;
  email?: string | null;
  emailVerified?: boolean;
  phone?: string | null;
  phoneVerified?: boolean;
  correlationId?: string;
}

export interface ClaimCustomersForVerifiedUserResult {
  newlyLinkedIds: string[];
  totalLinked: number;
}

const CLAIM_CUSTOMERS_BY_VERIFIED_IDENTITY_SQL = `
  UPDATE customers
  SET portal_user_id = $1::uuid, updated_at = NOW()
  WHERE portal_user_id IS NULL
    AND deleted_at IS NULL
    AND is_pseudonymized = false
    AND (
      (
        $2::text IS NOT NULL
        AND email IS NOT NULL
        AND LOWER(email) = LOWER($2::text)
      )
      OR (
        $3::text IS NOT NULL
        AND (
          phone_normalized = $3::text
          OR phone = $3::text
          OR ($4::text IS NOT NULL AND phone = $4::text)
        )
      )
    )
  RETURNING id, organization_id
`;

const COUNT_LINKED_CUSTOMERS_FOR_USER_SQL = `
  SELECT COUNT(*)::int AS cnt
  FROM customers
  WHERE portal_user_id = $1::uuid AND deleted_at IS NULL
`;

/**
 * Layanan sinkronisasi permanen antara akun pengguna Portal (`users`) dan rekaman pelanggan klinik
 * (`customers.portal_user_id`) secara aman sesuai UU PDP — hanya menautkan identitas yang sudah terverifikasi.
 */
@Injectable()
export class PortalSyncService {
  private readonly logger = new Logger(PortalSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async claimCustomersForVerifiedUser(
    params: ClaimCustomersForVerifiedUserParams,
  ): Promise<ClaimCustomersForVerifiedUserResult> {
    const verifiedEmail =
      params.emailVerified && params.email?.trim() ? params.email.trim().toLowerCase() : null;
    const rawVerifiedPhone =
      params.phoneVerified && params.phone?.trim() ? params.phone.trim() : null;
    const normalizedPhone = rawVerifiedPhone ? normalizeIndonesianPhone(rawVerifiedPhone) : null;

    if (!verifiedEmail && !normalizedPhone) {
      return { newlyLinkedIds: [], totalLinked: 0 };
    }

    const result = await this.prisma.withPortalUserTransaction(
      {
        userId: params.userId,
        email: verifiedEmail,
        phone: normalizedPhone,
      },
      async (client) => {
        const updated = await client.query<{ id: string; organization_id: string }>(
          CLAIM_CUSTOMERS_BY_VERIFIED_IDENTITY_SQL,
          [params.userId, verifiedEmail, normalizedPhone, rawVerifiedPhone],
        );
        const countRes = await client.query<{ cnt: number }>(COUNT_LINKED_CUSTOMERS_FOR_USER_SQL, [
          params.userId,
        ]);
        return {
          newlyLinkedIds: updated.rows.map((r) => r.id),
          totalLinked: Number(countRes.rows[0]?.cnt ?? 0),
        };
      },
    );

    if (result.newlyLinkedIds.length > 0) {
      await this.audit.recordBestEffort({
        actorUserId: params.userId,
        action: 'PORTAL_CUSTOMERS_AUTO_CLAIMED',
        resourceType: 'User',
        resourceId: params.userId,
        outcome: 'SUCCESS',
        correlationId: params.correlationId,
        metadata: {
          newly_linked_count: result.newlyLinkedIds.length,
          total_linked_customers: result.totalLinked,
          matched_by_email: Boolean(verifiedEmail),
          matched_by_phone: Boolean(normalizedPhone),
        },
      });
    }

    return result;
  }

  /**
   * Versi non-blocking untuk dipanggil di akhir flow autentikasi (verifyEmail / Google OAuth)
   * agar gangguan sinkronisasi tidak pernah memblokir proses masuk pengguna.
   */
  async claimCustomersForVerifiedUserBestEffort(
    params: ClaimCustomersForVerifiedUserParams,
  ): Promise<ClaimCustomersForVerifiedUserResult> {
    try {
      return await this.claimCustomersForVerifiedUser(params);
    } catch (error) {
      this.logger.warn(
        {
          userId: params.userId,
          err: error instanceof Error ? error.message : String(error),
        },
        'Auto-claim pelanggan klinik untuk pengguna terverifikasi gagal (non-blocking)',
      );
      return { newlyLinkedIds: [], totalLinked: 0 };
    }
  }
}
