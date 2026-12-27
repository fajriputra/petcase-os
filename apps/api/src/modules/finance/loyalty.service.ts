import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { PrismaService } from '../../database/prisma.service';
import type {
  CreateVoucherDto,
  RedeemLoyaltyPointsDto,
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
} from './finance.types';
import {
  COUNT_CUSTOMER_VOUCHER_REDEMPTIONS_SQL,
  CREATE_VOUCHER_INSERT_PROMO_VOUCHERS_SQL,
  EVALUATE_VOUCHER_IN_TX_SELECT_SQL,
  GET_CUSTOMER_LOYALTY_SELECT_CUSTOMERS_SQL,
  GET_CUSTOMER_LOYALTY_SELECT_LOYALTY_POINT_LEDGERS_SQL,
  GET_PROGRAM_SELECT_LOYALTY_PROGRAMS_SQL,
  LIST_VOUCHERS_SELECT_PROMO_VOUCHERS_SQL,
  LOOKUP_MEMBER_BY_QR_OR_CODE_SQL,
  REDEEM_POINTS_INSERT_LOYALTY_POINT_LEDGERS_SQL,
  REDEEM_POINTS_SELECT_CUSTOMERS_SQL,
  REDEEM_POINTS_UPDATE_CUSTOMERS_SQL,
  UPSERT_PROGRAM_INSERT_LOYALTY_PROGRAMS_SQL,
  buildEvaluateVoucherInTxSELECTPromoVouchersSql,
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
  ) {}

  async listVouchers(auth: AuthContext): Promise<{ items: PromoVoucherView[] }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListVouchersQueryRow>(
        LIST_VOUCHERS_SELECT_PROMO_VOUCHERS_SQL,
        [orgId],
      );
      return {
        items: res.rows.map((r) => ({
          ...r,
          starts_at: r.starts_at.toISOString(),
          ends_at: r.ends_at.toISOString(),
        })),
      };
    });
  }

  async createVoucher(auth: AuthContext, dto: CreateVoucherDto): Promise<PromoVoucherView> {
    const orgId = auth.organizationId as string;
    const created = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListVouchersQueryRow>(
        CREATE_VOUCHER_INSERT_PROMO_VOUCHERS_SQL,
        [
          orgId,
          dto.branch_id ?? null,
          // Pertahankan huruf besar/kecil kode sesuai yang ditentukan pemilik bisnis
          dto.code.trim(),
          dto.name.trim(),
          dto.discount_type,
          dto.discount_value,
          dto.max_discount_amount ?? null,
          dto.min_order_amount ?? null,
          dto.usage_limit_total ?? null,
          dto.usage_limit_per_customer ?? null,
          dto.starts_at,
          dto.ends_at,
        ],
      );
      const r = res.rows[0]!;
      return {
        ...r,
        starts_at: r.starts_at.toISOString(),
        ends_at: r.ends_at.toISOString(),
      };
    });
    await this.cache.deleteKey('public:promos:all:v1');
    return created;
  }

  async validateVoucher(
    auth: AuthContext,
    dto: ValidateVoucherDto,
  ): Promise<{ voucher_id: string; code: string; discount_applied: string }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, (client) =>
      this.evaluateVoucherInTx(
        client,
        orgId,
        dto.code,
        dto.order_subtotal,
        false,
        auth.activeBranchId ?? undefined,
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
  ): Promise<{ voucher_id: string; code: string; discount_applied: string }> {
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
    if (v.branch_id && branchId && v.branch_id !== branchId) {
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
    if (v.usage_limit_per_customer !== null && customerId) {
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
    return { voucher_id: v.id, code: v.code, discount_applied: calc.discount };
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
    const base = Math.max(0, Number(subtotalAfterVoucher));
    const disc = Math.round((base * tier.discount_percent) / 100);
    return {
      discountAmount: disc.toFixed(4),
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
    const tiersPayload =
      dto.tiers_json && dto.tiers_json.length > 0 ? dto.tiers_json : [...DEFAULT_LOYALTY_TIERS];
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<LoyaltyProgramView>(
        UPSERT_PROGRAM_INSERT_LOYALTY_PROGRAMS_SQL,
        [
          orgId,
          dto.name.trim(),
          dto.points_per_currency_unit,
          dto.currency_unit_amount,
          dto.point_redemption_value,
          JSON.stringify(tiersPayload),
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
