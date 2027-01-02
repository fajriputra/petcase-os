import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { BranchShowcaseService } from './branch-showcase.service';
import { EcommerceService } from './ecommerce.service';
import {
  allocateStorefrontInvoiceLines,
  formatMoneyScaled,
  isPublicFqdnHostname,
  parseMoneyScaled,
  validateOptionalHttpUrl,
} from './ecommerce-validation.helpers';
import {
  ADVANCE_STOREFRONT_ORDER_SELECT_STOCK_RESERVATIONS_SQL,
  ADVANCE_STOREFRONT_ORDER_UPDATE_STOCK_RESERVATIONS_2_SQL,
  ADVANCE_STOREFRONT_ORDER_UPDATE_STOREFRONT_ORDERS_SQL,
  CLEAR_STOREFRONT_STOCK_RESERVATION_EXPIRY_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_PUBLIC_BOOKING_REQUESTS_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_SERVICES_SQL,
  CREATE_PUBLIC_STOREFRONT_ORDER_SELECT_PRODUCT_VARIANTS_SQL,
  DECREMENT_PROMO_VOUCHER_USAGE_BY_CODE_SQL,
  FIND_BRANCH_SHOWCASE_FOR_UPDATE_SQL,
  FIND_ORG_FALLBACK_ACTOR_USER_SQL,
  FIND_STOREFRONT_ORDER_BY_TRACKING_SQL,
  FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL,
  INCREMENT_INVOICE_CREDITED_AMOUNT_SQL,
  INSERT_PUBLIC_BOOKING_SQL,
  INSERT_SHIPMENT_TRACKING_SQL,
  INSERT_STOREFRONT_CREDIT_NOTE_LINE_SQL,
  INSERT_STOREFRONT_CREDIT_NOTE_SQL,
  INSERT_STOREFRONT_INVOICE_LINE_SQL,
  INSERT_STOREFRONT_INVOICE_SQL,
  INSERT_STOREFRONT_PAYMENT_ALLOCATION_SQL,
  INSERT_STOREFRONT_PAYMENT_SQL,
  LINK_STOREFRONT_ORDER_INVOICE_SQL,
  LIST_ALL_ACTIVE_ORGS_FOR_SHIPPING_WEBHOOK_SQL,
  MERGE_STOREFRONT_ORDER_PAYMENT_PROOF_SQL,
  RELEASE_STOREFRONT_INVOICE_LINE_CLAIMS_SQL,
  SELECT_BRANCH_DEFAULT_WAREHOUSE_SQL,
  SELECT_BRANCH_PROFILE_BY_BRANCH_SQL,
  SELECT_BRANCH_STATIC_QRIS_KEY_SQL,
  SELECT_CONSUMED_STOREFRONT_STOCK_RESERVATIONS_SQL,
  SELECT_INVOICE_NUMBER_BY_ID_SQL,
  SELECT_NON_VOIDED_INVOICE_BY_ID_SQL,
  SELECT_ONLINE_BOOKING_BY_ID_BRANCH_FOR_UPDATE_SQL,
  SELECT_ORG_CURRENCY_CODE_SQL,
  SELECT_PUBLIC_BOOKING_BY_CODE_SQL,
  SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL,
  SELECT_SHIPMENT_EVENTS_SQL,
  SELECT_STOREFRONT_FEFO_STOCK_BALANCES_SQL,
  SELECT_STOREFRONT_ITEMS_SQL,
  SELECT_STOREFRONT_LINKED_INVOICE_FOR_UPDATE_SQL,
  SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL,
  SELECT_STOREFRONT_ORDER_BY_ID_SQL,
  SELECT_STOREFRONT_ORDER_BY_NUMBER_SQL,
  SELECT_STOREFRONT_ORDER_RESERVATION_EXPIRY_SQL,
  UPDATE_ONLINE_BOOKING_STATUS_SQL,
  UPDATE_PUBLIC_BOOKING_DEPOSIT_PROOF_SQL,
  UPSERT_BRANCH_SHOWCASE_SQL,
  VERIFY_PUBLIC_BOOKING_SERVICE_SQL,
  VOID_STOREFRONT_INVOICE_SQL,
} from './ecommerce.queries';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const BRANCH_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const ORDER_ID = '44444444-4444-4444-8444-444444444444';
const BOOKING_ID = '55555555-5555-4555-8555-555555555555';
const SERVICE_ID = '66666666-6666-4666-8666-666666666666';
const INVOICE_ID = '77777777-7777-4777-8777-777777777777';
const PAYMENT_ID = '88888888-8888-4888-8888-888888888888';

const AUTH_CTX: AuthContext = {
  userId: USER_ID,
  email: 'staff@klinik.id',
  organizationId: ORG_ID,
  activeBranchId: BRANCH_ID,
  roleName: 'BRANCH_ADMIN',
  permissions: ['ecommerce.manage'],
  effectivePermissions: [
    'ecommerce.manage',
    'finance.invoice.manage',
    'finance.payment.record',
  ],
  sessionId: 'sess-1',
  jti: 'jti-1',
} as unknown as AuthContext;

function makeSignedMediaUrl(objectKey: string, mimeType = 'image/jpeg'): string {
  const payloadB64 = Buffer.from(JSON.stringify({ k: objectKey, m: mimeType })).toString('base64url');
  return `/api/v1/public/media/${payloadB64}.sig`;
}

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
    supported_couriers_json: ['SELF_PICKUP', 'BRANCH_DRIVER', 'GOJEK'],
    base_shipping_fee: '10000.0000',
    average_rating: '4.90',
    review_count: 10,
    ...overrides,
  };
}

function createHarness(options?: {
  nodeEnv?: string;
  queryImpl?: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
  queryGlobalImpl?: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
  geocodingResults?: Array<{ lat: number; lng: number }>;
  postMovementsImpl?: jest.Mock;
  storageDeleteImpl?: jest.Mock;
}) {
  const clientQuery = jest.fn(
    options?.queryImpl ?? (async () => ({ rows: [] })),
  );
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
    queryGlobal: jest.fn(options?.queryGlobalImpl ?? (async () => ({ rows: [] }))),
  };

  const config = {
    get: jest.fn((key: string) => {
      if (key === 'NODE_ENV') return options?.nodeEnv ?? 'development';
      if (key === 'JWT_ACCESS_SECRET') return 'test-secret-key-for-hmac-signing';
      return '';
    }),
  };

  const audit = { recordInTx: jest.fn(async () => undefined) };
  const inventory = {
    postMovementsInTx: options?.postMovementsImpl ?? jest.fn(async () => []),
  };
  const sequences = {
    currentYearMonthPeriod: jest.fn(() => '202612'),
    nextInTx: jest.fn(async (_c: PoolClient, params: { prefix: string }) => ({
      formattedCode: `${params.prefix}-202612-0001`,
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
    deleteObject: options?.storageDeleteImpl ?? jest.fn(async () => undefined),
    createPresignedGetUrl: jest.fn(async () => 'https://cdn.example.com/qris.png'),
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
  jest.spyOn(showcase, 'uploadSanitizedImageForPublicMedia').mockResolvedValue({
    assetId: 'new-asset-1',
    objectKey: `org/${ORG_ID}/proofs/new-asset-1.jpg`,
    signedUrl: makeSignedMediaUrl(`org/${ORG_ID}/proofs/new-asset-1.jpg`),
    mimeType: 'image/jpeg',
  });

  const cache = {
    getJson: jest.fn(async () => null),
    setJson: jest.fn(async () => undefined),
    deleteKey: jest.fn(async () => undefined),
  };
  const calendarSync = { dispatchAppointmentBestEffort: jest.fn() };
  const geocoding = {
    searchLocations: jest.fn(async () => options?.geocodingResults ?? []),
  };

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

  return {
    service,
    showcase,
    clientQuery,
    prisma,
    inventory,
    storage,
    geocoding,
    sequences,
    autoNotify,
    courierGateway,
  };
}

describe('Wave 5 Audit Fixes — E-Commerce API', () => {
  describe('H3 — BigInt Invoice Discount Allocation, Org Currency, & VOIDED Replacement', () => {
    it('mengalokasikan diskon proporsional dengan eksak BigInt (10^4) dan sisa pada baris item terakhir', () => {
      const result = allocateStorefrontInvoiceLines({
        itemLines: [
          {
            description: 'Produk A',
            quantity: '1',
            unitPriceScaled: parseMoneyScaled('10000.0000'),
            lineGrossScaled: parseMoneyScaled('10000.0000'),
          },
          {
            description: 'Produk B',
            quantity: '1',
            unitPriceScaled: parseMoneyScaled('10000.0000'),
            lineGrossScaled: parseMoneyScaled('10000.0000'),
          },
          {
            description: 'Produk C',
            quantity: '1',
            unitPriceScaled: parseMoneyScaled('10000.0000'),
            lineGrossScaled: parseMoneyScaled('10000.0000'),
          },
        ],
        shippingLine: {
          description: 'Ongkir',
          quantity: '1',
          unitPriceScaled: parseMoneyScaled('15000.0000'),
          lineGrossScaled: parseMoneyScaled('15000.0000'),
          isShipping: true,
        },
        orderDiscountScaled: parseMoneyScaled('10000.0000'),
        fallbackTotalScaled: parseMoneyScaled('35000.0000'),
        fallbackDescription: 'Fallback',
      });

      expect(result.lines).toHaveLength(4);
      expect(formatMoneyScaled(result.lines[0]!.discountScaled)).toBe('3333.3333');
      expect(formatMoneyScaled(result.lines[1]!.discountScaled)).toBe('3333.3333');
      expect(formatMoneyScaled(result.lines[2]!.discountScaled)).toBe('3333.3334');
      expect(formatMoneyScaled(result.lines[3]!.discountScaled)).toBe('0.0000');

      let sumDiscount = 0n;
      let sumLineTotal = 0n;
      for (const line of result.lines) {
        expect(line.discountScaled >= 0n).toBe(true);
        expect(line.discountScaled <= line.lineGrossScaled).toBe(true);
        expect(line.lineTotalScaled).toBe(line.lineGrossScaled - line.discountScaled);
        sumDiscount += line.discountScaled;
        sumLineTotal += line.lineTotalScaled;
      }

      expect(sumDiscount).toBe(result.discountTotalScaled);
      expect(formatMoneyScaled(result.discountTotalScaled)).toBe('10000.0000');
      expect(sumLineTotal).toBe(result.grandTotalScaled);
      expect(formatMoneyScaled(result.grandTotalScaled)).toBe('35000.0000');
      expect(formatMoneyScaled(result.subtotalScaled)).toBe('45000.0000');
    });

    it('menjaga 0 <= lineDiscount <= lineGross saat sisa pembulatan melebihi kapasitas baris terakhir', () => {
      const result = allocateStorefrontInvoiceLines({
        itemLines: [
          {
            description: 'A',
            quantity: '1',
            unitPriceScaled: 100n,
            lineGrossScaled: 100n,
          },
          {
            description: 'B',
            quantity: '1',
            unitPriceScaled: 100n,
            lineGrossScaled: 100n,
          },
          {
            description: 'C',
            quantity: '1',
            unitPriceScaled: 1n,
            lineGrossScaled: 1n,
          },
        ],
        shippingLine: null,
        orderDiscountScaled: 200n,
        fallbackTotalScaled: 1n,
        fallbackDescription: 'Fallback',
      });

      expect(result.discountTotalScaled).toBe(200n);
      expect(result.grandTotalScaled).toBe(1n);
      for (const line of result.lines) {
        expect(line.discountScaled >= 0n).toBe(true);
        expect(line.discountScaled <= line.lineGrossScaled).toBe(true);
      }
    });

    it('menggunakan organizations.currency_code dan menerbitkan faktur pengganti jika faktur lama VOIDED', async () => {
      const insertedInvoiceParams: unknown[][] = [];
      const insertedLineParams: unknown[][] = [];
      const insertedPaymentParams: unknown[][] = [];

      const { service } = createHarness({
        queryImpl: async (sql, params = []) => {
          if (sql === SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL) {
            return {
              rows: [
                {
                  id: ORDER_ID,
                  branch_id: BRANCH_ID,
                  order_number: 'ORD-261229-AAA111',
                  customer_name: 'Nadia',
                  customer_phone: '08123456789',
                  customer_email: null,
                  status: 'PENDING_PAYMENT',
                  delivery_method: 'THIRD_PARTY_COURIER',
                  courier_provider: 'GOJEK',
                  shipping_address: 'Jl. Kemang',
                  shipping_fee: '15000.0000',
                  subtotal_amount: '100000.0000',
                  voucher_id: null,
                  voucher_code: 'HEMAT10',
                  discount_amount: '10000.0000',
                  total_amount: '105000.0000',
                  tracking_number: null,
                  notes: null,
                  invoice_id: 'old-voided-invoice-id',
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                },
              ],
            };
          }
          if (sql === FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL) {
            return { rows: [{ external_id: 'STATIC-1', provider: 'BRANCH_STATIC', metadata: { payment_method: 'QRIS_STATIC' } }] };
          }
          if (sql === ADVANCE_STOREFRONT_ORDER_UPDATE_STOREFRONT_ORDERS_SQL) {
            return {
              rows: [
                {
                  id: ORDER_ID,
                  branch_id: BRANCH_ID,
                  order_number: 'ORD-261229-AAA111',
                  customer_name: 'Nadia',
                  customer_phone: '08123456789',
                  customer_email: null,
                  status: 'PAID',
                  delivery_method: 'THIRD_PARTY_COURIER',
                  courier_provider: 'GOJEK',
                  shipping_address: 'Jl. Kemang',
                  shipping_fee: '15000.0000',
                  subtotal_amount: '100000.0000',
                  voucher_id: null,
                  voucher_code: 'HEMAT10',
                  discount_amount: '10000.0000',
                  total_amount: '105000.0000',
                  tracking_number: null,
                  notes: null,
                  invoice_id: 'old-voided-invoice-id',
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                },
              ],
            };
          }
          if (sql === MERGE_STOREFRONT_ORDER_PAYMENT_PROOF_SQL) {
            return { rows: [{ id: 'ref-1' }] };
          }
          if (sql === SELECT_NON_VOIDED_INVOICE_BY_ID_SQL) {
            // Faktur lama VOIDED -> tidak ditemukan sebagai faktur aktif
            return { rows: [] };
          }
          if (sql === SELECT_ORG_CURRENCY_CODE_SQL) {
            return { rows: [{ currency_code: 'SGD' }] };
          }
          if (sql === SELECT_STOREFRONT_ITEMS_SQL) {
            return {
              rows: [
                {
                  id: 'item-1',
                  product_variant_id: 'var-1',
                  product_name: 'Pakan Kucing',
                  sku: 'SKU-1',
                  quantity: '2',
                  unit_price: '30000.0000',
                  line_total: '60000.0000',
                },
                {
                  id: 'item-2',
                  product_variant_id: 'var-2',
                  product_name: 'Pasir Wangi',
                  sku: 'SKU-2',
                  quantity: '1',
                  unit_price: '40000.0000',
                  line_total: '40000.0000',
                },
              ],
            };
          }
          if (sql === INSERT_STOREFRONT_INVOICE_SQL) {
            insertedInvoiceParams.push(params);
            return { rows: [{ id: INVOICE_ID, invoice_number: 'INV-202612-0001' }] };
          }
          if (sql === INSERT_STOREFRONT_INVOICE_LINE_SQL) {
            insertedLineParams.push(params);
            return { rows: [] };
          }
          if (sql === INSERT_STOREFRONT_PAYMENT_SQL) {
            insertedPaymentParams.push(params);
            return { rows: [{ id: PAYMENT_ID }] };
          }
          if (
            sql === INSERT_STOREFRONT_PAYMENT_ALLOCATION_SQL ||
            sql === LINK_STOREFRONT_ORDER_INVOICE_SQL ||
            sql === INSERT_SHIPMENT_TRACKING_SQL ||
            sql === SELECT_SHIPMENT_EVENTS_SQL ||
            sql === SELECT_BRANCH_STATIC_QRIS_KEY_SQL
          ) {
            return { rows: [] };
          }
          if (sql === SELECT_INVOICE_NUMBER_BY_ID_SQL) {
            return { rows: [{ invoice_number: 'INV-202612-0001' }] };
          }
          return { rows: [] };
        },
      });

      const view = await service.advanceStorefrontOrder(
        AUTH_CTX,
        ORDER_ID,
        { status: 'PAID' },
        'corr-h3',
      );

      expect(view.invoice_id).toBe(INVOICE_ID);
      expect(insertedInvoiceParams).toHaveLength(1);
      expect(insertedInvoiceParams[0]![4]).toBe('SGD');
      expect(insertedInvoiceParams[0]![5]).toBe('115000.0000'); // subtotal (items + shipping)
      expect(insertedInvoiceParams[0]![6]).toBe('10000.0000'); // discount_total
      expect(insertedInvoiceParams[0]![7]).toBe('105000.0000'); // grand_total

      expect(insertedPaymentParams).toHaveLength(1);
      expect(insertedPaymentParams[0]![7]).toBe('SGD');
      expect(insertedPaymentParams[0]![8]).toBe('105000.0000');

      expect(insertedLineParams).toHaveLength(3);
      // 60% of 10000 = 6000, 40% of 10000 = 4000, shipping = 0
      expect(insertedLineParams[0]![5]).toBe('6000.0000');
      expect(insertedLineParams[0]![6]).toBe('54000.0000');
      expect(insertedLineParams[1]![5]).toBe('4000.0000');
      expect(insertedLineParams[1]![6]).toBe('36000.0000');
      expect(insertedLineParams[2]![5]).toBe('0.0000');
      expect(insertedLineParams[2]![6]).toBe('15000.0000');
    });
  });

  describe('H4 — decideOnlineBooking Locking, State Guard, & Pending DP Guard', () => {
    it('mengunci baris FOR UPDATE dan menolak 422 INVALID_STATE_TRANSITION untuk booking CONVERTED/REJECTED', async () => {
      const { service, clientQuery } = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_ONLINE_BOOKING_BY_ID_BRANCH_FOR_UPDATE_SQL) {
            return {
              rows: [
                {
                  id: BOOKING_ID,
                  branch_id: BRANCH_ID,
                  status: 'CONVERTED',
                  deposit_status: 'PAID',
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      await expect(
        service.decideOnlineBooking(AUTH_CTX, BOOKING_ID, 'REJECTED', { reason: 'Batal' }, 'c-1'),
      ).rejects.toMatchObject({
        subCode: 'INVALID_STATE_TRANSITION',
      });
      expect(clientQuery).toHaveBeenCalledWith(
        SELECT_ONLINE_BOOKING_BY_ID_BRANCH_FOR_UPDATE_SQL,
        [ORG_ID, BRANCH_ID, BOOKING_ID],
      );
      expect(clientQuery).not.toHaveBeenCalledWith(
        UPDATE_ONLINE_BOOKING_STATUS_SQL,
        expect.anything(),
      );
    });

    it('menolak 422 DEPOSIT_REQUIRED saat konfirmasi booking dengan DP masih PENDING', async () => {
      const { service, clientQuery } = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_ONLINE_BOOKING_BY_ID_BRANCH_FOR_UPDATE_SQL) {
            return {
              rows: [
                {
                  id: BOOKING_ID,
                  branch_id: BRANCH_ID,
                  status: 'PENDING',
                  deposit_status: 'PENDING',
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      let caught: DomainException | null = null;
      try {
        await service.decideOnlineBooking(AUTH_CTX, BOOKING_ID, 'CONFIRMED', null, 'c-2');
      } catch (err) {
        caught = err as DomainException;
      }

      expect(caught).toBeInstanceOf(DomainException);
      expect(caught?.getStatus()).toBe(422);
      expect(caught?.details).toEqual([{ field: 'deposit_status', code: 'DEPOSIT_REQUIRED' }]);
      expect(caught?.message).toBe(
        'Verifikasi pembayaran DP terlebih dahulu sebelum mengonfirmasi booking.',
      );
      expect(clientQuery).not.toHaveBeenCalledWith(
        UPDATE_ONLINE_BOOKING_STATUS_SQL,
        expect.anything(),
      );
    });
  });

  describe('H5 — BRANCH_COURIER Radius Fail-Closed & quoteCourierShipping Haversine', () => {
    it('menghitung jarak Haversine pada quoteCourierShipping dan menolak bila di luar radius kurir cabang', async () => {
      const { service } = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL) {
            return { rows: [makeBranchProfileRow({ delivery_radius_km: '5' })] };
          }
          return { rows: [] };
        },
      });

      // Dalam radius (~1.5 km) -> tarif memperhitungkan Haversine (bukan hardcode 3 km)
      const nearQuote = await service.quoteCourierShipping({
        org_slug: 'klinik-sehat',
        branch_code: 'JKT-01',
        delivery_method: 'BRANCH_COURIER',
        courier_provider: 'BRANCH_DRIVER',
        destination_latitude: -6.295,
        destination_longitude: 106.8132, // ~3.8 km -> extraKm = 1 -> distanceFee = 1500
      });
      expect(nearQuote.distance_fee).toBe('1500.0000');

      // Di luar radius (~15 km > 5 km) -> 422 OUT_OF_DELIVERY_RADIUS
      await expect(
        service.quoteCourierShipping({
          org_slug: 'klinik-sehat',
          branch_code: 'JKT-01',
          delivery_method: 'BRANCH_COURIER',
          courier_provider: 'BRANCH_DRIVER',
          destination_latitude: -6.12,
          destination_longitude: 106.8132,
        }),
      ).rejects.toMatchObject({
        details: [{ field: 'delivery_method', code: 'OUT_OF_DELIVERY_RADIUS' }],
      });
    });

    it('menolak fail-closed 422 LOCATION_COORDINATES_REQUIRED saat BRANCH_COURIER tanpa koordinat & geocoding gagal', async () => {
      const { service, geocoding } = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL) {
            return { rows: [makeBranchProfileRow({ delivery_radius_km: '8' })] };
          }
          return { rows: [] };
        },
        geocodingResults: [],
      });

      await expect(
        service.createPublicStorefrontOrder({
          org_slug: 'klinik-sehat',
          branch_code: 'JKT-01',
          customer_name: 'Nadia',
          customer_phone: '081234567890',
          delivery_method: 'BRANCH_COURIER',
          courier_provider: 'BRANCH_DRIVER',
          shipping_address: 'Jl. Antah Berantah 99',
          destination_district: 'Kebayoran',
          destination_city: 'Jakarta Selatan',
          items: [{ product_variant_id: '99999999-9999-4999-8999-999999999999', quantity: '1' }],
        }),
      ).rejects.toMatchObject({
        details: [{ field: 'destination_latitude', code: 'LOCATION_COORDINATES_REQUIRED' }],
      });

      expect(geocoding.searchLocations).toHaveBeenCalledWith(
        'Jl. Antah Berantah 99, Kebayoran, Jakarta Selatan',
        1,
        { lat: -6.2607, lng: 106.8132 },
      );
    });

    it('menolak 422 OUT_OF_DELIVERY_RADIUS saat koordinat hasil geocoding berada di luar radius cabang', async () => {
      const { service } = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL) {
            return { rows: [makeBranchProfileRow({ delivery_radius_km: '5' })] };
          }
          return { rows: [] };
        },
        geocodingResults: [{ lat: -6.9175, lng: 107.6191 }], // Bandung (~120 km)
      });

      await expect(
        service.createPublicStorefrontOrder({
          org_slug: 'klinik-sehat',
          branch_code: 'JKT-01',
          customer_name: 'Nadia',
          customer_phone: '081234567890',
          delivery_method: 'BRANCH_COURIER',
          courier_provider: 'BRANCH_DRIVER',
          shipping_address: 'Jl. Braga No. 1',
          destination_district: 'Sumur Bandung',
          destination_city: 'Bandung',
          items: [{ product_variant_id: '99999999-9999-4999-8999-999999999999', quantity: '1' }],
        }),
      ).rejects.toMatchObject({
        details: [{ field: 'delivery_method', code: 'OUT_OF_DELIVERY_RADIUS' }],
      });
    });
  });

  describe('M1 — Biteship Webhook Multi-Ref Matching & Async Waybill Update', () => {
    it('mencocokkan order lewat array candidateRefs dan memperbarui tracking_number dengan courier_waybill_id baru', async () => {
      const updateCalls: unknown[][] = [];
      const findCalls: unknown[][] = [];

      const { service } = createHarness({
        queryGlobalImpl: async (sql) => {
          if (sql === LIST_ALL_ACTIVE_ORGS_FOR_SHIPPING_WEBHOOK_SQL) {
            return { rows: [{ id: ORG_ID }] };
          }
          return { rows: [] };
        },
        queryImpl: async (sql, params = []) => {
          if (sql === FIND_STOREFRONT_ORDER_BY_TRACKING_SQL) {
            findCalls.push(params);
            return {
              rows: [
                {
                  id: ORDER_ID,
                  branch_id: BRANCH_ID,
                  order_number: 'ORD-261229-XYZ111',
                  status: 'SHIPPED',
                  tracking_number: 'BITESHIP-ORD-001',
                  customer_name: 'Budi',
                  customer_phone: '081200001111',
                  customer_email: null,
                  voucher_id: null,
                },
              ],
            };
          }
          if (sql === ADVANCE_STOREFRONT_ORDER_UPDATE_STOREFRONT_ORDERS_SQL) {
            updateCalls.push(params);
            return { rows: [] };
          }
          return { rows: [] };
        },
      });

      const res = await service.handleBiteshipWebhook(
        {
          order_id: 'BITESHIP-ORD-001',
          courier_tracking_id: 'TRK-001',
          courier_waybill_id: 'AWB-FINAL-999',
          status: 'picked', // mappedStatus = SHIPPED (sama dengan currentStatus)
        },
        {},
      );

      expect(res.status).toBe('PROCESSED');
      expect(findCalls[0]).toEqual([ORG_ID, ['AWB-FINAL-999', 'TRK-001', 'BITESHIP-ORD-001']]);
      expect(updateCalls).toHaveLength(1);
      expect(updateCalls[0]).toEqual([ORG_ID, ORDER_ID, 'SHIPPED', 'AWB-FINAL-999']);
    });
  });

  describe('M2 & CRITICAL-3 — Strict FEFO Deduction, No Silent Non-Prod Swallow, & branchId on Stock Movements', () => {
    it('mengalokasikan stok secara FEFO (expires_date ASC NULLS LAST), menyertakan branchId & consumingReservation, dan melempar error tanpa menelan kegagalan di non-prod', async () => {
      const postMovementsMock = jest.fn(async (..._args: unknown[]) => {
        throw new Error('Simulated inventory failure');
      });

      const { service, clientQuery } = createHarness({
        nodeEnv: 'development',
        postMovementsImpl: postMovementsMock,
        queryImpl: async (sql) => {
          if (sql === SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL) {
            return {
              rows: [
                {
                  id: ORDER_ID,
                  branch_id: BRANCH_ID,
                  order_number: 'ORD-261229-M2',
                  customer_name: 'Nadia',
                  customer_phone: '08123456789',
                  customer_email: null,
                  status: 'PACKING',
                  delivery_method: 'PICKUP',
                  courier_provider: 'SELF_PICKUP',
                  shipping_address: null,
                  shipping_fee: '0.0000',
                  subtotal_amount: '50000.0000',
                  voucher_id: null,
                  voucher_code: null,
                  discount_amount: '0.0000',
                  total_amount: '50000.0000',
                  tracking_number: null,
                  notes: null,
                  invoice_id: null,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                },
              ],
            };
          }
          if (sql === FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL) {
            return { rows: [{ external_id: 'S-1', provider: 'BRANCH_STATIC', metadata: { payment_method: 'QRIS_STATIC' } }] };
          }
          if (sql === ADVANCE_STOREFRONT_ORDER_UPDATE_STOREFRONT_ORDERS_SQL) {
            return {
              rows: [
                {
                  id: ORDER_ID,
                  branch_id: BRANCH_ID,
                  order_number: 'ORD-261229-M2',
                  customer_name: 'Nadia',
                  customer_phone: '08123456789',
                  customer_email: null,
                  status: 'READY_FOR_PICKUP',
                  delivery_method: 'PICKUP',
                  courier_provider: 'SELF_PICKUP',
                  shipping_address: null,
                  shipping_fee: '0.0000',
                  subtotal_amount: '50000.0000',
                  voucher_id: null,
                  voucher_code: null,
                  discount_amount: '0.0000',
                  total_amount: '50000.0000',
                  tracking_number: null,
                  notes: null,
                  invoice_id: null,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                },
              ],
            };
          }
          if (sql === ADVANCE_STOREFRONT_ORDER_SELECT_STOCK_RESERVATIONS_SQL) {
            return {
              rows: [
                {
                  id: 'res-1',
                  warehouse_id: 'wh-1',
                  product_variant_id: 'var-1',
                  quantity: '2',
                },
              ],
            };
          }
          if (sql === SELECT_STOREFRONT_FEFO_STOCK_BALANCES_SQL) {
            return {
              rows: [
                {
                  batch_id: 'batch-later',
                  quantity_on_hand: '5.000000',
                  expires_date: '2027-08-01',
                  batch_created_at: '2026-01-01T00:00:00Z',
                },
                {
                  batch_id: 'batch-sooner',
                  quantity_on_hand: '1.000000',
                  expires_date: '2027-02-01',
                  batch_created_at: '2026-02-01T00:00:00Z',
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      await expect(
        service.advanceStorefrontOrder(
          AUTH_CTX,
          ORDER_ID,
          { status: 'READY_FOR_PICKUP' },
          'corr-m2-sale',
        ),
      ).rejects.toThrow('Simulated inventory failure');

      expect(postMovementsMock).toHaveBeenCalledTimes(1);
      const postedCall = postMovementsMock.mock.calls[0]![1] as {
        consumingReservation?: boolean;
        lines: Array<{ branchId?: string; batchId: string | null; quantityDelta: string; movementType: string }>;
      };
      expect(postedCall.consumingReservation).toBe(true);
      expect(postedCall.lines).toHaveLength(2);
      expect(postedCall.lines[0]).toMatchObject({
        branchId: BRANCH_ID,
        batchId: 'batch-sooner',
        quantityDelta: '-1',
        movementType: 'SALE',
      });
      expect(postedCall.lines[1]).toMatchObject({
        branchId: BRANCH_ID,
        batchId: 'batch-later',
        quantityDelta: '-1',
        movementType: 'SALE',
      });

      expect(clientQuery).not.toHaveBeenCalledWith(
        ADVANCE_STOREFRONT_ORDER_UPDATE_STOCK_RESERVATIONS_2_SQL,
        expect.anything(),
      );
    });

    it('menyertakan branchId pada mutasi RETURN saat membatalkan pesanan yang stoknya sudah dikonsumsi', async () => {
      const postMovementsMock = jest.fn(async (..._args: unknown[]) => []);
      const { service } = createHarness({
        postMovementsImpl: postMovementsMock,
        queryImpl: async (sql) => {
          if (sql === SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL) {
            return {
              rows: [
                {
                  id: ORDER_ID,
                  branch_id: BRANCH_ID,
                  order_number: 'ORD-261229-M2R',
                  customer_name: 'Nadia',
                  customer_phone: '08123456789',
                  customer_email: null,
                  status: 'READY_FOR_PICKUP',
                  delivery_method: 'PICKUP',
                  courier_provider: 'SELF_PICKUP',
                  shipping_address: null,
                  shipping_fee: '0.0000',
                  subtotal_amount: '50000.0000',
                  voucher_id: null,
                  voucher_code: null,
                  discount_amount: '0.0000',
                  total_amount: '50000.0000',
                  tracking_number: null,
                  notes: null,
                  invoice_id: null,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                },
              ],
            };
          }
          if (sql === FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL) {
            return { rows: [{ external_id: 'S-1', provider: 'BRANCH_STATIC', metadata: { payment_method: 'QRIS_STATIC' } }] };
          }
          if (sql === ADVANCE_STOREFRONT_ORDER_UPDATE_STOREFRONT_ORDERS_SQL) {
            return {
              rows: [
                {
                  id: ORDER_ID,
                  branch_id: BRANCH_ID,
                  order_number: 'ORD-261229-M2R',
                  customer_name: 'Nadia',
                  customer_phone: '08123456789',
                  customer_email: null,
                  status: 'CANCELLED',
                  delivery_method: 'PICKUP',
                  courier_provider: 'SELF_PICKUP',
                  shipping_address: null,
                  shipping_fee: '0.0000',
                  subtotal_amount: '50000.0000',
                  voucher_id: null,
                  voucher_code: null,
                  discount_amount: '0.0000',
                  total_amount: '50000.0000',
                  tracking_number: null,
                  notes: null,
                  invoice_id: null,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                },
              ],
            };
          }
          if (sql === SELECT_CONSUMED_STOREFRONT_STOCK_RESERVATIONS_SQL) {
            return {
              rows: [
                {
                  id: 'res-1',
                  warehouse_id: 'wh-1',
                  product_variant_id: 'var-1',
                  quantity: '2',
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      await service.advanceStorefrontOrder(
        AUTH_CTX,
        ORDER_ID,
        { status: 'CANCELLED' },
        'corr-m2-return',
      );

      expect(postMovementsMock).toHaveBeenCalledTimes(1);
      const postedCall = postMovementsMock.mock.calls[0]![1] as {
        lines: Array<{ branchId?: string; movementType: string }>;
      };
      expect(postedCall.lines[0]?.branchId).toBe(BRANCH_ID);
      expect(postedCall.lines[0]?.movementType).toBe('RETURN');
    });
  });

  describe('M3 — BranchShowcaseService FOR UPDATE Lock on JSONB Mutations', () => {
    it('menggunakan FIND_BRANCH_SHOWCASE_FOR_UPDATE_SQL di upsertShowcaseMetaInTx, updateGalleryPhoto, dan deleteGalleryPhoto', async () => {
      const { showcase, clientQuery } = createHarness({
        queryImpl: async (sql) => {
          if (sql === FIND_BRANCH_SHOWCASE_FOR_UPDATE_SQL) {
            return {
              rows: [
                {
                  branch_id: BRANCH_ID,
                  metadata: {
                    photos: [
                      {
                        id: 'photo-1',
                        url: makeSignedMediaUrl(`org/${ORG_ID}/branch-gallery/photo-1.jpg`),
                        caption: 'Lobby',
                        category: 'INTERIOR',
                        is_cover: true,
                        created_at: new Date().toISOString(),
                      },
                    ],
                  },
                },
              ],
            };
          }
          if (sql === UPSERT_BRANCH_SHOWCASE_SQL) {
            return { rows: [] };
          }
          return { rows: [] };
        },
      });

      await showcase.updateGalleryPhoto(AUTH_CTX, 'photo-1', { caption: 'Ruang Tunggu' }, 'c-m3-1');
      await showcase.deleteGalleryPhoto(AUTH_CTX, 'photo-1', 'c-m3-2');

      const lockCalls = clientQuery.mock.calls.filter(
        ([sql]) => sql === FIND_BRANCH_SHOWCASE_FOR_UPDATE_SQL,
      );
      expect(lockCalls.length).toBeGreaterThanOrEqual(4);
    });
  });

  describe('M4 — Trusted svc.name Snapshot & Soft-Deleted Service Routing', () => {
    it('menyimpan svc.name tepercaya dari database, bukan dto.service_name, ketika service_id cocok', async () => {
      const insertCalls: unknown[][] = [];
      const { service } = createHarness({
        queryImpl: async (sql, params = []) => {
          if (sql === SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL) {
            return { rows: [makeBranchProfileRow()] };
          }
          if (sql === VERIFY_PUBLIC_BOOKING_SERVICE_SQL) {
            return {
              rows: [
                {
                  id: SERVICE_ID,
                  name: 'Grooming Lengkap Anjing',
                  category: 'GROOMING',
                  default_price: '125000.0000',
                },
              ],
            };
          }
          if (sql === INSERT_PUBLIC_BOOKING_SQL) {
            insertCalls.push(params);
            return {
              rows: [
                {
                  id: BOOKING_ID,
                  branch_id: BRANCH_ID,
                  booking_code: params[2],
                  service_id: params[3],
                  service_name_snapshot: params[4],
                  service_price_snapshot: params[13],
                  discount_amount: params[14],
                  deposit_required_amount: params[15],
                  deposit_paid_amount: '0.0000',
                  deposit_status: params[16],
                  customer_name: params[5],
                  customer_phone: params[6],
                  customer_email: params[7],
                  pet_name: params[8],
                  species_label: params[9],
                  requested_start_at: params[10],
                  notes: params[11],
                  voucher_code: params[12],
                  status: 'PENDING',
                  created_at: new Date().toISOString(),
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const created = await service.createPublicBooking({
        org_slug: 'klinik-sehat',
        branch_code: 'JKT-01',
        service_id: SERVICE_ID,
        service_name: 'GRATIS SPOOFED SERVICE',
        customer_name: 'Andi',
        customer_phone: '081234567890',
        pet_name: 'Mochi',
        species_label: 'Anjing',
        requested_start_at: futureStart,
      });

      expect(insertCalls[0]![4]).toBe('Grooming Lengkap Anjing');
      expect(created.service_name_snapshot).toBe('Grooming Lengkap Anjing');
    });

    it('tidak lagi memfilter deleted_at IS NULL pada CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_SERVICES_SQL', () => {
      expect(CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_SERVICES_SQL).not.toContain(
        'deleted_at IS NULL',
      );
    });
  });

  describe('L1 — Best-Effort Cleanup of Superseded Proof Object on Re-Upload', () => {
    it('menghapus objek bukti DP booking lama secara best-effort setelah commit jika berada di bawah org/{orgId}/', async () => {
      const oldKey = `org/${ORG_ID}/booking-deposit-proofs/old-dp.jpg`;
      const deleteMock = jest.fn(async () => undefined);

      const { service } = createHarness({
        storageDeleteImpl: deleteMock,
        queryImpl: async (sql) => {
          if (
            sql === SELECT_PUBLIC_BOOKING_BY_CODE_SQL ||
            sql === CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_PUBLIC_BOOKING_REQUESTS_SQL
          ) {
            return {
              rows: [
                {
                  id: BOOKING_ID,
                  organization_id: ORG_ID,
                  branch_id: BRANCH_ID,
                  booking_code: 'BKG-261229-DP1',
                  customer_phone: '081234567890',
                  status: 'PENDING',
                  deposit_status: 'PENDING',
                  deposit_required_amount: '50000.0000',
                  deposit_payment_proof_url: makeSignedMediaUrl(oldKey),
                },
              ],
            };
          }
          if (sql === UPDATE_PUBLIC_BOOKING_DEPOSIT_PROOF_SQL) {
            return {
              rows: [
                {
                  id: BOOKING_ID,
                  branch_id: BRANCH_ID,
                  booking_code: 'BKG-261229-DP1',
                  service_id: null,
                  service_name_snapshot: 'Konsultasi',
                  service_price_snapshot: '100000.0000',
                  discount_amount: '0.0000',
                  deposit_required_amount: '50000.0000',
                  deposit_paid_amount: '0.0000',
                  deposit_status: 'PENDING',
                  deposit_payment_proof_url: makeSignedMediaUrl(`org/${ORG_ID}/proofs/new-asset-1.jpg`),
                  customer_name: 'Nadia',
                  customer_phone: '081234567890',
                  customer_email: null,
                  pet_name: 'Mochi',
                  species_label: 'Kucing',
                  requested_start_at: '2026-12-30T10:00:00Z',
                  status: 'PENDING',
                  created_at: new Date().toISOString(),
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      await service.uploadBookingDepositProof('BKG-261229-DP1', {
        customer_phone: '081234567890',
        filename: 'proof.jpg',
        mime_type: 'image/jpeg',
        data_url: 'data:image/jpeg;base64,/9j/',
      });

      expect(deleteMock).toHaveBeenCalledWith(oldKey);
    });

    it('menghapus bukti pembayaran pesanan lama secara best-effort tanpa menggagalkan respons jika deleteObject error', async () => {
      const oldKey = `org/${ORG_ID}/storefront-payment-proofs/old-pay.jpg`;
      const deleteMock = jest.fn(async () => {
        throw new Error('Transient R2 error');
      });

      const orderRow = {
        id: ORDER_ID,
        organization_id: ORG_ID,
        branch_id: BRANCH_ID,
        order_number: 'ORD-261229-PAY1',
        customer_name: 'Nadia',
        customer_phone: '081234567890',
        customer_email: null,
        status: 'PENDING_PAYMENT',
        delivery_method: 'PICKUP',
        courier_provider: 'SELF_PICKUP',
        shipping_address: null,
        shipping_fee: '0.0000',
        subtotal_amount: '75000.0000',
        voucher_id: null,
        voucher_code: null,
        discount_amount: '0.0000',
        total_amount: '75000.0000',
        tracking_number: null,
        notes: null,
        invoice_id: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const { service } = createHarness({
        storageDeleteImpl: deleteMock,
        queryImpl: async (sql) => {
          if (
            sql === SELECT_STOREFRONT_ORDER_BY_NUMBER_SQL ||
            sql === SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL
          ) {
            return { rows: [orderRow] };
          }
          if (sql === FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL) {
            return {
              rows: [
                {
                  external_id: 'STATIC-ORD-261229-PAY1',
                  provider: 'BRANCH_STATIC',
                  metadata: {
                    payment_method: 'QRIS_STATIC',
                    payment_proof_url: makeSignedMediaUrl(oldKey),
                  },
                },
              ],
            };
          }
          if (sql === SELECT_STOREFRONT_ORDER_RESERVATION_EXPIRY_SQL) {
            return { rows: [{ earliest_expires_at: new Date(Date.now() + 3600_000) }] };
          }
          if (sql === MERGE_STOREFRONT_ORDER_PAYMENT_PROOF_SQL) {
            return { rows: [{ id: 'ref-1' }] };
          }
          return { rows: [] };
        },
      });

      const view = await service.uploadStorefrontPaymentProof('ORD-261229-PAY1', {
        customer_phone: '081234567890',
        filename: 'new-proof.jpg',
        mime_type: 'image/jpeg',
        data_url: 'data:image/jpeg;base64,/9j/',
      });

      expect(view.order_number).toBe('ORD-261229-PAY1');
      expect(deleteMock).toHaveBeenCalledWith(oldKey);
    });
  });

  describe('L2 — Reject localhost & Private/Literal IPs in Public Storefront URLs', () => {
    it('menerima FQDN publik valid dan menolak localhost, .local, .internal, IPv4, dan IPv6', () => {
      expect(isPublicFqdnHostname('klinik.co.id')).toBe(true);
      expect(isPublicFqdnHostname('www.youtube.com')).toBe(true);
      expect(validateOptionalHttpUrl('https://klinik.co.id/profil', 300, 'website_url', 'Website')).toBe(
        'https://klinik.co.id/profil',
      );

      const blockedUrls = [
        'http://localhost:3000/admin',
        'https://sub.localhost/test',
        'http://printer.local/panel',
        'http://metadata.google.internal/computeMetadata',
        'http://127.0.0.1:8080',
        'http://10.0.0.5/secret',
        'http://192.168.1.1',
        'http://169.254.169.254/latest/meta-data/',
        'http://8.8.8.8',
        'http://[::1]:3000',
        'http://[fe80::1]/',
        'http://intranet/path',
      ];
      for (const badUrl of blockedUrls) {
        expect(() =>
          validateOptionalHttpUrl(badUrl, 500, 'video_url', 'URL video tur lokasi'),
        ).toThrow(DomainException);
      }
    });
  });

  describe('System Audit C1 — Security, Integrity & Hardcode Guards', () => {
    it('CRITICAL-3: menolak checkout storefront dengan 422 bila cabang tidak memiliki gudang pemenuhan aktif', async () => {
      const { service } = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL) {
            return { rows: [makeBranchProfileRow()] };
          }
          if (sql === CREATE_PUBLIC_STOREFRONT_ORDER_SELECT_PRODUCT_VARIANTS_SQL) {
            return {
              rows: [
                {
                  id: '99999999-9999-4999-8999-999999999999',
                  sku: 'SKU-1',
                  variant_name: '1kg',
                  product_name: 'Makanan Kucing',
                  sell_price: '75000.0000',
                },
              ],
            };
          }
          if (sql === SELECT_BRANCH_DEFAULT_WAREHOUSE_SQL) {
            return { rows: [] };
          }
          return { rows: [] };
        },
      });

      await expect(
        service.createPublicStorefrontOrder({
          org_slug: 'klinik-sehat',
          branch_code: 'JKT-01',
          customer_name: 'Budi',
          customer_phone: '081234567890',
          delivery_method: 'PICKUP',
          courier_provider: 'SELF_PICKUP',
          payment_method: 'PAY_ON_DELIVERY',
          items: [
            {
              product_variant_id: '99999999-9999-4999-8999-999999999999',
              quantity: '1',
            },
          ],
        }),
      ).rejects.toMatchObject({ status: 422 });
    });

    it('CRITICAL-3: menghapus expires_at reservasi stok ketika pesanan beralih ke PAID', async () => {
      const baseOrder = {
        id: ORDER_ID,
        branch_id: BRANCH_ID,
        order_number: 'ORD-PAID-1',
        customer_name: 'Siti',
        customer_phone: '08123456789',
        customer_email: null,
        status: 'PENDING_PAYMENT',
        delivery_method: 'PICKUP',
        courier_provider: 'SELF_PICKUP',
        shipping_address: null,
        shipping_fee: '0.0000',
        subtotal_amount: '50000.0000',
        voucher_id: null,
        voucher_code: null,
        discount_amount: '0.0000',
        total_amount: '50000.0000',
        tracking_number: null,
        notes: null,
        invoice_id: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const { service, clientQuery } = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL) return { rows: [baseOrder] };
          if (sql === FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL) {
            return { rows: [{ external_id: 'S-1', provider: 'BRANCH_STATIC', metadata: { payment_method: 'QRIS_STATIC' } }] };
          }
          if (sql === ADVANCE_STOREFRONT_ORDER_UPDATE_STOREFRONT_ORDERS_SQL) {
            return { rows: [{ ...baseOrder, status: 'PAID' }] };
          }
          if (sql === MERGE_STOREFRONT_ORDER_PAYMENT_PROOF_SQL) return { rows: [{ id: 'ref-1' }] };
          if (sql === SELECT_ORG_CURRENCY_CODE_SQL) return { rows: [{ currency_code: 'IDR' }] };
          if (sql === INSERT_STOREFRONT_INVOICE_SQL) {
            return { rows: [{ id: INVOICE_ID, invoice_number: 'INV-202612-0001' }] };
          }
          if (sql === INSERT_STOREFRONT_PAYMENT_SQL) return { rows: [{ id: PAYMENT_ID }] };
          return { rows: [] };
        },
      });

      await service.advanceStorefrontOrder(AUTH_CTX, ORDER_ID, { status: 'PAID' }, 'corr-paid-clear');
      expect(clientQuery).toHaveBeenCalledWith(CLEAR_STOREFRONT_STOCK_RESERVATION_EXPIRY_SQL, [
        ORG_ID,
        ORDER_ID,
      ]);
    });

    it('HIGH-7: memblokir pembatalan manual dengan 409 CONFLICT bila faktur tertaut sudah PAID, dan mem-void faktur ISSUED secara atomik', async () => {
      const orderWithInvoice = {
        id: ORDER_ID,
        branch_id: BRANCH_ID,
        order_number: 'ORD-INV-1',
        customer_name: 'Siti',
        customer_phone: '08123456789',
        customer_email: null,
        status: 'PAID',
        delivery_method: 'PICKUP',
        courier_provider: 'SELF_PICKUP',
        shipping_address: null,
        shipping_fee: '0.0000',
        subtotal_amount: '50000.0000',
        voucher_id: null,
        voucher_code: null,
        discount_amount: '0.0000',
        total_amount: '50000.0000',
        tracking_number: null,
        notes: null,
        invoice_id: INVOICE_ID,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const paidHarness = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL) return { rows: [orderWithInvoice] };
          if (sql === FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL) {
            return { rows: [{ external_id: 'S-1', provider: 'BRANCH_STATIC', metadata: { payment_method: 'QRIS_STATIC' } }] };
          }
          if (sql === SELECT_STOREFRONT_LINKED_INVOICE_FOR_UPDATE_SQL) {
            return {
              rows: [
                {
                  id: INVOICE_ID,
                  branch_id: BRANCH_ID,
                  customer_id: null,
                  invoice_number: 'INV-202612-0001',
                  currency_code: 'IDR',
                  grand_total: '50000.0000',
                  amount_paid: '50000.0000',
                  amount_credited: '0.0000',
                  status: 'PAID',
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      await expect(
        paidHarness.service.advanceStorefrontOrder(
          AUTH_CTX,
          ORDER_ID,
          { status: 'CANCELLED' },
          'corr-cancel-paid',
        ),
      ).rejects.toMatchObject({ status: 409 });

      const issuedHarness = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL) {
            return { rows: [{ ...orderWithInvoice, status: 'PENDING_PAYMENT' }] };
          }
          if (sql === FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL) {
            return { rows: [{ external_id: 'S-1', provider: 'BRANCH_STATIC', metadata: { payment_method: 'QRIS_STATIC' } }] };
          }
          if (sql === SELECT_STOREFRONT_LINKED_INVOICE_FOR_UPDATE_SQL) {
            return {
              rows: [
                {
                  id: INVOICE_ID,
                  branch_id: BRANCH_ID,
                  customer_id: null,
                  invoice_number: 'INV-202612-0002',
                  currency_code: 'IDR',
                  grand_total: '50000.0000',
                  amount_paid: '0.0000',
                  amount_credited: '0.0000',
                  status: 'ISSUED',
                },
              ],
            };
          }
          if (sql === ADVANCE_STOREFRONT_ORDER_UPDATE_STOREFRONT_ORDERS_SQL) {
            return { rows: [{ ...orderWithInvoice, status: 'CANCELLED' }] };
          }
          return { rows: [] };
        },
      });

      await issuedHarness.service.advanceStorefrontOrder(
        AUTH_CTX,
        ORDER_ID,
        { status: 'CANCELLED' },
        'corr-cancel-issued',
      );
      expect(issuedHarness.clientQuery).toHaveBeenCalledWith(
        VOID_STOREFRONT_INVOICE_SQL,
        expect.arrayContaining([ORG_ID, INVOICE_ID, USER_ID]),
      );
      expect(issuedHarness.clientQuery).toHaveBeenCalledWith(
        RELEASE_STOREFRONT_INVOICE_LINE_CLAIMS_SQL,
        [ORG_ID, INVOICE_ID],
      );
    });

    it('HIGH-7 & H6: webhook Biteship pembatalan menerbitkan Credit Note atomik untuk faktur PAID dan memakai nama cabang aktual', async () => {
      const { service, clientQuery, autoNotify } = createHarness({
        queryGlobalImpl: async (sql) => {
          if (sql === LIST_ALL_ACTIVE_ORGS_FOR_SHIPPING_WEBHOOK_SQL) {
            return { rows: [{ id: ORG_ID }] };
          }
          return { rows: [] };
        },
        queryImpl: async (sql) => {
          if (sql === FIND_STOREFRONT_ORDER_BY_TRACKING_SQL) {
            return {
              rows: [
                {
                  id: ORDER_ID,
                  branch_id: BRANCH_ID,
                  branch_name: 'Klinik Sehat Kemang',
                  order_number: 'ORD-WH-CN1',
                  customer_name: 'Rani',
                  customer_phone: '08123456789',
                  customer_email: 'rani@example.com',
                  status: 'SHIPPED',
                  tracking_number: 'AWB-777',
                  invoice_id: INVOICE_ID,
                  voucher_id: null,
                },
              ],
            };
          }
          if (sql === SELECT_STOREFRONT_LINKED_INVOICE_FOR_UPDATE_SQL) {
            return {
              rows: [
                {
                  id: INVOICE_ID,
                  branch_id: BRANCH_ID,
                  customer_id: null,
                  invoice_number: 'INV-202612-0099',
                  currency_code: 'IDR',
                  grand_total: '120000.0000',
                  amount_paid: '120000.0000',
                  amount_credited: '0.0000',
                  status: 'PAID',
                },
              ],
            };
          }
          if (sql === FIND_ORG_FALLBACK_ACTOR_USER_SQL) {
            return { rows: [{ user_id: USER_ID }] };
          }
          if (sql === INSERT_STOREFRONT_CREDIT_NOTE_SQL) {
            return { rows: [{ id: 'cn-1' }] };
          }
          return { rows: [] };
        },
      });

      const res = await service.handleBiteshipWebhook(
        { courier_waybill_id: 'AWB-777', status: 'returned' },
        {},
      );
      expect(res.status).toBe('PROCESSED');
      expect(clientQuery).toHaveBeenCalledWith(
        INSERT_STOREFRONT_CREDIT_NOTE_SQL,
        expect.arrayContaining([ORG_ID, BRANCH_ID, INVOICE_ID, '120000.0000']),
      );
      expect(clientQuery).toHaveBeenCalledWith(
        INSERT_STOREFRONT_CREDIT_NOTE_LINE_SQL,
        expect.arrayContaining([ORG_ID, 'cn-1', '120000.0000']),
      );
      expect(clientQuery).toHaveBeenCalledWith(INCREMENT_INVOICE_CREDITED_AMOUNT_SQL, [
        ORG_ID,
        INVOICE_ID,
        '120000.0000',
      ]);
      expect(autoNotify.sendCustomerEmailBestEffort).toHaveBeenCalledWith(
        expect.objectContaining({
          brandName: 'Klinik Sehat Kemang',
          subject: expect.stringContaining('Klinik Sehat Kemang'),
        }),
      );
    });

    it('HIGH-9: menolak unggah bukti pembayaran storefront dengan 403 FORBIDDEN bila customer_phone tidak cocok', async () => {
      const { service } = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_STOREFRONT_ORDER_BY_NUMBER_SQL) {
            return {
              rows: [
                {
                  id: ORDER_ID,
                  organization_id: ORG_ID,
                  branch_id: BRANCH_ID,
                  order_number: 'ORD-PROOF-403',
                  customer_phone: '081234567890',
                  status: 'PENDING_PAYMENT',
                  created_at: new Date().toISOString(),
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      await expect(
        service.uploadStorefrontPaymentProof('ORD-PROOF-403', {
          customer_phone: '089999999999',
          filename: 'fake.jpg',
          mime_type: 'image/jpeg',
          data_url: 'data:image/jpeg;base64,/9j/',
        }),
      ).rejects.toMatchObject({ status: 403 });
    });

    it('HIGH-13: menolak penolakan booking dengan 409 CONFLICT jika deposit_status === PAID, dan mengembalikan kuota voucher saat ditolak', async () => {
      const paidDpHarness = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_ONLINE_BOOKING_BY_ID_BRANCH_FOR_UPDATE_SQL) {
            return {
              rows: [
                {
                  id: BOOKING_ID,
                  branch_id: BRANCH_ID,
                  status: 'CONFIRMED',
                  deposit_status: 'PAID',
                  voucher_code: 'HEMAT10',
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      await expect(
        paidDpHarness.service.decideOnlineBooking(
          AUTH_CTX,
          BOOKING_ID,
          'REJECTED',
          { reason: 'Penuh' },
          'corr-dp-reject',
        ),
      ).rejects.toMatchObject({ status: 409 });

      const unpaidHarness = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_ONLINE_BOOKING_BY_ID_BRANCH_FOR_UPDATE_SQL) {
            return {
              rows: [
                {
                  id: BOOKING_ID,
                  branch_id: BRANCH_ID,
                  status: 'PENDING',
                  deposit_status: 'NOT_REQUIRED',
                  voucher_code: 'HEMAT10',
                },
              ],
            };
          }
          if (sql === UPDATE_ONLINE_BOOKING_STATUS_SQL) {
            return {
              rows: [
                {
                  id: BOOKING_ID,
                  branch_id: BRANCH_ID,
                  booking_code: 'BKG-REJ-1',
                  service_id: null,
                  service_name_snapshot: 'Konsultasi',
                  service_price_snapshot: '100000.0000',
                  discount_amount: '10000.0000',
                  deposit_required_amount: '0.0000',
                  deposit_paid_amount: '0.0000',
                  deposit_status: 'NOT_REQUIRED',
                  customer_name: 'Dina',
                  customer_phone: '081234567890',
                  customer_email: null,
                  pet_name: 'Milo',
                  species_label: 'Kucing',
                  requested_start_at: '2026-12-30T10:00:00Z',
                  voucher_code: 'HEMAT10',
                  status: 'REJECTED',
                  rejection_reason: 'Jadwal penuh',
                  created_at: new Date().toISOString(),
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      await unpaidHarness.service.decideOnlineBooking(
        AUTH_CTX,
        BOOKING_ID,
        'REJECTED',
        { reason: 'Jadwal penuh' },
        'corr-unpaid-reject',
      );
      expect(unpaidHarness.clientQuery).toHaveBeenCalledWith(
        DECREMENT_PROMO_VOUCHER_USAGE_BY_CODE_SQL,
        [ORG_ID, 'HEMAT10'],
      );
    });

    it('HIGH-14: menolak pelunasan PAY_ON_DELIVERY dengan 403 FORBIDDEN bila pengguna tidak memiliki izin finance.payment.record', async () => {
      const noFinanceAuth: AuthContext = {
        ...AUTH_CTX,
        effectivePermissions: ['ecommerce.manage'],
      };
      const { service } = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL) {
            return {
              rows: [
                {
                  id: ORDER_ID,
                  branch_id: BRANCH_ID,
                  order_number: 'ORD-POD-403',
                  status: 'READY_FOR_PICKUP',
                  delivery_method: 'PICKUP',
                  courier_provider: 'SELF_PICKUP',
                  total_amount: '50000.0000',
                },
              ],
            };
          }
          if (sql === FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL) {
            return {
              rows: [
                {
                  external_id: 'STATIC-ORD-POD-403',
                  provider: 'BRANCH_STATIC',
                  metadata: { payment_method: 'PAY_ON_DELIVERY' },
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      await expect(
        service.advanceStorefrontOrder(
          noFinanceAuth,
          ORDER_ID,
          { status: 'COMPLETED', settlement_payment_method: 'CASH' },
          'corr-pod-403',
        ),
      ).rejects.toMatchObject({ status: 403 });
    });

    it('Hardcode H1: dispatchOrderCourier menolak dengan 422 bila telepon atau alamat cabang kosong (tidak memakai fallback dummy)', async () => {
      const { service, courierGateway } = createHarness({
        queryImpl: async (sql) => {
          if (sql === SELECT_STOREFRONT_ORDER_BY_ID_SQL) {
            return {
              rows: [
                {
                  id: ORDER_ID,
                  branch_id: BRANCH_ID,
                  order_number: 'ORD-DISP-1',
                  customer_name: 'Tono',
                  customer_phone: '081234567890',
                  status: 'PACKING',
                  delivery_method: 'THIRD_PARTY_COURIER',
                  courier_provider: 'SICEPAT__REG',
                  shipping_address: 'Jl. Merdeka No. 10',
                  subtotal_amount: '150000.0000',
                  total_amount: '165000.0000',
                },
              ],
            };
          }
          if (sql === SELECT_BRANCH_PROFILE_BY_BRANCH_SQL) {
            return { rows: [makeBranchProfileRow({ phone: null, address: null })] };
          }
          return { rows: [] };
        },
      });

      await expect(
        service.dispatchOrderCourier(AUTH_CTX, ORDER_ID, {}, 'corr-disp-missing-origin'),
      ).rejects.toMatchObject({ status: 422 });
      expect(courierGateway.createBiteshipShipment).not.toHaveBeenCalled();
    });
  });
});
