import { HttpStatus } from '@nestjs/common';
import crypto from 'node:crypto';
import { DomainException } from '../../common/exceptions/domain.exception';
import { PaymentGatewayAdapterService } from './payment-gateway-adapter.service';
import type { PaymentGatewayChargeInput } from './subscriptions.types';

function createService(envOverrides: Record<string, string | undefined> = {}) {
  const prisma = {
    queryGlobal: jest.fn(async () => ({ rows: [] })),
  };
  const config = {
    get: jest.fn((key: string) => envOverrides[key]),
  };
  return {
    service: new PaymentGatewayAdapterService(prisma as never, config as never),
    prisma,
    config,
  };
}

function baseChargeInput(
  overrides: Partial<PaymentGatewayChargeInput> = {},
): PaymentGatewayChargeInput {
  return {
    orderId: 'PCSUB-ORG12345-ABCDEF123456',
    organizationId: '11111111-1111-4111-8111-111111111111',
    planCode: 'CLINIC_PRO',
    planName: 'Klinik Pro',
    billingInterval: 'MONTHLY',
    paymentMethod: 'QRIS',
    amount: '150000.0000',
    currencyCode: 'IDR',
    customerName: 'drh. Nadia',
    customerEmail: 'nadia@klinik.id',
    ...overrides,
  };
}

describe('PaymentGatewayAdapterService (CoolPay)', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe('Live / Sandbox CoolPay HTTP charge creation', () => {
    it('mengirim expires_in 1800 (QRIS), 7200 (VA), dan 10800 (Retail) serta memetakan respon CoolPay dengan benar', async () => {
      const calls: Array<{ url: string; init: RequestInit }> = [];
      global.fetch = jest.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        calls.push({ url, init: init ?? {} });
        const body = JSON.parse(String(init?.body ?? '{}')) as { method: string; merchant_ref: string };

        if (body.method === 'qris') {
          return new Response(
            JSON.stringify({
              data: {
                reference: 'TEST-0045',
                merchant_ref: body.merchant_ref,
                status: 'PENDING',
                expires_at: '2026-12-30T16:30:00.000Z',
                instructions: {
                  qr_string: '000201010212COOLPAYQRIS',
                  sections: [{ title: 'QRIS', steps: ['Buka e-wallet', 'Scan QRIS'] }],
                },
              },
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          );
        }

        if (body.method === 'va_bca') {
          return new Response(
            JSON.stringify({
              data: {
                reference: 'TEST-0046',
                merchant_ref: body.merchant_ref,
                status: 'PENDING',
                expires_at: '2026-12-30T18:00:00.000Z',
                instructions: {
                  pay_code: '390108123456789',
                  sections: [{ title: 'm-BCA', steps: ['Buka m-BCA', 'Pilih BCA Virtual Account'] }],
                },
              },
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          );
        }

        return new Response(
          JSON.stringify({
            data: {
              reference: 'TEST-0047',
              merchant_ref: body.merchant_ref,
              status: 'PENDING',
              expires_at: '2026-12-30T19:00:00.000Z',
              instructions: {
                pay_code: '8881234567890',
                sections: [{ title: 'Alfamart', steps: ['Tunjukkan kode ke kasir Alfamart'] }],
              },
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }) as typeof fetch;

      const { service } = createService({
        COOLPAY_API_KEY: 'cp_test_sk_sandbox_key_123',
        APP_PUBLIC_URL: 'https://api.pawsnora.com',
      });

      const qrisRes = await service.createCharge(baseChargeInput({ paymentMethod: 'QRIS' }));
      expect(qrisRes.provider).toBe('COOLPAY');
      expect(qrisRes.mode).toBe('SANDBOX');
      expect(qrisRes.payment_reference).toBe('TEST-0045');
      expect(qrisRes.qr_string).toBe('000201010212COOLPAYQRIS');
      expect(qrisRes.va_number).toBeNull();
      expect(qrisRes.payment_code).toBeNull();
      expect(qrisRes.instructions).toEqual(['Buka e-wallet', 'Scan QRIS']);

      const vaRes = await service.createCharge(baseChargeInput({ paymentMethod: 'VA_BCA' }));
      expect(vaRes.payment_reference).toBe('TEST-0046');
      expect(vaRes.va_number).toBe('390108123456789');
      expect(vaRes.bank_code).toBe('BCA');
      expect(vaRes.qr_string).toBeNull();

      const retailRes = await service.createCharge(
        baseChargeInput({ paymentMethod: 'RETAIL_ALFAMART', amount: '2500000.0000' }),
      );
      expect(retailRes.payment_reference).toBe('TEST-0047');
      expect(retailRes.payment_code).toBe('8881234567890');
      expect(retailRes.va_number).toBeNull();

      const qrisBody = JSON.parse(String(calls[0]!.init.body)) as Record<string, unknown>;
      const vaBody = JSON.parse(String(calls[1]!.init.body)) as Record<string, unknown>;
      const retailBody = JSON.parse(String(calls[2]!.init.body)) as Record<string, unknown>;

      expect(calls[0]!.url).toBe('https://api.coolpay.id/v1/transactions');
      expect((calls[0]!.init.headers as Record<string, string>)['Authorization']).toBe(
        'Bearer cp_test_sk_sandbox_key_123',
      );
      expect((calls[0]!.init.headers as Record<string, string>)['Idempotency-Key']).toBe(
        'PCSUB-ORG12345-ABCDEF123456',
      );
      expect(qrisBody.method).toBe('qris');
      expect(qrisBody.expires_in).toBe(1800);
      expect(qrisBody.payment_type).toBe('closed');
      expect(qrisBody.callback_url).toBe('https://api.pawsnora.com/api/v1/webhooks/payments/coolpay');

      expect(vaBody.method).toBe('va_bca');
      expect(vaBody.expires_in).toBe(7200);

      expect(retailBody.method).toBe('retail_alfamart');
      expect(retailBody.expires_in).toBe(10800);
      expect(retailBody.amount).toBe(2500000);
    });

    it('mendeteksi mode LIVE dari prefix cp_live_sk_ dan menyertakan orgSlug pada callback_url storefront', async () => {
      let capturedBody: Record<string, unknown> = {};
      global.fetch = jest.fn(async (_url: string | URL | Request, init?: RequestInit) => {
        capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            data: {
              reference: 'CP-LIVE-991',
              status: 'PENDING',
              instructions: { qr_string: '000201010212LIVEQR' },
            },
          }),
          { status: 201 },
        );
      }) as typeof fetch;

      const { service } = createService({
        APP_PUBLIC_URL: 'https://api.pawsnora.com',
      });

      const res = await service.createCharge(
        baseChargeInput({
          orderId: 'PCORD-ORD-001',
          planCode: 'STOREFRONT_ORDER',
          planName: 'Pesanan ORD-001',
          chargeContext: 'STOREFRONT',
          orgSlug: 'klinik-sehat',
          merchantName: 'Klinik Sehat',
          tenantCredential: {
            provider: 'COOLPAY',
            apiKey: 'cp_live_sk_tenant_secret',
            isProduction: true,
          },
        }),
      );

      expect(res.mode).toBe('LIVE');
      expect(capturedBody.callback_url).toBe(
        'https://api.pawsnora.com/api/v1/webhooks/payments/coolpay/klinik-sehat',
      );
    });

    it('tidak mengirim callback_url ketika APP_PUBLIC_URL adalah localhost atau non-HTTPS', async () => {
      let capturedBody: Record<string, unknown> = {};
      global.fetch = jest.fn(async (_url: string | URL | Request, init?: RequestInit) => {
        capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({ data: { reference: 'TEST-LOCAL-1', status: 'PENDING' } }),
          { status: 201 },
        );
      }) as typeof fetch;

      const { service } = createService({
        COOLPAY_API_KEY: 'cp_test_sk_local',
        APP_PUBLIC_URL: 'https://localhost:3001',
      });

      await service.createCharge(baseChargeInput());
      expect(capturedBody.callback_url).toBeUndefined();
    });
  });

  describe('Validasi nominal CoolPay (Retail maks Rp 2.500.000 & minimal Rp 10.000)', () => {
    it('menolak transaksi RETAIL_* di atas Rp 2.500.000 dengan DomainException 422 tanpa memanggil API', async () => {
      const fetchSpy = jest.fn();
      global.fetch = fetchSpy as unknown as typeof fetch;

      const { service } = createService({ COOLPAY_API_KEY: 'cp_test_sk_abc' });

      let caught: DomainException | null = null;
      try {
        await service.createCharge(
          baseChargeInput({
            paymentMethod: 'RETAIL_ALFAMART',
            amount: '2500001.0000',
          }),
        );
      } catch (err) {
        caught = err as DomainException;
      }

      expect(caught).toBeInstanceOf(DomainException);
      expect(caught?.getStatus()).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
      expect(caught?.message).toBe(
        'Metode Gerai Ritel CoolPay hanya mendukung nominal maksimal Rp 2.500.000. Silakan pilih QRIS atau Virtual Account.',
      );
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('menolak transaksi di bawah Rp 10.000 pada mode sandbox lokal', async () => {
      const { service } = createService();

      await expect(
        service.createCharge(baseChargeInput({ paymentMethod: 'QRIS', amount: '9500.0000' })),
      ).rejects.toMatchObject({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    });
  });

  describe('Deterministic local Sandbox fallback (tanpa COOLPAY_API_KEY)', () => {
    it('menghasilkan charge CP-SBX deterministik dengan TTL 1800s (QRIS), 7200s (VA), dan 10800s (Retail)', async () => {
      const now = Date.UTC(2026, 11, 30, 10, 0, 0);
      jest.spyOn(Date, 'now').mockReturnValue(now);

      const { service } = createService();

      const qris1 = await service.createCharge(baseChargeInput({ paymentMethod: 'QRIS' }));
      const qris2 = await service.createCharge(baseChargeInput({ paymentMethod: 'QRIS' }));
      expect(qris1.payment_reference).toMatch(/^CP-SBX-/);
      expect(qris1.payment_reference).toBe(qris2.payment_reference);
      expect(qris1.provider).toBe('COOLPAY');
      expect(qris1.mode).toBe('SANDBOX');
      expect(qris1.qr_string).toContain('ID.CO.COOLPAY.WWW');
      expect(Date.parse(qris1.expires_at) - now).toBe(1800 * 1000);

      const va = await service.createCharge(baseChargeInput({ paymentMethod: 'VA_BSS' }));
      expect(va.bank_code).toBe('BSS');
      expect(va.va_number).toMatch(/^8855\d{12}$/);
      expect(Date.parse(va.expires_at) - now).toBe(7200 * 1000);

      const retail = await service.createCharge(
        baseChargeInput({ paymentMethod: 'RETAIL_PEGADAIAN', amount: '125000.0000' }),
      );
      expect(retail.payment_code).toMatch(/^888\d{10}$/);
      expect(retail.va_number).toBeNull();
      expect(Date.parse(retail.expires_at) - now).toBe(10800 * 1000);
    });
  });

  describe('Verifikasi X-CoolPay-Signature (HMAC-SHA256)', () => {
    it('menerima signature hex mentah maupun dengan prefiks sha256= dan menolak signature tidak valid', () => {
      const { service } = createService();
      const rawBody = JSON.stringify({
        event: 'payment.succeeded',
        reference: 'TEST-0045',
        merchant_ref: 'PCSUB-ORG12345-ABCDEF123456',
        amount: 150000,
        status: 'PAID',
      });
      const secret = 'cp_test_whsec_super_secret_123';
      const validHex = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');

      expect(service.verifyCoolpayWebhookSignature(rawBody, validHex, [secret])).toBe(true);
      expect(service.verifyCoolpayWebhookSignature(rawBody, `sha256=${validHex}`, [secret])).toBe(
        true,
      );
      expect(
        service.verifyCoolpayWebhookSignature(rawBody, `SHA256=${validHex.toUpperCase()}`, [
          secret,
        ]),
      ).toBe(true);

      // Tolak signature salah, payload diubah, atau header/secret kosong
      expect(
        service.verifyCoolpayWebhookSignature(rawBody, `sha256=${'0'.repeat(64)}`, [secret]),
      ).toBe(false);
      expect(
        service.verifyCoolpayWebhookSignature(`${rawBody} `, `sha256=${validHex}`, [secret]),
      ).toBe(false);
      expect(service.verifyCoolpayWebhookSignature(rawBody, undefined, [secret])).toBe(false);
      expect(service.verifyCoolpayWebhookSignature(rawBody, `sha256=${validHex}`, [])).toBe(false);
    });
  });

  describe('Idempotency 500 & Network Error Recovery', () => {
    it('memulihkan transaksi PENDING via GET ?merchant_ref + GET /{reference} ketika POST mengembalikan HTTP 500', async () => {
      const visitedUrls: string[] = [];
      global.fetch = jest.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        visitedUrls.push(`${init?.method ?? 'GET'} ${url}`);

        if (init?.method === 'POST' && url.endsWith('/v1/transactions')) {
          return new Response(JSON.stringify({ message: 'Internal Server Error' }), {
            status: 500,
          });
        }
        if (url.includes('/v1/transactions?merchant_ref=')) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  reference: 'TEST-REC-500',
                  merchant_ref: 'PCSUB-ORG12345-ABCDEF123456',
                  status: 'PENDING',
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('/v1/transactions/TEST-REC-500')) {
          return new Response(
            JSON.stringify({
              data: {
                reference: 'TEST-REC-500',
                merchant_ref: 'PCSUB-ORG12345-ABCDEF123456',
                status: 'PENDING',
                expires_at: '2026-12-30T17:00:00.000Z',
                instructions: {
                  pay_code: '82770011223344',
                  sections: [{ title: 'BNI', steps: ['Transfer ke VA BNI'] }],
                },
              },
            }),
            { status: 200 },
          );
        }
        return new Response('{}', { status: 404 });
      }) as typeof fetch;

      const { service } = createService({ COOLPAY_API_KEY: 'cp_test_sk_500' });
      const recovered = await service.createCharge(baseChargeInput({ paymentMethod: 'VA_BNI' }));

      expect(recovered.payment_reference).toBe('TEST-REC-500');
      expect(recovered.va_number).toBe('82770011223344');
      expect(recovered.bank_code).toBe('BNI');
      expect(visitedUrls).toEqual([
        'POST https://api.coolpay.id/v1/transactions',
        'GET https://api.coolpay.id/v1/transactions?merchant_ref=PCSUB-ORG12345-ABCDEF123456&limit=1',
        'GET https://api.coolpay.id/v1/transactions/TEST-REC-500',
      ]);
    });

    it('memulihkan transaksi PENDING ketika POST mengalami network timeout error', async () => {
      global.fetch = jest.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        if (init?.method === 'POST') {
          throw new Error('socket hang up');
        }
        if (url.includes('merchant_ref=')) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  reference: 'TEST-NET-001',
                  merchant_ref: 'PCSUB-ORG12345-ABCDEF123456',
                  status: 'PENDING',
                },
              ],
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            data: {
              reference: 'TEST-NET-001',
              merchant_ref: 'PCSUB-ORG12345-ABCDEF123456',
              status: 'PENDING',
              instructions: { qr_string: '000201RECOVEREDQR' },
            },
          }),
          { status: 200 },
        );
      }) as typeof fetch;

      const { service } = createService({ COOLPAY_API_KEY: 'cp_test_sk_net' });
      const recovered = await service.createCharge(baseChargeInput({ paymentMethod: 'QRIS' }));

      expect(recovered.payment_reference).toBe('TEST-NET-001');
      expect(recovered.qr_string).toBe('000201RECOVEREDQR');
    });
  });

  describe('Upstream payment-methods filtering & transaction status check', () => {
    it('menyaring metode yang ditandai available: false dari GET /v1/payment-methods dan meng-cache 60 detik', async () => {
      const fetchMock = jest.fn(async () =>
        new Response(
          JSON.stringify({
            data: [
              { code: 'qris', available: true },
              { code: 'va_bca', available: false },
              { code: 'va_mandiri', available: true },
            ],
          }),
          { status: 200 },
        ),
      );
      global.fetch = fetchMock as unknown as typeof fetch;

      const { service } = createService({ COOLPAY_API_KEY: 'cp_test_sk_methods' });
      const first = await service.listCoolpayPaymentMethodsAsync();
      const second = await service.listCoolpayPaymentMethodsAsync();

      expect(first.some((m) => m.code === 'VA_BCA')).toBe(false);
      expect(first.some((m) => m.code === 'QRIS')).toBe(true);
      expect(second.some((m) => m.code === 'VA_BCA')).toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('mengambil status transaksi melalui GET /v1/transactions/{reference}', async () => {
      global.fetch = jest.fn(async () =>
        new Response(
          JSON.stringify({
            data: {
              reference: 'TEST-0099',
              merchant_ref: 'PCSUB-ORG12345-ABCDEF123456',
              status: 'PAID',
              amount: 150000,
              paid_at: '2026-12-30T15:00:00.000Z',
            },
          }),
          { status: 200 },
        ),
      ) as typeof fetch;

      const { service } = createService({ COOLPAY_API_KEY: 'cp_test_sk_status' });
      const res = await service.fetchCoolpayTransactionStatus('TEST-0099');

      expect(res).toEqual({
        found: true,
        status: 'PAID',
        reference: 'TEST-0099',
        merchantRef: 'PCSUB-ORG12345-ABCDEF123456',
        amount: 150000,
        paidAt: '2026-12-30T15:00:00.000Z',
      });
    });
  });
});
