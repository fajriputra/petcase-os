import { HttpStatus } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { BranchShowcaseService } from './branch-showcase.service';
import {
  CHECK_DUPLICATE_REVIEW_BY_REF_SQL,
  INSERT_BRANCH_REVIEW_SQL,
  INSERT_PUBLIC_BOOKING_SQL,
  REFRESH_BRANCH_RATING_SQL,
  SELECT_BRANCH_STATIC_QRIS_KEY_SQL,
  SELECT_ONLINE_BOOKING_BY_ID_BRANCH_FOR_UPDATE_SQL,
  SELECT_PUBLIC_BOOKING_BY_CODE_SQL,
  SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL,
  UPDATE_ONLINE_BOOKING_STATUS_SQL,
  VERIFY_REVIEW_BOOKING_SQL,
  VERIFY_REVIEW_INVOICE_SQL,
  VERIFY_REVIEW_POS_SALE_SQL,
  VERIFY_REVIEW_STOREFRONT_ORDER_SQL,
} from './ecommerce.queries';
import { EcommerceService } from './ecommerce.service';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const BRANCH_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const BOOKING_ID = '55555555-5555-4555-8555-555555555555';

const AUTH_CTX: AuthContext = {
  userId: USER_ID,
  email: 'staff@klinik.id',
  fullName: 'Staf Klinik',
  principalType: 'TENANT_STAFF',
  organizationId: ORG_ID,
  activeBranchId: BRANCH_ID,
  mfaVerified: false,
  transport: 'BEARER',
  allowedBranchIds: [BRANCH_ID],
  effectivePermissions: ['ecommerce.manage'],
  sessionId: 'sess-1',
};

function makeBranchProfileRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'prof-1',
    organization_id: ORG_ID,
    branch_id: BRANCH_ID,
    org_slug: 'klinik-sehat',
    org_name: 'Klinik Sehat',
    business_type: 'VET_CLINIC',
    branch_code: 'JKT-01',
    branch_name: 'Klinik Sehat Kemang',
    address: 'Jl. Kemang Raya No. 1',
    city: 'Jakarta Selatan',
    province: 'DKI Jakarta',
    district: 'Mampang Prapatan',
    subdistrict: 'Bangka',
    postal_code: '12730',
    biteship_area_id: null,
    phone: '081200000001',
    latitude: '-6.2607',
    longitude: '106.8132',
    is_24_hours: false,
    is_emergency_ready: false,
    operating_hours_json: [],
    is_listed: true,
    headline: 'Klinik Hewan',
    description: 'Layanan lengkap',
    accepts_online_booking: true,
    accepts_ecommerce: true,
    require_booking_deposit: false,
    booking_deposit_type: 'FIXED',
    booking_deposit_value: '0.0000',
    delivery_radius_km: '10',
    supported_couriers_json: ['SELF_PICKUP'],
    base_shipping_fee: '10000.0000',
    average_rating: '4.90',
    review_count: 10,
    ...overrides,
  };
}

function makeBookingRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: BOOKING_ID,
    organization_id: ORG_ID,
    branch_id: BRANCH_ID,
    booking_code: 'BKG-270101-TEST01',
    service_id: null,
    service_name_snapshot: 'Vaksinasi',
    service_price_snapshot: '150000.0000',
    discount_amount: '0.0000',
    deposit_required_amount: '50000.0000',
    deposit_paid_amount: '0.0000',
    deposit_status: 'PENDING',
    deposit_payment_proof_url: null,
    deposit_sender_note: null,
    deposit_verified_at: null,
    converted_appointment_id: null,
    converted_grooming_booking_id: null,
    customer_name: 'Andi',
    customer_phone: '081234567890',
    customer_email: 'andi@example.com',
    pet_name: 'Mochi',
    species_label: 'Kucing',
    user_pet_id: null,
    requested_start_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    notes: null,
    voucher_code: null,
    status: 'PENDING',
    rejection_reason: null,
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

function createHarness(
  queryImpl?: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>,
) {
  const clientQuery = jest.fn(queryImpl ?? (async () => ({ rows: [] })));
  const fakeClient = { query: clientQuery } as unknown as PoolClient;

  const prisma = {
    withTenantTransaction: jest.fn(async (_orgId: string, fn: (c: PoolClient) => Promise<unknown>) =>
      fn(fakeClient),
    ),
    withPublicDirectoryTransaction: jest.fn(async (fn: (c: PoolClient) => Promise<unknown>) =>
      fn(fakeClient),
    ),
    withPublicLookupTransaction: jest.fn(
      async (_code: string, fn: (c: PoolClient) => Promise<unknown>) => fn(fakeClient),
    ),
    queryGlobal: jest.fn(async () => ({ rows: [] })),
  };

  const config = {
    get: jest.fn((key: string) => {
      if (key === 'NODE_ENV') return 'test';
      if (key === 'JWT_ACCESS_SECRET') return 'test-secret-key-for-hmac-signing';
      return '';
    }),
  };

  const audit = { recordInTx: jest.fn(async () => undefined) };
  const inventory = { postMovementsInTx: jest.fn(async () => []) };
  const sequences = {
    currentYearMonthPeriod: jest.fn(() => '202701'),
    nextInTx: jest.fn(async (_c: PoolClient, params: { prefix: string }) => ({
      formattedCode: `${params.prefix}-202701-0001`,
    })),
  };
  const outbox = { publishInTx: jest.fn(async () => undefined) };
  const realtime = {
    publishBranchEvent: jest.fn(),
    publishPublicOrderPaymentEvent: jest.fn(),
  };
  const autoNotify = {
    webBaseUrl: 'https://pawsnora.com',
    enqueueWhatsappInTx: jest.fn(async () => true),
    enqueueInAppInTx: jest.fn(async () => true),
    findBranchNotifyTargetInTx: jest.fn(async () => null),
    sendCustomerEmailBestEffort: jest.fn(),
    sendBusinessEmailBestEffort: jest.fn(),
  };
  const courierGateway = {
    parseCourierProvider: jest.fn((code: string) => ({
      baseProvider: code.split('__')[0] ?? code,
      courierCode: null,
      serviceCode: null,
    })),
    isBiteshipConfigured: jest.fn(() => false),
    isCourierEnabledInBiteshipAccount: jest.fn(() => true),
    quoteWithBiteship: jest.fn(async () => null),
    createBiteshipShipment: jest.fn(async () => null),
    verifyBiteshipWebhook: jest.fn(() => true),
  };
  const paymentGateway = { createCharge: jest.fn() };
  const storage = {
    deleteObject: jest.fn(async () => undefined),
    createPresignedGetUrl: jest.fn(async () => 'https://cdn.example.com/qris-static.png'),
    buildTenantObjectKey: jest.fn(
      (orgId: string, folder: string, assetId: string, ext: string) =>
        `org/${orgId}/${folder}/${assetId}.${ext}`,
    ),
    putObjectBuffer: jest.fn(async () => undefined),
  };
  const showcase = new BranchShowcaseService(
    prisma as never,
    storage as never,
    config as never,
    audit as never,
    { scanBuffer: jest.fn(async () => ({ clean: true })) } as never,
    { getJson: jest.fn(async () => null), setJson: jest.fn(async () => undefined) } as never,
  );
  const cache = {
    getJson: jest.fn(async () => null),
    setJson: jest.fn(async () => undefined),
    deleteKey: jest.fn(async () => undefined),
  };
  const calendarSync = { dispatchAppointmentBestEffort: jest.fn() };
  const geocoding = { searchLocations: jest.fn(async () => []) };

  const service = new EcommerceService(
    prisma as never,
    config as never,
    audit as never,
    inventory as never,
    sequences as never,
    outbox as never,
    realtime as never,
    autoNotify as never,
    courierGateway as never,
    paymentGateway as never,
    storage as never,
    showcase,
    cache as never,
    calendarSync as never,
    geocoding as never,
  );

  return { service, prisma, clientQuery, storage };
}

describe('Ecommerce Audit Fixes (Temuan #8, #9, #11)', () => {
  describe('Temuan #8 — Verified Reviews only for paid orders / confirmed or converted bookings', () => {
    it('VERIFY_REVIEW_STOREFRONT_ORDER_SQL whitelists only paid/fulfilled StorefrontOrderStatus values', () => {
      for (const allowed of ['PAID', 'PACKING', 'READY_FOR_PICKUP', 'SHIPPED', 'COMPLETED']) {
        expect(VERIFY_REVIEW_STOREFRONT_ORDER_SQL).toContain(
          `'${allowed}'::"StorefrontOrderStatus"`,
        );
      }
      expect(VERIFY_REVIEW_STOREFRONT_ORDER_SQL).not.toContain('PENDING_PAYMENT');
      expect(VERIFY_REVIEW_STOREFRONT_ORDER_SQL).not.toContain("<> 'CANCELLED'");
    });

    it('VERIFY_REVIEW_BOOKING_SQL whitelists only CONFIRMED and CONVERTED PublicBookingStatus values', () => {
      expect(VERIFY_REVIEW_BOOKING_SQL).toContain(`'CONFIRMED'::"PublicBookingStatus"`);
      expect(VERIFY_REVIEW_BOOKING_SQL).toContain(`'CONVERTED'::"PublicBookingStatus"`);
      expect(VERIFY_REVIEW_BOOKING_SQL).not.toContain("'PENDING'");
      expect(VERIFY_REVIEW_BOOKING_SQL).not.toContain("<> 'REJECTED'");
    });

    it('createPublicReview rejects unverified/unpaid reference code with 422 BUSINESS_RULE_VIOLATION', async () => {
      const { service } = createHarness(async (sql) => {
        if (sql === SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL) {
          return { rows: [makeBranchProfileRow()] };
        }
        if (
          sql === CHECK_DUPLICATE_REVIEW_BY_REF_SQL ||
          sql === VERIFY_REVIEW_STOREFRONT_ORDER_SQL ||
          sql === VERIFY_REVIEW_BOOKING_SQL ||
          sql === VERIFY_REVIEW_INVOICE_SQL ||
          sql === VERIFY_REVIEW_POS_SALE_SQL
        ) {
          return { rows: [] };
        }
        return { rows: [] };
      });

      await expect(
        service.createPublicReview({
          org_slug: 'klinik-sehat',
          branch_code: 'JKT-01',
          customer_name: 'Andi',
          rating: 5,
          comment: 'Belum bayar tapi coba review',
          source_reference: 'ORD-UNPAID-001',
        }),
      ).rejects.toMatchObject({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
      });
    });

    it('createPublicReview marks verified_source_type=ONLINE_BOOKING when booking matches CONFIRMED/CONVERTED query', async () => {
      let insertedSourceType: unknown = null;
      const { service } = createHarness(async (sql, params = []) => {
        if (sql === SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL) {
          return { rows: [makeBranchProfileRow()] };
        }
        if (sql === VERIFY_REVIEW_BOOKING_SQL) {
          return { rows: [{ id: BOOKING_ID }] };
        }
        if (sql === INSERT_BRANCH_REVIEW_SQL) {
          insertedSourceType = params[5];
          return {
            rows: [
              {
                id: 'rev-1',
                branch_id: BRANCH_ID,
                customer_name: params[2],
                rating: params[3],
                comment: params[4],
                verified_source_type: params[5],
                is_published: true,
                reply_text: null,
                replied_at: null,
                created_at: new Date().toISOString(),
              },
            ],
          };
        }
        if (sql === REFRESH_BRANCH_RATING_SQL) {
          return { rows: [] };
        }
        return { rows: [] };
      });

      const review = await service.createPublicReview({
        org_slug: 'klinik-sehat',
        branch_code: 'JKT-01',
        customer_name: 'Andi',
        rating: 5,
        comment: 'Pelayanan mantap',
        source_reference: 'BKG-CONFIRMED-01',
      });

      expect(insertedSourceType).toBe('ONLINE_BOOKING');
      expect(review.verified_source_type).toBe('ONLINE_BOOKING');
    });
  });

  describe('Temuan #9 — REJECTED booking must never return deposit_qris_instruction', () => {
    it('lookupPublicBooking returns deposit_qris_instruction=null for REJECTED booking even if deposit_status=PENDING', async () => {
      const { service, prisma, clientQuery } = createHarness(async (sql) => {
        if (sql === SELECT_PUBLIC_BOOKING_BY_CODE_SQL) {
          return {
            rows: [
              makeBookingRow({
                status: 'REJECTED',
                rejection_reason: 'Slot penuh',
                deposit_status: 'PENDING',
                deposit_required_amount: '50000.0000',
              }),
            ],
          };
        }
        if (sql === SELECT_BRANCH_STATIC_QRIS_KEY_SQL) {
          return {
            rows: [{ object_key: 'org/1/qris.png', merchant_name: 'Klinik Sehat', branch_name: 'Kemang' }],
          };
        }
        return { rows: [] };
      });

      const view = await service.lookupPublicBooking('BKG-270101-TEST01');

      expect(view.status).toBe('REJECTED');
      expect(view.deposit_qris_instruction).toBeNull();
      expect(prisma.withTenantTransaction).not.toHaveBeenCalled();
      expect(clientQuery).not.toHaveBeenCalledWith(
        SELECT_BRANCH_STATIC_QRIS_KEY_SQL,
        expect.anything(),
      );
    });

    it('lookupPublicBooking still returns deposit_qris_instruction for active PENDING booking with PENDING deposit', async () => {
      const { service } = createHarness(async (sql) => {
        if (sql === SELECT_PUBLIC_BOOKING_BY_CODE_SQL) {
          return {
            rows: [
              makeBookingRow({
                status: 'PENDING',
                deposit_status: 'PENDING',
                deposit_required_amount: '50000.0000',
              }),
            ],
          };
        }
        if (sql === SELECT_BRANCH_STATIC_QRIS_KEY_SQL) {
          return {
            rows: [{ object_key: 'org/1/qris.png', merchant_name: 'Klinik Sehat', branch_name: 'Kemang' }],
          };
        }
        return { rows: [] };
      });

      const view = await service.lookupPublicBooking('BKG-270101-TEST01');

      expect(view.status).toBe('PENDING');
      expect(view.deposit_qris_instruction).toEqual({
        static_qris_url: 'https://cdn.example.com/qris-static.png',
        merchant_name: 'Klinik Sehat',
        amount: '50000.0000',
      });
    });

    it('decideOnlineBooking with REJECTED returns deposit_qris_instruction=null', async () => {
      const { service } = createHarness(async (sql) => {
        if (sql === SELECT_ONLINE_BOOKING_BY_ID_BRANCH_FOR_UPDATE_SQL) {
          return {
            rows: [
              makeBookingRow({
                status: 'PENDING',
                deposit_status: 'PENDING',
                deposit_required_amount: '50000.0000',
              }),
            ],
          };
        }
        if (sql === UPDATE_ONLINE_BOOKING_STATUS_SQL) {
          return {
            rows: [
              makeBookingRow({
                status: 'REJECTED',
                rejection_reason: 'Dokter cuti',
                deposit_status: 'PENDING',
                deposit_required_amount: '50000.0000',
              }),
            ],
          };
        }
        return { rows: [] };
      });

      const result = await service.decideOnlineBooking(
        AUTH_CTX,
        BOOKING_ID,
        'REJECTED',
        { reason: 'Dokter cuti' },
        'corr-reject-1',
      );

      expect(result.status).toBe('REJECTED');
      expect(result.deposit_qris_instruction).toBeNull();
    });
  });

  describe('Temuan #11 — Public booking rejects past requested_start_at', () => {
    it('rejects requested_start_at older than 15 minutes ago with 422 VALIDATION_ERROR', async () => {
      const { service, prisma } = createHarness();
      const twentyMinutesAgo = new Date(Date.now() - 20 * 60_000).toISOString();

      await expect(
        service.createPublicBooking({
          org_slug: 'klinik-sehat',
          branch_code: 'JKT-01',
          service_name: 'Konsultasi',
          customer_name: 'Andi',
          customer_phone: '081234567890',
          pet_name: 'Mochi',
          species_label: 'Kucing',
          requested_start_at: twentyMinutesAgo,
        }),
      ).rejects.toMatchObject({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message:
          'Tanggal dan jam kunjungan tidak boleh di masa lalu. Silakan pilih jadwal mendatang.',
      });
      expect(prisma.withPublicDirectoryTransaction).not.toHaveBeenCalled();
    });

    it('accepts requested_start_at within 15-minute clock-skew tolerance and future times', async () => {
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60_000).toISOString();
      const { service } = createHarness(async (sql, params = []) => {
        if (sql === SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL) {
          return { rows: [makeBranchProfileRow()] };
        }
        if (sql === INSERT_PUBLIC_BOOKING_SQL) {
          return {
            rows: [
              makeBookingRow({
                booking_code: params[2],
                requested_start_at: params[10],
                deposit_required_amount: '0.0000',
                deposit_status: 'NOT_REQUIRED',
              }),
            ],
          };
        }
        return { rows: [] };
      });

      const created = await service.createPublicBooking({
        org_slug: 'klinik-sehat',
        branch_code: 'JKT-01',
        service_name: 'Konsultasi',
        customer_name: 'Andi',
        customer_phone: '081234567890',
        pet_name: 'Mochi',
        species_label: 'Kucing',
        requested_start_at: fiveMinutesAgo,
      });

      expect(created.requested_start_at).toBe(fiveMinutesAgo);
    });
  });
});
