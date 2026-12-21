import { HttpStatus, Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import { isEmailVerified } from '../../common/auth/account-policy';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { MailService } from '../../common/mail/mail.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PaymentGatewayAdapterService } from './payment-gateway-adapter.service';
import type { ChangePlanDto, CheckoutSubscriptionDto } from './subscriptions.dto';
import { defaultPlanCodeForBusinessType } from './subscriptions.helpers';
import {
  ACTIVATE_SUBSCRIPTION_FROM_CHECKOUT_SQL,
  ACTIVATE_SUBSCRIPTION_PLAN_SQL,
  COUNT_ACTIVE_BRANCHES_SQL,
  COUNT_ACTIVE_STAFF_SQL,
  FIND_ACTIVE_PLAN_BY_CODE_SQL,
  FIND_ACTIVE_PLAN_FOR_CHECKOUT_SQL,
  FIND_CURRENT_SUBSCRIPTION_SQL,
  FIND_ORG_OWNER_CONTACT_SQL,
  FIND_SUBSCRIPTION_CHECKOUT_EXT_REF_SQL,
  FIND_SUBSCRIPTION_CHECKOUT_STATUS_SQL,
  INSERT_SUBSCRIPTION_CHECKOUT_EXT_REF_SQL,
  INSERT_TRIAL_SUBSCRIPTION_SQL,
  LIST_ALL_ACTIVE_PLAN_ENTITLEMENTS_SQL,
  LIST_AVAILABLE_PLANS_SQL,
  LIST_ORG_ENTITLEMENTS_SQL,
  LIST_PLAN_ENTITLEMENTS_SQL,
  LIST_USAGE_LIMITS_SQL,
  LOCK_LATEST_SUBSCRIPTION_SQL,
  LOCK_LATEST_SUBSCRIPTION_WITH_STATUS_SQL,
  MARK_SUBSCRIPTION_CHECKOUT_SETTLED_SQL,
  UPDATE_SUBSCRIPTION_CHECKOUT_REF_SQL,
  UPSERT_ORG_ENTITLEMENT_FROM_PLAN_SQL,
} from './subscriptions.queries';
import type {
  ActivePlanEntitlementRow,
  AvailablePlanSummary,
  ChangePlanQueryRow,
  ChangePlanQueryRow2,
  CheckoutSubscriptionQueryRow,
  CheckoutSubscriptionQueryRow2,
  GetUsageQueryRow,
  GetUsageQueryRow2,
  OrganizationEntitlementRow,
  OrgOwnerContactRow,
  PlanEntitlementRow,
  PlanSummaryRow,
  ProvisionInitialSubscriptionInTxQueryRow,
  ProvisionInitialSubscriptionInTxQueryRow2,
  SubscriptionCheckoutExtRefRow,
  SubscriptionCheckoutResponse,
  SubscriptionCheckoutStatusRow,
  SubscriptionCheckoutStatusView,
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
  ) {}

  async provisionInitialSubscriptionInTx(
    client: PoolClient,
    organizationId: string,
    businessType: string,
    requestedPlanCode?: string,
  ): Promise<{ subscriptionId: string; planCode: string }> {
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
      INSERT_TRIAL_SUBSCRIPTION_SQL,
      [organizationId, plan.id],
    );
    const subscriptionId = subRes.rows[0]?.id;
    if (!subscriptionId) {
      throw new Error('Gagal membuat langganan awal organisasi.');
    }

    await this.syncEntitlementsFromPlanInTx(client, organizationId, plan.id);
    return { subscriptionId, planCode: plan.code };
  }

  private async syncEntitlementsFromPlanInTx(
    client: PoolClient,
    organizationId: string,
    planId: string,
  ): Promise<void> {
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

  async getCurrentSubscription(organizationId: string) {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<SubscriptionWithPlanRow>(FIND_CURRENT_SUBSCRIPTION_SQL, [
        organizationId,
      ]);
      const row = res.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Data langganan tidak ditemukan.',
        });
      }
      return {
        id: row.id,
        status: row.status,
        current_period_start: row.current_period_start.toISOString(),
        current_period_end: row.current_period_end.toISOString(),
        trial_ends_at: row.trial_ends_at?.toISOString() ?? null,
        grace_ends_at: row.grace_ends_at?.toISOString() ?? null,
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
            this.config.get('ALLOW_DIRECT_PLAN_CHANGE') ||
            process.env['ALLOW_DIRECT_PLAN_CHANGE'] === 'true';

          // Cegah upgrade ke paket berbayar lebih tinggi tanpa pelunasan checkout (P0 Monetisasi)
          if (targetPrice > currentPrice && !allowDirectUpgrade) {
            throw new DomainException({
              status: HttpStatus.PAYMENT_REQUIRED,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'PAYMENT_REQUIRED_FOR_UPGRADE',
              message:
                'Upgrade ke paket berbayar yang lebih tinggi wajib melalui Checkout Pembayaran (QRIS / Virtual Account). Paket akan aktif otomatis setelah pelunasan terkonfirmasi.',
            });
          }

          await client.query(ACTIVATE_SUBSCRIPTION_PLAN_SQL, [
            currentSub.id,
            targetPlan.id,
            organizationId,
          ]);
          await this.syncEntitlementsFromPlanInTx(client, organizationId, targetPlan.id);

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
            plan_code: targetPlan.code,
            plan_name: targetPlan.name,
          };
        },
      });
    });

    await this.cache.invalidateOrgEntitlements(organizationId);
    return result.body;
  }

  async checkoutSubscription(
    auth: AuthContext,
    dto: CheckoutSubscriptionDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<SubscriptionCheckoutResponse> {
    const organizationId = auth.organizationId as string;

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
      let subscriptionId = subRes.rows[0]?.id;
      let subscriptionStatus = subRes.rows[0]?.status ?? 'TRIALING';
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

      const basePrice = Number(targetPlan.price_amount);
      const computedNumeric =
        dto.billing_interval === 'YEARLY' && targetPlan.billing_interval !== 'ANNUAL'
          ? basePrice * 10
          : basePrice;
      const checkoutAmount = Math.max(0, computedNumeric).toFixed(4);

      const orderSuffix = idempotencyKey
        ? crypto.createHash('sha256').update(idempotencyKey).digest('hex').slice(0, 12)
        : crypto.randomBytes(6).toString('hex');
      const orderId = `PCSUB-${organizationId.slice(0, 8)}-${orderSuffix}`.toUpperCase();

      const charge = await this.paymentGateway.createCharge({
        orderId,
        organizationId,
        planCode: targetPlan.code,
        planName: targetPlan.name,
        billingInterval: dto.billing_interval,
        paymentMethod: dto.payment_method,
        amount: checkoutAmount,
        currencyCode: targetPlan.currency_code || 'IDR',
        customerName: auth.fullName || 'PetCare OS Owner',
        customerEmail: auth.email,
        preferredProvider: dto.provider,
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
          billing_interval: dto.billing_interval,
          payment_method: charge.payment_method,
          amount: charge.amount,
          currency_code: charge.currency_code,
          mode: charge.mode,
          expires_at: charge.expires_at,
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
        },
      });

      return {
        subscription_id: subscriptionId,
        subscription_status: subscriptionStatus,
        plan_code: targetPlan.code,
        plan_name: targetPlan.name,
        billing_interval: dto.billing_interval,
        order_id: orderId,
        ...charge,
      };
    };

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      if (idempotencyKey?.trim()) {
        const res = await this.idempotency.executeInTenantTx(client, {
          organizationId,
          endpointKey: 'POST:/api/v1/subscriptions/checkout',
          idempotencyKey,
          payload: dto,
          statusCode: 200,
          handler: () => executeCheckout(client),
        });
        return res.body;
      }
      return executeCheckout(client);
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
      const settled = meta['settlement_status'] === 'PAID';
      return {
        payment_reference: row.payment_reference,
        order_id: typeof meta['order_id'] === 'string' ? meta['order_id'] : null,
        provider: row.provider,
        settlement_status: settled ? 'PAID' : 'PENDING',
        settled_at: typeof meta['settled_at'] === 'string' ? meta['settled_at'] : null,
        subscription_id: row.subscription_id,
        subscription_status: row.subscription_status,
        current_period_end: row.current_period_end.toISOString(),
        active_plan_code: row.active_plan_code,
        active_plan_name: row.active_plan_name,
      };
    });
  }

  /**
   * Menyelesaikan pelunasan checkout langganan SaaS (`PCSUB-*`) di dalam transaksi tenant RLS
   * saat webhook pembayaran masuk (Midtrans / Xendit / HMAC) mengonfirmasi status lunas.
   */
  async trySettleSubscriptionWebhookInTx(
    client: PoolClient,
    params: {
      organizationId: string;
      provider: string;
      providerRef: string;
      eventId: string;
      normalizedStatus: 'SUCCEEDED' | 'FAILED' | 'PENDING';
    },
  ): Promise<{
    matched: boolean;
    subscriptionId?: string;
    planCode?: string;
    planName?: string;
    activated?: boolean;
    ownerContact?: OrgOwnerContactRow | null;
  }> {
    const extRes = await client.query<SubscriptionCheckoutExtRefRow>(
      FIND_SUBSCRIPTION_CHECKOUT_EXT_REF_SQL,
      [params.organizationId, params.providerRef],
    );
    const ext = extRes.rows[0];
    if (!ext) {
      return { matched: false };
    }

    if (params.normalizedStatus !== 'SUCCEEDED') {
      return { matched: true, subscriptionId: ext.subscription_id, activated: false };
    }

    const meta = ext.metadata ?? {};
    if (meta['settlement_status'] === 'PAID') {
      return {
        matched: true,
        subscriptionId: ext.subscription_id,
        planCode: typeof meta['plan_code'] === 'string' ? meta['plan_code'] : undefined,
        activated: false,
      };
    }

    const planCode = typeof meta['plan_code'] === 'string' ? meta['plan_code'] : null;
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

    await client.query(ACTIVATE_SUBSCRIPTION_FROM_CHECKOUT_SQL, [
      ext.subscription_id,
      targetPlan.id,
      params.organizationId,
      String(durationDays),
      ext.external_id,
    ]);

    await this.syncEntitlementsFromPlanInTx(client, params.organizationId, targetPlan.id);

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
      ownerContact: ownerRes.rows[0] ?? null,
    };
  }

  async finalizeSettledSubscriptionPostCommit(params: {
    organizationId: string;
    planName?: string;
    ownerContact?: OrgOwnerContactRow | null;
  }): Promise<void> {
    await this.cache.invalidateOrgEntitlements(params.organizationId);
    if (params.ownerContact?.email && params.planName) {
      void this.mail
        .sendActionEmail({
          to: params.ownerContact.email,
          subject: `Langganan ${params.planName} PetCare OS Aktif`,
          heading: `Pembayaran langganan ${params.ownerContact.organization_name} telah diterima`,
          body: `Terima kasih ${params.ownerContact.full_name}. Paket ${params.planName} Anda kini berstatus AKTIF dan seluruh modul pada paket tersebut sudah terbuka otomatis.`,
          actionLabel: 'Buka Ruang Kerja',
          actionUrl: `${this.mail.webBaseUrl}/select-org`,
          footnote: 'Email ini dikirim otomatis oleh sistem penagihan PetCare OS.',
        })
        .catch(() => undefined);
    }
  }
}
