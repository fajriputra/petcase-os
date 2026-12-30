import { Injectable, Logger } from '@nestjs/common';
import crypto from 'node:crypto';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import type {
  MidtransPaymentMethodOption,
  PaymentGatewayChargeInput,
  PaymentGatewayChargeResult,
  PaymentGatewayProvider,
  SubscriptionPaymentMethod,
} from './subscriptions.types';

const GATEWAY_HTTP_TIMEOUT_MS = 10_000;
const MIDTRANS_METHODS_CACHE_TTL_MS = 30_000;

interface MidtransSettingRow {
  value_json: { enabled_codes?: unknown } | null;
}

const BANK_PREFIX_MAP: Partial<
  Record<SubscriptionPaymentMethod, { bank: string; prefix: string }>
> = {
  VA_BCA: { bank: 'BCA', prefix: '3901' },
  VA_MANDIRI: { bank: 'MANDIRI', prefix: '70012' },
  VA_BNI: { bank: 'BNI', prefix: '8277' },
  VA_BRI: { bank: 'BRI', prefix: '2621' },
  VA_PERMATA: { bank: 'PERMATA', prefix: '8562' },
  VA_CIMB: { bank: 'CIMB', prefix: '8059' },
};

const MIDTRANS_PAYMENT_METHOD_CATALOG: readonly MidtransPaymentMethodOption[] = [
  {
    code: 'QRIS',
    label: 'QRIS Dinamis (Semua Bank & E-Wallet)',
    group: 'QRIS & Dompet Digital',
    description:
      'Scan QR dari BCA Mobile, Livin, GoPay, OVO, DANA, ShopeePay & aplikasi QRIS lain.',
  },
  {
    code: 'GOPAY',
    label: 'GoPay (QR / Aplikasi Gojek)',
    group: 'QRIS & Dompet Digital',
    description: 'Scan kode QR GoPay atau buka langsung aplikasi Gojek di ponsel Anda.',
  },
  {
    code: 'SHOPEEPAY',
    label: 'ShopeePay (Aplikasi Shopee)',
    group: 'QRIS & Dompet Digital',
    description: 'Selesaikan pembayaran instan melalui tautan aplikasi ShopeePay.',
  },
  {
    code: 'VA_BCA',
    label: 'Virtual Account BCA',
    group: 'Virtual Account Bank',
    description: 'Transfer ke nomor Virtual Account BCA via myBCA, BCA Mobile, atau ATM BCA.',
  },
  {
    code: 'VA_MANDIRI',
    label: 'Virtual Account Mandiri',
    group: 'Virtual Account Bank',
    description:
      'Transfer ke nomor Virtual Account Mandiri melalui Livin by Mandiri atau ATM Mandiri.',
  },
  {
    code: 'VA_BNI',
    label: 'Virtual Account BNI',
    group: 'Virtual Account Bank',
    description: 'Transfer ke Virtual Account BNI melalui wondr / BNI Mobile Banking atau ATM BNI.',
  },
  {
    code: 'VA_BRI',
    label: 'Virtual Account BRI (BRIVA)',
    group: 'Virtual Account Bank',
    description: 'Transfer ke nomor BRIVA melalui aplikasi BRImo, Internet Banking, atau ATM BRI.',
  },
  {
    code: 'VA_PERMATA',
    label: 'Virtual Account PermataBank',
    group: 'Virtual Account Bank',
    description:
      'Transfer ke Virtual Account Permata via PermataMobile X atau jaringan ATM Bersama.',
  },
  {
    code: 'VA_CIMB',
    label: 'Virtual Account CIMB Niaga',
    group: 'Virtual Account Bank',
    description: 'Transfer ke Virtual Account CIMB Niaga melalui OCTO Mobile atau ATM CIMB Niaga.',
  },
  {
    code: 'CSTORE_ALFAMART',
    label: 'Alfamart / Alfamidi / Dan+Dan',
    group: 'Gerai Retail',
    description: 'Tunjukkan kode pembayaran ke kasir gerai Alfamart terdekat.',
  },
  {
    code: 'CSTORE_INDOMARET',
    label: 'Indomaret / i.Saku',
    group: 'Gerai Retail',
    description: 'Tunjukkan kode pembayaran ke kasir gerai Indomaret terdekat.',
  },
];

/**
 * Adapter Payment Gateway Produksi & Sandbox Deterministik (Midtrans Core API & Xendit).
 * - Mode LIVE aktif otomatis ketika `MIDTRANS_SERVER_KEY` (atau `XENDIT_SECRET_KEY`) tersedia di env.
 * - Mendukung pembatalan/expire transaksi `PENDING` ke Midtrans (`/v2/{order_id}/expire`).
 */
@Injectable()
export class PaymentGatewayAdapterService {
  private readonly logger = new Logger(PaymentGatewayAdapterService.name);
  private cachedEnabledMethods: {
    expiresAt: number;
    methods: MidtransPaymentMethodOption[];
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

  invalidateMidtransMethodsCache(): void {
    this.cachedEnabledMethods = null;
  }

  getAllMidtransPaymentMethodsCatalog(): MidtransPaymentMethodOption[] {
    return [...MIDTRANS_PAYMENT_METHOD_CATALOG];
  }

  getMidtransRuntimeStatus(): {
    configured: boolean;
    isProduction: boolean;
    mode: 'LIVE' | 'SANDBOX';
  } {
    const configured = Boolean(this.config.get('MIDTRANS_SERVER_KEY')?.trim());
    const isProduction = Boolean(this.config.get('MIDTRANS_IS_PRODUCTION'));
    return {
      configured,
      isProduction,
      mode: configured ? 'LIVE' : 'SANDBOX',
    };
  }

  /**
   * Daftar metode pembayaran Midtrans Core API yang diaktifkan dari `platform_site_settings`
   * (dikelola dinamis di Konsol Pemilik SaaS /platform/cms), dengan fallback ke env `MIDTRANS_ENABLED_METHODS`.
   */
  async listMidtransPaymentMethodsAsync(): Promise<MidtransPaymentMethodOption[]> {
    if (this.cachedEnabledMethods && Date.now() < this.cachedEnabledMethods.expiresAt) {
      return [...this.cachedEnabledMethods.methods];
    }

    try {
      const res = await this.prisma.queryGlobal<MidtransSettingRow>(
        `SELECT value_json FROM platform_site_settings WHERE key = 'midtrans_payment_methods' LIMIT 1`,
      );
      const rawCodes = res.rows[0]?.value_json?.enabled_codes;
      if (Array.isArray(rawCodes) && rawCodes.length > 0) {
        const allowed = new Set(
          rawCodes
            .filter((item): item is string => typeof item === 'string')
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean),
        );
        const filtered = MIDTRANS_PAYMENT_METHOD_CATALOG.filter((m) => allowed.has(m.code));
        if (filtered.length > 0) {
          this.cachedEnabledMethods = {
            expiresAt: Date.now() + MIDTRANS_METHODS_CACHE_TTL_MS,
            methods: filtered,
          };
          return [...filtered];
        }
      }
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Gagal memuat pengaturan metode Midtrans dari DB; menggunakan fallback env.',
      );
    }

    const fallback = this.listMidtransPaymentMethods();
    this.cachedEnabledMethods = {
      expiresAt: Date.now() + MIDTRANS_METHODS_CACHE_TTL_MS,
      methods: fallback,
    };
    return [...fallback];
  }

  /**
   * Fallback sinkron (env `MIDTRANS_ENABLED_METHODS`).
   */
  listMidtransPaymentMethods(): MidtransPaymentMethodOption[] {
    const rawAllow = this.config.get('MIDTRANS_ENABLED_METHODS')?.trim();
    if (!rawAllow) {
      return [...MIDTRANS_PAYMENT_METHOD_CATALOG];
    }
    const allowed = new Set(
      rawAllow
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    );
    const filtered = MIDTRANS_PAYMENT_METHOD_CATALOG.filter((m) => allowed.has(m.code));
    return filtered.length > 0 ? filtered : [...MIDTRANS_PAYMENT_METHOD_CATALOG];
  }

  /**
   * Membatalkan / meng-expire transaksi PENDING sebelumnya di Midtrans Core API (`POST /v2/{order_id}/expire`)
   * agar tidak terjadi pembayaran ganda saat pengguna mengubah paket, siklus, atau metode pembayaran.
   */
  async expireMidtransTransaction(
    orderIdOrRef: string,
    serverKeyOverride?: string,
    isProductionOverride?: boolean,
  ): Promise<{ expired: boolean; statusCode?: number }> {
    const serverKey =
      serverKeyOverride?.trim() || this.config.get('MIDTRANS_SERVER_KEY')?.trim() || '';
    if (!serverKey || !orderIdOrRef.trim()) {
      return { expired: false };
    }
    const isProduction =
      isProductionOverride !== undefined
        ? isProductionOverride
        : Boolean(this.config.get('MIDTRANS_IS_PRODUCTION'));
    const baseUrl = isProduction ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';
    const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;

    try {
      const resp = await fetch(`${baseUrl}/v2/${encodeURIComponent(orderIdOrRef.trim())}/expire`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        signal: AbortSignal.timeout(GATEWAY_HTTP_TIMEOUT_MS),
      });
      if (resp.ok) {
        return { expired: true, statusCode: resp.status };
      }
      // 404 / 407 / 412 biasanya berarti sudah kedaluwarsa atau belum ada di Midtrans — aman diabaikan
      this.logger.warn(
        { orderIdOrRef, status: resp.status },
        'Midtrans expire transaksi lama mengembalikan status non-2xx; melanjutkan penerbitan tagihan baru.',
      );
      return { expired: false, statusCode: resp.status };
    } catch (err) {
      this.logger.warn(
        { orderIdOrRef, err: err instanceof Error ? err.message : String(err) },
        'Gagal menghubungi Midtrans expire API untuk transaksi lama.',
      );
      return { expired: false };
    }
  }

  /**
   * Memeriksa status transaksi aktual ke Midtrans Core API (`GET /v2/{order_id}/status`).
   * Digunakan untuk rekonsiliasi otomatis saat webhook tertunda atau saat pengujian lokal (`localhost`)
   * setelah pengguna menyelesaikan pembayaran di tab Sandbox/Aplikasi GoPay/ShopeePay.
   */
  async fetchMidtransTransactionStatus(
    orderIdOrRef: string,
    serverKeyOverride?: string,
    isProductionOverride?: boolean,
  ): Promise<{
    found: boolean;
    transactionStatus?: string;
    fraudStatus?: string;
    transactionId?: string;
    statusCode?: string;
    grossAmount?: string;
  }> {
    const serverKey =
      serverKeyOverride?.trim() || this.config.get('MIDTRANS_SERVER_KEY')?.trim() || '';
    if (!serverKey || !orderIdOrRef.trim()) {
      return { found: false };
    }
    const isProduction =
      isProductionOverride !== undefined
        ? isProductionOverride
        : Boolean(this.config.get('MIDTRANS_IS_PRODUCTION'));
    const baseUrl = isProduction ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';
    const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;

    try {
      const resp = await fetch(`${baseUrl}/v2/${encodeURIComponent(orderIdOrRef.trim())}/status`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: authHeader,
        },
        signal: AbortSignal.timeout(GATEWAY_HTTP_TIMEOUT_MS),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        status_code?: string;
        transaction_status?: string;
        fraud_status?: string;
        transaction_id?: string;
        gross_amount?: string;
      };
      if (!resp.ok || data.status_code === '404' || !data.transaction_status) {
        return { found: false, statusCode: data.status_code };
      }
      return {
        found: true,
        transactionStatus: data.transaction_status,
        fraudStatus: data.fraud_status,
        transactionId: data.transaction_id,
        statusCode: data.status_code,
        grossAmount: data.gross_amount,
      };
    } catch (err) {
      this.logger.warn(
        { orderIdOrRef, err: err instanceof Error ? err.message : String(err) },
        'Gagal mengambil status transaksi Midtrans untuk rekonsiliasi.',
      );
      return { found: false };
    }
  }

  async createCharge(input: PaymentGatewayChargeInput): Promise<PaymentGatewayChargeResult> {
    if (input.tenantCredential) {
      if (input.tenantCredential.provider === 'MIDTRANS') {
        return this.chargeWithMidtrans(
          input,
          input.tenantCredential.serverKey,
          input.tenantCredential.isProduction,
        );
      }
      return this.chargeWithXendit(input, input.tenantCredential.serverKey);
    }

    const midtransKey = this.config.get('MIDTRANS_SERVER_KEY')?.trim() || null;
    const xenditKey = this.config.get('XENDIT_SECRET_KEY')?.trim() || null;

    const provider = this.resolveProvider(input.preferredProvider, midtransKey, xenditKey);

    if (provider === 'MIDTRANS' && midtransKey) {
      return this.chargeWithMidtrans(input, midtransKey);
    }
    if (provider === 'XENDIT' && xenditKey) {
      return this.chargeWithXendit(input, xenditKey);
    }

    return this.buildDeterministicSandboxCharge(input, provider);
  }

  private resolveProvider(
    preferred: PaymentGatewayProvider | undefined,
    midtransKey: string | null,
    xenditKey: string | null,
  ): PaymentGatewayProvider {
    if (preferred === 'MIDTRANS' || preferred === 'XENDIT') {
      return preferred;
    }
    if (midtransKey) return 'MIDTRANS';
    if (xenditKey) return 'XENDIT';
    return 'MIDTRANS';
  }

  private async chargeWithMidtrans(
    input: PaymentGatewayChargeInput,
    serverKey: string,
    isProductionOverride?: boolean,
  ): Promise<PaymentGatewayChargeResult> {
    const isProduction =
      isProductionOverride !== undefined
        ? isProductionOverride
        : Boolean(this.config.get('MIDTRANS_IS_PRODUCTION'));
    const baseUrl = isProduction ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';
    const grossAmount = Math.max(1, Math.round(Number(input.amount)));
    const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;

    const body = this.buildMidtransChargePayload(input, grossAmount);
    const resp = await fetch(`${baseUrl}/v2/charge`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(GATEWAY_HTTP_TIMEOUT_MS),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      status_code?: string;
      status_message?: string;
      transaction_id?: string;
      order_id?: string;
      qr_string?: string;
      expiry_time?: string;
      va_numbers?: Array<{ bank?: string; va_number?: string }>;
      permata_va_number?: string;
      bill_key?: string;
      biller_code?: string;
      payment_code?: string;
      store?: string;
      actions?: Array<{ name?: string; url?: string }>;
    };

    if (!resp.ok || (data.status_code && !data.status_code.startsWith('2'))) {
      this.logger.warn(
        { status: resp.status, statusCode: data.status_code, msg: data.status_message },
        'Midtrans Core API menolak permintaan charge',
      );
      throw new Error(
        `Midtrans charge gagal (${data.status_code ?? resp.status}): ${data.status_message ?? 'Unknown error'}`,
      );
    }

    const qrAction = data.actions?.find(
      (a) => a.name === 'generate-qr-code' || a.name === 'generate-qr-code-v2',
    );
    const deeplinkAction = data.actions?.find((a) => a.name === 'deeplink-redirect');

    const bankMeta = BANK_PREFIX_MAP[input.paymentMethod];
    const bankCode = bankMeta?.bank ?? null;

    let vaNumber: string | null = null;
    if (input.paymentMethod === 'VA_MANDIRI') {
      vaNumber =
        data.biller_code && data.bill_key
          ? `${data.biller_code}${data.bill_key}`
          : (data.bill_key ?? null);
    } else if (input.paymentMethod === 'VA_PERMATA') {
      vaNumber = data.permata_va_number ?? data.va_numbers?.[0]?.va_number ?? null;
    } else if (bankCode) {
      vaNumber = data.va_numbers?.[0]?.va_number ?? null;
    }

    const billerCode = input.paymentMethod === 'VA_MANDIRI' ? (data.biller_code ?? null) : null;
    const billKey = input.paymentMethod === 'VA_MANDIRI' ? (data.bill_key ?? null) : null;
    const paymentCode =
      input.paymentMethod === 'CSTORE_ALFAMART' || input.paymentMethod === 'CSTORE_INDOMARET'
        ? (data.payment_code ?? null)
        : null;

    const expiresAt = data.expiry_time
      ? new Date(data.expiry_time.replace(' ', 'T') + '+07:00').toISOString()
      : this.computeDefaultExpiry(input.paymentMethod);

    const qrImageUrl =
      input.paymentMethod === 'QRIS' || input.paymentMethod === 'GOPAY'
        ? (qrAction?.url ?? null)
        : null;
    const qrString =
      input.paymentMethod === 'QRIS' || input.paymentMethod === 'GOPAY'
        ? (data.qr_string ?? null)
        : null;
    const paymentUrl =
      input.paymentMethod === 'GOPAY' || input.paymentMethod === 'SHOPEEPAY'
        ? (deeplinkAction?.url ?? null)
        : null;

    return {
      payment_reference: data.transaction_id || data.order_id || input.orderId,
      provider: 'MIDTRANS',
      payment_method: input.paymentMethod,
      qr_string: qrString,
      qr_image_url: qrImageUrl,
      payment_url: paymentUrl,
      va_number: vaNumber,
      biller_code: billerCode,
      bill_key: billKey,
      payment_code: paymentCode,
      bank_code: bankCode,
      currency_code: input.currencyCode,
      amount: input.amount,
      expires_at: expiresAt,
      mode: 'LIVE',
      instructions: this.buildInstructions(input.paymentMethod, {
        bankCode,
        vaNumber,
        billerCode,
        billKey,
        paymentCode,
        chargeContext: this.resolveChargeContext(input),
        merchantName: input.merchantName,
      }),
    };
  }

  private buildMidtransChargePayload(
    input: PaymentGatewayChargeInput,
    grossAmount: number,
  ): Record<string, unknown> {
    const webBaseUrl = (this.config.get('WEB_BASE_URL')?.trim() || 'https://pawsnora.com').replace(
      /\/+$/,
      '',
    );
    const isStorefront = this.resolveChargeContext(input) === 'STOREFRONT';
    const merchantLabel = input.merchantName?.trim() || 'Toko';
    const itemName = isStorefront
      ? `${merchantLabel} — ${input.planName}`.slice(0, 50)
      : `Pawsnora ${input.planName} (${input.billingInterval})`.slice(0, 50);

    const base = {
      transaction_details: {
        order_id: input.orderId,
        gross_amount: grossAmount,
      },
      customer_details: {
        first_name: input.customerName,
        email: input.customerEmail,
      },
      item_details: [
        {
          id: input.planCode,
          price: grossAmount,
          quantity: 1,
          name: itemName,
        },
      ],
    };

    switch (input.paymentMethod) {
      case 'QRIS':
        return {
          ...base,
          payment_type: 'qris',
          qris: { acquirer: 'gopay' },
        };
      case 'GOPAY':
        return {
          ...base,
          payment_type: 'gopay',
          gopay: {
            enable_callback: true,
            callback_url: `${webBaseUrl}/select-org`,
          },
        };
      case 'SHOPEEPAY':
        return {
          ...base,
          payment_type: 'shopeepay',
          shopeepay: {
            callback_url: `${webBaseUrl}/select-org`,
          },
        };
      case 'VA_MANDIRI':
        return {
          ...base,
          payment_type: 'echannel',
          echannel: {
            bill_info1: isStorefront
              ? `Pesanan ${merchantLabel}`.slice(0, 30)
              : 'Pawsnora Subscription',
            bill_info2: (isStorefront ? input.planName : input.planCode).slice(0, 30),
          },
        };
      case 'VA_PERMATA':
        return {
          ...base,
          payment_type: 'permata',
        };
      case 'CSTORE_ALFAMART':
        return {
          ...base,
          payment_type: 'cstore',
          cstore: {
            store: 'alfamart',
            message: (isStorefront
              ? `Pesanan ${merchantLabel}`
              : `Langganan Pawsnora ${input.planName}`
            ).slice(0, 40),
            alfamart_free_text_1: (isStorefront
              ? `Pembayaran ${merchantLabel}`
              : 'Pembayaran Langganan Pawsnora'
            ).slice(0, 40),
          },
        };
      case 'CSTORE_INDOMARET':
        return {
          ...base,
          payment_type: 'cstore',
          cstore: {
            store: 'indomaret',
            message: (isStorefront
              ? `Pesanan ${merchantLabel}`
              : `Langganan Pawsnora ${input.planName}`
            ).slice(0, 40),
          },
        };
      default: {
        const bankLower = (BANK_PREFIX_MAP[input.paymentMethod]?.bank ?? 'bca').toLowerCase();
        return {
          ...base,
          payment_type: 'bank_transfer',
          bank_transfer: { bank: bankLower },
        };
      }
    }
  }

  private async chargeWithXendit(
    input: PaymentGatewayChargeInput,
    secretKey: string,
  ): Promise<PaymentGatewayChargeResult> {
    const baseUrl = (
      this.config.get('XENDIT_API_URL')?.trim() || 'https://api.xendit.co'
    ).replace(/\/+$/, '');
    const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;
    const expectedAmount = Math.max(1, Math.round(Number(input.amount)));
    const defaultExpiry = this.computeDefaultExpiry(input.paymentMethod);
    const chargeContext = this.resolveChargeContext(input);

    if (input.paymentMethod === 'QRIS') {
      const resp = await fetch(`${baseUrl}/qr_codes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-version': '2022-07-31',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          reference_id: input.orderId,
          type: 'DYNAMIC',
          currency: input.currencyCode,
          amount: expectedAmount,
          expires_at: defaultExpiry,
        }),
        signal: AbortSignal.timeout(GATEWAY_HTTP_TIMEOUT_MS),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        id?: string;
        reference_id?: string;
        qr_string?: string;
        expires_at?: string;
        message?: string;
      };
      if (!resp.ok) {
        throw new Error(`Xendit QRIS gagal (${resp.status}): ${data.message ?? 'Unknown error'}`);
      }

      return {
        payment_reference: data.id || data.reference_id || input.orderId,
        provider: 'XENDIT',
        payment_method: 'QRIS',
        qr_string: data.qr_string ?? null,
        qr_image_url: null,
        payment_url: null,
        va_number: null,
        biller_code: null,
        bill_key: null,
        payment_code: null,
        bank_code: null,
        currency_code: input.currencyCode,
        amount: input.amount,
        expires_at: data.expires_at ?? defaultExpiry,
        mode: 'LIVE',
        instructions: this.buildInstructions('QRIS', {
          chargeContext,
          merchantName: input.merchantName,
        }),
      };
    }

    const bankCode = BANK_PREFIX_MAP[input.paymentMethod]?.bank ?? 'BCA';
    const resp = await fetch(`${baseUrl}/callback_virtual_accounts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({
        external_id: input.orderId,
        bank_code: bankCode,
        name: input.customerName.slice(0, 50),
        expected_amount: expectedAmount,
        is_closed: true,
        is_single_use: true,
        expiration_date: defaultExpiry,
      }),
      signal: AbortSignal.timeout(GATEWAY_HTTP_TIMEOUT_MS),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      id?: string;
      external_id?: string;
      account_number?: string;
      expiration_date?: string;
      message?: string;
    };
    if (!resp.ok) {
      throw new Error(`Xendit VA gagal (${resp.status}): ${data.message ?? 'Unknown error'}`);
    }

    const vaNumber = data.account_number ?? null;
    return {
      payment_reference: data.id || data.external_id || input.orderId,
      provider: 'XENDIT',
      payment_method: input.paymentMethod,
      qr_string: null,
      qr_image_url: null,
      payment_url: null,
      va_number: vaNumber,
      biller_code: null,
      bill_key: null,
      payment_code: null,
      bank_code: bankCode,
      currency_code: input.currencyCode,
      amount: input.amount,
      expires_at: data.expiration_date ?? defaultExpiry,
      mode: 'LIVE',
      instructions: this.buildInstructions(input.paymentMethod, {
        bankCode,
        vaNumber,
        chargeContext,
        merchantName: input.merchantName,
      }),
    };
  }

  private buildDeterministicSandboxCharge(
    input: PaymentGatewayChargeInput,
    provider: PaymentGatewayProvider,
  ): PaymentGatewayChargeResult {
    const digest = crypto
      .createHash('sha256')
      .update(`${provider}:${input.orderId}:${input.paymentMethod}:${input.amount}`)
      .digest('hex');

    const refPrefix = provider === 'XENDIT' ? 'XND-SBX' : 'MDT-SBX';
    const paymentReference = `${refPrefix}-${digest.slice(0, 14).toUpperCase()}`;
    const expiresAt = this.computeDefaultExpiry(input.paymentMethod);
    const chargeContext = this.resolveChargeContext(input);
    const isStorefront = chargeContext === 'STOREFRONT';

    if (input.paymentMethod === 'QRIS' || input.paymentMethod === 'GOPAY') {
      const amountInt = Math.max(1, Math.round(Number(input.amount)));
      const qrMerchantTag = isStorefront
        ? (input.merchantName?.trim() || 'TOKO')
            .toUpperCase()
            .replace(/[^A-Z0-9 ]/g, '')
            .slice(0, 20) || 'TOKO'
        : 'PAWSNORA';
      const qrMerchantLen = String(qrMerchantTag.length).padStart(2, '0');
      const qrString = `00020101021226610016ID.CO.PAWSNORA.WWW0118936009143${digest.slice(0, 10).toUpperCase()}520480995303360540${String(amountInt).length}${amountInt}5802ID59${qrMerchantLen}${qrMerchantTag}6007JAKARTA62180514${paymentReference.slice(-14)}6304${digest.slice(16, 20).toUpperCase()}`;
      return {
        payment_reference: paymentReference,
        provider,
        payment_method: input.paymentMethod,
        qr_string: qrString,
        qr_image_url: null,
        payment_url:
          input.paymentMethod === 'GOPAY'
            ? `https://simulator.sandbox.midtrans.com/gopay/ui/checkout?ref=${paymentReference}`
            : null,
        va_number: null,
        biller_code: null,
        bill_key: null,
        payment_code: null,
        bank_code: null,
        currency_code: input.currencyCode,
        amount: input.amount,
        expires_at: expiresAt,
        mode: 'SANDBOX',
        instructions: this.buildInstructions(input.paymentMethod, {
          chargeContext,
          merchantName: input.merchantName,
        }),
      };
    }

    if (input.paymentMethod === 'SHOPEEPAY') {
      return {
        payment_reference: paymentReference,
        provider,
        payment_method: 'SHOPEEPAY',
        qr_string: null,
        qr_image_url: null,
        payment_url: `https://simulator.sandbox.midtrans.com/shopeepay/ui/checkout?ref=${paymentReference}`,
        va_number: null,
        biller_code: null,
        bill_key: null,
        payment_code: null,
        bank_code: null,
        currency_code: input.currencyCode,
        amount: input.amount,
        expires_at: expiresAt,
        mode: 'SANDBOX',
        instructions: this.buildInstructions('SHOPEEPAY', {
          chargeContext,
          merchantName: input.merchantName,
        }),
      };
    }

    const numericSuffix = BigInt(`0x${digest.slice(0, 12)}`)
      .toString()
      .slice(0, 12)
      .padStart(12, '0');

    if (input.paymentMethod === 'CSTORE_ALFAMART' || input.paymentMethod === 'CSTORE_INDOMARET') {
      const paymentCode = `888${numericSuffix.slice(0, 10)}`;
      return {
        payment_reference: paymentReference,
        provider,
        payment_method: input.paymentMethod,
        qr_string: null,
        qr_image_url: null,
        payment_url: null,
        va_number: null,
        biller_code: null,
        bill_key: null,
        payment_code: paymentCode,
        bank_code: null,
        currency_code: input.currencyCode,
        amount: input.amount,
        expires_at: expiresAt,
        mode: 'SANDBOX',
        instructions: this.buildInstructions(input.paymentMethod, {
          paymentCode,
          chargeContext,
          merchantName: input.merchantName,
        }),
      };
    }

    const bankMeta = BANK_PREFIX_MAP[input.paymentMethod] ?? { bank: 'BCA', prefix: '3901' };
    const isMandiri = input.paymentMethod === 'VA_MANDIRI';
    const billerCode = isMandiri ? '70012' : null;
    const billKey = isMandiri ? numericSuffix.slice(0, 12) : null;
    const vaNumber = isMandiri ? `${billerCode}${billKey}` : `${bankMeta.prefix}${numericSuffix}`;

    return {
      payment_reference: paymentReference,
      provider,
      payment_method: input.paymentMethod,
      qr_string: null,
      qr_image_url: null,
      payment_url: null,
      va_number: vaNumber,
      biller_code: billerCode,
      bill_key: billKey,
      payment_code: null,
      bank_code: bankMeta.bank,
      currency_code: input.currencyCode,
      amount: input.amount,
      expires_at: expiresAt,
      mode: 'SANDBOX',
      instructions: this.buildInstructions(input.paymentMethod, {
        bankCode: bankMeta.bank,
        vaNumber,
        billerCode,
        billKey,
        chargeContext,
        merchantName: input.merchantName,
      }),
    };
  }

  private computeDefaultExpiry(paymentMethod: SubscriptionPaymentMethod): string {
    const ttlMs =
      paymentMethod === 'QRIS' || paymentMethod === 'GOPAY' || paymentMethod === 'SHOPEEPAY'
        ? 30 * 60 * 1000
        : 24 * 60 * 60 * 1000;
    return new Date(Date.now() + ttlMs).toISOString();
  }

  private buildInstructions(
    paymentMethod: SubscriptionPaymentMethod,
    detail: {
      bankCode?: string | null;
      vaNumber?: string | null;
      billerCode?: string | null;
      billKey?: string | null;
      paymentCode?: string | null;
      chargeContext?: 'SUBSCRIPTION' | 'STOREFRONT';
      merchantName?: string;
    },
  ): string[] {
    if (detail.chargeContext === 'STOREFRONT') {
      const merchant = detail.merchantName?.trim() || 'Toko';
      switch (paymentMethod) {
        case 'QRIS':
          return [
            'Buka aplikasi mobile banking atau dompet digital (BCA Mobile, Livin, GoPay, OVO, DANA, ShopeePay).',
            'Pilih menu Scan QRIS lalu pindai kode QR di atas sebelum waktu kedaluwarsa.',
            `Pastikan nama merchant ${merchant} dan nominal tagihan sesuai, lalu konfirmasi pembayaran.`,
            'Pesanan Anda otomatis terkonfirmasi setelah pembayaran diterima.',
          ];
        case 'GOPAY':
          return [
            'Buka aplikasi Gojek di ponsel Anda atau ketuk tombol "Buka Aplikasi GoPay" di atas.',
            'Jika memakai komputer, pilih menu Bayar di Gojek lalu pindai kode QR GoPay yang tampil.',
            `Periksa rincian tagihan ${merchant} dan masukkan PIN GoPay Anda untuk menyelesaikan transaksi.`,
            'Pesanan Anda otomatis terkonfirmasi setelah pembayaran diterima.',
          ];
        case 'SHOPEEPAY':
          return [
            'Ketuk tombol "Buka Aplikasi ShopeePay" di atas untuk diarahkan ke halaman konfirmasi Shopee.',
            `Periksa total tagihan pesanan ${merchant} lalu pilih Bayar Sekarang.`,
            'Masukkan PIN ShopeePay Anda; Pesanan Anda otomatis terkonfirmasi setelah pembayaran diterima.',
          ];
        case 'VA_MANDIRI':
          return [
            "Buka aplikasi Livin' by Mandiri, Internet Banking, atau ATM Mandiri.",
            'Pilih menu Bayar > Virtual Account / Multipayment Mandiri.',
            `Masukkan nomor Virtual Account Mandiri: ${detail.vaNumber ?? '-'} untuk ${merchant} dan pastikan nominal tagihan sesuai.`,
            'Pesanan Anda otomatis terkonfirmasi setelah pembayaran diterima.',
          ];
        case 'CSTORE_ALFAMART':
          return [
            'Kunjungi gerai Alfamart, Alfamidi, atau Dan+Dan terdekat sebelum batas waktu pembayaran.',
            `Sampaikan ke kasir bahwa Anda ingin melakukan pembayaran pesanan ${merchant}.`,
            `Tunjukkan Kode Pembayaran: ${detail.paymentCode ?? '-'} dan bayar sesuai nominal tagihan.`,
            'Simpan struk bukti bayar; Pesanan Anda otomatis terkonfirmasi setelah pembayaran diterima.',
          ];
        case 'CSTORE_INDOMARET':
          return [
            'Kunjungi gerai Indomaret terdekat sebelum batas waktu pembayaran.',
            `Sampaikan ke kasir bahwa Anda ingin melakukan pembayaran pesanan ${merchant}.`,
            `Tunjukkan Kode Pembayaran: ${detail.paymentCode ?? '-'} dan bayar sesuai nominal tagihan.`,
            'Simpan struk bukti bayar; Pesanan Anda otomatis terkonfirmasi setelah pembayaran diterima.',
          ];
        default:
          return [
            `Buka mobile banking, internet banking, atau ATM ${detail.bankCode ?? 'Bank'}.`,
            `Pilih menu Transfer ke Virtual Account ${detail.bankCode ?? ''}.`,
            `Masukkan nomor Virtual Account: ${detail.vaNumber ?? '-'} untuk ${merchant} dan pastikan nominal tagihan sesuai.`,
            'Pesanan Anda otomatis terkonfirmasi setelah pembayaran diterima.',
          ];
      }
    }

    switch (paymentMethod) {
      case 'QRIS':
        return [
          'Buka aplikasi mobile banking atau dompet digital (BCA Mobile, Livin, GoPay, OVO, DANA, ShopeePay).',
          'Pilih menu Scan QRIS lalu pindai kode QR di atas sebelum waktu kedaluwarsa.',
          'Pastikan nama merchant Pawsnora dan nominal tagihan sesuai, lalu konfirmasi pembayaran.',
          'Paket langganan otomatis aktif beberapa detik setelah pembayaran berhasil.',
        ];
      case 'GOPAY':
        return [
          'Buka aplikasi Gojek di ponsel Anda atau ketuk tombol "Buka Aplikasi GoPay" di atas.',
          'Jika memakai komputer, pilih menu Bayar di Gojek lalu pindai kode QR GoPay yang tampil.',
          'Periksa rincian tagihan Pawsnora dan masukkan PIN GoPay Anda untuk menyelesaikan transaksi.',
        ];
      case 'SHOPEEPAY':
        return [
          'Ketuk tombol "Buka Aplikasi ShopeePay" di atas untuk diarahkan ke halaman konfirmasi Shopee.',
          'Periksa total tagihan langganan Pawsnora lalu pilih Bayar Sekarang.',
          'Masukkan PIN ShopeePay Anda; status langganan akan terverifikasi otomatis.',
        ];
      case 'VA_MANDIRI':
        return [
          "Buka aplikasi Livin' by Mandiri, Internet Banking, atau ATM Mandiri.",
          'Pilih menu Bayar > Virtual Account / Multipayment Mandiri.',
          `Masukkan nomor Virtual Account Mandiri: ${detail.vaNumber ?? '-'} dan pastikan nominal tagihan sesuai.`,
          'Selesaikan pembayaran; paket langganan Pawsnora akan aktif otomatis setelah konfirmasi diterima.',
        ];
      case 'CSTORE_ALFAMART':
        return [
          'Kunjungi gerai Alfamart, Alfamidi, atau Dan+Dan terdekat sebelum batas waktu pembayaran.',
          'Sampaikan ke kasir bahwa Anda ingin melakukan pembayaran Midtrans / Pawsnora.',
          `Tunjukkan Kode Pembayaran: ${detail.paymentCode ?? '-'} dan bayar sesuai nominal tagihan.`,
          'Simpan struk bukti bayar; paket langganan akan aktif otomatis dalam beberapa menit.',
        ];
      case 'CSTORE_INDOMARET':
        return [
          'Kunjungi gerai Indomaret terdekat sebelum batas waktu pembayaran.',
          'Sampaikan ke kasir bahwa Anda ingin melakukan pembayaran Midtrans / Pawsnora.',
          `Tunjukkan Kode Pembayaran: ${detail.paymentCode ?? '-'} dan bayar sesuai nominal tagihan.`,
          'Simpan struk bukti bayar; paket langganan akan aktif otomatis setelah terkonfirmasi.',
        ];
      default:
        return [
          `Buka mobile banking, internet banking, atau ATM ${detail.bankCode ?? 'Bank'}.`,
          `Pilih menu Transfer ke Virtual Account ${detail.bankCode ?? ''}.`,
          `Masukkan nomor Virtual Account: ${detail.vaNumber ?? '-'} dan pastikan nominal tagihan sesuai.`,
          'Selesaikan pembayaran; paket langganan Pawsnora akan aktif otomatis setelah konfirmasi diterima.',
        ];
    }
  }
}
