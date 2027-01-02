import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import {
  COOLPAY_DB_METHODS_CACHE_TTL_MS,
  COOLPAY_DEFAULT_BASE_URL,
  COOLPAY_HTTP_TIMEOUT_MS,
  COOLPAY_METHOD_META,
  COOLPAY_PAYMENT_METHOD_CATALOG,
  COOLPAY_UPSTREAM_METHODS_CACHE_TTL_MS,
} from './coolpay-gateway.constants';
import {
  assertValidCoolpayChargeAmount,
  buildCoolpayCallbackUrl,
  buildDeterministicCoolpaySandboxCharge,
  isPlainObject,
  mapCoolpayTransactionToChargeResult,
  normalizeCoolpayCustomer,
  verifyCoolpayHmacSignature,
  type CoolpayTransactionData,
} from './coolpay-gateway.helpers';
import type {
  CoolpayPaymentMethodOption,
  PaymentGatewayChargeInput,
  PaymentGatewayChargeResult,
} from './subscriptions.types';

interface CoolpaySettingRow {
  value_json: { enabled_codes?: unknown } | null;
}

export interface CoolpayTransactionStatusResult {
  found: boolean;
  status?: string;
  reference?: string;
  merchantRef?: string;
  amount?: number;
  paidAt?: string | null;
}

/**
 * Adapter Payment Gateway CoolPay (Live / Sandbox API & Sandbox Deterministik Lokal).
 * - Mode otomatis terdeteksi dari prefix `COOLPAY_API_KEY`: `cp_live_sk_...` (LIVE) vs `cp_test_sk_...` (SANDBOX).
 * - Bila `COOLPAY_API_KEY` belum diisi (dev/CI/E2E), fallback otomatis ke charge Sandbox deterministik lokal (`CP-SBX-*`).
 */
@Injectable()
export class PaymentGatewayAdapterService {
  private readonly logger = new Logger(PaymentGatewayAdapterService.name);
  private cachedDbMethods: {
    expiresAt: number;
    methods: CoolpayPaymentMethodOption[];
  } | null = null;
  private cachedUpstreamAvailability: {
    expiresAt: number;
    availabilityByCode: Map<string, boolean>;
  } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  private resolveChargeContext(input: PaymentGatewayChargeInput): 'SUBSCRIPTION' | 'STOREFRONT' {
    if (input.chargeContext) {
      return input.chargeContext;
    }
    return input.planCode === 'STOREFRONT_ORDER' ? 'STOREFRONT' : 'SUBSCRIPTION';
  }

  private getCoolpayBaseUrl(): string {
    return (this.config.get('COOLPAY_BASE_URL')?.trim() || COOLPAY_DEFAULT_BASE_URL).replace(
      /\/+$/,
      '',
    );
  }

  private getPlatformApiKey(): string {
    return this.config.get('COOLPAY_API_KEY')?.trim() || '';
  }

  invalidateCoolpayMethodsCache(): void {
    this.cachedDbMethods = null;
    this.cachedUpstreamAvailability = null;
  }

  getAllCoolpayPaymentMethodsCatalog(): CoolpayPaymentMethodOption[] {
    return [...COOLPAY_PAYMENT_METHOD_CATALOG];
  }

  getCoolpayRuntimeStatus(): {
    configured: boolean;
    isProduction: boolean;
    mode: 'LIVE' | 'SANDBOX';
  } {
    const apiKey = this.getPlatformApiKey();
    const configured = Boolean(apiKey);
    const isProduction = configured && apiKey.startsWith('cp_live_');
    return {
      configured,
      isProduction,
      mode: isProduction ? 'LIVE' : 'SANDBOX',
    };
  }

  /**
   * Daftar metode pembayaran CoolPay aktif dari `platform_site_settings` (`coolpay_payment_methods`),
   * dengan fallback env `COOLPAY_ENABLED_METHODS`, dan penyaringan otomatis terhadap ketersediaan upstream
   * `GET /v1/payment-methods` (di-cache 60 detik bila `COOLPAY_API_KEY` dikonfigurasi).
   */
  async listCoolpayPaymentMethodsAsync(): Promise<CoolpayPaymentMethodOption[]> {
    const configuredMethods = await this.loadConfiguredMethodsAsync();
    const apiKey = this.getPlatformApiKey();
    if (!apiKey) {
      return configuredMethods;
    }

    const upstreamMap = await this.fetchUpstreamAvailabilityMap(apiKey);
    if (!upstreamMap || upstreamMap.size === 0) {
      return configuredMethods;
    }

    const filtered = configuredMethods.filter((m) => upstreamMap.get(m.code) !== false);
    return filtered.length > 0 ? filtered : configuredMethods;
  }

  /**
   * Fallback sinkron (env `COOLPAY_ENABLED_METHODS`).
   */
  listCoolpayPaymentMethods(): CoolpayPaymentMethodOption[] {
    const rawAllow = this.config.get('COOLPAY_ENABLED_METHODS')?.trim();
    if (!rawAllow) {
      return [...COOLPAY_PAYMENT_METHOD_CATALOG];
    }
    const allowed = new Set(
      rawAllow
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    );
    const filtered = COOLPAY_PAYMENT_METHOD_CATALOG.filter((m) => allowed.has(m.code));
    return filtered.length > 0 ? filtered : [...COOLPAY_PAYMENT_METHOD_CATALOG];
  }

  private async loadConfiguredMethodsAsync(): Promise<CoolpayPaymentMethodOption[]> {
    if (this.cachedDbMethods && Date.now() < this.cachedDbMethods.expiresAt) {
      return [...this.cachedDbMethods.methods];
    }

    try {
      const res = await this.prisma.queryGlobal<CoolpaySettingRow>(
        `SELECT value_json FROM platform_site_settings WHERE key = 'coolpay_payment_methods' LIMIT 1`,
      );
      const rawCodes = res.rows[0]?.value_json?.enabled_codes;
      if (Array.isArray(rawCodes) && rawCodes.length > 0) {
        const allowed = new Set(
          rawCodes
            .filter((item): item is string => typeof item === 'string')
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean),
        );
        const filtered = COOLPAY_PAYMENT_METHOD_CATALOG.filter((m) => allowed.has(m.code));
        if (filtered.length > 0) {
          this.cachedDbMethods = {
            expiresAt: Date.now() + COOLPAY_DB_METHODS_CACHE_TTL_MS,
            methods: filtered,
          };
          return [...filtered];
        }
      }
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Gagal memuat pengaturan metode CoolPay dari DB; menggunakan fallback env.',
      );
    }

    const fallback = this.listCoolpayPaymentMethods();
    this.cachedDbMethods = {
      expiresAt: Date.now() + COOLPAY_DB_METHODS_CACHE_TTL_MS,
      methods: fallback,
    };
    return [...fallback];
  }

  private async fetchUpstreamAvailabilityMap(
    apiKey: string,
  ): Promise<Map<string, boolean> | null> {
    if (
      this.cachedUpstreamAvailability &&
      Date.now() < this.cachedUpstreamAvailability.expiresAt
    ) {
      return this.cachedUpstreamAvailability.availabilityByCode;
    }

    const baseUrl = this.getCoolpayBaseUrl();
    try {
      const resp = await fetch(`${baseUrl}/v1/payment-methods`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(COOLPAY_HTTP_TIMEOUT_MS),
      });
      if (!resp.ok) {
        this.logger.warn(
          { status: resp.status },
          'CoolPay GET /v1/payment-methods mengembalikan status non-2xx; menggunakan katalog lokal.',
        );
        return null;
      }

      const raw = (await resp.json().catch(() => null)) as unknown;
      const list = Array.isArray(raw)
        ? raw
        : isPlainObject(raw) && Array.isArray(raw.data)
          ? raw.data
          : isPlainObject(raw) && Array.isArray(raw.payment_methods)
            ? raw.payment_methods
            : null;
      if (!list) return null;

      const availabilityByCode = new Map<string, boolean>();
      for (const item of list) {
        if (!isPlainObject(item)) continue;
        const rawCode =
          typeof item.code === 'string'
            ? item.code
            : typeof item.method_code === 'string'
              ? item.method_code
              : typeof item.method === 'string'
                ? item.method
                : '';
        const normalizedCode = rawCode.trim().toUpperCase();
        if (!normalizedCode) continue;
        const isAvailable =
          item.available !== false && item.is_available !== false && item.enabled !== false;
        availabilityByCode.set(normalizedCode, isAvailable);
      }

      this.cachedUpstreamAvailability = {
        expiresAt: Date.now() + COOLPAY_UPSTREAM_METHODS_CACHE_TTL_MS,
        availabilityByCode,
      };
      return availabilityByCode;
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Gagal menyinkronkan ketersediaan metode CoolPay upstream; menggunakan katalog lokal.',
      );
      return null;
    }
  }

  /**
   * Memeriksa status transaksi aktual ke CoolPay API (`GET /v1/transactions/{reference}`).
   */
  async fetchCoolpayTransactionStatus(
    reference: string,
    apiKeyOverride?: string,
  ): Promise<CoolpayTransactionStatusResult> {
    const apiKey = apiKeyOverride?.trim() || this.getPlatformApiKey();
    const cleanRef = reference.trim();
    if (!apiKey || !cleanRef) {
      return { found: false };
    }

    const baseUrl = this.getCoolpayBaseUrl();
    try {
      const resp = await fetch(`${baseUrl}/v1/transactions/${encodeURIComponent(cleanRef)}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(COOLPAY_HTTP_TIMEOUT_MS),
      });
      const raw = (await resp.json().catch(() => null)) as unknown;
      const tx = this.unwrapTransactionData(raw);
      if (!resp.ok || !tx?.status) {
        return { found: false };
      }

      const parsedAmount =
        typeof tx.amount === 'number'
          ? tx.amount
          : typeof tx.amount === 'string' && tx.amount.trim() !== ''
            ? Number(tx.amount)
            : undefined;

      return {
        found: true,
        status: String(tx.status).trim().toUpperCase(),
        reference: tx.reference ? String(tx.reference) : cleanRef,
        merchantRef: tx.merchant_ref ? String(tx.merchant_ref) : undefined,
        amount: parsedAmount !== undefined && Number.isFinite(parsedAmount) ? parsedAmount : undefined,
        paidAt: tx.paid_at ? String(tx.paid_at) : null,
      };
    } catch (err) {
      this.logger.warn(
        { reference: cleanRef, err: err instanceof Error ? err.message : String(err) },
        'Gagal mengambil status transaksi CoolPay untuk rekonsiliasi.',
      );
      return { found: false };
    }
  }

  verifyCoolpayWebhookSignature(
    rawBody: string,
    signatureHeader: string | undefined,
    secrets: readonly string[],
  ): boolean {
    return verifyCoolpayHmacSignature(rawBody, signatureHeader, secrets);
  }

  async createCharge(input: PaymentGatewayChargeInput): Promise<PaymentGatewayChargeResult> {
    const rawNumericAmount = Number(input.amount);
    assertValidCoolpayChargeAmount(input.paymentMethod, rawNumericAmount);

    const chargeContext = this.resolveChargeContext(input);
    const apiKey = input.tenantCredential?.apiKey?.trim() || this.getPlatformApiKey();
    if (!apiKey) {
      return buildDeterministicCoolpaySandboxCharge(input, chargeContext);
    }

    return this.chargeWithCoolpay(input, apiKey, chargeContext);
  }

  private async chargeWithCoolpay(
    input: PaymentGatewayChargeInput,
    apiKey: string,
    chargeContext: 'SUBSCRIPTION' | 'STOREFRONT',
  ): Promise<PaymentGatewayChargeResult> {
    const baseUrl = this.getCoolpayBaseUrl();
    const merchantRef = input.orderId.slice(0, 64);
    const methodMeta = COOLPAY_METHOD_META[input.paymentMethod];
    const amountInt = Math.round(Number(input.amount));
    const customer = normalizeCoolpayCustomer(
      input.customerName,
      input.customerEmail,
      merchantRef,
    );
    const description =
      chargeContext === 'STOREFRONT'
        ? `${input.merchantName?.trim() || 'Toko'} — ${input.planName}`.slice(0, 120)
        : `Langganan Pawsnora ${input.planName} (${input.billingInterval})`.slice(0, 120);
    const callbackUrl = buildCoolpayCallbackUrl(
      this.config.get('APP_PUBLIC_URL'),
      chargeContext,
      input.orgSlug,
    );

    const payload: Record<string, unknown> = {
      method: methodMeta.coolpayCode,
      merchant_ref: merchantRef,
      amount: amountInt,
      payment_type: 'closed',
      customer,
      description,
      expires_in: methodMeta.expiresInSeconds,
      ...(callbackUrl ? { callback_url: callbackUrl } : {}),
    };

    let resp: Response;
    try {
      resp = await fetch(`${baseUrl}/v1/transactions`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'Idempotency-Key': input.orderId,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(COOLPAY_HTTP_TIMEOUT_MS),
      });
    } catch (networkErr) {
      const recovered = await this.recoverPendingTransactionByMerchantRef(
        baseUrl,
        apiKey,
        merchantRef,
      );
      if (recovered) {
        return mapCoolpayTransactionToChargeResult(input, recovered, chargeContext, apiKey);
      }
      this.logger.warn(
        { err: networkErr instanceof Error ? networkErr.message : String(networkErr), merchantRef },
        'Koneksi ke CoolPay API gagal saat membuat transaksi',
      );
      throw new DomainException({
        status: HttpStatus.BAD_GATEWAY,
        code: 'DEPENDENCY_UNAVAILABLE',
        message: 'Gateway pembayaran CoolPay sedang tidak dapat dihubungi. Silakan coba beberapa saat lagi.',
      });
    }

    if (resp.status >= 500) {
      const recovered = await this.recoverPendingTransactionByMerchantRef(
        baseUrl,
        apiKey,
        merchantRef,
      );
      if (recovered) {
        return mapCoolpayTransactionToChargeResult(input, recovered, chargeContext, apiKey);
      }
    }

    const raw = (await resp.json().catch(() => ({}))) as unknown;
    const tx = this.unwrapTransactionData(raw);

    if (!resp.ok || !tx) {
      const errMsg = this.extractCoolpayErrorMessage(raw);
      this.logger.warn(
        { status: resp.status, merchantRef, msg: errMsg },
        'CoolPay API menolak permintaan pembuatan transaksi',
      );
      throw new DomainException({
        status: HttpStatus.BAD_GATEWAY,
        code: 'DEPENDENCY_UNAVAILABLE',
        message: `Gateway pembayaran CoolPay menolak permintaan (${resp.status}): ${errMsg}`,
      });
    }

    return mapCoolpayTransactionToChargeResult(input, tx, chargeContext, apiKey);
  }

  /**
   * Idempotency 500/Network Guard (sesuai dokumentasi CoolPay):
   * Bila `POST /v1/transactions` mengembalikan HTTP >= 500 atau timeout jaringan,
   * cari transaksi `PENDING` yang mungkin sudah tercipta via `merchant_ref` sebelum melaporkan gagal.
   */
  private async recoverPendingTransactionByMerchantRef(
    baseUrl: string,
    apiKey: string,
    merchantRef: string,
  ): Promise<CoolpayTransactionData | null> {
    try {
      const listResp = await fetch(
        `${baseUrl}/v1/transactions?merchant_ref=${encodeURIComponent(merchantRef)}&limit=1`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          signal: AbortSignal.timeout(COOLPAY_HTTP_TIMEOUT_MS),
        },
      );
      if (!listResp.ok) return null;

      const listRaw = (await listResp.json().catch(() => null)) as unknown;
      const items = Array.isArray(listRaw)
        ? listRaw
        : isPlainObject(listRaw) && Array.isArray(listRaw.data)
          ? listRaw.data
          : isPlainObject(listRaw) && Array.isArray(listRaw.transactions)
            ? listRaw.transactions
            : [];

      const matched = items.find(
        (item): item is CoolpayTransactionData =>
          isPlainObject(item) &&
          item.merchant_ref === merchantRef &&
          String(item.status ?? '').trim().toUpperCase() === 'PENDING' &&
          typeof item.reference === 'string' &&
          item.reference.trim().length > 0,
      );
      if (!matched?.reference) return null;

      const detailResp = await fetch(
        `${baseUrl}/v1/transactions/${encodeURIComponent(matched.reference)}`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          signal: AbortSignal.timeout(COOLPAY_HTTP_TIMEOUT_MS),
        },
      );
      if (!detailResp.ok) return matched;

      const detailRaw = (await detailResp.json().catch(() => null)) as unknown;
      return this.unwrapTransactionData(detailRaw) ?? matched;
    } catch (err) {
      this.logger.warn(
        { merchantRef, err: err instanceof Error ? err.message : String(err) },
        'Gagal memulihkan transaksi CoolPay via pencarian merchant_ref.',
      );
      return null;
    }
  }

  private unwrapTransactionData(raw: unknown): CoolpayTransactionData | null {
    if (!isPlainObject(raw)) return null;
    if (isPlainObject(raw.data)) {
      return raw.data as CoolpayTransactionData;
    }
    return raw as CoolpayTransactionData;
  }

  private extractCoolpayErrorMessage(raw: unknown): string {
    if (!isPlainObject(raw)) return 'Unknown error';
    if (typeof raw.message === 'string' && raw.message.trim()) return raw.message.trim();
    if (isPlainObject(raw.error) && typeof raw.error.message === 'string') {
      return raw.error.message.trim();
    }
    if (typeof raw.error === 'string' && raw.error.trim()) return raw.error.trim();
    return 'Unknown error';
  }
}
