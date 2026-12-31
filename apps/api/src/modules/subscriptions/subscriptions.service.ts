import { HttpStatus, Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import { isEmailVerified } from '../../common/auth/account-policy';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { formatEmailDateTime, formatEmailIdr } from '../../common/mail/mail-template.builder';
import { MailService } from '../../common/mail/mail.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RealtimeService } from '../realtime/realtime.service';
import { COOLPAY_RETAIL_MAX_AMOUNT } from './coolpay-gateway.constants';
import { PaymentGatewayAdapterService } from './payment-gateway-adapter.service';
import type { ChangePlanDto, CheckoutSubscriptionDto } from './subscriptions.dto';
import {
  computeUnusedActivePeriodCredit,
  defaultPlanCodeForBusinessType,
  parsePositiveMoneyAmount,
} from './subscriptions.helpers';
import {
  ACTIVATE_SINGLE_BRANCH_SQL,
  ACTIVATE_SUBSCRIPTION_FROM_CHECKOUT_SQL,
  ACTIVATE_SUBSCRIPTION_PLAN_SQL,
  APPLY_SCHEDULED_SUBSCRIPTION_PLAN_SQL,
  COUNT_ACTIVE_BRANCHES_SQL,
  COUNT_ACTIVE_STAFF_SQL,
  DEACTIVATE_BRANCHES_BY_IDS_SQL,
  UNLIST_PUBLIC_PROFILES_BY_BRANCH_IDS_SQL,
  DELETE_SCHEDULED_PLAN_CHANGE_SQL,
  FIND_ACTIVE_PLAN_BY_CODE_SQL,
  FIND_ACTIVE_PLAN_FOR_CHECKOUT_SQL,
  FIND_CURRENT_SUBSCRIPTION_SQL,
  FIND_ORG_OWNER_CONTACT_SQL,
  FIND_PENDING_SUBSCRIPTION_CHECKOUTS_SQL,
  FIND_SCHEDULED_PLAN_CHANGE_SQL,
  FIND_SUBSCRIPTION_CHECKOUT_EXT_REF_SQL,
  FIND_SUBSCRIPTION_CHECKOUT_STATUS_SQL,
  INSERT_INITIAL_BILLING_REQUIRED_SUBSCRIPTION_SQL,
  INSERT_SUBSCRIPTION_CHECKOUT_EXT_REF_SQL,
  INSERT_TRIAL_SUBSCRIPTION_SQL,
  LIST_ALL_ACTIVE_PLAN_ENTITLEMENTS_SQL,
  LIST_AVAILABLE_PLANS_SQL,
  LIST_BRANCHES_FOR_QUOTA_ENFORCEMENT_SQL,
  LIST_EFFECTIVE_QUOTA_ENTITLEMENTS_SQL,
  LIST_ORG_ENTITLEMENTS_SQL,
  LIST_PLAN_ENTITLEMENTS_SQL,
  LIST_SUBSCRIPTION_INVOICES_SQL,
  LIST_USAGE_LIMITS_SQL,
  LOCK_LATEST_SUBSCRIPTION_SQL,
  LOCK_LATEST_SUBSCRIPTION_WITH_STATUS_SQL,
  MARK_SUBSCRIPTION_CHECKOUT_SETTLED_SQL,
  MARK_SUBSCRIPTION_CHECKOUT_TERMINAL_SQL,
  UPDATE_SUBSCRIPTION_CHECKOUT_REF_SQL,
  UPSERT_ORG_ENTITLEMENT_FROM_PLAN_SQL,
  UPSERT_SCHEDULED_PLAN_CHANGE_SQL,
} from './subscriptions.queries';
import type {
  ActivePlanEntitlementRow,
  AvailablePlanSummary,
  BranchQuotaEnforcementRow,
  ChangePlanQueryRow,
  ChangePlanQueryRow2,
  CheckoutBillingInterval,
  CheckoutSubscriptionQueryRow,
  CheckoutSubscriptionQueryRow2,
  DeactivatedBranchSummary,
  EffectiveQuotaEntitlementRow,
  GetUsageQueryRow,
  GetUsageQueryRow2,
  OrganizationEntitlementRow,
  OrgOwnerContactRow,
  PaymentGatewayProvider,
  PendingSubscriptionCheckoutRow,
  PlanEntitlementRow,
  PlanSummaryRow,
  ProvisionInitialSubscriptionInTxQueryRow,
  ProvisionInitialSubscriptionInTxQueryRow2,
  ReconciledCheckoutEvent,
  ScheduledPlanChangeExtRefRow,
  ScheduledPlanChangeView,
  SubscriptionCheckoutExtRefRow,
  SubscriptionCheckoutOptionsView,
  SubscriptionCheckoutResponse,
  SubscriptionCheckoutSettlementStatus,
  SubscriptionCheckoutStatusRow,
  SubscriptionCheckoutStatusView,
  SubscriptionInvoiceHistoryItem,
  SubscriptionInvoiceHistoryRow,
  SubscriptionLatePaymentAlert,
  SubscriptionPaymentMethod,
  SubscriptionWithPlanRow,
} from './subscriptions.types';

/**
 * Layanan Langganan SaaS & Entitlement Fitur Modular (ADR-0014).
 */
@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: AuthCacheService,
    private readonly idempotency: IdempotencyService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly paymentGateway: PaymentGatewayAdapterService,
    private readonly mail: MailService,
    private readonly config: AppConfigService,
    private readonly realtime: RealtimeService,
  ) {}

  async provisionInitialSubscriptionInTx(
    client: PoolClient,
    organizationId: string,
    businessType: string,
    requestedPlanCode?: string,
    grantTrial = true,
  ): Promise<{
    subscriptionId: string;
    planCode: string;
    status: string;
    trialGranted: boolean;
    trialEndsAt: string | null;
  }> {
    const planCode = requestedPlanCode?.trim() || defaultPlanCodeForBusinessType(businessType);
    const planRes = await client.query<ProvisionInitialSubscriptionInTxQueryRow>(
      FIND_ACTIVE_PLAN_BY_CODE_SQL,
      [planCode],
    );
    const plan = planRes.rows[0];
    if (!plan) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: `Paket langganan '${planCode}' tidak ditemukan atau tidak aktif.`,
      });
    }

    const subRes = await client.query<ProvisionInitialSubscriptionInTxQueryRow2>(
      grantTrial ? INSERT_TRIAL_SUBSCRIPTION_SQL : INSERT_INITIAL_BILLING_REQUIRED_SUBSCRIPTION_SQL,
      [organizationId, plan.id],
    );
    const createdSub = subRes.rows[0];
    if (!createdSub?.id) {
      throw new Error('Gagal membuat langganan awal organisasi.');
    }

    await this.syncEntitlementsFromPlanInTx(client, organizationId, plan.id);
    return {
      subscriptionId: createdSub.id,
      planCode: plan.code,
      status: createdSub.status ?? (grantTrial ? 'TRIALING' : 'PAST_DUE'),
      trialGranted: grantTrial,
      trialEndsAt: createdSub.trial_ends_at ? createdSub.trial_ends_at.toISOString() : null,
    };
  }

  private async syncEntitlementsFromPlanInTx(
    client: PoolClient,
    organizationId: string,
    planId: string,
  ): Promise<{ maxBranches: number | null; maxStaff: number | null }> {
    const planEnts = await client.query<PlanEntitlementRow>(LIST_PLAN_ENTITLEMENTS_SQL, [planId]);

    for (const ent of planEnts.rows) {
      await client.query(UPSERT_ORG_ENTITLEMENT_FROM_PLAN_SQL, [
        organizationId,
        ent.feature_code,
        ent.entitlement_type,
        ent.is_enabled,
        ent.limit_value,
      ]);
    }

    // Baca ulang kuota efektif dari organization_entitlements agar OVERRIDE / ADDON tetap dihormati
    const effectiveRes = await client.query<EffectiveQuotaEntitlementRow>(
      LIST_EFFECTIVE_QUOTA_ENTITLEMENTS_SQL,
      [organizationId],
    );
    let maxBranches: number | null = null;
    let maxStaff: number | null = null;
    for (const row of effectiveRes.rows) {
      const effectiveLimit = row.is_enabled ? row.limit_value : null;
      if (row.feature_code === 'limit.max_branches') {
        maxBranches = effectiveLimit;
      } else if (row.feature_code === 'limit.max_staff') {
        maxStaff = effectiveLimit;
      }
    }

    return { maxBranches, maxStaff };
  }

  /**
   * Menyesuaikan cabang aktif agar mematuhi kuota `limit.max_branches` paket baru.
   * Cabang Utama (`is_primary = true`) selalu dipastikan aktif, sedangkan cabang aktif non-utama
   * di luar kuota otomatis dinonaktifkan (`is_active = false`) tanpa menghapus data historis.
   */
  private async enforceBranchQuotaForPlanInTx(
    client: PoolClient,
    organizationId: string,
    maxBranches: number | null,
    actorUserId?: string,
    correlationId?: string,
  ): Promise<DeactivatedBranchSummary[]> {
    if (maxBranches === null || maxBranches < 1) {
      return [];
    }

    const res = await client.query<BranchQuotaEnforcementRow>(
      LIST_BRANCHES_FOR_QUOTA_ENFORCEMENT_SQL,
      [organizationId],
    );
    const branches = res.rows;
    if (branches.length === 0) return [];

    // Pastikan cabang utama (index 0 karena diurutkan is_primary DESC) selalu aktif
    const primary = branches.find((b) => b.is_primary) ?? branches[0]!;
    if (!primary.is_active) {
      await client.query(ACTIVATE_SINGLE_BRANCH_SQL, [primary.id, organizationId]);
      primary.is_active = true;
    }

    const activeBranches = branches.filter((b) => b.is_active);
    if (activeBranches.length <= maxBranches) {
      return [];
    }

    // Pertahankan cabang utama + (maxBranches - 1) cabang aktif lainnya (berdasarkan urutan tertua)
    const keptIds = new Set<string>([primary.id]);
    for (const b of activeBranches) {
      if (keptIds.size >= maxBranches) break;
      keptIds.add(b.id);
    }

    const toDeactivate = activeBranches.filter((b) => !keptIds.has(b.id));
    if (toDeactivate.length === 0) return [];

    const toDeactivateIds = toDeactivate.map((b) => b.id);
    await client.query(DEACTIVATE_BRANCHES_BY_IDS_SQL, [organizationId, toDeactivateIds]);
    await client.query(UNLIST_PUBLIC_PROFILES_BY_BRANCH_IDS_SQL, [organizationId, toDeactivateIds]);

    await this.audit.recordInTx(client, {
      organizationId,
      actorUserId,
      actorType: actorUserId ? 'USER' : 'SYSTEM',
      action: 'SUBSCRIPTION_BRANCHES_AUTO_DEACTIVATED',
      resourceType: 'Organization',
      resourceId: organizationId,
      correlationId,
      metadata: {
        max_branches: maxBranches,
        primary_branch_id: primary.id,
        deactivated_branch_ids: toDeactivate.map((b) => b.id),
        deactivated_branch_codes: toDeactivate.map((b) => b.code),
      },
    });

    return toDeactivate.map((b) => ({ id: b.id, code: b.code, name: b.name }));
  }

  async listAvailablePlans(): Promise<AvailablePlanSummary[]> {
    const [plansRes, entRes] = await Promise.all([
      this.prisma.queryGlobal<PlanSummaryRow>(LIST_AVAILABLE_PLANS_SQL),
      this.prisma.queryGlobal<ActivePlanEntitlementRow>(LIST_ALL_ACTIVE_PLAN_ENTITLEMENTS_SQL),
    ]);

    const entByPlan = new Map<string, ActivePlanEntitlementRow[]>();
    for (const row of entRes.rows) {
      const bucket = entByPlan.get(row.plan_id);
      if (bucket) {
        bucket.push(row);
      } else {
        entByPlan.set(row.plan_id, [row]);
      }
    }

    return plansRes.rows.map((plan) => {
      const ents = entByPlan.get(plan.id) ?? [];
      const monthly = Number(plan.price_amount);
      const annualTotal = monthly * 10;
      const annualMonthlyEq = Math.round(annualTotal / 12);
      const annualSavings = monthly * 2;
      const maxBranches =
        ents.find((e) => e.feature_code === 'limit.max_branches')?.limit_value ?? null;
      const maxStaff = ents.find((e) => e.feature_code === 'limit.max_staff')?.limit_value ?? null;
      const enabledModules = ents
        .filter((e) => e.feature_code.startsWith('module.') && e.is_enabled)
        .map((e) => e.feature_code);

      return {
        ...plan,
        annual_price_amount: annualTotal.toFixed(4),
        annual_monthly_equivalent: annualMonthlyEq.toFixed(4),
        annual_savings_amount: annualSavings.toFixed(4),
        annual_free_months: 2,
        max_branches: maxBranches,
        max_staff: maxStaff,
        enabled_modules: enabledModules,
      };
    });
  }

  private mapScheduledPlanChange(
    row: ScheduledPlanChangeExtRefRow | undefined,
  ): ScheduledPlanChangeView | null {
    if (!row?.metadata) return null;
    const meta = row.metadata;
    const planCode = typeof meta['target_plan_code'] === 'string' ? meta['target_plan_code'] : null;
    const planName = typeof meta['target_plan_name'] === 'string' ? meta['target_plan_name'] : null;
    const effectiveAt = typeof meta['effective_at'] === 'string' ? meta['effective_at'] : null;
    if (!planCode || !planName || !effectiveAt) return null;
    return {
      plan_code: planCode,
      plan_name: planName,
      price_amount:
        typeof meta['target_price_amount'] === 'string' ? meta['target_price_amount'] : '0.0000',
      currency_code:
        typeof meta['target_currency_code'] === 'string' ? meta['target_currency_code'] : 'IDR',
      effective_at: effectiveAt,
      scheduled_at:
        typeof meta['scheduled_at'] === 'string' ? meta['scheduled_at'] : new Date().toISOString(),
    };
  }

  async getCurrentSubscription(organizationId: string) {
    let appliedScheduled = false;
    let scheduledDeactivatedBranches: DeactivatedBranchSummary[] = [];
    const payload = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<SubscriptionWithPlanRow>(FIND_CURRENT_SUBSCRIPTION_SQL, [
        organizationId,
      ]);
      let row = res.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Data langganan tidak ditemukan.',
        });
      }

      const scheduledRes = await client.query<ScheduledPlanChangeExtRefRow>(
        FIND_SCHEDULED_PLAN_CHANGE_SQL,
        [organizationId, row.id],
      );
      let scheduledChange = this.mapScheduledPlanChange(scheduledRes.rows[0]);

      // Jika tanggal efektif downgrade terjadwal sudah tercapai, terapkan perubahan paket, entitlement & kuota cabang otomatis
      if (scheduledChange && Date.parse(scheduledChange.effective_at) <= Date.now()) {
        const targetPlanRes = await client.query<ChangePlanQueryRow>(FIND_ACTIVE_PLAN_BY_CODE_SQL, [
          scheduledChange.plan_code,
        ]);
        const targetPlan = targetPlanRes.rows[0];
        if (targetPlan) {
          await client.query(APPLY_SCHEDULED_SUBSCRIPTION_PLAN_SQL, [
            row.id,
            targetPlan.id,
            organizationId,
          ]);
          const { maxBranches } = await this.syncEntitlementsFromPlanInTx(
            client,
            organizationId,
            targetPlan.id,
          );
          scheduledDeactivatedBranches = await this.enforceBranchQuotaForPlanInTx(
            client,
            organizationId,
            maxBranches,
          );
          await client.query(DELETE_SCHEDULED_PLAN_CHANGE_SQL, [organizationId, row.id]);
          appliedScheduled = true;
          scheduledChange = null;
          const refreshed = await client.query<SubscriptionWithPlanRow>(
            FIND_CURRENT_SUBSCRIPTION_SQL,
            [organizationId],
          );
          row = refreshed.rows[0] ?? row;
        }
      }

      const prorationSummary = computeUnusedActivePeriodCredit({
        status: row.status,
        periodStart: row.current_period_start,
        periodEnd: row.current_period_end,
        currentMonthlyPrice: Number(row.price_amount),
        settledCyclePrice: parsePositiveMoneyAmount(row.latest_settled_base_amount),
        billingInterval: row.latest_settled_billing_interval,
        planBillingInterval: row.billing_interval,
      });

      return {
        id: row.id,
        status: row.status,
        current_period_start: row.current_period_start.toISOString(),
        current_period_end: row.current_period_end.toISOString(),
        trial_ends_at: row.trial_ends_at?.toISOString() ?? null,
        grace_ends_at: row.grace_ends_at?.toISOString() ?? null,
        scheduled_plan_change: scheduledChange,
        proration_credit_available: prorationSummary.creditNumeric.toFixed(4),
        remaining_days: prorationSummary.remainingDays,
        plan: {
          id: row.plan_id,
          code: row.plan_code,
          name: row.plan_name,
          billing_interval: row.billing_interval,
          currency_code: row.currency_code,
          price_amount: row.price_amount,
        },
        available_plans: await this.listAvailablePlans(),
      };
    });

    if (appliedScheduled) {
      await this.cache.invalidateOrgEntitlements(organizationId);
      if (scheduledDeactivatedBranches.length > 0) {
        await Promise.all([
          this.cache.deleteKey('public:promos:all:v1'),
          this.cache.invalidateOrgMembersAuthz(organizationId),
          ...scheduledDeactivatedBranches.flatMap((b) => [
            this.cache.deleteKey(`org:${organizationId}:public:products:v2:${b.id}`),
            this.cache.invalidateBranchActive(organizationId, b.id),
          ]),
        ]);
      }
      this.realtime.publishBranchEvent({
        organizationId,
        eventType: 'subscription.updated',
        toastTone: 'info',
        title: 'Paket Langganan Diperbarui',
        message: `Paket ${payload.plan.name} mulai berlaku. Modul & kuota cabang telah disinkronkan.`,
        invalidateKeys: [
          'subscription-current',
          'subscription-entitlements',
          'subscription-usage',
          'branches',
          'organization-overview',
          'organizations',
        ],
      });
    }
    return payload;
  }

  async getEntitlements(organizationId: string): Promise<OrganizationEntitlementRow[]> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<OrganizationEntitlementRow>(LIST_ORG_ENTITLEMENTS_SQL, [
        organizationId,
      ]);
      return res.rows;
    });
  }

  async getUsage(organizationId: string) {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const [branchCountRes, staffCountRes, limitsRes] = await Promise.all([
        client.query<GetUsageQueryRow>(COUNT_ACTIVE_BRANCHES_SQL, [organizationId]),
        client.query<GetUsageQueryRow>(COUNT_ACTIVE_STAFF_SQL, [organizationId]),
        client.query<GetUsageQueryRow2>(LIST_USAGE_LIMITS_SQL, [organizationId]),
      ]);

      const limitMap = new Map(limitsRes.rows.map((r) => [r.feature_code, r.limit_value]));
      return {
        branches: {
          used: Number(branchCountRes.rows[0]?.count ?? 0),
          limit: limitMap.get('limit.max_branches') ?? null,
        },
        staff: {
          used: Number(staffCountRes.rows[0]?.count ?? 0),
          limit: limitMap.get('limit.max_staff') ?? null,
        },
      };
    });
  }

  async changePlan(
    auth: AuthContext,
    dto: ChangePlanDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ) {
    const organizationId = auth.organizationId as string;

    if (!(await isEmailVerified(this.prisma, auth.userId))) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verifikasi email Anda terlebih dahulu sebelum mengubah paket langganan.',
      });
    }

    const result = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      return this.idempotency.executeInTenantTx(client, {
        organizationId,
        endpointKey: 'POST:/api/v1/subscription/change-plan',
        idempotencyKey,
        payload: dto,
        statusCode: 200,
        handler: async () => {
          const planRes = await client.query<ChangePlanQueryRow>(FIND_ACTIVE_PLAN_BY_CODE_SQL, [
            dto.plan_code.trim(),
          ]);
          const targetPlan = planRes.rows[0];
          if (!targetPlan) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: `Paket '${dto.plan_code}' tidak ditemukan.`,
            });
          }

          const subRes = await client.query<ChangePlanQueryRow2>(LOCK_LATEST_SUBSCRIPTION_SQL, [
            organizationId,
          ]);
          const currentSub = subRes.rows[0];
          if (!currentSub) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Langganan organisasi tidak ditemukan.',
            });
          }

          const targetPrice = Number(targetPlan.price_amount);
          const currentPrice = Number(currentSub.current_price_amount);
          const allowDirectUpgrade =
            auth.principalType === 'PLATFORM_ADMIN' ||
            Boolean(this.config.get('ALLOW_DIRECT_PLAN_CHANGE'));

          if (!allowDirectUpgrade) {
            if (targetPlan.id === currentSub.plan_id) {
              throw new DomainException({
                status: HttpStatus.CONFLICT,
                code: 'BUSINESS_RULE_VIOLATION',
                message: `Bisnis Anda sudah menggunakan paket ${targetPlan.name}.`,
              });
            }

            // 1. Upgrade ke paket lebih mahal wajib melalui Checkout CoolPay
            if (targetPrice > currentPrice) {
              throw new DomainException({
                status: HttpStatus.PAYMENT_REQUIRED,
                code: 'BUSINESS_RULE_VIOLATION',
                subCode: 'PAYMENT_REQUIRED_FOR_UPGRADE',
                message:
                  'Upgrade ke paket berbayar yang lebih tinggi wajib melalui Checkout Pembayaran CoolPay. Paket akan aktif otomatis setelah pelunasan terkonfirmasi.',
              });
            }

            // 2. Jika belum ACTIVE (masih TRIALING / PAST_DUE / SUSPENDED), aktivasi paket mana pun wajib lewat Checkout CoolPay
            if (currentSub.status !== 'ACTIVE') {
              throw new DomainException({
                status: HttpStatus.PAYMENT_REQUIRED,
                code: 'BUSINESS_RULE_VIOLATION',
                subCode: 'PAYMENT_REQUIRED_FOR_ACTIVATION',
                message:
                  'Langganan Anda belum berstatus Aktif berbayar. Selesaikan pembayaran melalui Checkout CoolPay di bawah untuk mengaktifkan paket ini.',
              });
            }

            // 3. Downgrade dari paket ACTIVE berbayar:
            //    - IMMEDIATE (default): langsung beralih paket, sinkronkan modul & otomatis nonaktifkan cabang non-utama melebihi kuota (Cabang Utama tetap aktif).
            //    - END_OF_PERIOD: jadwalkan peralihan di akhir periode berjalan agar sisa masa aktif paket tinggi tetap dinikmati.
            const downgradeMode = dto.mode ?? 'IMMEDIATE';
            const effectiveAt = currentSub.current_period_end.toISOString();

            if (downgradeMode === 'END_OF_PERIOD') {
              const scheduledAt = new Date().toISOString();
              await client.query(UPSERT_SCHEDULED_PLAN_CHANGE_SQL, [
                organizationId,
                currentSub.id,
                currentSub.id,
                JSON.stringify({
                  target_plan_id: targetPlan.id,
                  target_plan_code: targetPlan.code,
                  target_plan_name: targetPlan.name,
                  target_price_amount: targetPlan.price_amount,
                  target_currency_code: 'IDR',
                  effective_at: effectiveAt,
                  scheduled_at: scheduledAt,
                  scheduled_by: auth.userId,
                }),
              ]);

              await this.outbox.publishInTx(client, {
                organizationId,
                aggregateType: 'Subscription',
                aggregateId: currentSub.id,
                eventType: 'subscription.downgrade.scheduled',
                correlationId,
                payload: {
                  organization_id: organizationId,
                  subscription_id: currentSub.id,
                  target_plan_code: targetPlan.code,
                  effective_at: effectiveAt,
                },
              });

              await this.audit.recordInTx(client, {
                organizationId,
                actorUserId: auth.userId,
                action: 'SUBSCRIPTION_DOWNGRADE_SCHEDULED',
                resourceType: 'Subscription',
                resourceId: currentSub.id,
                correlationId,
                metadata: {
                  target_plan_code: targetPlan.code,
                  effective_at: effectiveAt,
                },
              });

              return {
                subscription_id: currentSub.id,
                status: currentSub.status,
                scheduled: true,
                mode: 'END_OF_PERIOD' as const,
                effective_at: effectiveAt,
                plan_code: targetPlan.code,
                plan_name: targetPlan.name,
                deactivated_branches: [] as DeactivatedBranchSummary[],
              };
            }

            // Mode IMMEDIATE: ubah plan_id (pertahankan status ACTIVE & sisa current_period_end),
            // sinkronkan entitlement modul, & sesuaikan cabang aktif sesuai kuota (pertahankan Cabang Utama)
            await client.query(APPLY_SCHEDULED_SUBSCRIPTION_PLAN_SQL, [
              currentSub.id,
              targetPlan.id,
              organizationId,
            ]);
            await client.query(DELETE_SCHEDULED_PLAN_CHANGE_SQL, [organizationId, currentSub.id]);
            const { maxBranches, maxStaff } = await this.syncEntitlementsFromPlanInTx(
              client,
              organizationId,
              targetPlan.id,
            );
            const deactivatedBranches = await this.enforceBranchQuotaForPlanInTx(
              client,
              organizationId,
              maxBranches,
              auth.userId,
              correlationId,
            );
            const activeStaffCountRes = await client.query<GetUsageQueryRow>(
              COUNT_ACTIVE_STAFF_SQL,
              [organizationId],
            );
            const activeStaffCount = Number(activeStaffCountRes.rows[0]?.count ?? 0);
            const excessStaffCount =
              maxStaff !== null ? Math.max(0, activeStaffCount - maxStaff) : 0;

            await this.outbox.publishInTx(client, {
              organizationId,
              aggregateType: 'Subscription',
              aggregateId: currentSub.id,
              eventType: 'subscription.downgraded',
              correlationId,
              payload: {
                organization_id: organizationId,
                subscription_id: currentSub.id,
                plan_code: targetPlan.code,
                deactivated_branch_ids: deactivatedBranches.map((b) => b.id),
                excess_staff_count: excessStaffCount,
              },
            });

            await this.audit.recordInTx(client, {
              organizationId,
              actorUserId: auth.userId,
              action: 'SUBSCRIPTION_DOWNGRADED_IMMEDIATE',
              resourceType: 'Subscription',
              resourceId: currentSub.id,
              correlationId,
              metadata: {
                new_plan_code: targetPlan.code,
                deactivated_branches: deactivatedBranches.map((b) => b.code),
                excess_staff_count: excessStaffCount,
              },
            });

            return {
              subscription_id: currentSub.id,
              status: 'ACTIVE',
              scheduled: false,
              mode: 'IMMEDIATE' as const,
              effective_at: new Date().toISOString(),
              plan_code: targetPlan.code,
              plan_name: targetPlan.name,
              deactivated_branches: deactivatedBranches,
              excess_staff_count: excessStaffCount,
            };
          }

          await client.query(ACTIVATE_SUBSCRIPTION_PLAN_SQL, [
            currentSub.id,
            targetPlan.id,
            organizationId,
          ]);
          await client.query(DELETE_SCHEDULED_PLAN_CHANGE_SQL, [organizationId, currentSub.id]);
          const { maxBranches } = await this.syncEntitlementsFromPlanInTx(
            client,
            organizationId,
            targetPlan.id,
          );
          const deactivatedBranches =
            targetPrice < currentPrice
              ? await this.enforceBranchQuotaForPlanInTx(
                  client,
                  organizationId,
                  maxBranches,
                  auth.userId,
                  correlationId,
                )
              : [];

          await this.outbox.publishInTx(client, {
            organizationId,
            aggregateType: 'Subscription',
            aggregateId: currentSub.id,
            eventType: 'subscription.changed',
            correlationId,
            payload: {
              organization_id: organizationId,
              subscription_id: currentSub.id,
              plan_code: targetPlan.code,
            },
          });

          await this.audit.recordInTx(client, {
            organizationId,
            actorUserId: auth.userId,
            action: 'SUBSCRIPTION_PLAN_CHANGED',
            resourceType: 'Subscription',
            resourceId: currentSub.id,
            correlationId,
            metadata: { new_plan_code: targetPlan.code },
          });

          return {
            subscription_id: currentSub.id,
            status: 'ACTIVE',
            scheduled: false,
            mode: 'IMMEDIATE' as const,
            plan_code: targetPlan.code,
            plan_name: targetPlan.name,
            deactivated_branches: deactivatedBranches,
          };
        },
      });
    });

    await this.cache.invalidateOrgEntitlements(organizationId);
    const body = result.body;
    const deactivatedList = 'deactivated_branches' in body ? body.deactivated_branches : [];
    if (Array.isArray(deactivatedList) && deactivatedList.length > 0) {
      await Promise.all([
        this.cache.deleteKey('public:promos:all:v1'),
        this.cache.invalidateOrgMembersAuthz(organizationId),
        ...deactivatedList.flatMap((b) => [
          this.cache.deleteKey(`org:${organizationId}:public:products:v2:${b.id}`),
          this.cache.invalidateBranchActive(organizationId, b.id),
        ]),
      ]);
    }
    this.realtime.publishBranchEvent({
      organizationId,
      eventType: 'subscription.updated',
      invalidateKeys: body.scheduled
        ? ['subscription-current']
        : [
            'subscription-current',
            'subscription-entitlements',
            'subscription-usage',
            'branches',
            'organization-overview',
            'organizations',
          ],
    });
    return body;
  }

  async cancelScheduledPlanChange(
    auth: AuthContext,
    correlationId?: string,
  ): Promise<{ cancelled: boolean }> {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const subRes = await client.query<CheckoutSubscriptionQueryRow2>(
        LOCK_LATEST_SUBSCRIPTION_WITH_STATUS_SQL,
        [organizationId],
      );
      const currentSub = subRes.rows[0];
      if (!currentSub) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Langganan organisasi tidak ditemukan.',
        });
      }

      const delRes = await client.query(DELETE_SCHEDULED_PLAN_CHANGE_SQL, [
        organizationId,
        currentSub.id,
      ]);

      if ((delRes.rowCount ?? 0) > 0) {
        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'SUBSCRIPTION_DOWNGRADE_CANCELLED',
          resourceType: 'Subscription',
          resourceId: currentSub.id,
          correlationId,
        });
      }

      return { cancelled: true };
    });
  }

  private mapPendingRowToResponse(
    row: PendingSubscriptionCheckoutRow,
  ): SubscriptionCheckoutResponse | null {
    const meta = row.metadata ?? {};
    const expiresAt = typeof meta['expires_at'] === 'string' ? meta['expires_at'] : null;
    if (!expiresAt) return null;
    const planCode = typeof meta['plan_code'] === 'string' ? meta['plan_code'] : null;
    const paymentMethod =
      typeof meta['payment_method'] === 'string'
        ? (meta['payment_method'] as SubscriptionPaymentMethod)
        : null;
    if (!planCode || !paymentMethod) return null;

    const billingInterval: CheckoutBillingInterval =
      meta['billing_interval'] === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
    const rawInstructions = Array.isArray(meta['instructions'])
      ? meta['instructions'].filter((line): line is string => typeof line === 'string')
      : [];

    return {
      subscription_id: row.subscription_id,
      subscription_status: row.subscription_status,
      plan_code: planCode,
      plan_name: typeof meta['plan_name'] === 'string' ? meta['plan_name'] : planCode,
      billing_interval: billingInterval,
      order_id: typeof meta['order_id'] === 'string' ? meta['order_id'] : row.external_id,
      payment_reference: row.external_id,
      provider: 'COOLPAY' as PaymentGatewayProvider,
      payment_method: paymentMethod,
      qr_string: typeof meta['qr_string'] === 'string' ? meta['qr_string'] : null,
      qr_image_url: typeof meta['qr_image_url'] === 'string' ? meta['qr_image_url'] : null,
      payment_url: typeof meta['payment_url'] === 'string' ? meta['payment_url'] : null,
      va_number: typeof meta['va_number'] === 'string' ? meta['va_number'] : null,
      biller_code: typeof meta['biller_code'] === 'string' ? meta['biller_code'] : null,
      bill_key: typeof meta['bill_key'] === 'string' ? meta['bill_key'] : null,
      payment_code: typeof meta['payment_code'] === 'string' ? meta['payment_code'] : null,
      bank_code: typeof meta['bank_code'] === 'string' ? meta['bank_code'] : null,
      currency_code: typeof meta['currency_code'] === 'string' ? meta['currency_code'] : 'IDR',
      base_amount:
        typeof meta['base_amount'] === 'string'
          ? meta['base_amount']
          : typeof meta['amount'] === 'string'
            ? meta['amount']
            : '0.0000',
      proration_credit:
        typeof meta['proration_credit'] === 'string' ? meta['proration_credit'] : '0.0000',
      remaining_days:
        typeof meta['remaining_days'] === 'number' ? meta['remaining_days'] : undefined,
      amount: typeof meta['amount'] === 'string' ? meta['amount'] : '0.0000',
      expires_at: expiresAt,
      mode: meta['mode'] === 'LIVE' ? 'LIVE' : 'SANDBOX',
      instructions: rawInstructions,
    };
  }

  async getCheckoutOptions(organizationId: string): Promise<SubscriptionCheckoutOptionsView> {
    const runtime = this.paymentGateway.getCoolpayRuntimeStatus();
    const paymentMethods = await this.paymentGateway.listCoolpayPaymentMethodsAsync();

    let activePending = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<PendingSubscriptionCheckoutRow>(
        FIND_PENDING_SUBSCRIPTION_CHECKOUTS_SQL,
        [organizationId],
      );
      const now = Date.now();
      let active: SubscriptionCheckoutResponse | null = null;

      for (const row of res.rows) {
        const mapped = this.mapPendingRowToResponse(row);
        if (!mapped) continue;
        const expiresMs = Date.parse(mapped.expires_at);
        if (Number.isFinite(expiresMs) && expiresMs <= now) {
          await client.query(MARK_SUBSCRIPTION_CHECKOUT_TERMINAL_SQL, [
            row.id,
            organizationId,
            'EXPIRED',
            'TTL_EXPIRED',
          ]);
          continue;
        }
        if (!active) {
          active = mapped;
        }
      }

      return active;
    });

    let lastReconciledEvent: ReconciledCheckoutEvent | null = null;

    // Rekonsiliasi live ke CoolPay API (`GET /v1/transactions/{reference}`) saat ada tagihan PENDING aktif.
    // Menjamin status langsung tersinkron saat refresh atau pada pengujian lokal ketika webhook tertunda.
    if (
      activePending &&
      activePending.provider === 'COOLPAY' &&
      runtime.configured &&
      !activePending.payment_reference.startsWith('CP-SBX-')
    ) {
      const pendingRef = activePending.payment_reference;
      const pendingOrderId = activePending.order_id;
      const liveStatus = await this.paymentGateway.fetchCoolpayTransactionStatus(pendingRef);
      if (liveStatus.found && liveStatus.status) {
        const rawUpper = liveStatus.status.trim().toUpperCase();
        const isSettled = rawUpper === 'PAID';
        const isFailed = ['FAILED', 'EXPIRED', 'CANCELED', 'CANCELLED'].includes(rawUpper);

        if (isSettled || isFailed) {
          const eventId = `${pendingRef}:${rawUpper.toLowerCase()}`;

          const subOutcome = await this.prisma.withTenantTransaction(organizationId, (client) =>
            this.trySettleSubscriptionWebhookInTx(client, {
              organizationId,
              provider: 'COOLPAY',
              providerRef: pendingRef,
              fallbackRef: pendingOrderId,
              eventId,
              normalizedStatus: isSettled ? 'SUCCEEDED' : 'FAILED',
              rawTransactionStatus: rawUpper,
              grossAmount: liveStatus.amount !== undefined ? String(liveStatus.amount) : undefined,
            }),
          );

          if (subOutcome.matched && (subOutcome.terminalStatus || subOutcome.latePaymentAlert)) {
            await this.finalizeSettledSubscriptionPostCommit({
              organizationId,
              terminalStatus: subOutcome.terminalStatus,
              planName: subOutcome.planName,
              ownerContact: subOutcome.ownerContact,
              invoiceNumber: subOutcome.invoiceNumber,
              billingInterval: subOutcome.billingInterval,
              amount: subOutcome.amount,
              paymentMethod: subOutcome.paymentMethod,
              latePaymentAlert: subOutcome.latePaymentAlert,
            });
            if (subOutcome.terminalStatus) {
              lastReconciledEvent = {
                status: subOutcome.terminalStatus,
                plan_code: subOutcome.planCode,
                plan_name: subOutcome.planName,
              };
            }
            activePending = null;
          }
        }
      }
    }

    return {
      provider: 'COOLPAY',
      mode: runtime.mode,
      is_production: runtime.isProduction,
      payment_methods: paymentMethods,
      active_pending_checkout: activePending,
      last_reconciled_event: lastReconciledEvent,
    };
  }

  async checkoutSubscription(
    auth: AuthContext,
    dto: CheckoutSubscriptionDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<SubscriptionCheckoutResponse> {
    const organizationId = auth.organizationId as string;

    if (!(await isEmailVerified(this.prisma, auth.userId))) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verifikasi email Anda terlebih dahulu sebelum melakukan checkout langganan.',
      });
    }

    const executeCheckout = async (client: PoolClient): Promise<SubscriptionCheckoutResponse> => {
      const planRes = await client.query<CheckoutSubscriptionQueryRow>(
        FIND_ACTIVE_PLAN_FOR_CHECKOUT_SQL,
        [dto.plan_code.trim()],
      );
      const targetPlan = planRes.rows[0];
      if (!targetPlan) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: `Paket langganan '${dto.plan_code}' tidak ditemukan atau tidak aktif.`,
        });
      }

      const subRes = await client.query<CheckoutSubscriptionQueryRow2>(
        LOCK_LATEST_SUBSCRIPTION_WITH_STATUS_SQL,
        [organizationId],
      );
      const existingSub = subRes.rows[0];
      let subscriptionId = existingSub?.id;
      let subscriptionStatus = existingSub?.status ?? 'TRIALING';
      if (!subscriptionId) {
        const insSub = await client.query<ProvisionInitialSubscriptionInTxQueryRow2>(
          INSERT_TRIAL_SUBSCRIPTION_SQL,
          [organizationId, targetPlan.id],
        );
        subscriptionId = insSub.rows[0]?.id;
        subscriptionStatus = 'TRIALING';
      }
      if (!subscriptionId) {
        throw new Error('Gagal menyiapkan catatan langganan untuk checkout.');
      }

      const targetMonthlyPrice = Number(targetPlan.price_amount);
      const currentMonthlyPrice = Number(existingSub?.current_price_amount ?? 0);

      // P0 Downgrade Checkout Guard: cegah pembuatan tagihan bayar untuk paket yang lebih rendah saat ACTIVE
      if (
        existingSub &&
        subscriptionStatus === 'ACTIVE' &&
        targetMonthlyPrice < currentMonthlyPrice
      ) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Untuk turun paket (downgrade), gunakan tombol Ubah Paket tanpa perlu pembayaran baru.',
        });
      }

      // Tandai tagihan PENDING lama sebagai CANCELLED secara lokal sebelum menerbitkan tagihan baru
      // (Transaksi CoolPay bertipe `closed` tidak mendukung cancel API; guard late-payment menangani dana terlambat)
      const pendingRes = await client.query<PendingSubscriptionCheckoutRow>(
        FIND_PENDING_SUBSCRIPTION_CHECKOUTS_SQL,
        [organizationId],
      );
      const cancelledPreviousOrders: string[] = [];
      for (const prev of pendingRes.rows) {
        const prevMeta = prev.metadata ?? {};
        const prevOrderId =
          typeof prevMeta['order_id'] === 'string' ? prevMeta['order_id'] : prev.external_id;
        await client.query(MARK_SUBSCRIPTION_CHECKOUT_TERMINAL_SQL, [
          prev.id,
          organizationId,
          'CANCELLED',
          'REPLACED_BY_NEW_CHECKOUT',
        ]);
        cancelledPreviousOrders.push(prevOrderId);
      }

      const baseNumeric =
        dto.billing_interval === 'YEARLY' && targetPlan.billing_interval !== 'ANNUAL'
          ? targetMonthlyPrice * 10
          : targetMonthlyPrice;

      // Hitung kredit prorata otomatis jika:
      // 1) UPGRADE dari paket ACTIVE berbayar yang masih memiliki sisa periode, ATAU
      // 2) Beralih dari Bulanan -> Tahunan pada paket ACTIVE yang sama agar sisa hari tidak pernah hangus
      const currentCycleDays = existingSub
        ? Math.round(
            Math.max(
              86_400_000,
              existingSub.current_period_end.getTime() - existingSub.current_period_start.getTime(),
            ) / 86_400_000,
          )
        : 0;
      const isMidCycleUpgrade =
        existingSub !== undefined &&
        subscriptionStatus === 'ACTIVE' &&
        targetMonthlyPrice > currentMonthlyPrice;
      const currentSettledInterval = (existingSub?.latest_settled_billing_interval ?? '')
        .trim()
        .toUpperCase();
      const isCurrentlyMonthly =
        currentSettledInterval === 'MONTHLY' ||
        (!currentSettledInterval &&
          existingSub?.current_billing_interval !== 'ANNUAL' &&
          currentCycleDays < 300);
      const isSamePlanMonthlyToYearly =
        existingSub !== undefined &&
        subscriptionStatus === 'ACTIVE' &&
        targetPlan.id === existingSub.plan_id &&
        dto.billing_interval === 'YEARLY' &&
        isCurrentlyMonthly;

      let prorationCreditNumeric = 0;
      let remainingDays = 0;
      if ((isMidCycleUpgrade || isSamePlanMonthlyToYearly) && existingSub) {
        const proration = computeUnusedActivePeriodCredit({
          status: subscriptionStatus,
          periodStart: existingSub.current_period_start,
          periodEnd: existingSub.current_period_end,
          currentMonthlyPrice,
          settledCyclePrice: parsePositiveMoneyAmount(existingSub.latest_settled_base_amount),
          billingInterval: existingSub.latest_settled_billing_interval,
          planBillingInterval: existingSub.current_billing_interval,
        });
        // Pastikan nominal tagihan bersih tetap >= Rp 10.000 (batas minimum CoolPay)
        const maxAllowedCredit = Math.max(0, baseNumeric - 10_000);
        prorationCreditNumeric = Math.min(proration.creditNumeric, maxAllowedCredit);
        remainingDays = proration.remainingDays;
      }

      const netNumeric = Math.max(0, baseNumeric - prorationCreditNumeric);
      if (dto.payment_method.startsWith('RETAIL_') && netNumeric > COOLPAY_RETAIL_MAX_AMOUNT) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Metode Gerai Ritel CoolPay hanya mendukung nominal maksimal Rp 2.500.000. Silakan pilih QRIS atau Virtual Account.',
        });
      }

      const baseAmountStr = Math.max(0, baseNumeric).toFixed(4);
      const prorationCreditStr = Math.max(0, prorationCreditNumeric).toFixed(4);
      const checkoutAmount = netNumeric.toFixed(4);

      const orderSuffix = idempotencyKey
        ? crypto.createHash('sha256').update(idempotencyKey).digest('hex').slice(0, 12)
        : crypto.randomBytes(6).toString('hex');
      const orderId = `PCSUB-${organizationId.slice(0, 8)}-${orderSuffix}`.toUpperCase();

      const enabledMethods = await this.paymentGateway.listCoolpayPaymentMethodsAsync();
      if (!enabledMethods.some((m) => m.code === dto.payment_method)) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: `Metode pembayaran '${dto.payment_method}' sedang tidak diaktifkan pada kanal CoolPay Pawsnora.`,
        });
      }

      // Pembayaran langganan SaaS Pawsnora selalu diproses melalui CoolPay milik platform
      const charge = await this.paymentGateway.createCharge({
        orderId,
        organizationId,
        planCode: targetPlan.code,
        planName: targetPlan.name,
        billingInterval: dto.billing_interval,
        paymentMethod: dto.payment_method,
        amount: checkoutAmount,
        currencyCode: targetPlan.currency_code || 'IDR',
        customerName: auth.fullName || 'Pawsnora Owner',
        customerEmail: auth.email,
        preferredProvider: 'COOLPAY',
      });

      await client.query(UPDATE_SUBSCRIPTION_CHECKOUT_REF_SQL, [
        subscriptionId,
        charge.payment_reference,
        organizationId,
      ]);

      await client.query(INSERT_SUBSCRIPTION_CHECKOUT_EXT_REF_SQL, [
        organizationId,
        charge.provider,
        subscriptionId,
        charge.payment_reference,
        JSON.stringify({
          order_id: orderId,
          plan_code: targetPlan.code,
          plan_name: targetPlan.name,
          billing_interval: dto.billing_interval,
          payment_method: charge.payment_method,
          base_amount: baseAmountStr,
          proration_credit: prorationCreditStr,
          remaining_days: remainingDays,
          amount: charge.amount,
          currency_code: charge.currency_code,
          mode: charge.mode,
          expires_at: charge.expires_at,
          qr_string: charge.qr_string,
          qr_image_url: charge.qr_image_url,
          payment_url: charge.payment_url,
          va_number: charge.va_number,
          biller_code: charge.biller_code,
          bill_key: charge.bill_key,
          payment_code: charge.payment_code,
          bank_code: charge.bank_code,
          instructions: charge.instructions,
          settlement_status: 'PENDING',
        }),
      ]);

      await this.outbox.publishInTx(client, {
        organizationId,
        aggregateType: 'Subscription',
        aggregateId: subscriptionId,
        eventType: 'subscription.checkout.created',
        correlationId,
        payload: {
          organization_id: organizationId,
          subscription_id: subscriptionId,
          plan_code: targetPlan.code,
          billing_interval: dto.billing_interval,
          payment_method: charge.payment_method,
          payment_reference: charge.payment_reference,
          amount: charge.amount,
          mode: charge.mode,
          cancelled_previous_orders: cancelledPreviousOrders,
        },
      });

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'SUBSCRIPTION_CHECKOUT_CREATED',
        resourceType: 'Subscription',
        resourceId: subscriptionId,
        correlationId,
        metadata: {
          order_id: orderId,
          plan_code: targetPlan.code,
          billing_interval: dto.billing_interval,
          payment_method: charge.payment_method,
          provider: charge.provider,
          payment_reference: charge.payment_reference,
          mode: charge.mode,
          cancelled_previous_orders: cancelledPreviousOrders,
        },
      });

      return {
        subscription_id: subscriptionId,
        subscription_status: subscriptionStatus,
        plan_code: targetPlan.code,
        plan_name: targetPlan.name,
        billing_interval: dto.billing_interval,
        order_id: orderId,
        base_amount: baseAmountStr,
        proration_credit: prorationCreditStr,
        remaining_days: remainingDays,
        cancelled_previous_orders: cancelledPreviousOrders,
        ...charge,
      };
    };

    let freshCheckout: SubscriptionCheckoutResponse | null = null;

    const checkoutResult = await this.prisma.withTenantTransaction(
      organizationId,
      async (client) => {
        const runAndCapture = async (): Promise<SubscriptionCheckoutResponse> => {
          const created = await executeCheckout(client);
          freshCheckout = created;
          return created;
        };
        if (idempotencyKey?.trim()) {
          const res = await this.idempotency.executeInTenantTx(client, {
            organizationId,
            endpointKey: 'POST:/api/v1/subscriptions/checkout',
            idempotencyKey,
            payload: dto,
            statusCode: 200,
            handler: runAndCapture,
          });
          return res.body;
        }
        return runAndCapture();
      },
    );

    if (freshCheckout && auth.email) {
      const created = freshCheckout as SubscriptionCheckoutResponse;
      const invoiceNumber = `INV-${created.order_id}`;
      const cycleLabel =
        created.billing_interval === 'YEARLY' ? 'Tahunan (365 Hari)' : 'Bulanan (30 Hari)';
      const prorationNum = Number(created.proration_credit ?? 0);
      const highlight = created.va_number
        ? {
            label: `Nomor Virtual Account${created.bank_code ? ` (${created.bank_code.toUpperCase()})` : ''}`,
            value: created.va_number,
            hint: `Nomor Invoice: ${invoiceNumber} · Berlaku hingga ${formatEmailDateTime(created.expires_at)}`,
          }
        : created.payment_code
          ? {
              label: 'Kode Pembayaran',
              value: created.payment_code,
              hint: `Nomor Invoice: ${invoiceNumber} · Berlaku hingga ${formatEmailDateTime(created.expires_at)}`,
            }
          : {
              label: 'Nomor Invoice Langganan',
              value: invoiceNumber,
              hint: `Batas pembayaran: ${formatEmailDateTime(created.expires_at)}`,
            };

      const itemRows: Array<[string, string, string]> = [
        [
          `Langganan Paket ${created.plan_name}`,
          cycleLabel,
          formatEmailIdr(created.base_amount ?? created.amount),
        ],
      ];
      if (prorationNum > 0) {
        itemRows.push([
          `Kredit Prorata Sisa Masa Aktif${created.remaining_days ? ` (${created.remaining_days} hari)` : ''}`,
          'Potongan',
          `-${formatEmailIdr(prorationNum)}`,
        ]);
      }

      void this.mail
        .sendActionEmail({
          to: auth.email,
          subject: `Tagihan Langganan ${created.plan_name} (${invoiceNumber}) — Pawsnora`,
          brandName: 'Pawsnora',
          brandSubtitle: 'Penagihan Langganan SaaS',
          badge: { text: 'TAGIHAN LANGGANAN', tone: 'info' },
          heading: `Tagihan paket ${created.plan_name} siap dibayar`,
          body: `Halo ${auth.fullName || 'Pemilik Bisnis'}, tagihan langganan Pawsnora untuk paket ${created.plan_name} telah diterbitkan. Selesaikan pembayaran sebelum batas waktu agar paket dan seluruh modul aktif otomatis.`,
          highlightBox: highlight,
          details: [
            { label: 'Nomor Invoice', value: invoiceNumber },
            { label: 'Paket Langganan', value: created.plan_name, emphasize: true },
            { label: 'Siklus Tagihan', value: cycleLabel },
            { label: 'Metode Pembayaran', value: created.payment_method },
            { label: 'Nominal Tagihan', value: formatEmailIdr(created.amount), emphasize: true },
            { label: 'Jatuh Tempo', value: formatEmailDateTime(created.expires_at) },
          ],
          itemsTable: {
            title: 'Rincian Tagihan Langganan',
            columns: ['Deskripsi', 'Siklus', 'Nominal'],
            rows: itemRows,
            footerLabel: 'Total Pembayaran',
            footerValue: formatEmailIdr(created.amount),
          },
          noticeBox: {
            tone: 'info',
            title: 'Aktivasi Otomatis',
            text:
              created.instructions[0] ||
              'Setelah pembayaran terkonfirmasi oleh CoolPay, paket dan kuota organisasi Anda akan langsung aktif secara otomatis.',
          },
          actionLabel: created.payment_url ? 'Bayar Tagihan Sekarang' : 'Buka Halaman Langganan',
          actionUrl: created.payment_url ?? `${this.mail.webBaseUrl}/select-org`,
          footnote: 'Email tagihan ini dikirim otomatis oleh sistem penagihan Pawsnora.',
        })
        .catch(() => undefined);
    }

    return checkoutResult;
  }

  async cancelPendingCheckout(
    auth: AuthContext,
    paymentReference: string,
    reason: 'USER_CANCELLED' | 'TTL_EXPIRED' = 'USER_CANCELLED',
    correlationId?: string,
  ): Promise<{
    cancelled: boolean;
    status: SubscriptionCheckoutSettlementStatus;
    payment_reference: string;
    order_id: string;
  }> {
    const organizationId = auth.organizationId as string;
    const targetStatus: SubscriptionCheckoutSettlementStatus =
      reason === 'TTL_EXPIRED' ? 'EXPIRED' : 'CANCELLED';

    const outcome = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const extRes = await client.query<SubscriptionCheckoutExtRefRow>(
        FIND_SUBSCRIPTION_CHECKOUT_EXT_REF_SQL,
        [organizationId, paymentReference.trim()],
      );
      const ext = extRes.rows[0];
      if (!ext) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Tagihan langganan yang ingin dibatalkan tidak ditemukan.',
        });
      }

      const meta = ext.metadata ?? {};
      const currentStatus =
        typeof meta['settlement_status'] === 'string' ? meta['settlement_status'] : 'PENDING';
      if (currentStatus === 'SETTLEMENT' || currentStatus === 'PAID') {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Tagihan ini sudah lunas (Settlement) dan tidak dapat dibatalkan.',
        });
      }

      const orderId = typeof meta['order_id'] === 'string' ? meta['order_id'] : ext.external_id;

      if (currentStatus === 'PENDING') {
        await client.query(MARK_SUBSCRIPTION_CHECKOUT_TERMINAL_SQL, [
          ext.id,
          organizationId,
          targetStatus,
          reason,
        ]);
        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action:
            targetStatus === 'EXPIRED'
              ? 'SUBSCRIPTION_CHECKOUT_EXPIRED'
              : 'SUBSCRIPTION_CHECKOUT_CANCELLED',
          resourceType: 'Subscription',
          resourceId: ext.subscription_id,
          correlationId,
          metadata: {
            payment_reference: ext.external_id,
            order_id: orderId,
            reason,
          },
        });
      }

      return {
        cancelled: true,
        status: targetStatus,
        payment_reference: ext.external_id,
        order_id: orderId,
      };
    });

    this.realtime.publishBranchEvent({
      organizationId,
      eventType: 'subscription.updated',
      invalidateKeys: [
        'subscription-checkout-options',
        'subscription-current',
        'subscription-invoices',
      ],
    });

    return outcome;
  }

  private normalizeStoredSettlementStatus(
    meta: Record<string, unknown>,
  ): SubscriptionCheckoutSettlementStatus {
    const raw = typeof meta['settlement_status'] === 'string' ? meta['settlement_status'] : '';
    if (raw === 'SETTLEMENT' || raw === 'PAID') return 'SETTLEMENT';
    if (raw === 'CANCELLED') return 'CANCELLED';
    if (raw === 'DENY') return 'DENY';
    if (raw === 'EXPIRED') return 'EXPIRED';
    if (typeof meta['expires_at'] === 'string') {
      const expMs = Date.parse(meta['expires_at']);
      if (Number.isFinite(expMs) && expMs <= Date.now()) {
        return 'EXPIRED';
      }
    }
    return 'PENDING';
  }

  async listInvoices(
    organizationId: string,
    query: { page?: string; page_size?: string } = {},
  ): Promise<
    SubscriptionInvoiceHistoryItem[] | EnvelopedPayload<SubscriptionInvoiceHistoryItem[]>
  > {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<SubscriptionInvoiceHistoryRow>(
        client,
        LIST_SUBSCRIPTION_INVOICES_SQL,
        [organizationId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 50 },
      );
      const items: SubscriptionInvoiceHistoryItem[] = rows.map((row) => {
        const metaObj = row.metadata ?? {};
        const orderId =
          typeof metaObj['order_id'] === 'string' ? metaObj['order_id'] : row.external_id;
        const planCode =
          typeof metaObj['plan_code'] === 'string' ? metaObj['plan_code'] : 'UNKNOWN';
        const planName = typeof metaObj['plan_name'] === 'string' ? metaObj['plan_name'] : planCode;
        const billingInterval: CheckoutBillingInterval =
          metaObj['billing_interval'] === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
        const amount = typeof metaObj['amount'] === 'string' ? metaObj['amount'] : '0.0000';
        const baseAmount =
          typeof metaObj['base_amount'] === 'string' ? metaObj['base_amount'] : amount;
        const prorationCredit =
          typeof metaObj['proration_credit'] === 'string' ? metaObj['proration_credit'] : '0.0000';
        const status = this.normalizeStoredSettlementStatus(metaObj);

        return {
          id: row.id,
          invoice_number: `INV-${orderId}`,
          order_id: orderId,
          payment_reference: row.external_id,
          provider: row.provider,
          plan_code: planCode,
          plan_name: planName,
          billing_interval: billingInterval,
          payment_method:
            typeof metaObj['payment_method'] === 'string' ? metaObj['payment_method'] : 'QRIS',
          currency_code:
            typeof metaObj['currency_code'] === 'string' ? metaObj['currency_code'] : 'IDR',
          base_amount: baseAmount,
          proration_credit: prorationCredit,
          amount,
          status,
          mode: metaObj['mode'] === 'LIVE' ? 'LIVE' : 'SANDBOX',
          issued_at: row.created_at.toISOString(),
          settled_at: typeof metaObj['settled_at'] === 'string' ? metaObj['settled_at'] : null,
          expires_at: typeof metaObj['expires_at'] === 'string' ? metaObj['expires_at'] : null,
          organization_name: row.organization_name,
          tax_registration_no: row.tax_registration_no,
        };
      });
      return wrapOptionalPagination(items, meta);
    });
  }

  async getCheckoutStatus(
    organizationId: string,
    paymentReference: string,
  ): Promise<SubscriptionCheckoutStatusView> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<SubscriptionCheckoutStatusRow>(
        FIND_SUBSCRIPTION_CHECKOUT_STATUS_SQL,
        [organizationId, paymentReference.trim()],
      );
      const row = res.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Referensi checkout langganan tidak ditemukan.',
        });
      }
      const meta = row.metadata ?? {};
      const settlementStatus = this.normalizeStoredSettlementStatus(meta);

      return {
        payment_reference: row.payment_reference,
        order_id: typeof meta['order_id'] === 'string' ? meta['order_id'] : null,
        provider: row.provider,
        settlement_status: settlementStatus,
        settled_at: typeof meta['settled_at'] === 'string' ? meta['settled_at'] : null,
        subscription_id: row.subscription_id,
        subscription_status: row.subscription_status,
        current_period_end: row.current_period_end.toISOString(),
        active_plan_code: row.active_plan_code,
        active_plan_name: row.active_plan_name,
      };
    });
  }

  private classifyWebhookFailureStatus(rawStatus?: string): 'EXPIRED' | 'CANCELLED' | 'DENY' {
    const upper = (rawStatus ?? '').trim().toUpperCase();
    if (upper === 'DENY' || upper === 'FAILURE' || upper === 'FAILED' || upper === 'PAYMENT.FAILED') {
      return 'DENY';
    }
    if (upper === 'CANCEL' || upper === 'CANCELED' || upper === 'CANCELLED' || upper === 'VOID') {
      return 'CANCELLED';
    }
    return 'EXPIRED';
  }

  /**
   * Menyelesaikan pelunasan / terminal status checkout langganan SaaS (`PCSUB-*`) di dalam transaksi tenant RLS
   * saat webhook pembayaran masuk (CoolPay) mengonfirmasi `PAID`, `EXPIRED`, `CANCELED`, atau `FAILED`.
   */
  async trySettleSubscriptionWebhookInTx(
    client: PoolClient,
    params: {
      organizationId: string;
      provider: string;
      providerRef: string;
      fallbackRef?: string;
      eventId: string;
      normalizedStatus: 'SUCCEEDED' | 'FAILED' | 'PENDING';
      rawTransactionStatus?: string;
      grossAmount?: string;
    },
  ): Promise<{
    matched: boolean;
    subscriptionId?: string;
    planCode?: string;
    planName?: string;
    activated?: boolean;
    terminalStatus?: 'SETTLEMENT' | 'EXPIRED' | 'CANCELLED' | 'DENY';
    ownerContact?: OrgOwnerContactRow | null;
    invoiceNumber?: string;
    billingInterval?: string;
    amount?: string;
    paymentMethod?: string;
    latePaymentAlert?: SubscriptionLatePaymentAlert | null;
  }> {
    let extRes = await client.query<SubscriptionCheckoutExtRefRow>(
      FIND_SUBSCRIPTION_CHECKOUT_EXT_REF_SQL,
      [params.organizationId, params.providerRef],
    );
    if (!extRes.rows[0] && params.fallbackRef && params.fallbackRef !== params.providerRef) {
      extRes = await client.query<SubscriptionCheckoutExtRefRow>(
        FIND_SUBSCRIPTION_CHECKOUT_EXT_REF_SQL,
        [params.organizationId, params.fallbackRef],
      );
    }
    const ext = extRes.rows[0];
    if (!ext) {
      return { matched: false };
    }

    const meta = ext.metadata ?? {};
    const currentStatus =
      typeof meta['settlement_status'] === 'string' ? meta['settlement_status'] : 'PENDING';
    const metaPlanName = typeof meta['plan_name'] === 'string' ? meta['plan_name'] : undefined;
    const metaPlanCode = typeof meta['plan_code'] === 'string' ? meta['plan_code'] : undefined;
    const metaOrderId =
      typeof meta['order_id'] === 'string' ? meta['order_id'] : ext.external_id;
    const metaInvoiceNumber = `INV-${metaOrderId}`;
    const metaBillingInterval =
      typeof meta['billing_interval'] === 'string' ? meta['billing_interval'] : undefined;
    const metaAmount = typeof meta['amount'] === 'string' ? meta['amount'] : undefined;
    const metaPaymentMethod =
      typeof meta['payment_method'] === 'string' ? meta['payment_method'] : undefined;

    if (params.normalizedStatus === 'FAILED') {
      if (currentStatus === 'SETTLEMENT' || currentStatus === 'PAID') {
        return {
          matched: true,
          subscriptionId: ext.subscription_id,
          planCode: metaPlanCode,
          planName: metaPlanName,
          activated: false,
        };
      }
      const terminalStatus = this.classifyWebhookFailureStatus(params.rawTransactionStatus);
      if (currentStatus === 'PENDING') {
        await client.query(MARK_SUBSCRIPTION_CHECKOUT_TERMINAL_SQL, [
          ext.id,
          params.organizationId,
          terminalStatus,
          `COOLPAY_WEBHOOK_${terminalStatus}`,
        ]);
      }
      const ownerRes = await client.query<OrgOwnerContactRow>(FIND_ORG_OWNER_CONTACT_SQL, [
        params.organizationId,
      ]);
      return {
        matched: true,
        subscriptionId: ext.subscription_id,
        planCode: metaPlanCode,
        planName: metaPlanName,
        activated: false,
        terminalStatus,
        ownerContact: ownerRes.rows[0] ?? null,
        invoiceNumber: metaInvoiceNumber,
        billingInterval: metaBillingInterval,
        amount: metaAmount,
        paymentMethod: metaPaymentMethod,
      };
    }

    if (params.normalizedStatus !== 'SUCCEEDED') {
      return { matched: true, subscriptionId: ext.subscription_id, activated: false };
    }

    if (currentStatus === 'SETTLEMENT' || currentStatus === 'PAID') {
      return {
        matched: true,
        subscriptionId: ext.subscription_id,
        planCode: metaPlanCode,
        planName: metaPlanName,
        activated: false,
      };
    }

    if (params.grossAmount !== undefined) {
      const incomingAmt = Number(params.grossAmount);
      const expectedAmt = Number(meta['amount']);
      if (
        !Number.isFinite(incomingAmt) ||
        !Number.isFinite(expectedAmt) ||
        Math.abs(incomingAmt - expectedAmt) > 1
      ) {
        await this.audit.recordBestEffort({
          organizationId: params.organizationId,
          actorType: 'WEBHOOK',
          action: 'SUBSCRIPTION_WEBHOOK_AMOUNT_MISMATCH',
          resourceType: 'Subscription',
          resourceId: ext.subscription_id,
          outcome: 'DENIED',
          reason: `Nominal webhook (${params.grossAmount}) tidak cocok dengan tagihan checkout langganan (${String(meta['amount'] ?? '')}).`,
          metadata: {
            provider: params.provider,
            provider_event_id: params.eventId,
            payment_reference: ext.external_id,
            plan_code: metaPlanCode ?? null,
            expected_amount: meta['amount'] ?? null,
            received_amount: params.grossAmount,
          },
        });
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Nominal pembayaran webhook tidak sesuai dengan tagihan langganan.',
        });
      }
    }

    if (
      currentStatus === 'CANCELLED' ||
      currentStatus === 'EXPIRED' ||
      currentStatus === 'DENY'
    ) {
      await this.audit.recordInTx(client, {
        organizationId: params.organizationId,
        actorType: 'WEBHOOK',
        action: 'SUBSCRIPTION_LATE_WEBHOOK_ANOMALY',
        resourceType: 'Subscription',
        resourceId: ext.subscription_id,
        outcome: 'DENIED',
        reason: `Webhook pelunasan terlambat (${params.provider}) diterima untuk checkout berstatus ${currentStatus}; langganan aktif tidak diubah dan memerlukan refund manual.`,
        metadata: {
          provider: params.provider,
          provider_event_id: params.eventId,
          payment_reference: ext.external_id,
          order_id: metaOrderId,
          previous_settlement_status: currentStatus,
          plan_code: metaPlanCode ?? null,
          requires_manual_review: true,
          requires_manual_refund: true,
        },
      });
      const ownerRes = await client.query<OrgOwnerContactRow>(FIND_ORG_OWNER_CONTACT_SQL, [
        params.organizationId,
      ]);
      const ownerContact = ownerRes.rows[0] ?? null;
      return {
        matched: true,
        subscriptionId: ext.subscription_id,
        planCode: metaPlanCode,
        planName: metaPlanName,
        activated: false,
        ownerContact,
        latePaymentAlert: {
          ownerContact,
          paymentReference: ext.external_id,
          orderId: metaOrderId,
          amount: params.grossAmount ?? metaAmount ?? null,
          previousStatus: currentStatus,
          planName: metaPlanName ?? metaPlanCode ?? null,
        },
      };
    }

    const planCode = metaPlanCode ?? null;
    if (!planCode) {
      return { matched: true, subscriptionId: ext.subscription_id, activated: false };
    }

    const planRes = await client.query<ChangePlanQueryRow>(FIND_ACTIVE_PLAN_BY_CODE_SQL, [
      planCode,
    ]);
    const targetPlan = planRes.rows[0];
    if (!targetPlan) {
      return { matched: true, subscriptionId: ext.subscription_id, activated: false };
    }

    const billingInterval =
      typeof meta['billing_interval'] === 'string' ? meta['billing_interval'] : 'MONTHLY';
    const durationDays = billingInterval === 'YEARLY' ? 365 : 30;
    const prorationCreditUsed = Number(meta['proration_credit'] ?? 0);
    // Untuk perpanjangan dini pada paket yang sama (tanpa potongan kredit prorata),
    // tambahkan durasi di atas GREATEST(current_period_end, NOW()) agar sisa hari berbayar tidak pernah hilang.
    const shouldStackDuration = prorationCreditUsed <= 0;

    await client.query(ACTIVATE_SUBSCRIPTION_FROM_CHECKOUT_SQL, [
      ext.subscription_id,
      targetPlan.id,
      params.organizationId,
      String(durationDays),
      ext.external_id,
      shouldStackDuration,
    ]);

    await client.query(DELETE_SCHEDULED_PLAN_CHANGE_SQL, [
      params.organizationId,
      ext.subscription_id,
    ]);

    const { maxBranches } = await this.syncEntitlementsFromPlanInTx(
      client,
      params.organizationId,
      targetPlan.id,
    );
    await this.enforceBranchQuotaForPlanInTx(client, params.organizationId, maxBranches);

    await client.query(MARK_SUBSCRIPTION_CHECKOUT_SETTLED_SQL, [
      ext.id,
      params.organizationId,
      params.eventId,
    ]);

    await this.outbox.publishInTx(client, {
      organizationId: params.organizationId,
      aggregateType: 'Subscription',
      aggregateId: ext.subscription_id,
      eventType: 'subscription.payment.settled',
      payload: {
        organization_id: params.organizationId,
        subscription_id: ext.subscription_id,
        plan_code: targetPlan.code,
        plan_name: targetPlan.name,
        billing_interval: billingInterval,
        provider: params.provider,
        payment_reference: ext.external_id,
      },
    });

    await this.audit.recordInTx(client, {
      organizationId: params.organizationId,
      actorType: 'WEBHOOK',
      action: 'SUBSCRIPTION_ACTIVATED_BY_PAYMENT_WEBHOOK',
      resourceType: 'Subscription',
      resourceId: ext.subscription_id,
      metadata: {
        provider: params.provider,
        provider_event_id: params.eventId,
        payment_reference: ext.external_id,
        plan_code: targetPlan.code,
        duration_days: durationDays,
      },
    });

    const ownerRes = await client.query<OrgOwnerContactRow>(FIND_ORG_OWNER_CONTACT_SQL, [
      params.organizationId,
    ]);

    return {
      matched: true,
      subscriptionId: ext.subscription_id,
      planCode: targetPlan.code,
      planName: targetPlan.name,
      activated: true,
      terminalStatus: 'SETTLEMENT',
      ownerContact: ownerRes.rows[0] ?? null,
      invoiceNumber: metaInvoiceNumber,
      billingInterval,
      amount: metaAmount,
      paymentMethod: metaPaymentMethod,
    };
  }

  async finalizeSettledSubscriptionPostCommit(params: {
    organizationId: string;
    terminalStatus?: 'SETTLEMENT' | 'EXPIRED' | 'CANCELLED' | 'DENY';
    planName?: string;
    ownerContact?: OrgOwnerContactRow | null;
    invoiceNumber?: string;
    billingInterval?: string;
    amount?: string;
    paymentMethod?: string;
    latePaymentAlert?: SubscriptionLatePaymentAlert | null;
  }): Promise<void> {
    if (params.latePaymentAlert) {
      const alert = params.latePaymentAlert;
      const recipients = new Set<string>();
      const ownerEmail = alert.ownerContact?.email?.trim().toLowerCase();
      if (ownerEmail && ownerEmail.includes('@')) {
        recipients.add(ownerEmail);
      }
      const platformAdminEmail = this.config.get('PLATFORM_ADMIN_EMAIL')?.trim().toLowerCase();
      if (platformAdminEmail && platformAdminEmail.includes('@')) {
        recipients.add(platformAdminEmail);
      }

      const orgLabel = alert.ownerContact?.organization_name || params.organizationId;
      for (const to of recipients) {
        void this.mail
          .sendActionEmail({
            to,
            subject: `Dana Terlambat Masuk — Perlu Refund Manual (${alert.orderId})`,
            brandName: 'Pawsnora',
            brandSubtitle: 'Peringatan Rekonsiliasi Pembayaran CoolPay',
            badge: { text: 'PERLU REFUND MANUAL', tone: 'danger' },
            heading: 'Dana Terlambat Masuk — Perlu Refund Manual',
            body: `Sistem menerima notifikasi pelunasan CoolPay untuk tagihan langganan ${orgLabel} yang sebelumnya sudah berstatus ${alert.previousStatus}. Demi keamanan, status langganan aktif saat ini tidak diubah secara otomatis dan dana ini memerlukan verifikasi serta proses refund manual.`,
            highlightBox: {
              label: 'Referensi CoolPay',
              value: alert.paymentReference,
              hint: `Order ID: ${alert.orderId} · Status Sebelumnya: ${alert.previousStatus}`,
            },
            details: [
              { label: 'Organisasi', value: orgLabel },
              ...(alert.planName ? [{ label: 'Paket Tagihan', value: alert.planName }] : []),
              { label: 'Nomor Order', value: alert.orderId },
              { label: 'Referensi CoolPay', value: alert.paymentReference },
              ...(alert.amount
                ? [{ label: 'Nominal Masuk', value: formatEmailIdr(alert.amount), emphasize: true }]
                : []),
              { label: 'Status Tagihan Sebelumnya', value: alert.previousStatus, emphasize: true },
            ],
            noticeBox: {
              tone: 'warning',
              title: 'Tindakan yang Diperlukan',
              text: 'Periksa mutasi pada Dashboard CoolPay menggunakan referensi di atas dan lakukan proses refund manual atau rekonsiliasi bersama tim administrasi Pawsnora.',
            },
            actionLabel: 'Buka Halaman Langganan',
            actionUrl: `${this.mail.webBaseUrl}/select-org`,
            footnote: 'Peringatan keamanan penagihan otomatis dari Pawsnora.',
          })
          .catch(() => undefined);
      }

      if (!params.terminalStatus) {
        return;
      }
    }

    const status = params.terminalStatus ?? 'SETTLEMENT';
    const cycleLabel =
      params.billingInterval === 'YEARLY'
        ? 'Tahunan (365 Hari)'
        : params.billingInterval === 'MONTHLY'
          ? 'Bulanan (30 Hari)'
          : null;

    if (status === 'SETTLEMENT') {
      await Promise.all([
        this.cache.invalidateOrgEntitlements(params.organizationId),
        this.cache.deleteKey('public:promos:all:v1'),
      ]);
      this.realtime.publishBranchEvent({
        organizationId: params.organizationId,
        eventType: 'subscription.updated',
        toastTone: 'ok',
        title: 'Pembayaran Lunas (Settlement)',
        message: params.planName
          ? `Paket ${params.planName} kini AKTIF dan seluruh modul sudah terbuka.`
          : 'Pembayaran langganan Anda berhasil diterima dan paket kini AKTIF.',
        invalidateKeys: [
          'subscription-current',
          'subscription-entitlements',
          'subscription-usage',
          'subscription-checkout-options',
          'subscription-invoices',
          'branches',
          'organization-overview',
          'organizations',
        ],
      });

      if (params.ownerContact?.email && params.planName) {
        void this.mail
          .sendActionEmail({
            to: params.ownerContact.email,
            subject: `Langganan ${params.planName} Pawsnora Aktif`,
            brandName: 'Pawsnora',
            brandSubtitle: 'Konfirmasi Pembayaran Langganan',
            badge: { text: 'PEMBAYARAN LUNAS', tone: 'forest' },
            heading: `Pembayaran langganan ${params.ownerContact.organization_name} telah diterima`,
            body: `Terima kasih ${params.ownerContact.full_name}. Paket ${params.planName} Anda kini berstatus AKTIF dan seluruh modul pada paket tersebut sudah terbuka otomatis.`,
            highlightBox: params.invoiceNumber
              ? {
                  label: 'Nomor Invoice',
                  value: params.invoiceNumber,
                  hint: 'Pembayaran telah terkonfirmasi lunas (Settlement)',
                }
              : undefined,
            details: [
              { label: 'Organisasi', value: params.ownerContact.organization_name },
              { label: 'Paket Aktif', value: params.planName, emphasize: true },
              ...(cycleLabel ? [{ label: 'Siklus Langganan', value: cycleLabel }] : []),
              ...(params.amount
                ? [{ label: 'Nominal Dibayar', value: formatEmailIdr(params.amount), emphasize: true }]
                : []),
              ...(params.paymentMethod
                ? [{ label: 'Metode Pembayaran', value: params.paymentMethod }]
                : []),
              { label: 'Status', value: 'AKTIF · Lunas' },
            ],
            noticeBox: {
              tone: 'forest',
              title: 'Seluruh Modul Terbuka Otomatis',
              text: 'Kuota cabang, staf, serta fitur pada paket Anda sudah disinkronkan. Riwayat invoice dapat diunduh kapan saja dari menu Langganan.',
            },
            actionLabel: 'Buka Ruang Kerja',
            actionUrl: `${this.mail.webBaseUrl}/select-org`,
            footnote: 'Email ini dikirim otomatis oleh sistem penagihan Pawsnora.',
          })
          .catch(() => undefined);
      }
      return;
    }

    const messageMap: Record<
      'EXPIRED' | 'CANCELLED' | 'DENY',
      { title: string; message: string; tone: 'danger' | 'info' }
    > = {
      EXPIRED: {
        title: 'Tagihan Kedaluwarsa (Expired)',
        message:
          'Batas waktu pembayaran telah berakhir. Silakan terbitkan tagihan baru jika ingin melanjutkan.',
        tone: 'info',
      },
      CANCELLED: {
        title: 'Tagihan Dibatalkan (Cancelled)',
        message: 'Tagihan langganan sebelumnya telah dibatalkan.',
        tone: 'info',
      },
      DENY: {
        title: 'Pembayaran Ditolak (Deny)',
        message:
          'Transaksi ditolak oleh penyedia pembayaran atau bank. Silakan coba metode pembayaran lain.',
        tone: 'danger',
      },
    };
    const info = messageMap[status];

    this.realtime.publishBranchEvent({
      organizationId: params.organizationId,
      eventType: 'subscription.updated',
      toastTone: info.tone,
      title: info.title,
      message: info.message,
      invalidateKeys: [
        'subscription-checkout-options',
        'subscription-current',
        'subscription-invoices',
      ],
    });

    if (params.ownerContact?.email && (status === 'EXPIRED' || status === 'DENY')) {
      void this.mail
        .sendActionEmail({
          to: params.ownerContact.email,
          subject: `${info.title} — Langganan Pawsnora`,
          brandName: 'Pawsnora',
          brandSubtitle: 'Penagihan Langganan SaaS',
          badge: {
            text: status === 'DENY' ? 'PEMBAYARAN DITOLAK' : 'TAGIHAN KEDALUWARSA',
            tone: status === 'DENY' ? 'danger' : 'warning',
          },
          heading: `${info.title} untuk ${params.ownerContact.organization_name}`,
          body: `Halo ${params.ownerContact.full_name}, ${info.message}`,
          highlightBox: params.invoiceNumber
            ? {
                label: 'Referensi Tagihan',
                value: params.invoiceNumber,
                hint: status === 'DENY' ? 'Pembayaran ditolak penyedia' : 'Melewati batas waktu pembayaran',
              }
            : undefined,
          details: [
            { label: 'Organisasi', value: params.ownerContact.organization_name },
            ...(params.planName ? [{ label: 'Paket', value: params.planName }] : []),
            ...(cycleLabel ? [{ label: 'Siklus', value: cycleLabel }] : []),
            ...(params.amount ? [{ label: 'Nominal', value: formatEmailIdr(params.amount) }] : []),
            {
              label: 'Status Tagihan',
              value: status === 'DENY' ? 'Ditolak (Deny)' : 'Kedaluwarsa (Expired)',
              emphasize: true,
            },
          ],
          noticeBox: {
            tone: 'warning',
            title: 'Terbitkan Tagihan Baru',
            text: 'Anda dapat memilih metode pembayaran lain dan menerbitkan tagihan baru kapan saja melalui halaman Langganan.',
          },
          actionLabel: 'Buka Halaman Langganan',
          actionUrl: `${this.mail.webBaseUrl}/select-org`,
          footnote: 'Email ini dikirim otomatis oleh sistem penagihan Pawsnora.',
        })
        .catch(() => undefined);
    }
  }
}
