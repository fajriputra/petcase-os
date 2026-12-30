import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type {
  CreateVoucherDto,
  RedeemLoyaltyPointsDto,
  UpdateVoucherDto,
  UpsertLoyaltyProgramDto,
  ValidateVoucherDto,
} from './finance.dto';
import type {
  CountCustomerVoucherRedemptionsRow,
  EvaluateVoucherInTxQueryRow,
  EvaluateVoucherInTxQueryRow2,
  GetCustomerLoyaltyQueryRow,
  GetCustomerLoyaltyQueryRow2,
  ListVouchersQueryRow,
  LookupMemberCardQueryRow,
  LoyaltyProgramView,
  LoyaltyTierConfig,
  MemberCardLookupView,
  PromoVoucherView,
  RedeemPointsQueryRow,
  VoucherDeleteResultView,
  VoucherLockQueryRow,
  VoucherUsageCheckRow,
} from './finance.types';
import {
  assertValidVoucherPayload,
  formatMoneyScaled,
  normalizeAndValidateLoyaltyProgram,
  parseMoneyScaled,
} from './finance.validators';
import {
  CHECK_VOUCHER_USAGE_REFERENCES_SQL,
  COUNT_CUSTOMER_VOUCHER_REDEMPTIONS_SQL,
  CREATE_VOUCHER_INSERT_PROMO_VOUCHERS_SQL,
  DEACTIVATE_VOUCHER_SQL,
  DELETE_VOUCHER_SQL,
  EVALUATE_VOUCHER_IN_TX_SELECT_SQL,
  GET_CUSTOMER_LOYALTY_SELECT_CUSTOMERS_SQL,
  GET_CUSTOMER_LOYALTY_SELECT_LOYALTY_POINT_LEDGERS_SQL,
  GET_PROGRAM_SELECT_LOYALTY_PROGRAMS_SQL,
  LOAD_VOUCHER_BY_ID_SQL,
  LOOKUP_MEMBER_BY_QR_OR_CODE_SQL,
  REDEEM_POINTS_INSERT_LOYALTY_POINT_LEDGERS_SQL,
  REDEEM_POINTS_SELECT_CUSTOMERS_SQL,
  REDEEM_POINTS_UPDATE_CUSTOMERS_SQL,
  SELECT_VOUCHER_FOR_UPDATE_SQL,
  UPDATE_VOUCHER_SQL,
  UPSERT_PROGRAM_INSERT_LOYALTY_PROGRAMS_SQL,
  VERIFY_ORG_BRANCH_EXISTS_SQL,
  buildEvaluateVoucherInTxSELECTPromoVouchersSql,
  buildListVouchersSql,
} from './loyalty.queries';

const DEFAULT_LOYALTY_TIERS: readonly LoyaltyTierConfig[] = [
  {
    code: 'BRONZE',
    name: 'Bronze',
    min_points: 0,
    discount_percent: 0,
    perk_label: 'Member reguler',
  },
  {
    code: 'SILVER',
    name: 'Silver',
    min_points: 100,
    discount_percent: 5,
    perk_label: 'Diskon 5% POS & prioritas antrean',
  },
  {
    code: 'GOLD',
    name: 'Gold',
    min_points: 300,
    discount_percent: 10,
    perk_label: 'Diskon 10% POS & gratis potong kuku',
  },
  {
    code: 'PLATINUM',
    name: 'Platinum',
    min_points: 750,
    discount_percent: 15,
    perk_label: 'Diskon 15% POS & VIP check-in',
  },
];

export function resolveTierForPoints(
  points: number,
  rawTiers: unknown,
): { tier: LoyaltyTierConfig; nextTier: LoyaltyTierConfig | null } {
  const parsed: LoyaltyTierConfig[] =
    Array.isArray(rawTiers) && rawTiers.length > 0
      ? rawTiers
          .filter((item): item is LoyaltyTierConfig => Boolean(item && typeof item === 'object'))
          .map((t) => ({
            code: String(t.code || 'BRONZE').toUpperCase(),
            name: String(t.name || t.code || 'Bronze'),
            min_points: Number(t.min_points) || 0,
            discount_percent: Math.max(0, Math.min(50, Number(t.discount_percent) || 0)),
            perk_label: t.perk_label ? String(t.perk_label) : undefined,
          }))
          .sort((a, b) => a.min_points - b.min_points)
      : [...DEFAULT_LOYALTY_TIERS];

  let current = parsed[0]!;
  let next: LoyaltyTierConfig | null = null;
  for (let i = 0; i < parsed.length; i++) {
    const candidate = parsed[i]!;
    if (points >= candidate.min_points) {
      current = candidate;
      next = parsed[i + 1] ?? null;
    }
  }
  return { tier: current, nextTier: next };
}

@Injectable()
export class LoyaltyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: AuthCacheService,
    private readonly audit: AuditService,
  ) {}

  async listVouchers(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<{ items: PromoVoucherView[] } | EnvelopedPayload<{ items: PromoVoucherView[] }>> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['pv.organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;
      if (query.q?.trim()) {
        conds.push(
          `(pv.code ILIKE $${idx} OR pv.name ILIKE $${idx} OR COALESCE(b.name, '') ILIKE $${idx})`,
        );
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }
      const { rows, meta } = await queryPaginatedRows<ListVouchersQueryRow>(
        client,
        buildListVouchersSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      const items = rows.map((r) => ({
        ...r,
        starts_at: r.starts_at.toISOString(),
        ends_at: r.ends_at.toISOString(),
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createVoucher(
    auth: AuthContext,
    dto: CreateVoucherDto,
    correlationId?: string,
  ): Promise<PromoVoucherView> {
    const orgId = auth.organizationId as string;
    const code = dto.code.trim();
    const name = dto.name.trim();
    const maxDiscountAmount = dto.max_discount_amount?.trim() || null;
    const minOrderAmount = dto.min_order_amount?.trim() || null;

    assertValidVoucherPayload({
      code,
      name,
      discountType: dto.discount_type,
      discountValue: dto.discount_value,
      maxDiscountAmount,
      minOrderAmount,
      usageLimitTotal: dto.usage_limit_total ?? null,
      usageLimitPerCustomer: dto.usage_limit_per_customer ?? null,
      startsAt: dto.starts_at,
      endsAt: dto.ends_at,
    });

    const created = await this.prisma.withTenantTransaction(orgId, async (client) => {
      if (dto.branch_id) {
        const bRes = await client.query<{ id: string }>(VERIFY_ORG_BRANCH_EXISTS_SQL, [
          dto.branch_id,
          orgId,
        ]);
        if (!bRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Cabang yang dipilih tidak ditemukan pada bisnis ini.',
          });
        }
      }

      let insertedId: string;
      try {
        const res = await client.query<ListVouchersQueryRow>(
          CREATE_VOUCHER_INSERT_PROMO_VOUCHERS_SQL,
          [
            orgId,
            dto.branch_id ?? null,
            // Pertahankan huruf besar/kecil kode sesuai yang ditentukan pemilik bisnis
            code,
            name,
            dto.discount_type,
            dto.discount_value,
            dto.discount_type === 'PERCENTAGE' ? maxDiscountAmount : null,
            minOrderAmount,
            dto.usage_limit_total ?? null,
            dto.usage_limit_per_customer ?? null,
            dto.starts_at,
            dto.ends_at,
          ],
        );
        insertedId = res.rows[0]!.id;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Kode voucher sudah digunakan.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: dto.branch_id ?? auth.activeBranchId ?? undefined,
        actorUserId: auth.userId,
        action: 'voucher.created',
        resourceType: 'PROMO_VOUCHER',
        resourceId: insertedId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { code, discount_type: dto.discount_type, discount_value: dto.discount_value },
      });

      const loaded = await client.query<ListVouchersQueryRow>(LOAD_VOUCHER_BY_ID_SQL, [
        insertedId,
        orgId,
      ]);
      const r = loaded.rows[0]!;
      return {
        ...r,
        starts_at: r.starts_at.toISOString(),
        ends_at: r.ends_at.toISOString(),
      };
    });
    await this.cache.deleteKey('public:promos:all:v1');
    return created;
  }

  async updateVoucher(
    auth: AuthContext,
    voucherId: string,
    dto: UpdateVoucherDto,
    correlationId?: string,
  ): Promise<PromoVoucherView> {
    const orgId = auth.organizationId as string;

    const updated = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<VoucherLockQueryRow>(SELECT_VOUCHER_FOR_UPDATE_SQL, [
        voucherId,
        orgId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Voucher promo tidak ditemukan.',
        });
      }

      const nextCode = dto.code !== undefined ? dto.code.trim() : existing.code;
      const nextDiscountType =
        dto.discount_type !== undefined ? dto.discount_type : existing.discount_type;
      const nextLimitTotal =
        dto.usage_limit_total !== undefined ? dto.usage_limit_total : existing.usage_limit_total;

      if (existing.usage_count > 0) {
        if (dto.code !== undefined && nextCode !== existing.code) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Kode voucher yang sudah pernah digunakan tidak dapat diubah.',
          });
        }
        if (dto.discount_type !== undefined && nextDiscountType !== existing.discount_type) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Tipe diskon voucher yang sudah pernah digunakan tidak dapat diubah.',
          });
        }
        if (nextLimitTotal !== null && nextLimitTotal < existing.usage_count) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: `Kuota total tidak boleh lebih kecil dari jumlah pemakaian saat ini (${existing.usage_count}).`,
          });
        }
      }

      const nextBranchId = dto.branch_id !== undefined ? dto.branch_id : existing.branch_id;
      const nextName = dto.name !== undefined ? dto.name.trim() : existing.name;
      const nextDiscountValue =
        dto.discount_value !== undefined ? dto.discount_value.trim() : existing.discount_value;
      const rawMaxDiscount =
        dto.max_discount_amount !== undefined
          ? dto.max_discount_amount?.trim() || null
          : existing.max_discount_amount;
      const nextMaxDiscount = nextDiscountType === 'PERCENTAGE' ? rawMaxDiscount : null;
      const nextMinOrder =
        dto.min_order_amount !== undefined
          ? dto.min_order_amount?.trim() || null
          : existing.min_order_amount;
      const nextLimitPerCustomer =
        dto.usage_limit_per_customer !== undefined
          ? dto.usage_limit_per_customer
          : existing.usage_limit_per_customer;
      const nextStartsAt =
        dto.starts_at !== undefined ? dto.starts_at : existing.starts_at.toISOString();
      const nextEndsAt = dto.ends_at !== undefined ? dto.ends_at : existing.ends_at.toISOString();
      const nextIsActive = dto.is_active !== undefined ? dto.is_active : existing.is_active;

      assertValidVoucherPayload({
        code: nextCode,
        name: nextName,
        discountType: nextDiscountType,
        discountValue: nextDiscountValue,
        maxDiscountAmount: nextMaxDiscount,
        minOrderAmount: nextMinOrder,
        usageLimitTotal: nextLimitTotal,
        usageLimitPerCustomer: nextLimitPerCustomer,
        startsAt: nextStartsAt,
        endsAt: nextEndsAt,
      });

      if (nextBranchId) {
        const bRes = await client.query<{ id: string }>(VERIFY_ORG_BRANCH_EXISTS_SQL, [
          nextBranchId,
          orgId,
        ]);
        if (!bRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Cabang yang dipilih tidak ditemukan pada bisnis ini.',
          });
        }
      }

      try {
        await client.query(UPDATE_VOUCHER_SQL, [
          voucherId,
          orgId,
          nextBranchId,
          nextCode,
          nextName,
          nextDiscountType,
          nextDiscountValue,
          nextMaxDiscount,
          nextMinOrder,
          nextLimitTotal,
          nextLimitPerCustomer,
          nextStartsAt,
          nextEndsAt,
          nextIsActive,
        ]);
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Kode voucher sudah digunakan.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: nextBranchId ?? auth.activeBranchId ?? undefined,
        actorUserId: auth.userId,
        action: 'voucher.updated',
        resourceType: 'PROMO_VOUCHER',
        resourceId: voucherId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { code: nextCode, is_active: nextIsActive },
      });

      const loaded = await client.query<ListVouchersQueryRow>(LOAD_VOUCHER_BY_ID_SQL, [
        voucherId,
        orgId,
      ]);
      const r = loaded.rows[0]!;
      return {
        ...r,
        starts_at: r.starts_at.toISOString(),
        ends_at: r.ends_at.toISOString(),
      };
    });

    await this.cache.deleteKey('public:promos:all:v1');
    return updated;
  }

  async deleteVoucher(
    auth: AuthContext,
    voucherId: string,
    correlationId?: string,
  ): Promise<VoucherDeleteResultView> {
    const orgId = auth.organizationId as string;

    const result = await this.prisma.withTenantTransaction<VoucherDeleteResultView>(
      orgId,
      async (client) => {
        const existingRes = await client.query<VoucherLockQueryRow>(
          SELECT_VOUCHER_FOR_UPDATE_SQL,
          [voucherId, orgId],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Voucher promo tidak ditemukan.',
          });
        }

        const refRes = await client.query<VoucherUsageCheckRow>(
          CHECK_VOUCHER_USAGE_REFERENCES_SQL,
          [orgId, voucherId],
        );
        const refs = refRes.rows[0];
        const isUsed =
          existing.usage_count > 0 ||
          Boolean(refs?.has_redemptions) ||
          Boolean(refs?.has_storefront_orders);

        if (!isUsed) {
          await client.query(DELETE_VOUCHER_SQL, [voucherId, orgId]);
          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId: existing.branch_id ?? auth.activeBranchId ?? undefined,
            actorUserId: auth.userId,
            action: 'voucher.deleted',
            resourceType: 'PROMO_VOUCHER',
            resourceId: voucherId,
            outcome: 'SUCCESS',
            correlationId,
            metadata: { code: existing.code },
          });
          return { id: voucherId, action: 'DELETED' };
        }

        await client.query(DEACTIVATE_VOUCHER_SQL, [voucherId, orgId]);
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: existing.branch_id ?? auth.activeBranchId ?? undefined,
          actorUserId: auth.userId,
          action: 'voucher.deactivated',
          resourceType: 'PROMO_VOUCHER',
          resourceId: voucherId,
          outcome: 'SUCCESS',
          correlationId,
          metadata: { code: existing.code, usage_count: existing.usage_count },
        });
        return {
          id: voucherId,
          action: 'DEACTIVATED',
          message:
            'Voucher sudah pernah digunakan dalam transaksi sehingga dinonaktifkan agar histori nota tetap aman dan tidak dapat digunakan lagi.',
        };
      },
    );

    await this.cache.deleteKey('public:promos:all:v1');
    return result;
  }

  async validateVoucher(
    auth: AuthContext,
    dto: ValidateVoucherDto,
  ): Promise<{
    voucher_id: string;
    code: string;
    name: string;
    discount_type: string;
    discount_value: string;
    discount_applied: string;
  }> {
    const orgId = auth.organizationId as string;
    if (
      dto.branch_id &&
      auth.branchScopeMode === 'EXPLICIT' &&
      !auth.allowedBranchIds.includes(dto.branch_id)
    ) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message: 'Anda tidak memiliki akses ke cabang yang dipilih.',
      });
    }
    return this.prisma.withTenantTransaction(orgId, (client) =>
      this.evaluateVoucherInTx(
        client,
        orgId,
        dto.code,
        dto.order_subtotal,
        false,
        dto.branch_id ?? auth.activeBranchId ?? undefined,
        dto.customer_id,
      ),
    );
  }

  async evaluateVoucherInTx(
    client: PoolClient,
    orgId: string,
    code: string,
    orderSubtotal: string,
    lockForRedeem: boolean,
    branchId?: string,
    customerId?: string,
  ): Promise<{
    voucher_id: string;
    code: string;
    name: string;
    discount_type: string;
    discount_value: string;
    discount_applied: string;
  }> {
    const lockClause = lockForRedeem ? 'FOR UPDATE' : '';
    const res = await client.query<EvaluateVoucherInTxQueryRow>(
      buildEvaluateVoucherInTxSELECTPromoVouchersSql(lockClause),
      [orgId, code.trim()],
    );
    const v = res.rows[0];
    if (!v || !v.is_active || !v.within_window) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'VOUCHER_INVALID_OR_EXPIRED',
        message: 'Kode voucher tidak ditemukan, nonaktif, atau sudah melewati masa berlaku.',
      });
    }
    if (v.branch_id && v.branch_id !== branchId) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'VOUCHER_INVALID_OR_EXPIRED',
        message: 'Voucher promo ini hanya berlaku untuk cabang tertentu.',
      });
    }
    if (v.usage_limit_total !== null && v.usage_count >= v.usage_limit_total) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'VOUCHER_USAGE_LIMIT_REACHED',
        message: 'Kuota penggunaan voucher promo sudah habis.',
      });
    }
    if (v.usage_limit_per_customer !== null) {
      if (!customerId) {
        const message =
          'Voucher ini memiliki batas pemakaian per pelanggan. Pilih pelanggan atau pindai kartu member terlebih dahulu.';
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message,
          details: [
            {
              field: 'customer_id',
              code: 'CUSTOMER_REQUIRED_FOR_VOUCHER',
              message,
            },
          ],
        });
      }
      const usedRes = await client.query<CountCustomerVoucherRedemptionsRow>(
        COUNT_CUSTOMER_VOUCHER_REDEMPTIONS_SQL,
        [orgId, v.id, customerId],
      );
      if ((usedRes.rows[0]?.cnt ?? 0) >= v.usage_limit_per_customer) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'VOUCHER_USAGE_LIMIT_REACHED',
          message: 'Pelanggan ini sudah mencapai batas maksimal pemakaian voucher.',
        });
      }
    }

    // Hitung diskon secara eksak menggunakan NUMERIC PostgreSQL
    const calcRes = await client.query<EvaluateVoucherInTxQueryRow2>(
      EVALUATE_VOUCHER_IN_TX_SELECT_SQL,
      [orderSubtotal, v.min_order_amount, v.discount_type, v.discount_value, v.max_discount_amount],
    );
    const calc = calcRes.rows[0]!;
    if (!calc.meets_min) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'VOUCHER_INVALID_OR_EXPIRED',
        message: `Belanja minimum untuk voucher ini adalah ${v.min_order_amount}.`,
      });
    }
    return {
      voucher_id: v.id,
      code: v.code,
      name: v.name,
      discount_type: v.discount_type,
      discount_value: v.discount_value,
      discount_applied: calc.discount,
    };
  }

  async evaluateCustomerTierDiscountInTx(
    client: PoolClient,
    orgId: string,
    customerId: string,
    subtotalAfterVoucher: string,
  ): Promise<{ discountAmount: string; tierName: string | null; discountPercent: number }> {
    const [progRes, custRes] = await Promise.all([
      client.query<LoyaltyProgramView>(GET_PROGRAM_SELECT_LOYALTY_PROGRAMS_SQL, [orgId]),
      client.query<GetCustomerLoyaltyQueryRow>(GET_CUSTOMER_LOYALTY_SELECT_CUSTOMERS_SQL, [
        customerId,
        orgId,
      ]),
    ]);
    const prog = progRes.rows[0];
    const cust = custRes.rows[0];
    if (!prog || !prog.is_active || !cust) {
      return { discountAmount: '0.0000', tierName: null, discountPercent: 0 };
    }
    const { tier } = resolveTierForPoints(cust.loyalty_points_balance, prog.tiers_json);
    if (tier.discount_percent <= 0) {
      return { discountAmount: '0.0000', tierName: tier.name, discountPercent: 0 };
    }
    const baseScaled = parseMoneyScaled(subtotalAfterVoucher) ?? 0n;
    const discScaled =
      baseScaled > 0n ? (baseScaled * BigInt(tier.discount_percent) + 50n) / 100n : 0n;
    return {
      discountAmount: formatMoneyScaled(discScaled),
      tierName: tier.name,
      discountPercent: tier.discount_percent,
    };
  }

  async lookupMemberCard(auth: AuthContext, token: string): Promise<MemberCardLookupView> {
    const orgId = auth.organizationId as string;
    const cleaned = token.trim();
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const [custRes, progRes] = await Promise.all([
        client.query<LookupMemberCardQueryRow>(LOOKUP_MEMBER_BY_QR_OR_CODE_SQL, [orgId, cleaned]),
        client.query<LoyaltyProgramView>(GET_PROGRAM_SELECT_LOYALTY_PROGRAMS_SQL, [orgId]),
      ]);
      const cust = custRes.rows[0];
      if (!cust) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kartu member QR / kode pelanggan tidak ditemukan pada bisnis ini.',
        });
      }
      const prog = progRes.rows[0];
      const { tier } = resolveTierForPoints(cust.loyalty_points_balance, prog?.tiers_json ?? null);
      return {
        customer_id: cust.id,
        customer_code: cust.code,
        full_name: cust.full_name,
        phone: cust.phone,
        qr_token: `PCO-MBR-${cust.id.slice(0, 8).toUpperCase()}`,
        loyalty_points_balance: cust.loyalty_points_balance,
        tier_code: tier.code,
        tier_name: tier.name,
        discount_percent: prog?.is_active ? tier.discount_percent : 0,
        perk_label: tier.perk_label ?? null,
      };
    });
  }

  async getProgram(auth: AuthContext): Promise<LoyaltyProgramView | null> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<LoyaltyProgramView>(GET_PROGRAM_SELECT_LOYALTY_PROGRAMS_SQL, [
        orgId,
      ]);
      const row = res.rows[0];
      if (!row) return null;
      return {
        ...row,
        tiers_json:
          Array.isArray(row.tiers_json) && row.tiers_json.length > 0
            ? row.tiers_json
            : [...DEFAULT_LOYALTY_TIERS],
      };
    });
  }

  async upsertProgram(
    auth: AuthContext,
    dto: UpsertLoyaltyProgramDto,
  ): Promise<LoyaltyProgramView> {
    const orgId = auth.organizationId as string;
    const rawTiers =
      dto.tiers_json !== undefined ? dto.tiers_json : [...DEFAULT_LOYALTY_TIERS];
    const validated = normalizeAndValidateLoyaltyProgram({
      name: dto.name,
      pointsPerCurrencyUnit: dto.points_per_currency_unit,
      currencyUnitAmount: dto.currency_unit_amount,
      pointRedemptionValue: dto.point_redemption_value,
      tiers: rawTiers,
    });

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<LoyaltyProgramView>(
        UPSERT_PROGRAM_INSERT_LOYALTY_PROGRAMS_SQL,
        [
          orgId,
          validated.name,
          dto.points_per_currency_unit,
          dto.currency_unit_amount,
          dto.point_redemption_value,
          JSON.stringify(validated.tiers),
          dto.is_active ?? true,
        ],
      );
      return res.rows[0]!;
    });
  }

  async getCustomerLoyalty(auth: AuthContext, customerId: string) {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const [cRes, progRes] = await Promise.all([
        client.query<GetCustomerLoyaltyQueryRow>(GET_CUSTOMER_LOYALTY_SELECT_CUSTOMERS_SQL, [
          customerId,
          orgId,
        ]),
        client.query<LoyaltyProgramView>(GET_PROGRAM_SELECT_LOYALTY_PROGRAMS_SQL, [orgId]),
      ]);
      if (!cRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pelanggan tidak ditemukan.',
        });
      }
      const ledRes = await client.query<GetCustomerLoyaltyQueryRow2>(
        GET_CUSTOMER_LOYALTY_SELECT_LOYALTY_POINT_LEDGERS_SQL,
        [orgId, customerId],
      );
      const { tier } = resolveTierForPoints(
        cRes.rows[0].loyalty_points_balance,
        progRes.rows[0]?.tiers_json ?? null,
      );
      return {
        customer_id: cRes.rows[0].id,
        qr_token: `PCO-MBR-${cRes.rows[0].id.slice(0, 8).toUpperCase()}`,
        balance: cRes.rows[0].loyalty_points_balance,
        tier: tier.name,
        tier_code: tier.code,
        discount_percent: progRes.rows[0]?.is_active ? tier.discount_percent : 0,
        ledger: ledRes.rows.map((l) => ({ ...l, occurred_at: l.occurred_at.toISOString() })),
      };
    });
  }

  async redeemPoints(auth: AuthContext, customerId: string, dto: RedeemLoyaltyPointsDto) {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const cRes = await client.query<RedeemPointsQueryRow>(REDEEM_POINTS_SELECT_CUSTOMERS_SQL, [
        customerId,
        orgId,
      ]);
      const cust = cRes.rows[0];
      if (!cust) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pelanggan tidak ditemukan.',
        });
      }
      if (cust.loyalty_points_balance < dto.points) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INSUFFICIENT_LOYALTY_POINTS',
          message: 'Saldo poin loyalitas pelanggan tidak mencukupi.',
        });
      }
      const nextBalance = cust.loyalty_points_balance - dto.points;
      await client.query(REDEEM_POINTS_UPDATE_CUSTOMERS_SQL, [customerId, orgId, nextBalance]);
      await client.query(REDEEM_POINTS_INSERT_LOYALTY_POINT_LEDGERS_SQL, [
        orgId,
        auth.activeBranchId ?? null,
        customerId,
        -dto.points,
        nextBalance,
        dto.notes?.trim() ?? 'Penukaran poin loyalitas',
        auth.userId,
      ]);
      return { customer_id: customerId, points_redeemed: dto.points, balance_after: nextBalance };
    });
  }
}
