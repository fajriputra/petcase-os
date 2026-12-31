import { HttpStatus } from '@nestjs/common';
import crypto from 'node:crypto';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  COOLPAY_METHOD_META,
  COOLPAY_MIN_AMOUNT,
  COOLPAY_RETAIL_MAX_AMOUNT,
  COOLPAY_STANDARD_MAX_AMOUNT,
} from './coolpay-gateway.constants';
import type {
  PaymentGatewayChargeInput,
  PaymentGatewayChargeResult,
  SubscriptionPaymentMethod,
} from './subscriptions.types';

export interface CoolpayInstructionSection {
  title?: string;
  steps?: unknown[];
}

export interface CoolpayTransactionData {
  reference?: string;
  merchant_ref?: string;
  status?: string;
  amount?: number | string;
  paid_at?: string | null;
  expires_at?: string | null;
  qr_string?: string | null;
  pay_code?: string | null;
  instructions?: {
    qr_string?: string | null;
    pay_code?: string | null;
    sections?: unknown[];
  } | null;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function computeCoolpayDefaultExpiry(
  paymentMethod: SubscriptionPaymentMethod,
  nowMs = Date.now(),
): string {
  const ttlSeconds = COOLPAY_METHOD_META[paymentMethod]?.expiresInSeconds ?? 1800;
  return new Date(nowMs + ttlSeconds * 1000).toISOString();
}

export function assertValidCoolpayChargeAmount(
  paymentMethod: SubscriptionPaymentMethod,
  amountNumeric: number,
): void {
  if (!Number.isFinite(amountNumeric) || amountNumeric < COOLPAY_MIN_AMOUNT) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: 'Nominal transaksi CoolPay minimal Rp 10.000.',
    });
  }

  if (paymentMethod.startsWith('RETAIL_')) {
    if (amountNumeric > COOLPAY_RETAIL_MAX_AMOUNT) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message:
          'Metode Gerai Ritel CoolPay hanya mendukung nominal maksimal Rp 2.500.000. Silakan pilih QRIS atau Virtual Account.',
      });
    }
    return;
  }

  if (amountNumeric > COOLPAY_STANDARD_MAX_AMOUNT) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: 'Nominal transaksi CoolPay maksimal Rp 100.000.000.',
    });
  }
}

export function normalizeCoolpayCustomer(
  customerName: string | undefined,
  customerEmail: string | undefined,
  merchantRef: string,
): { name: string; email: string } {
  const cleanName = customerName?.trim() || 'Pelanggan Pawsnora';
  const rawEmail = customerEmail?.trim() || '';
  const safeSlug = merchantRef.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32) || 'order';
  const cleanEmail = rawEmail.includes('@') ? rawEmail : `customer-${safeSlug}@pawsnora.com`;
  return {
    name: cleanName.slice(0, 120),
    email: cleanEmail.slice(0, 160),
  };
}

export function buildCoolpayCallbackUrl(
  appPublicUrl: string | undefined,
  chargeContext: 'SUBSCRIPTION' | 'STOREFRONT',
  orgSlug?: string,
): string | undefined {
  const trimmed = appPublicUrl?.trim().replace(/\/+$/, '');
  if (!trimmed || !trimmed.toLowerCase().startsWith('https://')) {
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]' ||
      host === '0.0.0.0' ||
      host.endsWith('.localhost')
    ) {
      return undefined;
    }
  } catch {
    return undefined;
  }

  if (chargeContext === 'STOREFRONT' && orgSlug?.trim()) {
    return `${trimmed}/api/v1/webhooks/payments/coolpay/${encodeURIComponent(orgSlug.trim())}`;
  }
  return `${trimmed}/api/v1/webhooks/payments/coolpay`;
}

export function flattenCoolpayInstructionSections(sections: unknown): string[] | null {
  if (!Array.isArray(sections) || sections.length === 0) {
    return null;
  }

  const lines: string[] = [];
  const multipleSections = sections.length > 1;

  for (const item of sections) {
    if (typeof item === 'string') {
      const text = item.trim();
      if (text) lines.push(text);
      continue;
    }
    if (!isPlainObject(item)) continue;
    const sec = item as CoolpayInstructionSection;
    const title = typeof sec.title === 'string' ? sec.title.trim() : '';
    const steps = Array.isArray(sec.steps)
      ? sec.steps
          .filter((s): s is string => typeof s === 'string')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    for (const step of steps) {
      lines.push(multipleSections && title ? `${title}: ${step}` : step);
    }
  }

  return lines.length > 0 ? lines : null;
}

export function buildCoolpayFallbackInstructions(
  paymentMethod: SubscriptionPaymentMethod,
  detail: {
    bankCode?: string | null;
    vaNumber?: string | null;
    paymentCode?: string | null;
    chargeContext?: 'SUBSCRIPTION' | 'STOREFRONT';
    merchantName?: string;
  },
): string[] {
  const isStorefront = detail.chargeContext === 'STOREFRONT';
  const targetName = isStorefront ? detail.merchantName?.trim() || 'Toko' : 'Pawsnora';
  const settlementLine = isStorefront
    ? 'Pesanan Anda otomatis terkonfirmasi setelah pembayaran diterima.'
    : 'Paket langganan Pawsnora akan aktif otomatis setelah pembayaran terkonfirmasi.';

  if (paymentMethod === 'QRIS') {
    return [
      'Buka aplikasi mobile banking atau dompet digital (BCA Mobile, Livin, GoPay, OVO, DANA, ShopeePay).',
      'Pilih menu Scan QRIS lalu pindai kode QR di atas sebelum waktu kedaluwarsa (30 menit).',
      `Pastikan nama merchant ${targetName} dan nominal tagihan sesuai, lalu konfirmasi pembayaran.`,
      settlementLine,
    ];
  }

  if (paymentMethod.startsWith('RETAIL_')) {
    const outletLabel = COOLPAY_METHOD_META[paymentMethod]?.retailOutletLabel ?? 'Gerai Ritel';
    return [
      `Kunjungi gerai ${outletLabel} terdekat sebelum batas waktu pembayaran (3 jam).`,
      `Sampaikan ke kasir bahwa Anda ingin melakukan pembayaran CoolPay untuk ${targetName}.`,
      `Tunjukkan Kode Pembayaran: ${detail.paymentCode ?? '-'} dan bayar sesuai nominal tagihan.`,
      `Simpan struk bukti bayar; ${settlementLine.charAt(0).toLowerCase()}${settlementLine.slice(1)}`,
    ];
  }

  const bankLabel = detail.bankCode ?? COOLPAY_METHOD_META[paymentMethod]?.bank ?? 'Bank';
  if (paymentMethod === 'VA_MANDIRI') {
    return [
      "Buka aplikasi Livin' by Mandiri, Internet Banking, atau ATM Mandiri.",
      'Pilih menu Bayar > Virtual Account / Multipayment Mandiri.',
      `Masukkan nomor Virtual Account Mandiri: ${detail.vaNumber ?? '-'} untuk ${targetName} dan pastikan nominal tagihan sesuai.`,
      settlementLine,
    ];
  }

  return [
    `Buka mobile banking, internet banking, atau ATM ${bankLabel}.`,
    `Pilih menu Transfer ke Virtual Account ${bankLabel}.`,
    `Masukkan nomor Virtual Account: ${detail.vaNumber ?? '-'} untuk ${targetName} dan pastikan nominal tagihan sesuai.`,
    settlementLine,
  ];
}

export function verifyCoolpayHmacSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secrets: readonly string[],
): boolean {
  const rawSig = (signatureHeader ?? '').trim();
  if (!rawSig || secrets.length === 0) {
    return false;
  }

  const provided = rawSig.replace(/^sha256=/i, '').trim().toLowerCase();
  if (!provided) {
    return false;
  }

  const providedBuf = Buffer.from(provided, 'utf8');
  for (const rawSecret of secrets) {
    const secret = rawSecret.trim();
    if (!secret) continue;
    const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      return true;
    }
  }
  return false;
}

export function mapCoolpayTransactionToChargeResult(
  input: PaymentGatewayChargeInput,
  tx: CoolpayTransactionData,
  chargeContext: 'SUBSCRIPTION' | 'STOREFRONT',
  apiKey: string,
): PaymentGatewayChargeResult {
  const methodMeta = COOLPAY_METHOD_META[input.paymentMethod];
  const isQris = input.paymentMethod === 'QRIS';
  const isVa = input.paymentMethod.startsWith('VA_');
  const isRetail = input.paymentMethod.startsWith('RETAIL_');

  const qrString = isQris ? (tx.instructions?.qr_string ?? tx.qr_string ?? null) : null;
  const rawPayCode = tx.instructions?.pay_code ?? tx.pay_code ?? null;
  const vaNumber = isVa ? rawPayCode : null;
  const paymentCode = isRetail ? rawPayCode : null;
  const bankCode = isVa ? methodMeta.bank : null;

  const rawExpires = typeof tx.expires_at === 'string' ? tx.expires_at.trim() : '';
  const parsedExpiresMs = rawExpires ? Date.parse(rawExpires) : Number.NaN;
  const expiresAt = Number.isFinite(parsedExpiresMs)
    ? new Date(parsedExpiresMs).toISOString()
    : computeCoolpayDefaultExpiry(input.paymentMethod);

  const flattenedInstructions = flattenCoolpayInstructionSections(tx.instructions?.sections);
  const instructions =
    flattenedInstructions ??
    buildCoolpayFallbackInstructions(input.paymentMethod, {
      bankCode,
      vaNumber,
      paymentCode,
      chargeContext,
      merchantName: input.merchantName,
    });

  return {
    payment_reference: String(tx.reference || input.orderId.slice(0, 64)),
    provider: 'COOLPAY',
    payment_method: input.paymentMethod,
    qr_string: qrString,
    qr_image_url: null,
    payment_url: null,
    va_number: vaNumber,
    biller_code: null,
    bill_key: null,
    payment_code: paymentCode,
    bank_code: bankCode,
    currency_code: input.currencyCode,
    amount: input.amount,
    expires_at: expiresAt,
    mode: apiKey.startsWith('cp_live_') ? 'LIVE' : 'SANDBOX',
    instructions,
  };
}

export function buildDeterministicCoolpaySandboxCharge(
  input: PaymentGatewayChargeInput,
  chargeContext: 'SUBSCRIPTION' | 'STOREFRONT',
): PaymentGatewayChargeResult {
  const digest = crypto
    .createHash('sha256')
    .update(`COOLPAY:${input.orderId}:${input.paymentMethod}:${input.amount}`)
    .digest('hex');

  const paymentReference = `CP-SBX-${digest.slice(0, 14).toUpperCase()}`;
  const expiresAt = computeCoolpayDefaultExpiry(input.paymentMethod);
  const isStorefront = chargeContext === 'STOREFRONT';

  if (input.paymentMethod === 'QRIS') {
    const amountInt = Math.max(COOLPAY_MIN_AMOUNT, Math.round(Number(input.amount)));
    const qrMerchantTag = isStorefront
      ? (input.merchantName?.trim() || 'TOKO')
          .toUpperCase()
          .replace(/[^A-Z0-9 ]/g, '')
          .slice(0, 20) || 'TOKO'
      : 'PAWSNORA';
    const qrMerchantLen = String(qrMerchantTag.length).padStart(2, '0');
    const qrString = `00020101021226610016ID.CO.COOLPAY.WWW0118936009143${digest.slice(0, 10).toUpperCase()}520480995303360540${String(amountInt).length}${amountInt}5802ID59${qrMerchantLen}${qrMerchantTag}6007JAKARTA62180514${paymentReference.slice(-14)}6304${digest.slice(16, 20).toUpperCase()}`;
    return {
      payment_reference: paymentReference,
      provider: 'COOLPAY',
      payment_method: 'QRIS',
      qr_string: qrString,
      qr_image_url: null,
      payment_url: null,
      va_number: null,
      biller_code: null,
      bill_key: null,
      payment_code: null,
      bank_code: null,
      currency_code: input.currencyCode,
      amount: input.amount,
      expires_at: expiresAt,
      mode: 'SANDBOX',
      instructions: buildCoolpayFallbackInstructions('QRIS', {
        chargeContext,
        merchantName: input.merchantName,
      }),
    };
  }

  const numericSuffix = BigInt(`0x${digest.slice(0, 12)}`)
    .toString()
    .slice(0, 12)
    .padStart(12, '0');

  if (input.paymentMethod.startsWith('RETAIL_')) {
    const paymentCode = `888${numericSuffix.slice(0, 10)}`;
    return {
      payment_reference: paymentReference,
      provider: 'COOLPAY',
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
      instructions: buildCoolpayFallbackInstructions(input.paymentMethod, {
        paymentCode,
        chargeContext,
        merchantName: input.merchantName,
      }),
    };
  }

  const meta = COOLPAY_METHOD_META[input.paymentMethod];
  const bankCode = meta?.bank ?? 'BCA';
  const vaPrefix = meta?.vaPrefix ?? '3901';
  const vaNumber = `${vaPrefix}${numericSuffix}`;

  return {
    payment_reference: paymentReference,
    provider: 'COOLPAY',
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
    expires_at: expiresAt,
    mode: 'SANDBOX',
    instructions: buildCoolpayFallbackInstructions(input.paymentMethod, {
      bankCode,
      vaNumber,
      chargeContext,
      merchantName: input.merchantName,
    }),
  };
}
