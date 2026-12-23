import { Injectable, Logger } from '@nestjs/common';
import crypto from 'node:crypto';
import type {
  PaymentGatewayChargeInput,
  PaymentGatewayChargeResult,
  PaymentGatewayProvider,
  SubscriptionPaymentMethod,
} from './subscriptions.types';

const GATEWAY_HTTP_TIMEOUT_MS = 10_000;

const BANK_PREFIX_MAP: Record<
  Exclude<SubscriptionPaymentMethod, 'QRIS'>,
  { bank: string; prefix: string }
> = {
  VA_BCA: { bank: 'BCA', prefix: '3901' },
  VA_MANDIRI: { bank: 'MANDIRI', prefix: '8860' },
  VA_BNI: { bank: 'BNI', prefix: '8277' },
  VA_BRI: { bank: 'BRI', prefix: '2621' },
};

/**
 * Adapter Payment Gateway Produksi & Sandbox Deterministik (Midtrans Core API & Xendit).
 * - Mode LIVE aktif otomatis ketika `MIDTRANS_SERVER_KEY` atau `XENDIT_SECRET_KEY` tersedia di env.
 * - Mode SANDBOX deterministik digunakan ketika kredensial gateway tidak dikonfigurasi.
 */
@Injectable()
export class PaymentGatewayAdapterService {
  private readonly logger = new Logger(PaymentGatewayAdapterService.name);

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

    const midtransKey = process.env.MIDTRANS_SERVER_KEY?.trim() || null;
    const xenditKey = process.env.XENDIT_SECRET_KEY?.trim() || null;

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
        : process.env.MIDTRANS_IS_PRODUCTION === 'true';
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
      bill_key?: string;
      biller_code?: string;
      actions?: Array<{ name?: string; url?: string }>;
    };

    if (!resp.ok || (data.status_code && !data.status_code.startsWith('2'))) {
      this.logger.warn(
        { status: resp.status, statusCode: data.status_code, msg: data.status_message },
        'Midtrans Core API menolak permintaan charge; beralih ke fallback error',
      );
      throw new Error(
        `Midtrans charge gagal (${data.status_code ?? resp.status}): ${data.status_message ?? 'Unknown error'}`,
      );
    }

    const qrAction = data.actions?.find((a) => a.name === 'generate-qr-code');
    const bankCode =
      input.paymentMethod === 'QRIS' ? null : BANK_PREFIX_MAP[input.paymentMethod].bank;
    const vaNumber =
      input.paymentMethod === 'QRIS'
        ? null
        : input.paymentMethod === 'VA_MANDIRI'
          ? data.biller_code && data.bill_key
            ? `${data.biller_code}${data.bill_key}`
            : (data.bill_key ?? null)
          : (data.va_numbers?.[0]?.va_number ?? null);

    const expiresAt = data.expiry_time
      ? new Date(data.expiry_time.replace(' ', 'T') + '+07:00').toISOString()
      : this.computeDefaultExpiry(input.paymentMethod);

    return {
      payment_reference: data.transaction_id || data.order_id || input.orderId,
      provider: 'MIDTRANS',
      payment_method: input.paymentMethod,
      qr_string: input.paymentMethod === 'QRIS' ? (data.qr_string ?? null) : null,
      qr_image_url: input.paymentMethod === 'QRIS' ? (qrAction?.url ?? null) : null,
      va_number: vaNumber,
      bank_code: bankCode,
      currency_code: input.currencyCode,
      amount: input.amount,
      expires_at: expiresAt,
      mode: 'LIVE',
      instructions: this.buildInstructions(input.paymentMethod, bankCode, vaNumber),
    };
  }

  private buildMidtransChargePayload(
    input: PaymentGatewayChargeInput,
    grossAmount: number,
  ): Record<string, unknown> {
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
          name: `Pawsnora ${input.planName} (${input.billingInterval})`.slice(0, 50),
        },
      ],
    };

    if (input.paymentMethod === 'QRIS') {
      return {
        ...base,
        payment_type: 'qris',
        qris: { acquirer: 'gopay' },
      };
    }

    if (input.paymentMethod === 'VA_MANDIRI') {
      return {
        ...base,
        payment_type: 'echannel',
        echannel: {
          bill_info1: 'Pawsnora Subscription',
          bill_info2: input.planCode.slice(0, 30),
        },
      };
    }

    const bankLower = BANK_PREFIX_MAP[input.paymentMethod].bank.toLowerCase();
    return {
      ...base,
      payment_type: 'bank_transfer',
      bank_transfer: { bank: bankLower },
    };
  }

  private async chargeWithXendit(
    input: PaymentGatewayChargeInput,
    secretKey: string,
  ): Promise<PaymentGatewayChargeResult> {
    const baseUrl = (process.env.XENDIT_API_URL?.trim() || 'https://api.xendit.co').replace(
      /\/+$/,
      '',
    );
    const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;
    const expectedAmount = Math.max(1, Math.round(Number(input.amount)));
    const defaultExpiry = this.computeDefaultExpiry(input.paymentMethod);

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
        va_number: null,
        bank_code: null,
        currency_code: input.currencyCode,
        amount: input.amount,
        expires_at: data.expires_at ?? defaultExpiry,
        mode: 'LIVE',
        instructions: this.buildInstructions('QRIS', null, null),
      };
    }

    const bankCode = BANK_PREFIX_MAP[input.paymentMethod].bank;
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
      va_number: vaNumber,
      bank_code: bankCode,
      currency_code: input.currencyCode,
      amount: input.amount,
      expires_at: data.expiration_date ?? defaultExpiry,
      mode: 'LIVE',
      instructions: this.buildInstructions(input.paymentMethod, bankCode, vaNumber),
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

    if (input.paymentMethod === 'QRIS') {
      const amountInt = Math.max(1, Math.round(Number(input.amount)));
      const qrString = `00020101021226610016ID.CO.PAWSNORA.WWW0118936009143${digest.slice(0, 10).toUpperCase()}520480995303360540${String(amountInt).length}${amountInt}5802ID5908PAWSNORA6007JAKARTA62180514${paymentReference.slice(-14)}6304${digest.slice(16, 20).toUpperCase()}`;
      return {
        payment_reference: paymentReference,
        provider,
        payment_method: 'QRIS',
        qr_string: qrString,
        qr_image_url: null,
        va_number: null,
        bank_code: null,
        currency_code: input.currencyCode,
        amount: input.amount,
        expires_at: expiresAt,
        mode: 'SANDBOX',
        instructions: this.buildInstructions('QRIS', null, null),
      };
    }

    const bankMeta = BANK_PREFIX_MAP[input.paymentMethod];
    const numericSuffix = BigInt(`0x${digest.slice(0, 12)}`)
      .toString()
      .slice(0, 12)
      .padStart(12, '0');
    const vaNumber = `${bankMeta.prefix}${numericSuffix}`;

    return {
      payment_reference: paymentReference,
      provider,
      payment_method: input.paymentMethod,
      qr_string: null,
      qr_image_url: null,
      va_number: vaNumber,
      bank_code: bankMeta.bank,
      currency_code: input.currencyCode,
      amount: input.amount,
      expires_at: expiresAt,
      mode: 'SANDBOX',
      instructions: this.buildInstructions(input.paymentMethod, bankMeta.bank, vaNumber),
    };
  }

  private computeDefaultExpiry(paymentMethod: SubscriptionPaymentMethod): string {
    const ttlMs = paymentMethod === 'QRIS' ? 30 * 60 * 1000 : 24 * 60 * 60 * 1000;
    return new Date(Date.now() + ttlMs).toISOString();
  }

  private buildInstructions(
    paymentMethod: SubscriptionPaymentMethod,
    bankCode: string | null,
    vaNumber: string | null,
  ): string[] {
    if (paymentMethod === 'QRIS') {
      return [
        'Buka aplikasi mobile banking atau e-wallet (BCA Mobile, Livin, GoPay, OVO, Dana, ShopeePay).',
        'Pilih menu Scan QRIS dan pindai kode QR sebelum waktu kedaluwarsa.',
        'Konfirmasi nominal tagihan Pawsnora dan selesaikan pembayaran.',
      ];
    }
    return [
      `Buka mobile banking, internet banking, atau ATM ${bankCode ?? 'Bank'}.`,
      `Pilih menu Transfer ke Virtual Account ${bankCode ?? ''}.`,
      `Masukkan nomor Virtual Account ${vaNumber ?? '-'} dan pastikan nominal tagihan sesuai.`,
      'Selesaikan pembayaran; paket langganan akan aktif otomatis setelah konfirmasi diterima.',
    ];
  }
}
