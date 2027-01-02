import crypto from 'node:crypto';
import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  buildPaginationMeta,
  envelopedPaginated,
  paginateArray,
  parsePaginationQuery,
} from '../../common/http/pagination.util';
import type { EnvelopedPayload } from '../../common/http/response-envelope.interceptor';
import { formatEmailDateTime, formatEmailIdr } from '../../common/mail/mail-template.builder';
import type { MailBadgeTone } from '../../common/mail/mail.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import { decryptAesGcm } from '../../common/security/crypto.util';
import { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import { requireOrgBranchContext } from '../../common/utils/context.util';
import { normalizeIndonesianPhone } from '../../common/utils/phone-normalize.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { CalendarSyncService } from '../calendar/calendar-sync.service';
import {
  buildGoogleCalendarTemplateUrl,
  buildIcsInvite,
} from '../calendar/ics-builder.util';
import { InventoryService } from '../inventory/inventory.service';
import { AutoNotificationService } from '../notifications/auto-notification.service';
import type { TransactionalEmailParams } from '../notifications/auto-notification.types';
import { validateGroomingScheduleInTx } from '../pet-services/grooming-validation.helper';
import { RealtimeService } from '../realtime/realtime.service';
import { PaymentGatewayAdapterService } from '../subscriptions/payment-gateway-adapter.service';
import type { TenantGatewayCredential } from '../subscriptions/subscriptions.types';
import { BranchShowcaseService } from './branch-showcase.service';
import { CourierGatewayAdapterService } from './courier-gateway-adapter.service';
import { GeocodingService } from './geocoding.service';
import {
  isCourierAllowedForDeliveryMethod,
  resolveCourierFallbackSurchargeIdr,
} from './ecommerce.constants';
import {
  allocateStorefrontInvoiceLines,
  computeBookingDeposit,
  formatMoneyScaled,
  isStorefrontOrderPaymentExpired,
  parseMoneyScaled,
  validateStoreProfilePayload,
} from './ecommerce-validation.helpers';
import {
  INDONESIA_PROVINCES_AND_CITIES,
  INDONESIA_SAMPLE_DISTRICTS,
  type IndonesiaRegionAreaEntry,
} from './indonesia-regions.data';
import {
  BROWSE_INDONESIA_AREAS_SQL,
  CHECK_INDONESIA_REGIONS_EXISTS_SQL,
  COUNT_ALL_INDONESIA_AREAS_SQL,
  COUNT_INDONESIA_CITIES_SQL,
  COUNT_INDONESIA_DISTRICTS_SQL,
  COUNT_INDONESIA_POSTAL_CODES_GLOBAL_SQL,
  COUNT_INDONESIA_POSTAL_CODES_SCOPED_SQL,
  COUNT_INDONESIA_PROVINCES_SQL,
  COUNT_INDONESIA_SUBDISTRICTS_SQL,
  COUNT_SEARCH_INDONESIA_AREAS_SQL,
  LIST_INDONESIA_CITIES_SQL,
  LIST_INDONESIA_DISTRICTS_SQL,
  LIST_INDONESIA_POSTAL_CODES_GLOBAL_SQL,
  LIST_INDONESIA_POSTAL_CODES_SCOPED_SQL,
  LIST_INDONESIA_PROVINCES_SQL,
  LIST_INDONESIA_SUBDISTRICTS_SQL,
  SEARCH_INDONESIA_AREAS_SQL,
} from './indonesia-regions.queries';
import type {
  AdvanceStorefrontOrderDto,
  CourierQuoteDto,
  CreatePublicReviewDto,
  CreatePublicStorefrontOrderDto,
  DispatchCourierDto,
  PublicBookingCreateDto,
  RejectPublicBookingDto,
  ReplyBranchReviewDto,
  UploadBookingDepositProofDto,
  UploadStorefrontPaymentProofDto,
  UpsertBranchPublicProfileDto,
  ValidatePublicStorefrontVoucherDto,
} from './ecommerce.dto';
import { computeGeoBoundingBox } from './ecommerce-geo.helpers';
import {
  generatePublicCode,
  haversineDistanceKm,
  mapDirectoryRow,
  normalizeIdPhoneDigits,
} from './ecommerce.helpers';
import {
  ADVANCE_STOREFRONT_ORDER_SELECT_STOCK_RESERVATIONS_SQL,
  ADVANCE_STOREFRONT_ORDER_UPDATE_STOCK_RESERVATIONS_2_SQL,
  ADVANCE_STOREFRONT_ORDER_UPDATE_STOCK_RESERVATIONS_SQL,
  ADVANCE_STOREFRONT_ORDER_UPDATE_STOREFRONT_ORDERS_SQL,
  CHECK_DUPLICATE_REVIEW_BY_REF_SQL,
  CHECK_RECENT_VISITOR_REVIEW_SQL,
  CLEAR_STOREFRONT_STOCK_RESERVATION_EXPIRY_SQL,
  COUNT_BOOKING_VOUCHER_USES_BY_PHONE_SQL,
  COUNT_BRANCH_ONLINE_BOOKINGS_SQL,
  COUNT_BRANCH_REVIEWS_SQL,
  COUNT_PUBLIC_BRANCH_PRODUCTS_SQL,
  COUNT_STOREFRONT_ORDERS_SQL,
  CONVERT_ONLINE_BOOKING_INSERT_GROOMING_BOOKING_SQL,
  CONVERT_ONLINE_BOOKING_LINK_CUSTOMER_PORTAL_USER_SQL,
  CONVERT_ONLINE_BOOKING_LINK_PET_USER_PET_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_APPOINTMENTS_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_APPOINTMENT_SERVICES_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_CUSTOMERS_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_PETS_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_PET_OWNERS_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_CUSTOMERS_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_PETS_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_PUBLIC_BOOKING_REQUESTS_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_SERVICES_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_SPECIES_2_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_SPECIES_SQL,
  ECOMMERCE_FIND_VERIFIED_PORTAL_USERS_SQL,
  VERIFY_ACTIVE_USER_PET_SQL,
  CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_UPDATE_PUBLIC_BOOKING_REQUESTS_SQL,
  CONVERT_ONLINE_BOOKING_UPDATE_GROOMING_SQL,
  CREATE_PUBLIC_STOREFRONT_ORDER_SELECT_PRODUCT_VARIANTS_SQL,
  CREATE_PUBLIC_STOREFRONT_ORDER_SELECT_RECORDS_2_SQL,
  CREATE_PUBLIC_STOREFRONT_ORDER_SELECT_RECORDS_SQL,
  FIND_ORG_FALLBACK_ACTOR_USER_SQL,
  FIND_STOREFRONT_ORDER_BY_TRACKING_SQL,
  FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL,
  FIND_STOREFRONT_SALE_MOVEMENT_ACTOR_SQL,
  INSERT_BRANCH_REVIEW_SQL,
  INSERT_PUBLIC_BOOKING_SQL,
  INSERT_SHIPMENT_TRACKING_SQL,
  INSERT_STOCK_RESERVATION_SQL,
  INSERT_STOREFRONT_CASH_MOVEMENT_SQL,
  INSERT_STOREFRONT_CREDIT_NOTE_LINE_SQL,
  INSERT_STOREFRONT_CREDIT_NOTE_SQL,
  INSERT_STOREFRONT_INVOICE_LINE_SQL,
  INSERT_STOREFRONT_INVOICE_SQL,
  INSERT_STOREFRONT_ORDER_ITEM_SQL,
  INSERT_STOREFRONT_ORDER_SQL,
  INSERT_STOREFRONT_PAYMENT_ALLOCATION_SQL,
  INSERT_STOREFRONT_PAYMENT_SQL,
  INCREMENT_INVOICE_CREDITED_AMOUNT_SQL,
  LINK_STOREFRONT_ORDER_INVOICE_SQL,
  LIST_ALL_ACTIVE_ORGS_FOR_SHIPPING_WEBHOOK_SQL,
  LIST_BRANCH_ONLINE_BOOKINGS_PAGED_SQL,
  LIST_PUBLIC_SPECIES_SQL,
  LIST_STOREFRONT_ORDERS_PAGED_SQL,
  LOCK_PRODUCT_VARIANTS_FOR_UPDATE_SQL,
  MARK_CONSUMED_STOREFRONT_STOCK_RESERVATIONS_RELEASED_SQL,
  MARK_ZERO_TOTAL_STOREFRONT_ORDER_PAID_SQL,
  MERGE_STOREFRONT_ORDER_PAYMENT_PROOF_SQL,
  REFRESH_BRANCH_RATING_SQL,
  RELEASE_STOREFRONT_INVOICE_LINE_CLAIMS_SQL,
  REPLY_BRANCH_REVIEW_SQL,
  SELECT_BRANCH_DEFAULT_WAREHOUSE_SQL,
  SELECT_BRANCH_HOURS_SQL,
  SELECT_BRANCH_PROFILE_BY_BRANCH_SQL,
  SELECT_BRANCH_REVIEWS_PAGED_SQL,
  SELECT_BRANCH_REVIEWS_SQL,
  SELECT_BRANCH_SNAPSHOT_FOR_PROFILE_SQL,
  SYNC_BRANCH_PUBLIC_LISTED_SQL,
  SELECT_BRANCH_STATIC_QRIS_KEY_SQL,
  SELECT_CONSUMED_STOREFRONT_STOCK_RESERVATIONS_SQL,
  SELECT_INVOICE_NUMBER_BY_ID_SQL,
  SELECT_NON_VOIDED_INVOICE_BY_ID_SQL,
  SELECT_ONLINE_BOOKING_BY_ID_BRANCH_FOR_UPDATE_SQL,
  SELECT_OPEN_CASH_SESSION_FOR_STOREFRONT_SQL,
  SELECT_ORG_BRANCHES_QRIS_AVAILABILITY_SQL,
  SELECT_ORG_CURRENCY_CODE_SQL,
  SELECT_ORG_PAYMENT_CREDENTIALS_SQL,
  SELECT_PUBLIC_BOOKING_BY_CODE_SQL,
  SELECT_PUBLIC_BRANCHES_GEO_BOUNDED_SQL,
  SELECT_PUBLIC_BRANCHES_SQL,
  SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL,
  CALCULATE_STOREFRONT_VOUCHER_DISCOUNT_SQL,
  COUNT_STOREFRONT_VOUCHER_USES_BY_PHONE_SQL,
  DECREMENT_PROMO_VOUCHER_USAGE_BY_CODE_SQL,
  DECREMENT_PROMO_VOUCHER_USAGE_SQL,
  INCREMENT_PROMO_VOUCHER_USAGE_SQL,
  SELECT_PUBLIC_BRANCH_PRODUCTS_PAGED_SQL,
  SELECT_PUBLIC_PRODUCTS_SQL,
  SELECT_PUBLIC_SERVICES_SQL,
  SELECT_SHIPMENT_EVENTS_SQL,
  SELECT_STOREFRONT_DEDUCTED_SALE_MOVEMENTS_SQL,
  SELECT_STOREFRONT_FEFO_STOCK_BALANCES_SQL,
  SELECT_STOREFRONT_ITEMS_SQL,
  SELECT_STOREFRONT_LINKED_INVOICE_FOR_UPDATE_SQL,
  SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL,
  SELECT_STOREFRONT_ORDER_BY_ID_SQL,
  SELECT_STOREFRONT_ORDER_BY_NUMBER_SQL,
  SELECT_STOREFRONT_ORDER_RESERVATION_EXPIRY_SQL,
  SELECT_STOREFRONT_VARIANT_AVAILABLE_STOCK_SQL,
  SELECT_STOREFRONT_VOUCHER_LOCK_SQL,
  SELECT_STOREFRONT_VOUCHER_READ_SQL,
  UPDATE_ONLINE_BOOKING_STATUS_SQL,
  UPDATE_PUBLIC_BOOKING_DEPOSIT_PROOF_SQL,
  UPSERT_BRANCH_PUBLIC_PROFILE_SQL,
  UPSERT_STOREFRONT_ORDER_PAYMENT_REF_SQL,
  VERIFY_ONLINE_BOOKING_DEPOSIT_SQL,
  VERIFY_PORTAL_USER_CLINIC_VISIT_SQL,
  VERIFY_PUBLIC_BOOKING_SERVICE_SQL,
  VERIFY_REVIEW_BOOKING_SQL,
  VERIFY_REVIEW_INVOICE_SQL,
  VERIFY_REVIEW_POS_SALE_SQL,
  VERIFY_REVIEW_STOREFRONT_ORDER_SQL,
  VOID_STOREFRONT_INVOICE_SQL,
} from './ecommerce.queries';
import type {
  AdvanceStorefrontOrderQueryRow,
  BiteshipWebhookPayload,
  BranchQrisAvailabilityRow,
  BranchReviewView,
  BranchStaticQrisKeyRow,
  ConvertBookingResultView,
  ConvertOnlineBookingToAppointmentQueryRow,
  CourierProvider,
  CourierQuoteView,
  CreatePublicStorefrontOrderQueryRow,
  CreatePublicStorefrontOrderQueryRow2,
  CreatePublicStorefrontOrderQueryRow3,
  CreatePublicStorefrontOrderQueryRow4,
  GetPublicBranchDetailQueryRow,
  OrgIdRow,
  OrgPaymentCredentialRow,
  PublicBookingDepositQrisInstructionView,
  PublicBookingDepositStatus,
  PublicBookingStatus,
  PublicBookingView,
  PublicBranchCheckoutOptions,
  PublicBranchDetailView,
  PublicCheckoutDeliveryOption,
  PublicCheckoutPaymentOption,
  PublicDirectoryBranchView,
  PublicGlobalProductView,
  PublicRegionCityCount,
  PublicRegionHierarchyView,
  PublicSpeciesRow,
  PublicSpeciesView,
  PublicServiceCatalogItem,
  PublicStorefrontCatalogItem,
  PublicVoucherValidationView,
  ShipmentTrackingEventView,
  StorefrontDeductedSaleMovementRow,
  StorefrontFefoStockBalanceRow,
  StorefrontLinkedInvoiceRow,
  StorefrontOrderItemView,
  StorefrontOrderPaymentInstructionView,
  StorefrontOrderPaymentRefRow,
  StorefrontOrderStatus,
  StorefrontOrderView,
  StorefrontPromoVoucherRow,
  StorefrontSettlementPaymentMethod,
  StorefrontVoucherCalcRow,
} from './ecommerce.types';

@Injectable()
export class EcommerceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly sequences: DocumentSequenceService,
    private readonly outbox: OutboxService,
    private readonly realtime: RealtimeService,
    private readonly autoNotify: AutoNotificationService,
    private readonly courierGateway: CourierGatewayAdapterService,
    private readonly paymentGateway: PaymentGatewayAdapterService,
    private readonly storage: StorageService,
    private readonly showcase: BranchShowcaseService,
    private readonly cache: AuthCacheService,
    private readonly calendarSync: CalendarSyncService,
    @Optional() private readonly geocoding?: GeocodingService,
  ) {}

  listPublicCourierCatalog() {
    return this.courierGateway.listThirdPartyCourierCatalog();
  }

  async discoverPublicBranchesList(query: {
    q?: string;
    city?: string;
    province?: string;
    district?: string;
    subdistrict?: string;
    business_type?: string;
    emergency_only?: string;
    open_24h?: string;
    open_now?: string;
    ecommerce_only?: string;
    sort_by?: string;
    lat?: string;
    lng?: string;
    radius_km?: string;
    min_lat?: string;
    max_lat?: string;
    min_lng?: string;
    max_lng?: string;
  }): Promise<PublicDirectoryBranchView[]> {
    const lat = query.lat ? Number(query.lat) : undefined;
    const lng = query.lng ? Number(query.lng) : undefined;
    const radiusKm = query.radius_km ? Number(query.radius_km) : undefined;
    const minLat = query.min_lat ? Number(query.min_lat) : undefined;
    const maxLat = query.max_lat ? Number(query.max_lat) : undefined;
    const minLng = query.min_lng ? Number(query.min_lng) : undefined;
    const maxLng = query.max_lng ? Number(query.max_lng) : undefined;

    const origin =
      lat !== undefined && lng !== undefined && Number.isFinite(lat) && Number.isFinite(lng)
        ? { lat, lng }
        : undefined;

    const explicitBounds =
      minLat !== undefined &&
      maxLat !== undefined &&
      minLng !== undefined &&
      maxLng !== undefined &&
      Number.isFinite(minLat) &&
      Number.isFinite(maxLat) &&
      Number.isFinite(minLng) &&
      Number.isFinite(maxLng)
        ? {
            minLat: Math.min(minLat, maxLat),
            maxLat: Math.max(minLat, maxLat),
            minLng: Math.min(minLng, maxLng),
            maxLng: Math.max(minLng, maxLng),
          }
        : undefined;

    const radiusBounds =
      !explicitBounds && origin && radiusKm !== undefined && Number.isFinite(radiusKm) && radiusKm > 0
        ? computeGeoBoundingBox(origin.lat, origin.lng, radiusKm)
        : undefined;

    const activeBounds = explicitBounds ?? radiusBounds;

    const rows = await this.prisma.withPublicDirectoryTransaction(async (client) => {
      if (activeBounds) {
        const res = await client.query<Record<string, unknown>>(
          SELECT_PUBLIC_BRANCHES_GEO_BOUNDED_SQL,
          [
            activeBounds.minLat,
            activeBounds.maxLat,
            activeBounds.minLng,
            activeBounds.maxLng,
            origin?.lat ?? null,
            origin?.lng ?? null,
          ],
        );
        return res.rows;
      }
      const res = await client.query<Record<string, unknown>>(SELECT_PUBLIC_BRANCHES_SQL);
      return res.rows;
    });

    const keyword = query.q?.trim().toLowerCase();
    const cityFilter = query.city?.trim().toLowerCase();
    const provinceFilter = query.province?.trim().toLowerCase();
    const districtFilter = query.district?.trim().toLowerCase();
    const subdistrictFilter = query.subdistrict?.trim().toLowerCase();
    const emergencyOnly = query.emergency_only === 'true';
    const open24hOnly = query.open_24h === 'true';
    const openNowOnly = query.open_now === 'true';
    const ecommerceOnly = query.ecommerce_only === 'true';

    let mapped = rows.map((row) => mapDirectoryRow(row, origin));

    if (keyword) {
      mapped = mapped.filter(
        (b) =>
          b.org_name.toLowerCase().includes(keyword) ||
          b.branch_name.toLowerCase().includes(keyword) ||
          (b.city ?? '').toLowerCase().includes(keyword) ||
          (b.district ?? '').toLowerCase().includes(keyword) ||
          (b.headline ?? '').toLowerCase().includes(keyword),
      );
    }
    if (cityFilter) {
      mapped = mapped.filter((b) => (b.city ?? '').toLowerCase().includes(cityFilter));
    }
    if (provinceFilter) {
      mapped = mapped.filter((b) => (b.province ?? '').toLowerCase().includes(provinceFilter));
    }
    if (districtFilter) {
      mapped = mapped.filter((b) => (b.district ?? '').toLowerCase().includes(districtFilter));
    }
    if (subdistrictFilter) {
      mapped = mapped.filter((b) =>
        (b.subdistrict ?? '').toLowerCase().includes(subdistrictFilter),
      );
    }
    if (query.business_type) {
      mapped = mapped.filter((b) => b.business_type === query.business_type);
    }
    if (emergencyOnly) {
      mapped = mapped.filter((b) => b.is_emergency_ready);
    }
    if (open24hOnly) {
      mapped = mapped.filter((b) => b.is_24_hours);
    }
    if (openNowOnly) {
      mapped = mapped.filter((b) => b.is_open_now);
    }
    if (ecommerceOnly) {
      mapped = mapped.filter((b) => b.accepts_ecommerce);
    }
    if (origin && radiusKm !== undefined && Number.isFinite(radiusKm) && radiusKm > 0) {
      mapped = mapped.filter((b) => b.distance_km !== null && b.distance_km <= radiusKm);
    }

    const showcaseMap = await this.showcase.getShowcaseMapForBranches(mapped);
    mapped = mapped.map((b) => this.showcase.enrichBranchView(b, showcaseMap.get(b.branch_id)));

    const sortMode =
      query.sort_by?.trim() ||
      (origin ? (emergencyOnly ? 'open_nearest' : 'nearest') : 'featured');

    if (sortMode === 'open_nearest') {
      mapped.sort((a, b) => {
        const openDiff = Number(b.is_open_now) - Number(a.is_open_now);
        if (openDiff !== 0) return openDiff;
        const distDiff = (a.distance_km ?? 99999) - (b.distance_km ?? 99999);
        if (Math.abs(distDiff) > 0.05) return distDiff;
        return Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured));
      });
    } else if (sortMode === 'nearest' && origin) {
      mapped.sort((a, b) => {
        const distDiff = (a.distance_km ?? 99999) - (b.distance_km ?? 99999);
        if (Math.abs(distDiff) > 0.05) return distDiff;
        const openDiff = Number(b.is_open_now) - Number(a.is_open_now);
        if (openDiff !== 0) return openDiff;
        return Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured));
      });
    } else if (sortMode === 'rating') {
      mapped.sort((a, b) => {
        const ratDiff = Number(b.average_rating) - Number(a.average_rating);
        if (ratDiff !== 0) return ratDiff;
        return b.review_count - a.review_count;
      });
    } else {
      mapped.sort((a, b) => {
        const featDiff = Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured));
        if (featDiff !== 0) return featDiff;
        const openDiff = Number(b.is_open_now) - Number(a.is_open_now);
        if (openDiff !== 0) return openDiff;
        const emgDiff = Number(b.is_emergency_ready) - Number(a.is_emergency_ready);
        if (emgDiff !== 0) return emgDiff;
        const ratDiff = Number(b.average_rating) - Number(a.average_rating);
        if (ratDiff !== 0) return ratDiff;
        return b.review_count - a.review_count;
      });
    }

    return mapped;
  }

  async discoverPublicBranches(query: {
    q?: string;
    city?: string;
    province?: string;
    district?: string;
    subdistrict?: string;
    business_type?: string;
    emergency_only?: string;
    open_24h?: string;
    open_now?: string;
    ecommerce_only?: string;
    sort_by?: string;
    lat?: string;
    lng?: string;
    radius_km?: string;
    min_lat?: string;
    max_lat?: string;
    min_lng?: string;
    max_lng?: string;
    page?: string;
    page_size?: string;
  }): Promise<PublicDirectoryBranchView[] | EnvelopedPayload<PublicDirectoryBranchView[]>> {
    const mapped = await this.discoverPublicBranchesList(query);
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 12,
      maxPageSize: 100,
    });
    if (!pag.requested) {
      return mapped;
    }
    const { slice, pagination } = paginateArray(mapped, pag.page, pag.pageSize);
    return { data: slice, meta: { ...pagination } };
  }

  async listPublicBranchProducts(
    orgSlug: string,
    branchCode: string,
    query: { q?: string; in_stock_only?: string; page?: string; page_size?: string } = {},
  ): Promise<EnvelopedPayload<PublicStorefrontCatalogItem[]>> {
    const profileRow = await this.prisma.withPublicDirectoryTransaction(async (client) => {
      const res = await client.query<Record<string, unknown>>(
        SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL,
        [orgSlug, branchCode],
      );
      return res.rows[0] ?? null;
    });
    if (!profileRow) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Cabang atau toko tidak ditemukan di direktori publik.',
      });
    }
    const profile = mapDirectoryRow(profileRow);
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 6,
      maxPageSize: 100,
    });
    const search = query.q?.trim() || null;
    const inStockOnly = query.in_stock_only === 'true' || query.in_stock_only === '1';

    return this.prisma.withTenantTransaction(profile.organization_id, async (client) => {
      const countRes = await client.query<{ total: number }>(COUNT_PUBLIC_BRANCH_PRODUCTS_SQL, [
        profile.organization_id,
        profile.branch_id,
        search,
        inStockOnly,
      ]);
      const total = Number(countRes.rows[0]?.total ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
      const safePage = Math.min(pag.page, totalPages);
      const safeOffset = (safePage - 1) * pag.pageSize;

      const rowsRes = await client.query<PublicStorefrontCatalogItem>(
        SELECT_PUBLIC_BRANCH_PRODUCTS_PAGED_SQL,
        [profile.organization_id, profile.branch_id, search, inStockOnly, pag.pageSize, safeOffset],
      );
      return envelopedPaginated(rowsRes.rows, safePage, pag.pageSize, total);
    });
  }

  async listPublicBranchReviews(
    orgSlug: string,
    branchCode: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<EnvelopedPayload<BranchReviewView[]>> {
    const profileRow = await this.prisma.withPublicDirectoryTransaction(async (client) => {
      const res = await client.query<Record<string, unknown>>(
        SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL,
        [orgSlug, branchCode],
      );
      return res.rows[0] ?? null;
    });
    if (!profileRow) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Cabang atau toko tidak ditemukan di direktori publik.',
      });
    }
    const profile = mapDirectoryRow(profileRow);
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 5,
      maxPageSize: 50,
    });
    const search = query.q?.trim() || null;

    return this.prisma.withTenantTransaction(profile.organization_id, async (client) => {
      const countRes = await client.query<{ total: number }>(COUNT_BRANCH_REVIEWS_SQL, [
        profile.organization_id,
        profile.branch_id,
        true,
        search,
      ]);
      const total = Number(countRes.rows[0]?.total ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
      const safePage = Math.min(pag.page, totalPages);
      const safeOffset = (safePage - 1) * pag.pageSize;

      const rowsRes = await client.query<Record<string, unknown>>(SELECT_BRANCH_REVIEWS_PAGED_SQL, [
        profile.organization_id,
        profile.branch_id,
        true,
        search,
        pag.pageSize,
        safeOffset,
      ]);
      return envelopedPaginated(
        rowsRes.rows.map((r) => this.mapReviewRow(r)),
        safePage,
        pag.pageSize,
        total,
      );
    });
  }

  async getPublicBranchDetail(
    orgSlug: string,
    branchCode: string,
  ): Promise<PublicBranchDetailView> {
    const profileRow = await this.prisma.withPublicDirectoryTransaction(async (client) => {
      const res = await client.query<Record<string, unknown>>(
        SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL,
        [orgSlug, branchCode],
      );
      return res.rows[0] ?? null;
    });

    if (!profileRow) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Cabang atau toko tidak ditemukan di direktori publik.',
      });
    }

    const profile = mapDirectoryRow(profileRow);

    return this.prisma.withTenantTransaction(profile.organization_id, async (client) => {
      const hoursRes = await client.query<GetPublicBranchDetailQueryRow>(SELECT_BRANCH_HOURS_SQL, [
        profile.organization_id,
        profile.branch_id,
      ]);
      const servicesRes = await client.query<PublicServiceCatalogItem>(SELECT_PUBLIC_SERVICES_SQL, [
        profile.organization_id,
      ]);
      const productsRes = await client.query<PublicStorefrontCatalogItem>(
        SELECT_PUBLIC_PRODUCTS_SQL,
        [profile.organization_id, profile.branch_id],
      );
      const reviewsRes = await client.query<Record<string, unknown>>(SELECT_BRANCH_REVIEWS_SQL, [
        profile.organization_id,
        profile.branch_id,
        true,
      ]);
      const showcaseMeta = await this.showcase.getShowcaseInTx(
        client,
        profile.organization_id,
        profile.branch_id,
      );
      const enrichedProfile = this.showcase.enrichBranchView(profile, showcaseMeta, true);
      const promos = await this.showcase.listBranchPublicPromosInTx(client, enrichedProfile);
      const checkoutOptions = await this.buildBranchCheckoutOptionsInTx(client, enrichedProfile);

      return {
        profile: enrichedProfile,
        operating_hours: hoursRes.rows,
        services: servicesRes.rows,
        products: productsRes.rows,
        reviews: reviewsRes.rows.map((r) => this.mapReviewRow(r)),
        promos,
        checkout_options: checkoutOptions,
      };
    });
  }

  async createPublicBooking(dto: PublicBookingCreateDto): Promise<PublicBookingView> {
    const requestedStartMs = new Date(dto.requested_start_at).getTime();
    if (!Number.isFinite(requestedStartMs) || requestedStartMs < Date.now() - 15 * 60_000) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message:
          'Tanggal dan jam kunjungan tidak boleh di masa lalu. Silakan pilih jadwal mendatang.',
      });
    }

    const profile = await this.resolvePublicProfile(dto.org_slug, dto.branch_code);
    if (!profile.accepts_online_booking) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Cabang ini belum mengaktifkan booking online publik.',
      });
    }

    const bookingCode = generatePublicCode('BKG');
    const bookingView = await this.prisma.withTenantTransaction(
      profile.organization_id,
      async (client) => {
        let servicePriceSnapshot = '0.0000';
        let serviceNameSnapshot = dto.service_name.trim();
        if (dto.service_id) {
          const svcCheck = await client.query<{
            id: string;
            name: string;
            category: string;
            default_price: string;
          }>(VERIFY_PUBLIC_BOOKING_SERVICE_SQL, [profile.organization_id, dto.service_id]);
          const svc = svcCheck.rows[0];
          if (!svc) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Layanan yang dipilih tidak ditemukan di cabang ini.',
            });
          }
          servicePriceSnapshot = svc.default_price;
          serviceNameSnapshot = svc.name.trim() || serviceNameSnapshot;
        }

        let discountAmount = '0.0000';
        let appliedBookingVoucherId: string | null = null;
        const exactBookingVoucher = dto.voucher_code?.trim() ? dto.voucher_code.trim() : null;
        if (exactBookingVoucher) {
          const checkVoucher = await this.evaluateStorefrontVoucherInTx(client, {
            orgId: profile.organization_id,
            branchId: profile.branch_id,
            code: exactBookingVoucher,
            subtotal: servicePriceSnapshot,
            customerPhone: dto.customer_phone,
            lockForRedeem: true,
          });
          if (!checkVoucher.valid || !checkVoucher.voucher_id) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'VOUCHER_INVALID_OR_EXPIRED',
              message:
                checkVoucher.reason ?? 'Kode promo tidak valid atau sudah berakhir di cabang ini.',
            });
          }
          appliedBookingVoucherId = checkVoucher.voucher_id;
          discountAmount = checkVoucher.discount_amount;
        }

        const { depositRequiredAmount, depositStatus } = computeBookingDeposit({
          grossPrice: Number(servicePriceSnapshot),
          discountAmount: Number(discountAmount),
          requireBookingDeposit: profile.require_booking_deposit,
          depositType: profile.booking_deposit_type,
          depositValue: Number(profile.booking_deposit_value ?? 0),
        });

        let validUserPetId: string | null = null;
        if (dto.user_pet_id) {
          const upRes = await client.query<{ id: string; owner_user_id: string }>(
            VERIFY_ACTIVE_USER_PET_SQL,
            [dto.user_pet_id],
          );
          if (upRes.rows[0]) {
            validUserPetId = upRes.rows[0].id;
          }
        }

        const res = await client.query<Record<string, unknown>>(INSERT_PUBLIC_BOOKING_SQL, [
          profile.organization_id,
          profile.branch_id,
          bookingCode,
          dto.service_id ?? null,
          serviceNameSnapshot,
          dto.customer_name.trim(),
          dto.customer_phone.trim(),
          dto.customer_email?.trim() ?? null,
          dto.pet_name.trim(),
          dto.species_label.trim(),
          dto.requested_start_at,
          dto.notes?.trim() ?? null,
          exactBookingVoucher,
          servicePriceSnapshot,
          discountAmount,
          depositRequiredAmount,
          depositStatus,
          validUserPetId,
        ]);
        const row = res.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.INTERNAL_SERVER_ERROR,
            code: 'INTERNAL_ERROR',
            message: 'Gagal menyimpan booking.',
          });
        }
        if (appliedBookingVoucherId) {
          await client.query(INCREMENT_PROMO_VOUCHER_USAGE_SQL, [
            profile.organization_id,
            appliedBookingVoucherId,
          ]);
        }
        const depositQrisInstruction =
          depositStatus === 'PENDING'
            ? await this.loadBranchDepositQrisInTx(
                client,
                profile.organization_id,
                profile.branch_id,
                depositRequiredAmount,
                profile.branch_name,
              )
            : null;
        const view: PublicBookingView = {
          ...this.mapBookingRow(row),
          deposit_qris_instruction: depositQrisInstruction,
        };
        const dpPart =
          depositStatus === 'PENDING'
            ? ` Silakan selesaikan DP QRIS sebesar Rp ${Math.round(Number(depositRequiredAmount)).toLocaleString('id-ID')} dan unggah bukti transfer agar jadwal segera dikonfirmasi.`
            : ' Pembayaran layanan dilakukan di klinik setelah kunjungan selesai. Menunggu konfirmasi cabang.';
        await this.autoNotify.enqueueWhatsappInTx(client, {
          organizationId: profile.organization_id,
          recipientPhone: dto.customer_phone,
          subject: `Booking ${bookingCode} Diterima`,
          body: `Halo ${dto.customer_name.trim()}, permintaan booking layanan ${serviceNameSnapshot} untuk ${dto.pet_name.trim()} di ${profile.branch_name} telah kami terima (Kode: ${bookingCode}).${dpPart}`,
          idempotencyKey: `auto:booking-created:${bookingCode}`,
        });

        const branchTarget = await this.autoNotify.findBranchNotifyTargetInTx(
          client,
          profile.organization_id,
          profile.branch_id,
        );
        if (branchTarget) {
          const staffMsg = `Booking online baru ${bookingCode} di ${branchTarget.branch_name}: ${dto.customer_name.trim()} (${dto.customer_phone.trim()}) memesan ${serviceNameSnapshot} untuk ${dto.pet_name.trim()}${exactBookingVoucher ? ` · Kode promo: ${exactBookingVoucher}` : ''}${depositStatus === 'PENDING' ? ` · Menunggu DP Rp ${Math.round(Number(depositRequiredAmount)).toLocaleString('id-ID')}` : ''}.`;
          if (branchTarget.admin_user_id) {
            await this.autoNotify.enqueueInAppInTx(client, {
              organizationId: profile.organization_id,
              recipientUserId: branchTarget.admin_user_id,
              subject: `Booking Baru ${bookingCode}`,
              body: staffMsg,
              idempotencyKey: `auto:branch-booking-inapp:${bookingCode}`,
            });
          }
          await this.autoNotify.enqueueWhatsappInTx(client, {
            organizationId: profile.organization_id,
            recipientUserId: branchTarget.admin_user_id,
            recipientPhone: branchTarget.admin_phone ?? branchTarget.branch_phone,
            subject: `Booking Baru ${bookingCode}`,
            body: staffMsg,
            idempotencyKey: `auto:branch-booking-wa:${bookingCode}`,
          });
        }
        return { view, branchTarget };
      },
    );

    const bookingStartsAt = new Date(dto.requested_start_at);
    const bookingEndsAt = new Date(bookingStartsAt.getTime() + 60 * 60 * 1000);
    const bookingLocation = [profile.branch_name, profile.address, profile.city]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(', ');
    const resolvedServiceName = bookingView.view.service_name_snapshot;
    const bookingTitle = `Booking ${resolvedServiceName}: ${dto.pet_name.trim()} (${profile.branch_name})`;
    const bookingIcs = buildIcsInvite({
      method: 'REQUEST',
      event: {
        uid: `public_booking-${bookingView.view.id}@pawsnora.com`,
        summary: bookingTitle,
        description: `Kode Booking: ${bookingCode} · Layanan: ${resolvedServiceName} · Anabul: ${dto.pet_name.trim()} · Menunggu konfirmasi cabang.`,
        location: bookingLocation,
        startsAt: bookingStartsAt,
        endsAt: bookingEndsAt,
        status: 'TENTATIVE',
        sequence: 0,
        attendeeEmail: dto.customer_email?.trim() || undefined,
        attendeeName: dto.customer_name.trim(),
        url: `${this.autoNotify.webBaseUrl}/portal`,
      },
    });
    const bookingGoogleCalUrl = buildGoogleCalendarTemplateUrl({
      title: bookingTitle,
      startsAt: bookingStartsAt,
      endsAt: bookingEndsAt,
      details: `Kode Booking: ${bookingCode} · Layanan: ${resolvedServiceName} untuk ${dto.pet_name.trim()}`,
      location: bookingLocation,
    });

    const formattedBookingTime = formatEmailDateTime(
      bookingStartsAt,
      bookingView.branchTarget?.timezone,
    );
    const bookingNeedsDp = bookingView.view.deposit_status === 'PENDING';
    const bookingDpFormatted = formatEmailIdr(bookingView.view.deposit_required_amount);
    const bookingServicePrice = Number(bookingView.view.service_price_snapshot ?? 0);

    this.autoNotify.sendCustomerEmailBestEffort({
      to: dto.customer_email,
      brandName: profile.branch_name,
      brandSubtitle: bookingLocation || 'Booking Layanan Online',
      badge: {
        text: bookingNeedsDp ? 'MENUNGGU PEMBAYARAN DP' : 'BOOKING DITERIMA',
        tone: bookingNeedsDp ? 'warning' : 'forest',
      },
      subject: `Permintaan Booking ${bookingCode} Diterima — ${profile.branch_name}`,
      heading: `Booking ${bookingCode} sedang diproses`,
      body: `Halo ${dto.customer_name.trim()}, permintaan booking ${resolvedServiceName} untuk ${dto.pet_name.trim()} di ${profile.branch_name} telah diterima dan sedang ditinjau oleh staf cabang. Lampiran kalender (.ics) sudah disertakan agar Anda tidak lupa jadwalnya.`,
      highlightBox: {
        label: 'Kode Booking',
        value: bookingCode,
        hint: 'Simpan kode ini untuk melacak status booking atau ditunjukkan saat tiba di cabang',
      },
      details: [
        { label: 'Pemilik Anabul', value: dto.customer_name.trim() },
        { label: 'Anabul', value: `${dto.pet_name.trim()} (${dto.species_label.trim()})` },
        { label: 'Layanan', value: resolvedServiceName, emphasize: true },
        { label: 'Cabang', value: profile.branch_name },
        { label: 'Jadwal Diminta', value: formattedBookingTime, emphasize: true },
        ...(bookingServicePrice > 0
          ? [{ label: 'Estimasi Biaya Layanan', value: formatEmailIdr(bookingServicePrice) }]
          : []),
        ...(bookingView.view.voucher_code
          ? [{ label: 'Kode Promo', value: bookingView.view.voucher_code }]
          : []),
        ...(bookingNeedsDp
          ? [{ label: 'DP Wajib (QRIS)', value: bookingDpFormatted, emphasize: true }]
          : [{ label: 'Pembayaran', value: 'Bayar di Lokasi Setelah Layanan' }]),
      ],
      noticeBox: bookingNeedsDp
        ? {
            tone: 'warning',
            title: 'Selesaikan DP untuk Konfirmasi Jadwal',
            text: `Mohon selesaikan pembayaran DP QRIS sebesar ${bookingDpFormatted} dan unggah bukti transfer melalui Portal Anabul agar cabang dapat segera mengonfirmasi jadwal Anda.`,
          }
        : {
            tone: 'forest',
            title: 'Menunggu Konfirmasi Cabang',
            text: 'Tim cabang akan segera meninjau ketersediaan jadwal Anda. Anda dapat menambahkan jadwal sementara ini ke Google Calendar lewat tombol di bawah.',
          },
      secondaryActionLabel: 'Tambahkan ke Google Calendar',
      secondaryActionUrl: bookingGoogleCalUrl,
      icalEvent: {
        method: 'REQUEST',
        content: bookingIcs,
        filename: `booking-${bookingCode}.ics`,
      },
    });
    if (bookingView.branchTarget?.admin_email) {
      this.autoNotify.sendBusinessEmailBestEffort({
        to: bookingView.branchTarget.admin_email,
        brandName: bookingView.branchTarget.organization_name,
        brandSubtitle: bookingView.branchTarget.branch_name,
        badge: { text: 'BOOKING ONLINE BARU', tone: 'info' },
        subject: `Booking Online Baru ${bookingCode} — ${profile.branch_name}`,
        heading: `Booking online baru masuk di ${profile.branch_name}`,
        body: `${dto.customer_name.trim()} (${dto.customer_phone.trim()}) mengajukan booking layanan ${resolvedServiceName} untuk ${dto.pet_name.trim()} (Kode: ${bookingCode}). Segera konfirmasi jadwal melalui Dashboard Bisnis.`,
        highlightBox: {
          label: 'Kode Booking',
          value: bookingCode,
          hint: bookingNeedsDp
            ? `Menunggu pembayaran DP ${bookingDpFormatted}`
            : 'Siap ditinjau & dikonfirmasi staf cabang',
        },
        details: [
          { label: 'Cabang', value: profile.branch_name },
          { label: 'Pelanggan', value: dto.customer_name.trim() },
          { label: 'No. WhatsApp / HP', value: dto.customer_phone.trim() },
          { label: 'Anabul', value: `${dto.pet_name.trim()} (${dto.species_label.trim()})` },
          { label: 'Layanan', value: resolvedServiceName, emphasize: true },
          { label: 'Jadwal Diminta', value: formattedBookingTime, emphasize: true },
          ...(bookingView.view.voucher_code
            ? [{ label: 'Kode Promo', value: bookingView.view.voucher_code }]
            : []),
          {
            label: 'Status DP',
            value: bookingNeedsDp ? `Menunggu DP (${bookingDpFormatted})` : 'Tidak Memerlukan DP',
          },
        ],
        actionLabel: 'Tinjau Booking Online',
        actionUrl: `${this.autoNotify.webBaseUrl}/org/${bookingView.branchTarget.organization_slug}/ecommerce`,
      });
    }
    this.realtime.publishBranchEvent({
      organizationId: profile.organization_id,
      branchId: profile.branch_id,
      eventType: 'ecommerce.booking.created',
      title: 'Booking Online Baru Masuk',
      message: `${dto.customer_name.trim()} memesan ${resolvedServiceName} (${bookingCode}).`,
      invalidateKeys: ['ecommerce-bookings', 'dashboard'],
    });
    return bookingView.view;
  }

  async lookupPublicBooking(bookingCode: string): Promise<PublicBookingView> {
    const row = await this.prisma.withPublicLookupTransaction(
      bookingCode.trim(),
      async (client) => {
        const res = await client.query<Record<string, unknown>>(SELECT_PUBLIC_BOOKING_BY_CODE_SQL, [
          bookingCode.trim(),
        ]);
        return res.rows[0] ?? null;
      },
    );
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Kode booking tidak ditemukan.',
      });
    }
    const view = this.mapBookingRow(row);
    let depositQrisInstruction: PublicBookingDepositQrisInstructionView | null = null;
    if (
      view.status !== 'REJECTED' &&
      view.status !== 'CONVERTED' &&
      view.deposit_status === 'PENDING' &&
      Number(view.deposit_required_amount) > 0
    ) {
      const orgId = String(row.organization_id);
      depositQrisInstruction = await this.prisma.withTenantTransaction(orgId, (client) =>
        this.loadBranchDepositQrisInTx(
          client,
          orgId,
          view.branch_id,
          view.deposit_required_amount,
          null,
        ),
      );
    }
    return {
      ...view,
      deposit_qris_instruction: depositQrisInstruction,
      customer_phone: this.maskPhone(view.customer_phone),
      customer_email: view.customer_email ? this.maskEmail(view.customer_email) : null,
    };
  }

  async uploadBookingDepositProof(
    bookingCode: string,
    dto: UploadBookingDepositProofDto,
  ): Promise<PublicBookingView> {
    const cleanCode = bookingCode.trim();
    const lookupRow = await this.prisma.withPublicLookupTransaction(cleanCode, async (client) => {
      const res = await client.query<Record<string, unknown>>(SELECT_PUBLIC_BOOKING_BY_CODE_SQL, [
        cleanCode,
      ]);
      return res.rows[0] ?? null;
    });
    if (!lookupRow) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Kode booking tidak ditemukan.',
      });
    }

    const orgId = String(lookupRow.organization_id);
    const branchId = String(lookupRow.branch_id);
    const bookingId = String(lookupRow.id);
    const expectedPhone = normalizeIdPhoneDigits(String(lookupRow.customer_phone ?? ''));
    const providedPhone = normalizeIdPhoneDigits(dto.customer_phone);

    if (!expectedPhone || expectedPhone !== providedPhone) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Nomor WhatsApp tidak sesuai dengan data pemesan booking ini.',
      });
    }

    const preStatus = String(lookupRow.status) as PublicBookingStatus;
    const preDepositStatus = String(
      lookupRow.deposit_status ?? 'NOT_REQUIRED',
    ) as PublicBookingDepositStatus;
    if (preStatus !== 'PENDING' && preStatus !== 'CONFIRMED') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Bukti DP hanya dapat diunggah untuk booking yang masih aktif.',
      });
    }
    if (preDepositStatus !== 'PENDING') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Booking ini tidak memerlukan pembayaran DP atau DP sudah diverifikasi lunas.',
      });
    }

    const uploaded = await this.showcase.uploadSanitizedImageForPublicMedia({
      orgId,
      folder: 'booking-deposit-proofs',
      dataUrl: dto.data_url,
    });
    const senderNote = dto.note?.trim() || null;

    let result: {
      view: PublicBookingView;
      branchTarget: Awaited<ReturnType<AutoNotificationService['findBranchNotifyTargetInTx']>>;
      previousProofUrl: string | null;
    };
    try {
      result = await this.prisma.withTenantTransaction(orgId, async (client) => {
        const lockedRes = await client.query<Record<string, unknown>>(
          CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_PUBLIC_BOOKING_REQUESTS_SQL,
          [orgId, bookingId],
        );
        const locked = lockedRes.rows[0];
        if (!locked) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Kode booking tidak ditemukan.',
          });
        }
        const curStatus = String(locked.status) as PublicBookingStatus;
        const curDpStatus = String(
          locked.deposit_status ?? 'NOT_REQUIRED',
        ) as PublicBookingDepositStatus;
        if (curStatus !== 'PENDING' && curStatus !== 'CONFIRMED') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Bukti DP hanya dapat diunggah untuk booking yang masih aktif.',
          });
        }
        if (curDpStatus !== 'PENDING') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Booking ini tidak memerlukan pembayaran DP atau DP sudah diverifikasi lunas.',
          });
        }

        const previousProofUrl =
          typeof locked.deposit_payment_proof_url === 'string' &&
          locked.deposit_payment_proof_url.trim()
            ? locked.deposit_payment_proof_url.trim()
            : null;

        const updatedRes = await client.query<Record<string, unknown>>(
          UPDATE_PUBLIC_BOOKING_DEPOSIT_PROOF_SQL,
          [orgId, bookingId, uploaded.signedUrl, senderNote],
        );
        const updatedRow = updatedRes.rows[0]!;
        const qrisInstr = await this.loadBranchDepositQrisInTx(
          client,
          orgId,
          branchId,
          String(updatedRow.deposit_required_amount ?? '0.0000'),
          null,
        );

        const branchTarget = await this.autoNotify.findBranchNotifyTargetInTx(
          client,
          orgId,
          branchId,
        );
        const proofStamp = Math.floor(Date.now() / 60_000);
        if (branchTarget) {
          const msg = `Pemesan booking ${cleanCode} telah mengunggah bukti transfer DP QRIS di ${branchTarget.branch_name}. Mohon verifikasi DP di tab Booking Online.`;
          if (branchTarget.admin_user_id) {
            await this.autoNotify.enqueueInAppInTx(client, {
              organizationId: orgId,
              recipientUserId: branchTarget.admin_user_id,
              subject: `Bukti DP Booking ${cleanCode}`,
              body: msg,
              idempotencyKey: `auto:branch-booking-dp-inapp:${cleanCode}:${proofStamp}`,
            });
          }
          await this.autoNotify.enqueueWhatsappInTx(client, {
            organizationId: orgId,
            recipientUserId: branchTarget.admin_user_id,
            recipientPhone: branchTarget.admin_phone ?? branchTarget.branch_phone,
            subject: `Bukti DP Booking ${cleanCode}`,
            body: msg,
            idempotencyKey: `auto:branch-booking-dp-wa:${cleanCode}:${proofStamp}`,
          });
        }

        const mapped = this.mapBookingRow(updatedRow);
        return {
          view: {
            ...mapped,
            deposit_qris_instruction: qrisInstr,
            customer_phone: this.maskPhone(mapped.customer_phone),
            customer_email: mapped.customer_email ? this.maskEmail(mapped.customer_email) : null,
          },
          branchTarget,
          previousProofUrl,
        };
      });
    } catch (err) {
      await this.storage.deleteObject(uploaded.objectKey);
      throw err;
    }

    if (result.previousProofUrl && result.previousProofUrl !== uploaded.signedUrl) {
      const oldKey = this.showcase.tryExtractObjectKeyFromSignedMediaUrl(result.previousProofUrl);
      if (oldKey && oldKey !== uploaded.objectKey && oldKey.startsWith(`org/${orgId}/`)) {
        try {
          await this.storage.deleteObject(oldKey);
        } catch {
          // Best-effort cleanup: kegagalan hapus bukti lama tidak menggagalkan unggahan baru
        }
      }
    }

    if (result.branchTarget?.admin_email) {
      this.autoNotify.sendBusinessEmailBestEffort({
        to: result.branchTarget.admin_email,
        brandName: result.branchTarget.organization_name,
        brandSubtitle: result.branchTarget.branch_name,
        badge: { text: 'VERIFIKASI DP BOOKING', tone: 'warning' },
        subject: `Bukti DP Booking ${cleanCode} Diunggah — ${result.branchTarget.branch_name}`,
        heading: `Bukti pembayaran DP booking ${cleanCode} menunggu verifikasi`,
        body: `Pemesan mengunggah bukti transfer DP QRIS untuk booking ${cleanCode}${senderNote ? ` (Catatan: ${senderNote})` : ''}. Periksa bukti transfer lalu verifikasi lunas di Dashboard Bisnis.`,
        highlightBox: {
          label: 'Kode Booking',
          value: cleanCode,
          hint: 'Bukti transfer DP QRIS siap diperiksa kasir/resepsionis',
        },
        details: [
          { label: 'Cabang', value: result.branchTarget.branch_name },
          { label: 'Pemesan', value: result.view.customer_name },
          { label: 'Anabul', value: result.view.pet_name },
          { label: 'Layanan', value: result.view.service_name_snapshot },
          {
            label: 'Nominal DP',
            value: formatEmailIdr(result.view.deposit_required_amount),
            emphasize: true,
          },
          ...(senderNote ? [{ label: 'Catatan Pengirim', value: senderNote }] : []),
        ],
        noticeBox: {
          tone: 'warning',
          title: 'Konfirmasi Pelunasan DP',
          text: 'Cocokkan mutasi masuk dengan bukti transfer sebelum menekan tombol Verifikasi Lunas pada tab Booking Online.',
        },
        actionLabel: 'Verifikasi DP Booking',
        actionUrl: `${this.autoNotify.webBaseUrl}/org/${result.branchTarget.organization_slug}/ecommerce`,
      });
    }

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'ecommerce.updated',
      title: 'Bukti DP Booking Diunggah',
      message: `Bukti transfer DP untuk booking ${cleanCode} menunggu verifikasi staf.`,
      invalidateKeys: ['ecommerce-bookings', 'dashboard'],
    });

    return result.view;
  }

  async verifyOnlineBookingDeposit(
    auth: AuthContext,
    bookingId: string,
    correlationId: string,
  ): Promise<PublicBookingView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const { view, customerMsg } = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const bookingRes = await client.query<Record<string, unknown>>(
        CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_PUBLIC_BOOKING_REQUESTS_SQL,
        [orgId, bookingId],
      );
      const booking = bookingRes.rows[0];
      if (!booking || String(booking.branch_id) !== branchId) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Permintaan booking online tidak ditemukan.',
        });
      }
      const curStatus = String(booking.status) as PublicBookingStatus;
      if (curStatus === 'REJECTED' || curStatus === 'CONVERTED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Booking ini sudah ditolak atau dikonversi ke jadwal.',
        });
      }
      const dpStatus = String(booking.deposit_status ?? 'NOT_REQUIRED') as PublicBookingDepositStatus;
      if (dpStatus !== 'PENDING') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'DP booking ini sudah terverifikasi atau tidak memerlukan DP.',
        });
      }

      const updatedRes = await client.query<Record<string, unknown>>(
        VERIFY_ONLINE_BOOKING_DEPOSIT_SQL,
        [orgId, bookingId],
      );
      const updated = this.mapBookingRow(updatedRes.rows[0]!);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'ONLINE_BOOKING_DEPOSIT_VERIFIED',
        resourceType: 'PublicBookingRequest',
        resourceId: bookingId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          booking_code: updated.booking_code,
          deposit_paid_amount: updated.deposit_paid_amount,
        },
      });

      const dpRp = Math.round(Number(updated.deposit_paid_amount)).toLocaleString('id-ID');
      const msg = `Halo ${updated.customer_name}, pembayaran DP sebesar Rp ${dpRp} untuk booking ${updated.booking_code} (${updated.service_name_snapshot} — ${updated.pet_name}) telah DIVERIFIKASI LUNAS dan jadwal Anda telah dikonfirmasi!`;
      await this.autoNotify.enqueueWhatsappInTx(client, {
        organizationId: orgId,
        recipientPhone: updated.customer_phone,
        subject: `DP Booking ${updated.booking_code} Terverifikasi`,
        body: msg,
        idempotencyKey: `auto:booking-dp-verified:${bookingId}`,
      });

      return { view: updated, customerMsg: msg };
    });

    this.autoNotify.sendCustomerEmailBestEffort({
      to: view.customer_email,
      badge: { text: 'DP TERVERIFIKASI LUNAS', tone: 'forest' },
      subject: `DP Booking ${view.booking_code} Terverifikasi Lunas`,
      heading: `Pembayaran DP Booking ${view.booking_code} Diterima`,
      body: customerMsg,
      highlightBox: {
        label: 'Kode Booking',
        value: view.booking_code,
        hint: 'Pembayaran DP lunas · Jadwal layanan telah dikonfirmasi',
      },
      details: [
        { label: 'Pemilik Anabul', value: view.customer_name },
        { label: 'Anabul', value: `${view.pet_name} (${view.species_label})` },
        { label: 'Layanan', value: view.service_name_snapshot },
        { label: 'Jadwal Layanan', value: formatEmailDateTime(view.requested_start_at) },
        {
          label: 'DP Terverifikasi',
          value: formatEmailIdr(view.deposit_paid_amount),
          emphasize: true,
        },
        { label: 'Status Booking', value: 'Terkonfirmasi', emphasize: true },
      ],
      noticeBox: {
        tone: 'forest',
        title: 'Sampai Jumpa di Cabang',
        text: 'Tunjukkan kode booking di atas saat tiba di meja resepsionis. Sisa biaya layanan (bila ada) diselesaikan setelah kunjungan.',
      },
    });
    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'ecommerce.updated',
      invalidateKeys: ['ecommerce-bookings', 'dashboard'],
    });

    return view;
  }

  private async evaluateStorefrontVoucherInTx(
    client: PoolClient,
    params: {
      orgId: string;
      branchId: string;
      code: string;
      subtotal: string;
      customerPhone?: string;
      lockForRedeem: boolean;
    },
  ): Promise<PublicVoucherValidationView> {
    // Strict case-sensitive matching: "ROMO15" != "romo15"
    const exactCode = params.code.trim();
    const sql = params.lockForRedeem
      ? SELECT_STOREFRONT_VOUCHER_LOCK_SQL
      : SELECT_STOREFRONT_VOUCHER_READ_SQL;
    const res = await client.query<StorefrontPromoVoucherRow>(sql, [params.orgId, exactCode]);
    const v = res.rows[0];
    if (!v || !v.is_active || !v.within_window) {
      return {
        valid: false,
        exists: false,
        voucher_id: null,
        code: exactCode,
        name: null,
        discount_type: null,
        discount_value: null,
        discount_amount: '0.0000',
        min_order_amount: null,
        shortfall_amount: '0.0000',
        reason: `Kode promo "${exactCode}" tidak ditemukan, nonaktif, atau sudah berakhir di cabang ini (perhatikan huruf besar/kecil).`,
      };
    }
    if (v.branch_id && v.branch_id !== params.branchId) {
      // Jangan bocorkan metadata promo milik cabang lain
      return {
        valid: false,
        exists: false,
        voucher_id: null,
        code: exactCode,
        name: null,
        discount_type: null,
        discount_value: null,
        discount_amount: '0.0000',
        min_order_amount: null,
        shortfall_amount: '0.0000',
        reason: `Kode promo "${exactCode}" hanya berlaku di cabang lain, bukan cabang ini.`,
      };
    }
    if (v.usage_limit_total !== null && v.usage_count >= v.usage_limit_total) {
      return {
        valid: false,
        exists: true,
        voucher_id: v.id,
        code: v.code,
        name: v.name,
        discount_type: v.discount_type,
        discount_value: v.discount_value,
        discount_amount: '0.0000',
        min_order_amount: v.min_order_amount,
        shortfall_amount: '0.0000',
        reason: 'Kuota penggunaan promo ini sudah habis.',
      };
    }
    if (v.usage_limit_per_customer !== null && params.customerPhone?.trim()) {
      const cleanPhone = params.customerPhone.trim();
      const [orderUsedRes, bookingUsedRes] = await Promise.all([
        client.query<{ cnt: number }>(COUNT_STOREFRONT_VOUCHER_USES_BY_PHONE_SQL, [
          params.orgId,
          v.id,
          cleanPhone,
        ]),
        client.query<{ cnt: number }>(COUNT_BOOKING_VOUCHER_USES_BY_PHONE_SQL, [
          params.orgId,
          v.code,
          cleanPhone,
        ]),
      ]);
      const totalCustomerUses =
        Number(orderUsedRes.rows[0]?.cnt ?? 0) + Number(bookingUsedRes.rows[0]?.cnt ?? 0);
      if (totalCustomerUses >= v.usage_limit_per_customer) {
        return {
          valid: false,
          exists: true,
          voucher_id: v.id,
          code: v.code,
          name: v.name,
          discount_type: v.discount_type,
          discount_value: v.discount_value,
          discount_amount: '0.0000',
          min_order_amount: v.min_order_amount,
          shortfall_amount: '0.0000',
          reason: 'Nomor WhatsApp Anda sudah mencapai batas pemakaian promo ini.',
        };
      }
    }

    const calcRes = await client.query<StorefrontVoucherCalcRow>(
      CALCULATE_STOREFRONT_VOUCHER_DISCOUNT_SQL,
      [params.subtotal, v.min_order_amount, v.discount_type, v.discount_value, v.max_discount_amount],
    );
    const calc = calcRes.rows[0]!;
    if (!calc.meets_min) {
      const shortfallRp = Math.ceil(Number(calc.shortfall)).toLocaleString('id-ID');
      return {
        valid: false,
        exists: true,
        voucher_id: v.id,
        code: v.code,
        name: v.name,
        discount_type: v.discount_type,
        discount_value: v.discount_value,
        discount_amount: '0.0000',
        min_order_amount: v.min_order_amount,
        shortfall_amount: calc.shortfall,
        reason: `Tambah belanja Rp ${shortfallRp} lagi untuk menggunakan promo ${v.code}.`,
      };
    }

    return {
      valid: true,
      exists: true,
      voucher_id: v.id,
      code: v.code,
      name: v.name,
      discount_type: v.discount_type,
      discount_value: v.discount_value,
      discount_amount: calc.discount,
      min_order_amount: v.min_order_amount,
      shortfall_amount: '0.0000',
      reason: null,
    };
  }

  async validatePublicStorefrontVoucher(
    dto: ValidatePublicStorefrontVoucherDto,
  ): Promise<PublicVoucherValidationView> {
    const profile = await this.resolvePublicProfile(dto.org_slug, dto.branch_code);
    return this.prisma.withTenantTransaction(profile.organization_id, (client) =>
      this.evaluateStorefrontVoucherInTx(client, {
        orgId: profile.organization_id,
        branchId: profile.branch_id,
        code: dto.voucher_code,
        subtotal: dto.subtotal_amount,
        customerPhone: dto.customer_phone,
        lockForRedeem: false,
      }),
    );
  }

  async createPublicStorefrontOrder(
    dto: CreatePublicStorefrontOrderDto,
  ): Promise<StorefrontOrderView> {
    const profile = await this.resolvePublicProfile(dto.org_slug, dto.branch_code);
    if (!profile.accepts_ecommerce) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Cabang ini belum mengaktifkan belanja toko online.',
      });
    }

    const normalizedCourier = dto.courier_provider.trim().toUpperCase();
    if (!isCourierAllowedForDeliveryMethod(dto.delivery_method, normalizedCourier)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Kurir yang dipilih tidak sesuai dengan metode pengiriman.',
      });
    }

    const parsedCourier = this.courierGateway.parseCourierProvider(normalizedCourier);
    if (
      dto.delivery_method === 'THIRD_PARTY_COURIER' &&
      !this.courierGateway.isCourierEnabledInBiteshipAccount(normalizedCourier)
    ) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Layanan kurir pihak ketiga tersebut tidak aktif pada konfigurasi pengiriman.',
      });
    }

    const supportedUpper = new Set(profile.supported_couriers.map((c) => c.trim().toUpperCase()));
    const baseCourier = parsedCourier.baseProvider;
    const matchesSupported =
      supportedUpper.size === 0 ||
      supportedUpper.has(normalizedCourier) ||
      supportedUpper.has(baseCourier) ||
      (baseCourier === 'GOJEK' && supportedUpper.has('GOSEND')) ||
      (baseCourier === 'GRAB' && supportedUpper.has('GRABEXPRESS'));

    if (!matchesSupported) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Layanan kurir tersebut belum diaktifkan oleh cabang ini.',
      });
    }

    if (dto.delivery_method !== 'PICKUP' && !dto.shipping_address?.trim()) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Alamat pengiriman wajib diisi untuk pengantaran kurir.',
      });
    }

    let resolvedDestLat: number | null =
      dto.destination_latitude != null && Number.isFinite(dto.destination_latitude)
        ? dto.destination_latitude
        : null;
    let resolvedDestLng: number | null =
      dto.destination_longitude != null && Number.isFinite(dto.destination_longitude)
        ? dto.destination_longitude
        : null;

    if (
      dto.delivery_method === 'BRANCH_COURIER' &&
      profile.latitude != null &&
      profile.longitude != null &&
      profile.delivery_radius_km !== null
    ) {
      const originLat = Number(profile.latitude);
      const originLng = Number(profile.longitude);
      const maxRadiusKm = Number(profile.delivery_radius_km);
      if (
        Number.isFinite(originLat) &&
        Number.isFinite(originLng) &&
        Number.isFinite(maxRadiusKm) &&
        maxRadiusKm > 0
      ) {
        if (resolvedDestLat === null || resolvedDestLng === null) {
          const geocodeQuery = [
            dto.shipping_address?.trim(),
            dto.destination_district?.trim(),
            dto.destination_city?.trim(),
          ]
            .filter((part): part is string => Boolean(part))
            .join(', ');

          if (this.geocoding && geocodeQuery.length >= 2) {
            try {
              const geoRes = await this.geocoding.searchLocations(geocodeQuery, 1, {
                lat: originLat,
                lng: originLng,
              });
              const candidates = Array.isArray(geoRes) ? geoRes : geoRes.data;
              const bestMatch = candidates[0];
              if (
                bestMatch &&
                Number.isFinite(bestMatch.lat) &&
                Number.isFinite(bestMatch.lng)
              ) {
                resolvedDestLat = bestMatch.lat;
                resolvedDestLng = bestMatch.lng;
              }
            } catch {
              // Fail-closed di bawah jika geocoding tidak mengembalikan koordinat
            }
          }
        }

        if (resolvedDestLat === null || resolvedDestLng === null) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            details: [{ field: 'destination_latitude', code: 'LOCATION_COORDINATES_REQUIRED' }],
            message: `Aktifkan lokasi atau pilih pin alamat agar jarak jangkauan kurir cabang (maks ${maxRadiusKm} km) dapat diverifikasi, atau pilih kurir pihak ketiga.`,
          });
        }

        const distanceKm = haversineDistanceKm(
          originLat,
          originLng,
          resolvedDestLat,
          resolvedDestLng,
        );
        if (distanceKm > maxRadiusKm) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            details: [{ field: 'delivery_method', code: 'OUT_OF_DELIVERY_RADIUS' }],
            message: `Alamat tujuan berada di luar radius jangkauan kurir cabang (maks ${maxRadiusKm} km). Pilih kurir pihak ketiga seperti Gojek/Grab/SiCepat.`,
          });
        }
      }
    }

    const orderNumber = generatePublicCode('ORD');
    const totalWeightGrams = Math.max(
      500,
      Math.round(dto.items.reduce((sum, i) => sum + Math.max(1, Number(i.quantity || 1)), 0) * 500),
    );
    let preQuoteSubtotal: string | undefined;
    if (
      dto.delivery_method === 'THIRD_PARTY_COURIER' &&
      this.courierGateway.isBiteshipConfigured()
    ) {
      const preQuoteVariantIds = [...new Set(dto.items.map((i) => i.product_variant_id))];
      preQuoteSubtotal = await this.prisma
        .withTenantTransaction(profile.organization_id, async (client) => {
          const res = await client.query<CreatePublicStorefrontOrderQueryRow>(
            CREATE_PUBLIC_STOREFRONT_ORDER_SELECT_PRODUCT_VARIANTS_SQL,
            [profile.organization_id, preQuoteVariantIds],
          );
          const priceMap = new Map(res.rows.map((v) => [v.id, Number(v.sell_price || 0)]));
          let sum = 0;
          for (const item of dto.items) {
            const unitPrice = priceMap.get(item.product_variant_id);
            const qty = Number(item.quantity);
            if (unitPrice !== undefined && Number.isFinite(qty) && qty > 0) {
              sum += unitPrice * qty;
            }
          }
          return sum > 0 ? sum.toFixed(4) : undefined;
        })
        .catch(() => undefined);
    }
    const liveShippingQuote =
      dto.delivery_method === 'PICKUP'
        ? null
        : await this.quoteCourierShipping({
            org_slug: dto.org_slug,
            branch_code: dto.branch_code,
            delivery_method: dto.delivery_method,
            courier_provider: normalizedCourier,
            destination_area_id: dto.destination_biteship_area_id,
            destination_postal_code: dto.destination_postal_code,
            destination_latitude: resolvedDestLat ?? undefined,
            destination_longitude: resolvedDestLng ?? undefined,
            weight_grams: totalWeightGrams,
            subtotal_amount: preQuoteSubtotal,
          }).catch(() => null);

    const orderView = await this.prisma.withTenantTransaction(
      profile.organization_id,
      async (client) => {
        const tenantGateway = await this.resolveTenantPaymentGatewayInTx(
          client,
          profile.organization_id,
        );
        const qrisKeyRes = await client.query<BranchStaticQrisKeyRow>(
          SELECT_BRANCH_STATIC_QRIS_KEY_SQL,
          [profile.organization_id, profile.branch_id],
        );
        const hasStaticQris = Boolean(qrisKeyRes.rows[0]?.object_key);

        const payMethod =
          dto.payment_method ??
          (tenantGateway ? 'QRIS_DYNAMIC' : hasStaticQris ? 'QRIS_STATIC' : 'PAY_ON_DELIVERY');

        if (payMethod === 'PAY_ON_DELIVERY' && dto.delivery_method !== 'PICKUP') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            details: [{ field: 'payment_method', code: 'INVALID_PAYMENT_METHOD' }],
            message:
              'Metode Bayar di Lokasi hanya tersedia untuk pengiriman Ambil Sendiri di Toko.',
          });
        }
        if (payMethod === 'QRIS_DYNAMIC' && !tenantGateway) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message:
              'QRIS Dinamis belum tersedia di cabang ini karena integrasi CoolPay belum diaktifkan.',
          });
        }
        if (payMethod === 'QRIS_STATIC' && !hasStaticQris) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message:
              'QRIS Statis belum tersedia di cabang ini karena gambar QRIS statis cabang belum diunggah.',
          });
        }
        const variantIds = [...new Set(dto.items.map((i) => i.product_variant_id))].sort();
        await client.query(LOCK_PRODUCT_VARIANTS_FOR_UPDATE_SQL, [
          profile.organization_id,
          variantIds,
        ]);
        const variantsRes = await client.query<CreatePublicStorefrontOrderQueryRow>(
          CREATE_PUBLIC_STOREFRONT_ORDER_SELECT_PRODUCT_VARIANTS_SQL,
          [profile.organization_id, variantIds],
        );
        const variantMap = new Map(variantsRes.rows.map((v) => [v.id, v]));

        // Agregasi jumlah pesanan per varian untuk verifikasi stok tersedia anti-oversell
        const requestedQtyByVariant = new Map<string, number>();
        for (const item of dto.items) {
          const qtyNum = Number(item.quantity);
          if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
            throw new DomainException({
              status: HttpStatus.BAD_REQUEST,
              code: 'VALIDATION_ERROR',
              message: 'Jumlah produk harus lebih besar dari 0.',
            });
          }
          requestedQtyByVariant.set(
            item.product_variant_id,
            (requestedQtyByVariant.get(item.product_variant_id) ?? 0) + qtyNum,
          );
        }

        const whRes = await client.query<CreatePublicStorefrontOrderQueryRow4>(
          SELECT_BRANCH_DEFAULT_WAREHOUSE_SQL,
          [profile.organization_id, profile.branch_id],
        );
        const warehouseId = whRes.rows[0]?.id ?? null;
        if (!warehouseId) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            details: [{ field: 'branch_code', code: 'FULFILLMENT_WAREHOUSE_REQUIRED' }],
            message:
              'Cabang ini belum memiliki gudang aktif untuk pemenuhan pesanan toko online.',
          });
        }

        const preparedLines: Array<{
          variantId: string;
          productName: string;
          sku: string;
          quantity: string;
          unitPrice: string;
          lineTotal: string;
        }> = [];

        let subtotalResVal = '0.0000';
        for (const [variantId, totalRequested] of requestedQtyByVariant.entries()) {
          const variant = variantMap.get(variantId);
          if (!variant) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Produk tidak tersedia di etalase retail cabang ini.',
            });
          }
          const availRes = await client.query<{ on_hand: string; reserved: string }>(
            SELECT_STOREFRONT_VARIANT_AVAILABLE_STOCK_SQL,
            [profile.organization_id, variantId, profile.branch_id, warehouseId],
          );
          const onHand = Number(availRes.rows[0]?.on_hand ?? 0);
          const reserved = Number(availRes.rows[0]?.reserved ?? 0);
          const available = onHand - reserved;
          if (available < totalRequested) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INSUFFICIENT_STOCK',
              message: `Stok "${variant.product_name} — ${variant.variant_name}" tidak mencukupi (tersedia ${Math.max(0, available)}, diminta ${totalRequested}).`,
            });
          }
        }

        for (const item of dto.items) {
          const variant = variantMap.get(item.product_variant_id)!;
          const calc = await client.query<CreatePublicStorefrontOrderQueryRow2>(
            CREATE_PUBLIC_STOREFRONT_ORDER_SELECT_RECORDS_SQL,
            [item.quantity, variant.sell_price, subtotalResVal],
          );
          const lineTotal = calc.rows[0]?.line_total ?? '0.0000';
          subtotalResVal = calc.rows[0]?.running_subtotal ?? subtotalResVal;
          preparedLines.push({
            variantId: variant.id,
            productName: `${variant.product_name} — ${variant.variant_name}`,
            sku: variant.sku,
            quantity: item.quantity,
            unitPrice: variant.sell_price,
            lineTotal,
          });
        }

        let appliedVoucherId: string | null = null;
        let appliedVoucherCode: string | null = null;
        let discountAmount = '0.0000';
        if (dto.voucher_code?.trim()) {
          const evaluated = await this.evaluateStorefrontVoucherInTx(client, {
            orgId: profile.organization_id,
            branchId: profile.branch_id,
            code: dto.voucher_code,
            subtotal: subtotalResVal,
            customerPhone: dto.customer_phone,
            lockForRedeem: true,
          });
          if (!evaluated.valid || !evaluated.voucher_id) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'VOUCHER_INVALID_OR_EXPIRED',
              message: evaluated.reason ?? 'Kode promo tidak dapat digunakan untuk pesanan ini.',
            });
          }
          appliedVoucherId = evaluated.voucher_id;
          appliedVoucherCode = evaluated.code;
          discountAmount = evaluated.discount_amount;
        }

        const resolvedShippingFee =
          dto.delivery_method === 'PICKUP'
            ? '0'
            : (liveShippingQuote?.total_shipping_fee ??
              String(
                Number(profile.base_shipping_fee) +
                  resolveCourierFallbackSurchargeIdr(normalizedCourier),
              ));
        const totalsRes = await client.query<CreatePublicStorefrontOrderQueryRow3>(
          CREATE_PUBLIC_STOREFRONT_ORDER_SELECT_RECORDS_2_SQL,
          [resolvedShippingFee, '0', subtotalResVal, discountAmount],
        );
        const shippingFee = totalsRes.rows[0]?.shipping_fee ?? '0.0000';
        const totalAmount = totalsRes.rows[0]?.total_amount ?? subtotalResVal;

        const orderRes = await client.query<Record<string, unknown>>(INSERT_STOREFRONT_ORDER_SQL, [
          profile.organization_id,
          profile.branch_id,
          orderNumber,
          dto.customer_name.trim(),
          dto.customer_phone.trim(),
          dto.customer_email?.trim() ?? null,
          dto.delivery_method,
          normalizedCourier,
          dto.shipping_address?.trim() ?? null,
          shippingFee,
          subtotalResVal,
          totalAmount,
          dto.notes?.trim() ?? null,
          dto.destination_province?.trim() ?? null,
          dto.destination_city?.trim() ?? null,
          dto.destination_district?.trim() ?? null,
          dto.destination_subdistrict?.trim() ?? null,
          dto.destination_postal_code?.trim() ?? null,
          dto.destination_biteship_area_id?.trim() ?? null,
          appliedVoucherId,
          appliedVoucherCode,
          discountAmount,
          resolvedDestLat,
          resolvedDestLng,
        ]);
        const orderRow = orderRes.rows[0];
        if (!orderRow) {
          throw new DomainException({
            status: HttpStatus.INTERNAL_SERVER_ERROR,
            code: 'INTERNAL_ERROR',
            message: 'Gagal membuat pesanan.',
          });
        }
        const orderId = String(orderRow.id);

        if (appliedVoucherId) {
          await client.query(INCREMENT_PROMO_VOUCHER_USAGE_SQL, [
            profile.organization_id,
            appliedVoucherId,
          ]);
        }

        for (const line of preparedLines) {
          await client.query(INSERT_STOREFRONT_ORDER_ITEM_SQL, [
            profile.organization_id,
            orderId,
            line.variantId,
            line.productName,
            line.sku,
            line.quantity,
            line.unitPrice,
            line.lineTotal,
          ]);

          if (warehouseId) {
            await client.query(INSERT_STOCK_RESERVATION_SQL, [
              profile.organization_id,
              profile.branch_id,
              warehouseId,
              line.variantId,
              'ECOMMERCE_ORDER',
              orderId,
              line.quantity,
              `Reservasi pesanan toko online ${orderNumber}`,
            ]);
          }
        }

        const courierLabelMap: Record<string, string> = {
          SELF_PICKUP: 'Ambil di Toko',
          BRANCH_DRIVER: 'Kurir Cabang',
          GOSEND: 'GoSend',
          GOJEK: 'GoSend',
          GRABEXPRESS: 'GrabExpress',
          GRAB: 'GrabExpress',
          JNE: 'JNE',
          JNT: 'J&T Express',
          SICEPAT: 'SiCepat',
          PAXEL: 'Paxel',
          ANTERAJA: 'AnterAja',
          NINJA: 'Ninja Xpress',
          LALAMOVE: 'Lalamove',
          POS: 'Pos Indonesia',
          LION: 'Lion Parcel',
          TIKI: 'TIKI',
        };
        const readableCourier = courierLabelMap[normalizedCourier] ?? normalizedCourier;
        const isZeroTotal = Number(totalAmount) <= 0;
        let finalOrderRow = orderRow;

        if (isZeroTotal) {
          const paidZeroRes = await client.query<Record<string, unknown>>(
            MARK_ZERO_TOTAL_STOREFRONT_ORDER_PAID_SQL,
            [profile.organization_id, orderId],
          );
          if (paidZeroRes.rows[0]) {
            finalOrderRow = paidZeroRes.rows[0];
          }
          await client.query(CLEAR_STOREFRONT_STOCK_RESERVATION_EXPIRY_SQL, [
            profile.organization_id,
            orderId,
          ]);
          await client.query(INSERT_SHIPMENT_TRACKING_SQL, [
            profile.organization_id,
            orderId,
            'PAID',
            profile.branch_name,
            `Pesanan ${orderNumber} lunas penuh (Rp 0) menggunakan promo ${appliedVoucherCode ?? 'cabang'} (${readableCourier}).`,
          ]);
        } else {
          await client.query(INSERT_SHIPMENT_TRACKING_SQL, [
            profile.organization_id,
            orderId,
            'PENDING_PAYMENT',
            profile.branch_name,
            `Pesanan ${orderNumber} diterima melalui toko online (${readableCourier}).`,
          ]);

          // Terbitkan instruksi pembayaran sesuai kesiapan gateway / QRIS statis cabang
          if (payMethod === 'QRIS_DYNAMIC' && tenantGateway) {
            const orgCurRes = await client.query<{ currency_code: string }>(
              SELECT_ORG_CURRENCY_CODE_SQL,
              [profile.organization_id],
            );
            const orgCurrencyCode =
              orgCurRes.rows[0]?.currency_code?.trim().toUpperCase() || 'IDR';
            const customerEmailForGateway =
              dto.customer_email?.trim() ||
              `order-${orderNumber.toLowerCase().replace(/[^a-z0-9-]/g, '')}@no-reply.example.com`;
            const charge = await this.paymentGateway.createCharge({
              orderId: `PCORD-${orderNumber}`,
              organizationId: profile.organization_id,
              planCode: 'STOREFRONT_ORDER',
              planName: `Pesanan ${orderNumber}`,
              billingInterval: 'MONTHLY',
              paymentMethod: 'QRIS',
              amount: totalAmount,
              currencyCode: orgCurrencyCode,
              customerName: dto.customer_name.trim(),
              customerEmail: customerEmailForGateway,
              tenantCredential: tenantGateway,
              merchantName: profile.branch_name,
              orgSlug: profile.org_slug,
              chargeContext: 'STOREFRONT',
            });
            await client.query(UPSERT_STOREFRONT_ORDER_PAYMENT_REF_SQL, [
              profile.organization_id,
              charge.provider,
              orderId,
              charge.payment_reference,
              JSON.stringify({
                order_number: orderNumber,
                payment_method: 'QRIS_DYNAMIC',
                payment_status: 'PENDING',
                mode: charge.mode,
                qr_string: charge.qr_string,
                amount: charge.amount,
                expires_at: charge.expires_at,
              }),
            ]);
          } else {
            await client.query(UPSERT_STOREFRONT_ORDER_PAYMENT_REF_SQL, [
              profile.organization_id,
              'BRANCH_STATIC',
              orderId,
              `STATIC-${orderNumber}`,
              JSON.stringify({
                order_number: orderNumber,
                payment_method: payMethod,
                payment_status: 'PENDING',
                mode: 'STATIC',
                qr_string: null,
                amount: totalAmount,
                expires_at: null,
              }),
            ]);
          }
        }

        await this.autoNotify.enqueueWhatsappInTx(client, {
          organizationId: profile.organization_id,
          recipientPhone: dto.customer_phone,
          subject: `Pesanan ${orderNumber} Diterima`,
          body: `Halo ${dto.customer_name.trim()}, pesanan toko online Anda ${orderNumber} di ${profile.branch_name} telah dibuat (Total Rp ${Math.round(Number(totalAmount)).toLocaleString('id-ID')}${appliedVoucherCode ? `, hemat promo ${appliedVoucherCode}` : ''}). Pantau status pesanan Anda di Portal Anabul.`,
          idempotencyKey: `auto:order-created:${orderNumber}`,
        });

        const branchTarget = await this.autoNotify.findBranchNotifyTargetInTx(
          client,
          profile.organization_id,
          profile.branch_id,
        );
        if (branchTarget) {
          const staffMsg = `Pesanan toko online baru ${orderNumber} di ${branchTarget.branch_name} dari ${dto.customer_name.trim()} (${dto.customer_phone.trim()}) senilai Rp ${Math.round(Number(totalAmount)).toLocaleString('id-ID')} (${preparedLines.length} item).`;
          if (branchTarget.admin_user_id) {
            await this.autoNotify.enqueueInAppInTx(client, {
              organizationId: profile.organization_id,
              recipientUserId: branchTarget.admin_user_id,
              subject: `Pesanan Baru ${orderNumber}`,
              body: staffMsg,
              idempotencyKey: `auto:branch-order-inapp:${orderNumber}`,
            });
          }
          await this.autoNotify.enqueueWhatsappInTx(client, {
            organizationId: profile.organization_id,
            recipientUserId: branchTarget.admin_user_id,
            recipientPhone: branchTarget.admin_phone ?? branchTarget.branch_phone,
            subject: `Pesanan Baru ${orderNumber}`,
            body: staffMsg,
            idempotencyKey: `auto:branch-order-wa:${orderNumber}`,
          });
        }

        const view = await this.loadOrderViewInTx(client, profile.organization_id, finalOrderRow);
        return { view, branchTarget };
      },
    );

    const orderItems = orderView.view.items ?? [];
    const orderItemRows: Array<[string, string, string]> = orderItems.map((item) => [
      item.product_name,
      `${Number(item.quantity)}x`,
      formatEmailIdr(item.line_total),
    ]);
    const shippingFeeNum = Number(orderView.view.shipping_fee ?? 0);
    if (shippingFeeNum > 0) {
      orderItemRows.push(['Ongkos Kirim', orderView.view.courier_provider, formatEmailIdr(shippingFeeNum)]);
    }
    const discountNum = Number(orderView.view.discount_amount ?? 0);
    if (discountNum > 0) {
      orderItemRows.push([
        `Diskon Promo${orderView.view.voucher_code ? ` (${orderView.view.voucher_code})` : ''}`,
        'Promo',
        `-${formatEmailIdr(discountNum)}`,
      ]);
    }
    const orderItemsTable =
      orderItemRows.length > 0
        ? {
            title: 'Rincian Pesanan',
            columns: ['Produk / Komponen', 'Qty', 'Subtotal'] as [string, string, string],
            rows: orderItemRows,
            footerLabel: 'Total Pembayaran',
            footerValue: formatEmailIdr(orderView.view.total_amount),
          }
        : undefined;
    const isOrderPaid = orderView.view.status === 'PAID';
    const paymentMethodLabelMap: Record<string, string> = {
      QRIS_DYNAMIC: 'QRIS Otomatis',
      QRIS_STATIC: 'QRIS Statis Cabang',
      PAY_ON_DELIVERY: 'Bayar di Lokasi / COD',
    };
    const paymentMethodLabel =
      paymentMethodLabelMap[orderView.view.payment_instruction?.payment_method ?? ''] ??
      (isOrderPaid ? 'Lunas (Promo)' : 'Menunggu Pembayaran');

    this.autoNotify.sendCustomerEmailBestEffort({
      to: dto.customer_email,
      brandName: profile.branch_name,
      brandSubtitle: 'Toko Online & Pengiriman',
      badge: {
        text: isOrderPaid ? 'PEMBAYARAN LUNAS' : 'PESANAN DITERIMA',
        tone: isOrderPaid ? 'forest' : 'info',
      },
      subject: `Pesanan Toko Online ${orderNumber} — ${profile.branch_name}`,
      heading: `Pesanan ${orderNumber} berhasil dibuat`,
      body: `Halo ${dto.customer_name.trim()}, terima kasih telah berbelanja di ${profile.branch_name}. Gunakan nomor pesanan ${orderNumber} untuk memantau status pembayaran dan pengiriman Anda.`,
      highlightBox: {
        label: 'Nomor Pesanan',
        value: orderNumber,
        hint: isOrderPaid
          ? 'Pembayaran lunas · Pesanan segera disiapkan oleh cabang'
          : 'Gunakan nomor ini untuk melacak pembayaran & pengiriman',
      },
      details: [
        { label: 'Pelanggan', value: dto.customer_name.trim() },
        { label: 'Cabang / Toko', value: profile.branch_name },
        { label: 'Kurir / Pengambilan', value: orderView.view.courier_provider },
        { label: 'Metode Pembayaran', value: paymentMethodLabel },
        ...(orderView.view.shipping_address
          ? [{ label: 'Alamat Pengiriman', value: orderView.view.shipping_address }]
          : []),
        {
          label: 'Total Pesanan',
          value: formatEmailIdr(orderView.view.total_amount),
          emphasize: true,
        },
      ],
      itemsTable: orderItemsTable,
      noticeBox: isOrderPaid
        ? {
            tone: 'forest',
            title: 'Pesanan Sedang Disiapkan',
            text: 'Cabang telah menerima pesanan Anda dan akan memperbarui status serta nomor resi pengiriman melalui email dan Portal Anabul.',
          }
        : {
            tone: 'info',
            title: 'Selesaikan Pembayaran',
            text: 'Segera selesaikan pembayaran sesuai metode yang dipilih agar stok pesanan tetap terjaga dan segera diproses cabang.',
          },
    });
    if (orderView.branchTarget?.admin_email) {
      this.autoNotify.sendBusinessEmailBestEffort({
        to: orderView.branchTarget.admin_email,
        brandName: orderView.branchTarget.organization_name,
        brandSubtitle: orderView.branchTarget.branch_name,
        badge: { text: 'PESANAN ONLINE BARU', tone: 'info' },
        subject: `Pesanan Toko Online Baru ${orderNumber} — ${profile.branch_name}`,
        heading: `Pesanan baru ${orderNumber} masuk di ${profile.branch_name}`,
        body: `Pelanggan ${dto.customer_name.trim()} (${dto.customer_phone.trim()}) membuat pesanan ${orderNumber} senilai ${formatEmailIdr(orderView.view.total_amount)}. Segera cek pembayaran dan siapkan pesanan melalui Dashboard Bisnis.`,
        highlightBox: {
          label: 'Nomor Pesanan',
          value: orderNumber,
          hint: `${orderItems.length} produk · ${paymentMethodLabel}`,
        },
        details: [
          { label: 'Cabang', value: profile.branch_name },
          { label: 'Pelanggan', value: dto.customer_name.trim() },
          { label: 'No. WhatsApp / HP', value: dto.customer_phone.trim() },
          { label: 'Kurir / Pengambilan', value: orderView.view.courier_provider },
          { label: 'Metode Pembayaran', value: paymentMethodLabel },
          {
            label: 'Total Pesanan',
            value: formatEmailIdr(orderView.view.total_amount),
            emphasize: true,
          },
        ],
        itemsTable: orderItemsTable,
        actionLabel: 'Kelola Pesanan Online',
        actionUrl: `${this.autoNotify.webBaseUrl}/org/${orderView.branchTarget.organization_slug}/ecommerce`,
      });
    }
    this.realtime.publishBranchEvent({
      organizationId: profile.organization_id,
      branchId: profile.branch_id,
      eventType: 'ecommerce.order.created',
      title: 'Pesanan Toko Online Baru',
      message: `Pesanan ${orderNumber} dari ${dto.customer_name.trim()} telah masuk.`,
      invalidateKeys: ['ecommerce-orders', 'dashboard'],
    });
    return orderView.view;
  }

  async lookupPublicOrder(orderNumber: string): Promise<StorefrontOrderView> {
    const orderRow = await this.prisma.withPublicLookupTransaction(
      orderNumber.trim(),
      async (client) => {
        const res = await client.query<Record<string, unknown>>(
          SELECT_STOREFRONT_ORDER_BY_NUMBER_SQL,
          [orderNumber.trim()],
        );
        return res.rows[0] ?? null;
      },
    );
    if (!orderRow) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Nomor pesanan tidak ditemukan.',
      });
    }
    const orgId = String(orderRow.organization_id);
    const view = await this.prisma.withTenantTransaction(orgId, (client) =>
      this.loadOrderViewInTx(client, orgId, orderRow),
    );
    return {
      ...view,
      customer_phone: this.maskPhone(view.customer_phone),
      customer_email: view.customer_email ? this.maskEmail(view.customer_email) : null,
      shipping_address: view.shipping_address ? this.maskAddress(view.shipping_address) : null,
    };
  }

  async getPublicOrderPaymentStatus(orderNumber: string) {
    const cleanNo = orderNumber.trim();
    const orderRow = await this.prisma.withPublicLookupTransaction(cleanNo, async (client) => {
      const res = await client.query<Record<string, unknown>>(
        SELECT_STOREFRONT_ORDER_BY_NUMBER_SQL,
        [cleanNo],
      );
      return res.rows[0] ?? null;
    });
    if (!orderRow) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Nomor pesanan tidak ditemukan.',
      });
    }

    const orgId = String(orderRow.organization_id);
    const orderId = String(orderRow.id);
    const branchId = String(orderRow.branch_id);

    // Best-effort rekonsiliasi status live CoolPay bila pesanan masih PENDING_PAYMENT dengan QRIS Dinamis non-lokal
    if (
      String(orderRow.status) === 'PENDING_PAYMENT' &&
      typeof this.paymentGateway.fetchCoolpayTransactionStatus === 'function'
    ) {
      try {
        const reconcileMeta = await this.prisma.withTenantTransaction(orgId, async (client) => {
          const [payRefRes, tenantGateway] = await Promise.all([
            client.query<StorefrontOrderPaymentRefRow>(FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL, [
              orgId,
              orderId,
            ]),
            this.resolveTenantPaymentGatewayInTx(client, orgId),
          ]);
          const payRef = payRefRes.rows[0];
          const payMethodMeta = String(payRef?.metadata?.payment_method ?? '');
          if (
            !payRef ||
            payRef.provider !== 'COOLPAY' ||
            payRef.external_id.startsWith('CP-SBX-') ||
            payMethodMeta !== 'QRIS_DYNAMIC' ||
            !tenantGateway?.apiKey
          ) {
            return null;
          }
          return {
            reference: payRef.external_id,
            apiKey: tenantGateway.apiKey,
          };
        });

        if (reconcileMeta) {
          const liveStatus = await this.paymentGateway.fetchCoolpayTransactionStatus(
            reconcileMeta.reference,
            reconcileMeta.apiKey,
          );
          if (liveStatus.found && liveStatus.status) {
            const rawUpper = liveStatus.status.trim().toUpperCase();
            const isPaid = rawUpper === 'PAID';
            const isFailed = ['FAILED', 'EXPIRED', 'CANCELED', 'CANCELLED'].includes(rawUpper);

            if (isPaid || isFailed) {
              let publishedEvent: {
                orderNumber: string;
                orderStatus: string;
                paymentStatus: string;
                message: string;
              } | null = null;

              await this.prisma.withTenantTransaction(orgId, async (client) => {
                const lockedRes = await client.query<Record<string, unknown>>(
                  SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL,
                  [orgId, orderId],
                );
                const locked = lockedRes.rows[0];
                if (!locked || String(locked.status) !== 'PENDING_PAYMENT') {
                  return;
                }

                if (isPaid) {
                  const expectedAmt = Number(locked.total_amount);
                  if (
                    liveStatus.amount !== undefined &&
                    (!Number.isFinite(liveStatus.amount) ||
                      !Number.isFinite(expectedAmt) ||
                      Math.abs(liveStatus.amount - expectedAmt) > 1)
                  ) {
                    return;
                  }

                  await client.query(ADVANCE_STOREFRONT_ORDER_UPDATE_STOREFRONT_ORDERS_SQL, [
                    orgId,
                    orderId,
                    'PAID',
                    null,
                  ]);
                  await client.query(MERGE_STOREFRONT_ORDER_PAYMENT_PROOF_SQL, [
                    orgId,
                    orderId,
                    JSON.stringify({
                      payment_status: 'PAID',
                      paid_at: liveStatus.paidAt ?? new Date().toISOString(),
                    }),
                  ]);
                  await client.query(CLEAR_STOREFRONT_STOCK_RESERVATION_EXPIRY_SQL, [
                    orgId,
                    orderId,
                  ]);
                  if (!locked.invoice_id) {
                    const actorRes = await client.query<{ user_id: string }>(
                      FIND_ORG_FALLBACK_ACTOR_USER_SQL,
                      [orgId],
                    );
                    const fallbackActorId = actorRes.rows[0]?.user_id;
                    if (fallbackActorId) {
                      await this.issueStorefrontSettlementInvoiceInTx(client, {
                        orgId,
                        branchId,
                        actorUserId: fallbackActorId,
                        correlationId: `coolpay-sync-${reconcileMeta.reference}`,
                        orderRow: locked,
                        settlementMethod: 'QRIS',
                        qrisMode: 'DYNAMIC',
                        settlementNote: `CoolPay ${reconcileMeta.reference}`,
                      });
                    }
                  }
                  await client.query(INSERT_SHIPMENT_TRACKING_SQL, [
                    orgId,
                    orderId,
                    'PAID',
                    'Pembayaran QRIS',
                    `Pembayaran QRIS CoolPay untuk pesanan ${cleanNo} berhasil diverifikasi otomatis.`,
                  ]);
                  publishedEvent = {
                    orderNumber: cleanNo,
                    orderStatus: 'PAID',
                    paymentStatus: 'PAID',
                    message: `Pembayaran QRIS untuk pesanan ${cleanNo} berhasil diverifikasi otomatis.`,
                  };
                } else if (isFailed) {
                  await client.query(ADVANCE_STOREFRONT_ORDER_UPDATE_STOREFRONT_ORDERS_SQL, [
                    orgId,
                    orderId,
                    'CANCELLED',
                    null,
                  ]);
                  await client.query(ADVANCE_STOREFRONT_ORDER_UPDATE_STOCK_RESERVATIONS_SQL, [
                    orgId,
                    orderId,
                  ]);
                  if (locked.voucher_id) {
                    await client.query(DECREMENT_PROMO_VOUCHER_USAGE_SQL, [
                      orgId,
                      String(locked.voucher_id),
                    ]);
                  }
                  await client.query(INSERT_SHIPMENT_TRACKING_SQL, [
                    orgId,
                    orderId,
                    'CANCELLED',
                    'Pembayaran QRIS',
                    `Pembayaran QRIS CoolPay pesanan ${cleanNo} kedaluwarsa atau dibatalkan; reservasi stok dilepaskan otomatis.`,
                  ]);
                  publishedEvent = {
                    orderNumber: cleanNo,
                    orderStatus: 'CANCELLED',
                    paymentStatus: 'FAILED',
                    message: `Pembayaran QRIS pesanan ${cleanNo} kedaluwarsa atau dibatalkan.`,
                  };
                }
              });

              if (publishedEvent) {
                this.realtime.publishPublicOrderPaymentEvent(publishedEvent);
              }
            }
          }
        }
      } catch {
        // Best-effort: jangan blokir pembacaan status pesanan bila rekonsiliasi CoolPay gagal
      }
    }

    const order = await this.lookupPublicOrder(cleanNo);
    return {
      order_number: order.order_number,
      order_status: order.status,
      total_amount: order.total_amount,
      payment_instruction: order.payment_instruction ?? null,
    };
  }

  async uploadStorefrontPaymentProof(
    orderNumber: string,
    dto: UploadStorefrontPaymentProofDto,
  ): Promise<StorefrontOrderView> {
    const cleanNo = orderNumber.trim();
    const orderRow = await this.prisma.withPublicLookupTransaction(cleanNo, async (client) => {
      const res = await client.query<Record<string, unknown>>(
        SELECT_STOREFRONT_ORDER_BY_NUMBER_SQL,
        [cleanNo],
      );
      return res.rows[0] ?? null;
    });

    if (!orderRow) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Nomor pesanan tidak ditemukan.',
      });
    }

    const expectedPhone = normalizeIdPhoneDigits(String(orderRow.customer_phone ?? ''));
    const providedPhone = normalizeIdPhoneDigits(dto.customer_phone);
    if (!expectedPhone || expectedPhone !== providedPhone) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Nomor WhatsApp tidak sesuai dengan data pemesan pesanan ini.',
      });
    }

    const status = String(orderRow.status) as StorefrontOrderStatus;
    if (status !== 'PENDING_PAYMENT') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message:
          'Bukti pembayaran hanya dapat diunggah saat pesanan berstatus Menunggu Pembayaran.',
      });
    }

    const orgId = String(orderRow.organization_id);
    const branchId = String(orderRow.branch_id);
    const orderId = String(orderRow.id);

    // Pra-validasi metode bayar & batas kedaluwarsa sebelum unggah file ke S3
    await this.prisma.withTenantTransaction(orgId, async (client) => {
      const [payRefRes, expRes] = await Promise.all([
        client.query<StorefrontOrderPaymentRefRow>(FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL, [
          orgId,
          orderId,
        ]),
        client.query<{ earliest_expires_at: Date | null }>(
          SELECT_STOREFRONT_ORDER_RESERVATION_EXPIRY_SQL,
          [orgId, orderId],
        ),
      ]);
      const payMeta = payRefRes.rows[0]?.metadata ?? {};
      const payMethodMeta = String(payMeta.payment_method ?? '');
      if (payMethodMeta !== 'QRIS_STATIC') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Unggah bukti pembayaran hanya tersedia untuk pesanan dengan metode QRIS Statis cabang.',
        });
      }
      if (
        isStorefrontOrderPaymentExpired({
          createdAt: String(orderRow.created_at),
          metaExpiresAt: payMeta.expires_at,
          earliestReservationExpiresAt: expRes.rows[0]?.earliest_expires_at ?? null,
        })
      ) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          details: [{ field: 'order_number', code: 'ORDER_EXPIRED' }],
          message: 'Batas waktu pembayaran pesanan telah kedaluwarsa. Silakan buat pesanan baru.',
        });
      }
    });

    const uploaded = await this.showcase.uploadSanitizedImageForPublicMedia({
      orgId,
      folder: 'storefront-payment-proofs',
      dataUrl: dto.data_url,
    });
    const uploadedAt = new Date().toISOString();
    const noteText = dto.note?.trim() || null;

    let updatedView: {
      view: StorefrontOrderView;
      branchTarget: Awaited<ReturnType<AutoNotificationService['findBranchNotifyTargetInTx']>>;
      proofNotifyAllowed: boolean;
      previousProofUrl: string | null;
    };
    try {
      updatedView = await this.prisma.withTenantTransaction(orgId, async (client) => {
        const lockedRes = await client.query<Record<string, unknown>>(
          SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL,
          [orgId, orderId],
        );
        const lockedOrder = lockedRes.rows[0];
        if (!lockedOrder) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Nomor pesanan tidak ditemukan.',
          });
        }
        const lockedExpectedPhone = normalizeIdPhoneDigits(
          String(lockedOrder.customer_phone ?? ''),
        );
        if (!lockedExpectedPhone || lockedExpectedPhone !== providedPhone) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            message: 'Nomor WhatsApp tidak sesuai dengan data pemesan pesanan ini.',
          });
        }
        if (String(lockedOrder.status) !== 'PENDING_PAYMENT') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message:
              'Bukti pembayaran hanya dapat diunggah saat pesanan berstatus Menunggu Pembayaran.',
          });
        }

        const [payRefRes, expRes] = await Promise.all([
          client.query<StorefrontOrderPaymentRefRow>(FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL, [
            orgId,
            orderId,
          ]),
          client.query<{ earliest_expires_at: Date | null }>(
            SELECT_STOREFRONT_ORDER_RESERVATION_EXPIRY_SQL,
            [orgId, orderId],
          ),
        ]);
        const payMeta = payRefRes.rows[0]?.metadata ?? {};
        if (String(payMeta.payment_method ?? '') !== 'QRIS_STATIC') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message:
              'Unggah bukti pembayaran hanya tersedia untuk pesanan dengan metode QRIS Statis cabang.',
          });
        }
        if (
          isStorefrontOrderPaymentExpired({
            createdAt: String(lockedOrder.created_at),
            metaExpiresAt: payMeta.expires_at,
            earliestReservationExpiresAt: expRes.rows[0]?.earliest_expires_at ?? null,
          })
        ) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            details: [{ field: 'order_number', code: 'ORDER_EXPIRED' }],
            message: 'Batas waktu pembayaran pesanan telah kedaluwarsa. Silakan buat pesanan baru.',
          });
        }

        const previousProofUrl =
          typeof payMeta.payment_proof_url === 'string' && payMeta.payment_proof_url.trim()
            ? payMeta.payment_proof_url.trim()
            : null;

        const patchMeta = {
          payment_proof_url: uploaded.signedUrl,
          payment_proof_uploaded_at: uploadedAt,
          payment_proof_note: noteText,
        };
        const merged = await client.query<{ id: string }>(MERGE_STOREFRONT_ORDER_PAYMENT_PROOF_SQL, [
          orgId,
          orderId,
          JSON.stringify(patchMeta),
        ]);
        if (!merged.rows[0]) {
          await client.query(UPSERT_STOREFRONT_ORDER_PAYMENT_REF_SQL, [
            orgId,
            'BRANCH_STATIC',
            orderId,
            `STATIC-${cleanNo}`,
            JSON.stringify({
              order_number: cleanNo,
              payment_method: 'QRIS_STATIC',
              payment_status: 'PENDING',
              mode: 'STATIC',
              amount: String(lockedOrder.total_amount),
              ...patchMeta,
            }),
          ]);
        }

        await client.query(INSERT_SHIPMENT_TRACKING_SQL, [
          orgId,
          orderId,
          'PENDING_PAYMENT',
          'Bukti Pembayaran',
          noteText
            ? `Pembeli mengunggah bukti pembayaran QRIS Statis (${noteText}). Menunggu verifikasi kasir.`
            : 'Pembeli mengunggah bukti pembayaran QRIS Statis. Menunggu verifikasi kasir cabang.',
        ]);

        const branchTarget = await this.autoNotify.findBranchNotifyTargetInTx(
          client,
          orgId,
          branchId,
        );
        const proofStamp = Math.floor(Date.now() / 60_000);
        let proofNotifyAllowed = false;
        if (branchTarget) {
          const msg = `Pembeli pesanan ${cleanNo} telah mengunggah bukti transfer QRIS Statis di ${branchTarget.branch_name}. Mohon segera verifikasi pembayaran di tab Pesanan Online.`;
          let inAppOk = false;
          if (branchTarget.admin_user_id) {
            inAppOk = await this.autoNotify.enqueueInAppInTx(client, {
              organizationId: orgId,
              recipientUserId: branchTarget.admin_user_id,
              subject: `Bukti Bayar ${cleanNo} Diunggah`,
              body: msg,
              idempotencyKey: `auto:branch-proof-inapp:${cleanNo}:${proofStamp}`,
            });
          }
          const waOk = await this.autoNotify.enqueueWhatsappInTx(client, {
            organizationId: orgId,
            recipientUserId: branchTarget.admin_user_id,
            recipientPhone: branchTarget.admin_phone ?? branchTarget.branch_phone,
            subject: `Bukti Bayar ${cleanNo} Diunggah`,
            body: msg,
            idempotencyKey: `auto:branch-proof-wa:${cleanNo}:${proofStamp}`,
          });
          proofNotifyAllowed = inAppOk || waOk;
        }

        const view = await this.loadOrderViewInTx(client, orgId, lockedOrder);
        return { view, branchTarget, proofNotifyAllowed, previousProofUrl };
      });
    } catch (err) {
      await this.storage.deleteObject(uploaded.objectKey);
      throw err;
    }

    if (updatedView.previousProofUrl && updatedView.previousProofUrl !== uploaded.signedUrl) {
      const oldKey = this.showcase.tryExtractObjectKeyFromSignedMediaUrl(
        updatedView.previousProofUrl,
      );
      if (oldKey && oldKey !== uploaded.objectKey && oldKey.startsWith(`org/${orgId}/`)) {
        try {
          await this.storage.deleteObject(oldKey);
        } catch {
          // Best-effort cleanup: kegagalan hapus bukti lama tidak menggagalkan unggahan baru
        }
      }
    }

    if (updatedView.proofNotifyAllowed && updatedView.branchTarget?.admin_email) {
      this.autoNotify.sendBusinessEmailBestEffort({
        to: updatedView.branchTarget.admin_email,
        brandName: updatedView.branchTarget.organization_name,
        brandSubtitle: updatedView.branchTarget.branch_name,
        badge: { text: 'VERIFIKASI BUKTI BAYAR', tone: 'warning' },
        subject: `Verifikasi Bukti Transfer Pesanan ${cleanNo} — ${updatedView.branchTarget.branch_name}`,
        heading: `Bukti pembayaran QRIS Statis telah diunggah`,
        body: `Pembeli pesanan ${cleanNo} mengunggah bukti pembayaran QRIS Statis${noteText ? ` (Catatan: ${noteText})` : ''}. Silakan periksa bukti bayar dan konfirmasi lunas melalui Dashboard Bisnis.`,
        highlightBox: {
          label: 'Nomor Pesanan',
          value: cleanNo,
          hint: 'Menunggu verifikasi pembayaran oleh kasir cabang',
        },
        details: [
          { label: 'Cabang', value: updatedView.branchTarget.branch_name },
          { label: 'Pelanggan', value: updatedView.view.customer_name },
          {
            label: 'Total Pembayaran',
            value: formatEmailIdr(updatedView.view.total_amount),
            emphasize: true,
          },
          ...(noteText ? [{ label: 'Catatan Pembeli', value: noteText }] : []),
        ],
        noticeBox: {
          tone: 'warning',
          title: 'Periksa Mutasi Rekening / QRIS',
          text: 'Pastikan dana telah diterima sebelum mengubah status pesanan menjadi Dibayar (PAID).',
        },
        actionLabel: 'Verifikasi Pembayaran',
        actionUrl: `${this.autoNotify.webBaseUrl}/org/${updatedView.branchTarget.organization_slug}/ecommerce`,
      });
    }

    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'ecommerce.updated',
      title: 'Bukti Pembayaran QRIS Diunggah',
      message: `Pembeli pesanan ${cleanNo} mengunggah bukti pembayaran QRIS Statis. Silakan verifikasi di tab Pesanan.`,
      invalidateKeys: ['ecommerce-orders', 'dashboard'],
    });

    return updatedView.view;
  }

  async createPublicReview(
    dto: CreatePublicReviewDto,
    options?: { fromAuthenticatedPortal?: boolean; portalUserId?: string },
  ): Promise<BranchReviewView> {
    const profile = await this.resolvePublicProfile(dto.org_slug, dto.branch_code);
    return this.prisma.withTenantTransaction(profile.organization_id, async (client) => {
      const refCode = dto.source_reference?.trim().toUpperCase() || null;
      let verifiedSourceType = 'UNVERIFIED_VISITOR';

      if (refCode) {
        const dupRef = await client.query<{ id: string }>(CHECK_DUPLICATE_REVIEW_BY_REF_SQL, [
          profile.organization_id,
          profile.branch_id,
          `%[Ref: ${refCode}]%`,
        ]);
        if (dupRef.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode transaksi ${refCode} sudah pernah digunakan untuk memberikan ulasan di cabang ini.`,
          });
        }

        const orderMatch = await client.query<{ id: string }>(VERIFY_REVIEW_STOREFRONT_ORDER_SQL, [
          profile.organization_id,
          profile.branch_id,
          refCode,
        ]);
        const bookingMatch = orderMatch.rows[0]
          ? null
          : await client.query<{ id: string }>(VERIFY_REVIEW_BOOKING_SQL, [
              profile.organization_id,
              profile.branch_id,
              refCode,
            ]);
        const invoiceMatch =
          orderMatch.rows[0] || bookingMatch?.rows[0]
            ? null
            : await client.query<{ id: string }>(VERIFY_REVIEW_INVOICE_SQL, [
                profile.organization_id,
                profile.branch_id,
                refCode,
              ]);
        const saleMatch =
          orderMatch.rows[0] || bookingMatch?.rows[0] || invoiceMatch?.rows[0]
            ? null
            : await client.query<{ id: string }>(VERIFY_REVIEW_POS_SALE_SQL, [
                profile.organization_id,
                profile.branch_id,
                refCode,
              ]);

        if (orderMatch.rows[0]) {
          verifiedSourceType = 'ONLINE_ORDER';
        } else if (bookingMatch?.rows[0]) {
          verifiedSourceType = 'ONLINE_BOOKING';
        } else if (invoiceMatch?.rows[0] || saleMatch?.rows[0]) {
          verifiedSourceType = 'POS_SALE';
        } else if (
          options?.fromAuthenticatedPortal &&
          options.portalUserId &&
          dto.verified_source_type === 'CLINIC_VISIT'
        ) {
          const visitMatch = await client.query<{ id: string }>(
            VERIFY_PORTAL_USER_CLINIC_VISIT_SQL,
            [profile.organization_id, profile.branch_id, options.portalUserId],
          );
          if (!visitMatch.rows[0]) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message:
                'Tidak ditemukan riwayat kunjungan klinis terverifikasi pada akun Anda untuk cabang ini.',
            });
          }
          verifiedSourceType = 'CLINIC_VISIT';
        } else {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: `Kode transaksi '${refCode}' tidak ditemukan di cabang ini. Periksa kembali nomor pesanan, kode booking, atau nomor struk Anda.`,
          });
        }
      } else if (
        options?.fromAuthenticatedPortal &&
        options.portalUserId &&
        dto.verified_source_type === 'CLINIC_VISIT'
      ) {
        const visitMatch = await client.query<{ id: string }>(VERIFY_PORTAL_USER_CLINIC_VISIT_SQL, [
          profile.organization_id,
          profile.branch_id,
          options.portalUserId,
        ]);
        if (!visitMatch.rows[0]) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message:
              'Tidak ditemukan riwayat kunjungan klinis terverifikasi pada akun Anda untuk cabang ini.',
          });
        }
        const recentVisitor = await client.query<{ id: string }>(CHECK_RECENT_VISITOR_REVIEW_SQL, [
          profile.organization_id,
          profile.branch_id,
          dto.customer_name.trim(),
        ]);
        if (recentVisitor.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Anda baru saja mengirim ulasan untuk cabang ini dalam 24 jam terakhir. Coba lagi besok.',
          });
        }
        verifiedSourceType = 'CLINIC_VISIT';
      } else {
        const recentVisitor = await client.query<{ id: string }>(CHECK_RECENT_VISITOR_REVIEW_SQL, [
          profile.organization_id,
          profile.branch_id,
          dto.customer_name.trim(),
        ]);
        if (recentVisitor.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Anda baru saja mengirim ulasan untuk cabang ini dalam 24 jam terakhir. Sertakan kode transaksi lain atau coba lagi besok.',
          });
        }
      }

      const cleanComment = dto.comment?.trim() || '';
      const commentText = refCode
        ? cleanComment
          ? `${cleanComment} [Ref: ${refCode}]`
          : `[Ref: ${refCode}]`
        : cleanComment || null;

      const res = await client.query<Record<string, unknown>>(INSERT_BRANCH_REVIEW_SQL, [
        profile.organization_id,
        profile.branch_id,
        dto.customer_name.trim(),
        dto.rating,
        commentText,
        verifiedSourceType,
      ]);
      await client.query(REFRESH_BRANCH_RATING_SQL, [profile.organization_id, profile.branch_id]);
      const row = res.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.INTERNAL_SERVER_ERROR,
          code: 'INTERNAL_ERROR',
          message: 'Gagal menyimpan ulasan.',
        });
      }
      return this.mapReviewRow(row);
    });
  }

  async discoverPublicProducts(query: {
    q?: string;
    city?: string;
    lat?: string;
    lng?: string;
    radius_km?: string;
    in_stock_only?: string;
    page?: string;
    page_size?: string;
  }): Promise<PublicGlobalProductView[] | EnvelopedPayload<PublicGlobalProductView[]>> {
    const branches = await this.discoverPublicBranchesList({
      city: query.city,
      ecommerce_only: 'true',
      lat: query.lat,
      lng: query.lng,
      radius_km: query.radius_km,
    });
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 9,
      maxPageSize: 100,
    });
    if (branches.length === 0) {
      return pag.requested ? envelopedPaginated([], 1, pag.pageSize, 0) : [];
    }

    const selectedBranches = branches.slice(0, 40);
    const branchProductsMap = new Map<string, PublicStorefrontCatalogItem[]>();
    const branchQrisMap = new Map<string, boolean>();
    const uncachedByOrg = new Map<string, PublicDirectoryBranchView[]>();
    const uncachedQrisByOrg = new Map<string, PublicDirectoryBranchView[]>();

    // 1. Cek cache Redis per cabang (TTL 90 detik) agar ribuan request tidak membebani PostgreSQL
    await Promise.all(
      selectedBranches.map(async (branch) => {
        const productCacheKey = `org:${branch.organization_id}:public:products:v3:${branch.branch_id}`;
        const qrisCacheKey = `org:${branch.organization_id}:public:qris:v1:${branch.branch_id}`;
        const [cachedProducts, cachedQris] = await Promise.all([
          this.cache.getJson<PublicStorefrontCatalogItem[]>(productCacheKey),
          this.cache.getJson<{ has_qris: boolean }>(qrisCacheKey),
        ]);
        if (cachedProducts) {
          branchProductsMap.set(branch.branch_id, cachedProducts);
        } else {
          const list = uncachedByOrg.get(branch.organization_id) ?? [];
          list.push(branch);
          uncachedByOrg.set(branch.organization_id, list);
        }
        if (cachedQris && typeof cachedQris.has_qris === 'boolean') {
          branchQrisMap.set(branch.branch_id, cachedQris.has_qris);
        } else {
          const qList = uncachedQrisByOrg.get(branch.organization_id) ?? [];
          qList.push(branch);
          uncachedQrisByOrg.set(branch.organization_id, qList);
        }
      }),
    );

    // 2. Untuk cabang yang belum ter-cache, kelompokkan per organisasi lalu fetch paralel (hemat transaksi RLS)
    const orgIdsToLoad = new Set<string>([...uncachedByOrg.keys(), ...uncachedQrisByOrg.keys()]);
    if (orgIdsToLoad.size > 0) {
      await Promise.all(
        Array.from(orgIdsToLoad).map(async (orgId) => {
          const productBranches = uncachedByOrg.get(orgId) ?? [];
          const qrisBranches = uncachedQrisByOrg.get(orgId) ?? [];
          const loaded = await this.prisma.withTenantTransaction(orgId, async (client) => {
            const perBranch: Array<{ branchId: string; rows: PublicStorefrontCatalogItem[] }> = [];
            for (const b of productBranches) {
              const res = await client.query<PublicStorefrontCatalogItem>(
                SELECT_PUBLIC_PRODUCTS_SQL,
                [orgId, b.branch_id],
              );
              perBranch.push({ branchId: b.branch_id, rows: res.rows });
            }
            let qrisRows: BranchQrisAvailabilityRow[] = [];
            if (qrisBranches.length > 0) {
              const qRes = await client.query<BranchQrisAvailabilityRow>(
                SELECT_ORG_BRANCHES_QRIS_AVAILABILITY_SQL,
                [orgId, qrisBranches.map((b) => b.branch_id)],
              );
              qrisRows = qRes.rows;
            }
            return { perBranch, qrisRows };
          });
          const qrisLookup = new Map(loaded.qrisRows.map((r) => [r.branch_id, Boolean(r.has_qris)]));
          await Promise.all([
            ...loaded.perBranch.map(async ({ branchId, rows }) => {
              branchProductsMap.set(branchId, rows);
              await this.cache.setJson(`org:${orgId}:public:products:v3:${branchId}`, rows, 90);
            }),
            ...qrisBranches.map(async (b) => {
              const hasQris = qrisLookup.get(b.branch_id) ?? false;
              branchQrisMap.set(b.branch_id, hasQris);
              await this.cache.setJson(
                `org:${orgId}:public:qris:v1:${b.branch_id}`,
                { has_qris: hasQris },
                90,
              );
            }),
          ]);
        }),
      );
    }

    const keyword = query.q?.trim().toLowerCase();
    const inStockOnly = query.in_stock_only === 'true' || query.in_stock_only === '1';
    const results: PublicGlobalProductView[] = [];

    for (const branch of selectedBranches) {
      const products = branchProductsMap.get(branch.branch_id) ?? [];
      const hasQris = branchQrisMap.get(branch.branch_id) ?? false;
      const supportedCouriers = Array.isArray(branch.supported_couriers)
        ? branch.supported_couriers
        : [];
      for (const p of products) {
        if (inStockOnly && Number(p.available_stock) <= 0) {
          continue;
        }
        if (
          keyword &&
          !p.product_name.toLowerCase().includes(keyword) &&
          !p.variant_name.toLowerCase().includes(keyword) &&
          !p.sku.toLowerCase().includes(keyword)
        ) {
          continue;
        }
        results.push({
          ...p,
          organization_id: branch.organization_id,
          branch_id: branch.branch_id,
          org_slug: branch.org_slug,
          org_name: branch.org_name,
          branch_code: branch.branch_code,
          branch_name: branch.branch_name,
          city: branch.city,
          province: branch.province,
          distance_km: branch.distance_km,
          base_shipping_fee: branch.base_shipping_fee,
          has_qris: hasQris,
          supported_couriers: supportedCouriers,
        });
      }
    }

    results.sort((a, b) => {
      const aReady = Number(a.available_stock) > 0 ? 1 : 0;
      const bReady = Number(b.available_stock) > 0 ? 1 : 0;
      if (aReady !== bReady) return bReady - aReady;
      if (query.lat && query.lng) {
        const distDiff = (a.distance_km ?? 99999) - (b.distance_km ?? 99999);
        if (distDiff !== 0) return distDiff;
      }
      return a.product_name.localeCompare(b.product_name);
    });
    if (!pag.requested) {
      return results.slice(0, 100);
    }
    const { slice, pagination } = paginateArray(results, pag.page, pag.pageSize);
    return { data: slice, meta: { ...pagination } };
  }

  async getPublicRegions(query: {
    province?: string;
    city?: string;
    district?: string;
  }): Promise<PublicRegionHierarchyView> {
    const discovered = await this.discoverPublicBranches({});
    const branches = Array.isArray(discovered) ? discovered : discovered.data;
    const provinces = [
      ...new Set(branches.map((b) => b.province).filter(Boolean) as string[]),
    ].sort();
    const byProv = query.province
      ? branches.filter((b) => (b.province ?? '').toLowerCase() === query.province!.toLowerCase())
      : branches;
    const cities = [...new Set(byProv.map((b) => b.city).filter(Boolean) as string[])].sort();
    const byCity = query.city
      ? byProv.filter((b) => (b.city ?? '').toLowerCase() === query.city!.toLowerCase())
      : byProv;
    const districts = [
      ...new Set(byCity.map((b) => b.district).filter(Boolean) as string[]),
    ].sort();
    const byDist = query.district
      ? byCity.filter((b) => (b.district ?? '').toLowerCase() === query.district!.toLowerCase())
      : byCity;
    const subdistricts = [
      ...new Set(byDist.map((b) => b.subdistrict).filter(Boolean) as string[]),
    ].sort();
    const cityCountMap = new Map<string, PublicRegionCityCount>();
    for (const b of branches) {
      const cityName = b.city?.trim();
      if (!cityName) continue;
      const key = cityName.toLowerCase();
      const existing = cityCountMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        const slug = cityName
          .toLowerCase()
          .normalize('NFKD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
        cityCountMap.set(key, {
          city: cityName,
          slug,
          province: b.province ?? null,
          count: 1,
        });
      }
    }
    const cityCounts = Array.from(cityCountMap.values()).sort(
      (a, b) => b.count - a.count || a.city.localeCompare(b.city),
    );
    return { provinces, cities, districts, subdistricts, city_counts: cityCounts };
  }

  private indonesiaRegionsPopulated = false;

  private async hasIndonesiaRegionsTableData(): Promise<boolean> {
    if (this.indonesiaRegionsPopulated) return true;
    try {
      const check = await this.prisma.queryGlobal<{ populated: boolean }>(
        CHECK_INDONESIA_REGIONS_EXISTS_SQL,
      );
      if (check.rows[0]?.populated) {
        this.indonesiaRegionsPopulated = true;
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  private buildRegionLikePattern(raw: string): string {
    const tokens = raw
      .trim()
      .slice(0, 80)
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 5)
      .map((t) => t.replace(/[\\%_]/g, (ch) => `\\${ch}`));
    return `%${tokens.join('%')}%`;
  }

  private buildRegionPrefixPattern(raw: string): string {
    const firstToken = raw.trim().slice(0, 80).toLowerCase().split(/\s+/)[0] ?? '';
    const escaped = firstToken.replace(/[\\%_]/g, (ch) => `\\${ch}`);
    return `${escaped}%`;
  }

  private formatPostalCodeLabel(row: {
    postal_code: string;
    subdistrict: string;
    district: string;
    city: string;
    subdistrict_count: number;
  }): string {
    const extra = row.subdistrict_count > 1 ? ` (+${row.subdistrict_count - 1} kel.)` : '';
    const area = [row.subdistrict ? `${row.subdistrict}${extra}` : '', row.district, row.city]
      .filter(Boolean)
      .join(', ');
    return area ? `${row.postal_code} — ${area}` : row.postal_code;
  }

  async getIndonesiaRegions(query: {
    level?: string;
    province?: string;
    city?: string;
    district?: string;
    subdistrict?: string;
    q?: string;
    page?: string;
    page_size?: string;
  }) {
    const q = (query.q ?? '').trim();
    const qLower = q.toLowerCase();
    const qLike = q ? this.buildRegionLikePattern(q) : null;
    const qPrefix = q ? this.buildRegionPrefixPattern(q) : null;
    const provinceParam = query.province?.trim() || null;
    const cityParam = query.city?.trim() || null;
    const districtParam = query.district?.trim() || null;
    const subdistrictParam = query.subdistrict?.trim() || null;
    const level = (query.level ?? 'areas').toLowerCase();
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 15,
      maxPageSize: 50,
    });
    const dbReady = await this.hasIndonesiaRegionsTableData();

    if (level === 'provinces') {
      if (dbReady) {
        const countRes = await this.prisma.queryGlobal<{ total: number }>(
          COUNT_INDONESIA_PROVINCES_SQL,
          [qLike],
        );
        const total = Number(countRes.rows[0]?.total ?? 0);
        const meta = buildPaginationMeta(pag.page, pag.pageSize, total);
        const offset = (meta.page - 1) * meta.page_size;
        const dbRes = await this.prisma.queryGlobal<{ name: string }>(
          LIST_INDONESIA_PROVINCES_SQL,
          [qLike, meta.page_size, offset],
        );
        return envelopedPaginated(
          { level: 'provinces', items: dbRes.rows.map((r) => r.name) },
          meta.page,
          meta.page_size,
          total,
        );
      }
      const provinces = Object.keys(INDONESIA_PROVINCES_AND_CITIES)
        .filter((p) => !qLower || p.toLowerCase().includes(qLower))
        .sort();
      const { slice, pagination } = paginateArray(provinces, pag.page, pag.pageSize);
      return envelopedPaginated(
        { level: 'provinces', items: slice },
        pagination.page,
        pagination.page_size,
        pagination.total,
      );
    }

    if (level === 'cities') {
      if (dbReady) {
        const countRes = await this.prisma.queryGlobal<{ total: number }>(
          COUNT_INDONESIA_CITIES_SQL,
          [provinceParam, qLike],
        );
        const total = Number(countRes.rows[0]?.total ?? 0);
        const meta = buildPaginationMeta(pag.page, pag.pageSize, total);
        const offset = (meta.page - 1) * meta.page_size;
        const dbRes = await this.prisma.queryGlobal<{ name: string }>(LIST_INDONESIA_CITIES_SQL, [
          provinceParam,
          qLike,
          meta.page_size,
          offset,
        ]);
        return envelopedPaginated(
          { level: 'cities', items: dbRes.rows.map((r) => r.name) },
          meta.page,
          meta.page_size,
          total,
        );
      }
      const provKey = provinceParam
        ? Object.keys(INDONESIA_PROVINCES_AND_CITIES).find(
            (p) => p.toLowerCase() === provinceParam.toLowerCase(),
          )
        : undefined;
      const pool = provKey
        ? [...(INDONESIA_PROVINCES_AND_CITIES[provKey] ?? [])]
        : Object.values(INDONESIA_PROVINCES_AND_CITIES).flat();
      const cities = [...new Set(pool)]
        .filter((c) => !qLower || c.toLowerCase().includes(qLower))
        .sort();
      const { slice, pagination } = paginateArray(cities, pag.page, pag.pageSize);
      return envelopedPaginated(
        { level: 'cities', items: slice },
        pagination.page,
        pagination.page_size,
        pagination.total,
      );
    }

    if (level === 'districts') {
      if (dbReady) {
        const countRes = await this.prisma.queryGlobal<{ total: number }>(
          COUNT_INDONESIA_DISTRICTS_SQL,
          [provinceParam, cityParam, qLike],
        );
        const total = Number(countRes.rows[0]?.total ?? 0);
        const meta = buildPaginationMeta(pag.page, pag.pageSize, total);
        const offset = (meta.page - 1) * meta.page_size;
        const dbRes = await this.prisma.queryGlobal<{ name: string }>(
          LIST_INDONESIA_DISTRICTS_SQL,
          [provinceParam, cityParam, qLike, meta.page_size, offset],
        );
        return envelopedPaginated(
          { level: 'districts', items: dbRes.rows.map((r) => r.name) },
          meta.page,
          meta.page_size,
          total,
        );
      }
      const cityLower = (cityParam ?? '').toLowerCase();
      const matched = [
        ...new Set(
          INDONESIA_SAMPLE_DISTRICTS.filter(
            (d) =>
              (!cityLower || d.city.toLowerCase() === cityLower) &&
              (!qLower || d.district.toLowerCase().includes(qLower)),
          ).map((d) => d.district),
        ),
      ].sort();
      const { slice, pagination } = paginateArray(matched, pag.page, pag.pageSize);
      return envelopedPaginated(
        { level: 'districts', items: slice },
        pagination.page,
        pagination.page_size,
        pagination.total,
      );
    }

    if (level === 'subdistricts') {
      if (dbReady) {
        const countRes = await this.prisma.queryGlobal<{ total: number }>(
          COUNT_INDONESIA_SUBDISTRICTS_SQL,
          [provinceParam, cityParam, districtParam, qLike],
        );
        const total = Number(countRes.rows[0]?.total ?? 0);
        const meta = buildPaginationMeta(pag.page, pag.pageSize, total);
        const offset = (meta.page - 1) * meta.page_size;
        const dbRes = await this.prisma.queryGlobal<{ name: string; postal_code: string }>(
          LIST_INDONESIA_SUBDISTRICTS_SQL,
          [provinceParam, cityParam, districtParam, qLike, meta.page_size, offset],
        );
        return envelopedPaginated(
          { level: 'subdistricts', items: dbRes.rows },
          meta.page,
          meta.page_size,
          total,
        );
      }
      const cityLower = (cityParam ?? '').toLowerCase();
      const distLower = (districtParam ?? '').toLowerCase();
      const items = INDONESIA_SAMPLE_DISTRICTS.filter(
        (d) =>
          (!cityLower || d.city.toLowerCase() === cityLower) &&
          (!distLower || d.district.toLowerCase() === distLower),
      )
        .flatMap((d) => d.subdistricts)
        .filter((s) => !qLower || s.name.toLowerCase().includes(qLower));
      const { slice, pagination } = paginateArray(items, pag.page, pag.pageSize);
      return envelopedPaginated(
        { level: 'subdistricts', items: slice },
        pagination.page,
        pagination.page_size,
        pagination.total,
      );
    }

    if (level === 'postal_codes') {
      if (dbReady) {
        const hasHierarchyScope = Boolean(provinceParam || cityParam || districtParam);
        const isNumericQuery = /^\d{2,5}$/.test(q);

        if (hasHierarchyScope) {
          const scopedCountRes = await this.prisma.queryGlobal<{ total: number }>(
            COUNT_INDONESIA_POSTAL_CODES_SCOPED_SQL,
            [provinceParam, cityParam, districtParam, qLike, qPrefix],
          );
          const scopedTotal = Number(scopedCountRes.rows[0]?.total ?? 0);
          if (scopedTotal > 0 || !isNumericQuery) {
            const meta = buildPaginationMeta(pag.page, pag.pageSize, scopedTotal);
            const offset = (meta.page - 1) * meta.page_size;
            const scopedRows = await this.prisma.queryGlobal<{
              postal_code: string;
              subdistrict: string;
              district: string;
              city: string;
              province: string;
              subdistrict_count: number;
            }>(LIST_INDONESIA_POSTAL_CODES_SCOPED_SQL, [
              provinceParam,
              cityParam,
              districtParam,
              subdistrictParam,
              qLike,
              qPrefix,
              meta.page_size,
              offset,
            ]);
            return envelopedPaginated(
              {
                level: 'postal_codes',
                items: scopedRows.rows.map((r) => ({
                  postal_code: r.postal_code,
                  label: this.formatPostalCodeLabel(r),
                  subdistrict: r.subdistrict,
                  district: r.district,
                  city: r.city,
                  province: r.province,
                })),
              },
              meta.page,
              meta.page_size,
              scopedTotal,
            );
          }
        }

        const globalCountRes = await this.prisma.queryGlobal<{ total: number }>(
          COUNT_INDONESIA_POSTAL_CODES_GLOBAL_SQL,
          [qLike, qPrefix],
        );
        const globalTotal = Number(globalCountRes.rows[0]?.total ?? 0);
        const meta = buildPaginationMeta(pag.page, pag.pageSize, globalTotal);
        const offset = (meta.page - 1) * meta.page_size;
        const globalRows = await this.prisma.queryGlobal<{
          postal_code: string;
          subdistrict: string;
          district: string;
          city: string;
          province: string;
          subdistrict_count: number;
        }>(LIST_INDONESIA_POSTAL_CODES_GLOBAL_SQL, [qLike, qPrefix, meta.page_size, offset]);
        return envelopedPaginated(
          {
            level: 'postal_codes',
            items: globalRows.rows.map((r) => ({
              postal_code: r.postal_code,
              label: this.formatPostalCodeLabel(r),
              subdistrict: r.subdistrict,
              district: r.district,
              city: r.city,
              province: r.province,
            })),
          },
          meta.page,
          meta.page_size,
          globalTotal,
        );
      }

      const cityLower = (cityParam ?? '').toLowerCase();
      const distLower = (districtParam ?? '').toLowerCase();
      const seenCodes = new Map<
        string,
        {
          postal_code: string;
          label: string;
          subdistrict: string;
          district: string;
          city: string;
          province: string;
        }
      >();
      for (const d of INDONESIA_SAMPLE_DISTRICTS) {
        if (cityLower && d.city.toLowerCase() !== cityLower) continue;
        if (distLower && d.district.toLowerCase() !== distLower) continue;
        for (const s of d.subdistricts) {
          if (!s.postal_code) continue;
          if (
            qLower &&
            !s.postal_code.includes(qLower) &&
            !s.name.toLowerCase().includes(qLower) &&
            !d.district.toLowerCase().includes(qLower)
          ) {
            continue;
          }
          if (!seenCodes.has(s.postal_code)) {
            seenCodes.set(s.postal_code, {
              postal_code: s.postal_code,
              label: `${s.postal_code} — ${s.name}, ${d.district}`,
              subdistrict: s.name,
              district: d.district,
              city: d.city,
              province: d.province,
            });
          }
        }
      }
      const list = Array.from(seenCodes.values()).sort((a, b) =>
        a.postal_code.localeCompare(b.postal_code),
      );
      const { slice, pagination } = paginateArray(list, pag.page, pag.pageSize);
      return envelopedPaginated(
        { level: 'postal_codes', items: slice },
        pagination.page,
        pagination.page_size,
        pagination.total,
      );
    }

    // Default: pencarian area terpadu (Biteship LIVE jika aktif → master PostgreSQL 83.762 kelurahan + kode pos)
    const searchQuery = [districtParam, cityParam, provinceParam, q]
      .filter((part): part is string => Boolean(part && part.trim()))
      .join(' ')
      .trim();

    if (this.courierGateway.isBiteshipConfigured() && searchQuery.length >= 2) {
      const biteshipRes = await this.courierGateway.searchIndonesianAreas(searchQuery);
      if (biteshipRes.source === 'BITESHIP' && biteshipRes.items.length > 0) {
        const { slice, pagination } = paginateArray(biteshipRes.items, pag.page, pag.pageSize);
        return envelopedPaginated(
          { level: 'areas', source: 'BITESHIP' as const, items: slice },
          pagination.page,
          pagination.page_size,
          pagination.total,
        );
      }
    }

    if (dbReady) {
      if (searchQuery.length === 0) {
        const countRes = await this.prisma.queryGlobal<{ total: number }>(
          COUNT_ALL_INDONESIA_AREAS_SQL,
        );
        const total = Number(countRes.rows[0]?.total ?? 0);
        const meta = buildPaginationMeta(pag.page, pag.pageSize, total);
        const offset = (meta.page - 1) * meta.page_size;
        const dbRes = await this.prisma.queryGlobal<{
          subdistrict: string;
          district: string;
          city: string;
          province: string;
          postal_code: string | null;
          label: string;
        }>(BROWSE_INDONESIA_AREAS_SQL, [meta.page_size, offset]);

        const items: IndonesiaRegionAreaEntry[] = dbRes.rows.map((r) => ({
          area_id: null,
          province: r.province,
          city: r.city,
          district: r.district,
          subdistrict: r.subdistrict,
          postal_code: r.postal_code,
          label: r.label,
          source: 'MASTER_ID',
        }));
        return envelopedPaginated(
          { level: 'areas', source: 'MASTER_ID' as const, items },
          meta.page,
          meta.page_size,
          total,
        );
      }

      const isPostal = /^\d{5}$/.test(searchQuery);
      const searchLike = this.buildRegionLikePattern(searchQuery);
      const searchPrefix = this.buildRegionPrefixPattern(searchQuery);
      const countRes = await this.prisma.queryGlobal<{ total: number }>(
        COUNT_SEARCH_INDONESIA_AREAS_SQL,
        [searchQuery, isPostal, searchLike],
      );
      const total = Number(countRes.rows[0]?.total ?? 0);
      const meta = buildPaginationMeta(pag.page, pag.pageSize, total);
      const offset = (meta.page - 1) * meta.page_size;
      const dbRes = await this.prisma.queryGlobal<{
        subdistrict: string;
        district: string;
        city: string;
        province: string;
        postal_code: string | null;
        label: string;
      }>(SEARCH_INDONESIA_AREAS_SQL, [
        searchQuery,
        isPostal,
        searchLike,
        searchPrefix,
        meta.page_size,
        offset,
      ]);

      const items: IndonesiaRegionAreaEntry[] = dbRes.rows.map((r) => ({
        area_id: null,
        province: r.province,
        city: r.city,
        district: r.district,
        subdistrict: r.subdistrict,
        postal_code: r.postal_code,
        label: r.label,
        source: 'MASTER_ID',
      }));
      return envelopedPaginated(
        { level: 'areas', source: 'MASTER_ID' as const, items },
        meta.page,
        meta.page_size,
        total,
      );
    }

    const fallbackAreas = await this.courierGateway.searchIndonesianAreas(searchQuery || q);
    const { slice, pagination } = paginateArray(fallbackAreas.items, pag.page, pag.pageSize);
    return envelopedPaginated(
      { level: 'areas', source: fallbackAreas.source, items: slice },
      pagination.page,
      pagination.page_size,
      pagination.total,
    );
  }

  async listPublicSpecies(): Promise<PublicSpeciesView[]> {
    const res = await this.prisma.queryGlobal<PublicSpeciesRow>(LIST_PUBLIC_SPECIES_SQL);
    return res.rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      breeds: Array.isArray(r.breeds)
        ? r.breeds.filter((b): b is string => typeof b === 'string')
        : [],
    }));
  }

  async quoteCourierShipping(dto: CourierQuoteDto): Promise<CourierQuoteView> {
    const profile = await this.resolvePublicProfile(dto.org_slug, dto.branch_code);
    const normalizedCourier = dto.courier_provider.trim().toUpperCase();
    if (!isCourierAllowedForDeliveryMethod(dto.delivery_method, normalizedCourier)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Kurir tidak sesuai dengan metode pengiriman.',
      });
    }
    const liveQuote =
      dto.delivery_method === 'PICKUP'
        ? null
        : await this.courierGateway.quoteWithBiteship({
            courierProvider: normalizedCourier,
            originLatitude: profile.latitude != null ? Number(profile.latitude) : null,
            originLongitude: profile.longitude != null ? Number(profile.longitude) : null,
            originAreaId: profile.biteship_area_id ?? null,
            originPostalCode: profile.postal_code ?? null,
            destinationLatitude: dto.destination_latitude,
            destinationLongitude: dto.destination_longitude,
            destinationAreaId: dto.destination_area_id ?? null,
            destinationPostalCode: dto.destination_postal_code ?? null,
            weightGrams: dto.weight_grams ?? 1000,
            itemName: `Produk ${profile.branch_name}`,
            itemValue: dto.subtotal_amount ? Number(dto.subtotal_amount) : undefined,
          });

    if (liveQuote) {
      return {
        delivery_method: dto.delivery_method,
        courier_provider: dto.courier_provider,
        base_shipping_fee: liveQuote.price.toFixed(4),
        courier_surcharge: '0.0000',
        distance_fee: '0.0000',
        total_shipping_fee: liveQuote.price.toFixed(4),
        eta_label: liveQuote.etaLabel,
        mode: 'LIVE',
      };
    }

    const parsedQuoteCourier = this.courierGateway.parseCourierProvider(normalizedCourier);
    const baseFee = dto.delivery_method === 'PICKUP' ? 0 : Number(profile.base_shipping_fee);
    const surcharge = resolveCourierFallbackSurchargeIdr(normalizedCourier);
    let distanceKm = 3;
    let hasMeasuredDistance = false;
    if (dto.distance_km !== undefined && Number.isFinite(dto.distance_km)) {
      distanceKm = dto.distance_km;
      hasMeasuredDistance = true;
    } else if (
      profile.latitude != null &&
      profile.longitude != null &&
      dto.destination_latitude != null &&
      dto.destination_longitude != null
    ) {
      const originLat = Number(profile.latitude);
      const originLng = Number(profile.longitude);
      if (
        Number.isFinite(originLat) &&
        Number.isFinite(originLng) &&
        Number.isFinite(dto.destination_latitude) &&
        Number.isFinite(dto.destination_longitude)
      ) {
        distanceKm = haversineDistanceKm(
          originLat,
          originLng,
          dto.destination_latitude,
          dto.destination_longitude,
        );
        hasMeasuredDistance = true;
      }
    }

    if (
      (dto.delivery_method === 'BRANCH_COURIER' || normalizedCourier === 'BRANCH_DRIVER') &&
      profile.delivery_radius_km !== null
    ) {
      const maxRadiusKm = Number(profile.delivery_radius_km);
      if (
        Number.isFinite(maxRadiusKm) &&
        maxRadiusKm > 0 &&
        hasMeasuredDistance &&
        distanceKm > maxRadiusKm
      ) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          details: [{ field: 'delivery_method', code: 'OUT_OF_DELIVERY_RADIUS' }],
          message: `Alamat tujuan (${distanceKm} km) berada di luar radius jangkauan kurir cabang (maks ${maxRadiusKm} km). Pilih kurir pihak ketiga seperti Gojek/Grab/SiCepat.`,
        });
      }
    }

    const extraKm = Math.max(0, Math.ceil(distanceKm) - 3);
    const isInstantCourier =
      parsedQuoteCourier.baseProvider === 'GOJEK' || parsedQuoteCourier.baseProvider === 'GRAB';
    const distanceFee =
      dto.delivery_method === 'PICKUP'
        ? 0
        : isInstantCourier
          ? extraKm * (parsedQuoteCourier.serviceCode === 'instant_car' ? 4000 : 2500)
          : normalizedCourier === 'BRANCH_DRIVER'
            ? extraKm * 1500
            : Math.max(0, Math.ceil((dto.weight_grams ?? 1000) / 1000) - 1) * 8000;
    const total = baseFee + surcharge + distanceFee;
    const etaMap: Record<string, string> = {
      SELF_PICKUP: 'Siap diambil 30 menit',
      BRANCH_DRIVER: '1–3 jam (kurir cabang)',
      GOSEND: '1–3 jam (Instant)',
      GOJEK: '1–3 jam (Instant)',
      GOJEK__INSTANT: '1–3 jam',
      GOJEK__SAME_DAY: '6–8 jam',
      GRABEXPRESS: '1–3 jam (Instant)',
      GRAB: '1–3 jam (Instant)',
      GRAB__INSTANT: '1–3 jam',
      GRAB__SAME_DAY: '6–8 jam',
      GRAB__INSTANT_CAR: '1–3 jam',
      SICEPAT__REG: '2–3 hari',
      SICEPAT__BEST: '1 hari',
      SICEPAT__GOKIL: '3–4 hari',
      SICEPAT__HALU: '2–3 hari',
      JNE: '1–3 hari kerja',
      JNT: '1–3 hari kerja',
      SICEPAT: '1–2 hari kerja',
    };
    return {
      delivery_method: dto.delivery_method,
      courier_provider: normalizedCourier,
      base_shipping_fee: baseFee.toFixed(4),
      courier_surcharge: surcharge.toFixed(4),
      distance_fee: distanceFee.toFixed(4),
      total_shipping_fee: total.toFixed(4),
      eta_label: etaMap[normalizedCourier] ?? '1–2 hari kerja',
      mode: 'ESTIMATED',
    };
  }

  async dispatchOrderCourier(
    auth: AuthContext,
    orderId: string,
    dto: DispatchCourierDto,
    correlationId: string,
  ): Promise<StorefrontOrderView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const loaded = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(SELECT_STOREFRONT_ORDER_BY_ID_SQL, [
        orgId,
        orderId,
      ]);
      const row = res.rows[0] ?? null;
      if (!row) return null;
      const itemsRes = await client.query<StorefrontOrderItemView>(SELECT_STOREFRONT_ITEMS_SQL, [
        orgId,
        orderId,
      ]);
      return { orderRow: row, items: itemsRes.rows };
    });
    const orderRow = loaded?.orderRow ?? null;
    if (!orderRow || String(orderRow.branch_id) !== branchId) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pesanan tidak ditemukan.',
      });
    }
    const orderStatus = String(orderRow.status) as StorefrontOrderStatus;
    const deliveryMethod = String(orderRow.delivery_method);
    if (deliveryMethod === 'PICKUP') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_STATE_TRANSITION',
        message: 'Pesanan Ambil di Toko tidak memerlukan pemesanan kurir pengiriman.',
      });
    }
    if (orderStatus !== 'PACKING') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_STATE_TRANSITION',
        message:
          orderStatus === 'SHIPPED' || orderStatus === 'COMPLETED'
            ? 'Pesanan ini sudah dikirim atau selesai.'
            : 'Kemas pesanan terlebih dahulu (status Sedang Dikemas) sebelum memesan kurir & mengirim.',
      });
    }

    const provider = String(orderRow.courier_provider) as CourierProvider;

    let generatedAwb = dto.tracking_number?.trim() || '';
    let dispatchSource = 'Resi Manual';
    if (!generatedAwb) {
      if (deliveryMethod === 'BRANCH_COURIER') {
        generatedAwb = `KUR-${Date.now().toString(36).toUpperCase()}-${String(orderRow.order_number).slice(-4)}`;
        dispatchSource = 'Kurir Internal Cabang';
      } else {
        const profile = await this.getBranchPublicProfile(auth).catch(() => null);
        const originName = profile?.branch_name?.trim() || '';
        const originPhone = profile?.phone?.trim() || '';
        const originAddress = profile?.address?.trim() || '';
        const destinationAddress = String(orderRow.shipping_address ?? '').trim();

        if (!originName || !originPhone || !originAddress) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            details: [{ field: 'branch_profile', code: 'BRANCH_ORIGIN_PROFILE_INCOMPLETE' }],
            message:
              'Lengkapi nama, nomor telepon, dan alamat cabang di Pengaturan Cabang terlebih dahulu sebelum memesan kurir otomatis Biteship.',
          });
        }
        if (!destinationAddress) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            details: [{ field: 'shipping_address', code: 'DESTINATION_ADDRESS_REQUIRED' }],
            message:
              'Alamat tujuan pengiriman pesanan kosong; lengkapi alamat pengiriman sebelum memesan kurir Biteship.',
          });
        }

        const shipmentItems = (loaded?.items ?? []).map((item) => ({
          name: item.product_name,
          value: Math.max(1000, Math.round(Number(item.unit_price || 0))),
          weight: 500,
          quantity: Math.max(1, Math.round(Number(item.quantity || 1))),
        }));
        const fallbackOrderValue = Math.max(
          1000,
          Math.round(Number(orderRow.subtotal_amount || orderRow.total_amount || 0)),
        );
        const liveShipment = await this.courierGateway.createBiteshipShipment({
          orderNumber: String(orderRow.order_number),
          courierProvider: provider,
          originName,
          originPhone,
          originAddress,
          originAreaId: profile?.biteship_area_id ?? null,
          originPostalCode: profile?.postal_code ?? null,
          originLatitude: profile?.latitude != null ? Number(profile.latitude) : null,
          originLongitude: profile?.longitude != null ? Number(profile.longitude) : null,
          destinationName: String(orderRow.customer_name),
          destinationPhone: String(orderRow.customer_phone),
          destinationAddress,
          destinationAreaId: orderRow.destination_biteship_area_id
            ? String(orderRow.destination_biteship_area_id)
            : null,
          destinationPostalCode: orderRow.destination_postal_code
            ? String(orderRow.destination_postal_code)
            : null,
          destinationLatitude:
            orderRow.destination_latitude != null ? Number(orderRow.destination_latitude) : null,
          destinationLongitude:
            orderRow.destination_longitude != null ? Number(orderRow.destination_longitude) : null,
          pickupNotes: dto.pickup_notes,
          fallbackOrderValue,
          items: shipmentItems,
        });
        if (!liveShipment) {
          throw new DomainException({
            status: HttpStatus.BAD_GATEWAY,
            code: 'DEPENDENCY_UNAVAILABLE',
            details: [{ field: 'courier_provider', code: 'COURIER_BOOKING_FAILED' }],
            message:
              'Gagal memesan kurir otomatis ke Biteship. Coba lagi beberapa saat atau gunakan input resi manual.',
          });
        }
        generatedAwb = liveShipment.trackingNumber;
        dispatchSource = 'Biteship LIVE';
      }
    }

    return this.advanceStorefrontOrder(
      auth,
      orderId,
      {
        status: 'SHIPPED',
        tracking_number: generatedAwb,
        location_note: `Pickup ${provider} (${dispatchSource})`,
        description:
          dto.pickup_notes?.trim() ||
          `Paket diserahkan ke kurir ${provider} (${dispatchSource}) dengan nomor resi ${generatedAwb}.`,
      },
      correlationId,
    );
  }

  async handleBiteshipWebhook(
    payload: BiteshipWebhookPayload | undefined,
    meta: { rawBody?: Buffer; biteshipSignature?: string },
    queryToken?: string,
  ): Promise<{ status: string; order_number?: string }> {
    // Biteship Dashboard mengirimkan probe registrasi POST dengan body kosong ("" atau "{}")
    // tanpa header tanda tangan dan mewajibkan 200 OK agar URL webhook bisa didaftarkan.
    // Probe kosong tidak membaca/mengubah data apa pun; setiap payload non-kosong tetap
    // diverifikasi fail-closed via ?token=<BITESHIP_WEBHOOK_SECRET> atau x-biteship-signature (HIGH-10).
    const trimmedRaw = (meta.rawBody ? meta.rawBody.toString('utf8') : '').trim();
    const isEmptyPayload =
      payload == null ||
      (typeof payload === 'object' &&
        !Array.isArray(payload) &&
        Object.keys(payload).length === 0);
    if (isEmptyPayload && (trimmedRaw === '' || trimmedRaw === '{}')) {
      return { status: 'WEBHOOK_VERIFIED' };
    }

    const rawBody = meta.rawBody ? meta.rawBody.toString('utf8') : JSON.stringify(payload ?? {});
    if (!this.courierGateway.verifyBiteshipWebhook(rawBody, meta.biteshipSignature, queryToken)) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Tanda tangan webhook Biteship tidak valid.',
      });
    }

    const waybillId = payload?.courier_waybill_id?.trim() || '';
    const trackingId = payload?.courier_tracking_id?.trim() || '';
    const biteshipOrderId = payload?.order_id?.trim() || '';
    const candidateRefs = [...new Set([waybillId, trackingId, biteshipOrderId].filter(Boolean))];
    if (candidateRefs.length === 0) {
      return { status: 'IGNORED_NO_TRACKING_REF' };
    }
    const preferredTrackingRef = waybillId || trackingId || biteshipOrderId;

    const rawStatus = (payload?.status ?? '').trim().toLowerCase();
    const mappedStatus: StorefrontOrderStatus | null =
      rawStatus === 'delivered'
        ? 'COMPLETED'
        : ['picked', 'picking_up', 'dropping_off', 'on_hold', 'confirmed', 'allocated'].includes(
              rawStatus,
            )
          ? 'SHIPPED'
          : ['cancelled', 'rejected', 'disposed', 'returned'].includes(rawStatus)
            ? 'CANCELLED'
            : null;

    const orgsRes = await this.prisma.queryGlobal<OrgIdRow>(
      LIST_ALL_ACTIVE_ORGS_FOR_SHIPPING_WEBHOOK_SQL,
    );

    for (const org of orgsRes.rows) {
      let postCommitEvent: {
        organizationId: string;
        branchId: string;
        title: string;
        message: string;
      } | null = null;

      const matched = await this.prisma.withTenantTransaction(org.id, async (client) => {
        const ordRes = await client.query<Record<string, unknown>>(
          FIND_STOREFRONT_ORDER_BY_TRACKING_SQL,
          [org.id, candidateRefs],
        );
        const order = ordRes.rows[0];
        if (!order) return null;

        const orderId = String(order.id);
        const branchId = String(order.branch_id);
        const orderNumber = String(order.order_number);
        const currentStatus = String(order.status) as StorefrontOrderStatus;
        const currentTracking = order.tracking_number ? String(order.tracking_number).trim() : '';

        if (currentStatus === 'COMPLETED' || currentStatus === 'CANCELLED') {
          return { status: 'IGNORED_TERMINAL_ORDER', order_number: orderNumber };
        }

        const nextStatus = mappedStatus ?? currentStatus;
        const statusChanged = Boolean(mappedStatus && mappedStatus !== currentStatus);
        const shouldUpdateWaybill = Boolean(waybillId && waybillId !== currentTracking);
        const displayTrackingRef = waybillId || currentTracking || preferredTrackingRef;

        if (statusChanged || shouldUpdateWaybill) {
          await client.query(ADVANCE_STOREFRONT_ORDER_UPDATE_STOREFRONT_ORDERS_SQL, [
            org.id,
            orderId,
            nextStatus,
            shouldUpdateWaybill ? waybillId : null,
          ]);
        }

        if (statusChanged && mappedStatus === 'CANCELLED') {
          await client.query(ADVANCE_STOREFRONT_ORDER_UPDATE_STOCK_RESERVATIONS_SQL, [
            org.id,
            orderId,
          ]);
          await this.reverseConsumedStorefrontStockInTx(client, {
            orgId: org.id,
            branchId,
            orderId,
            orderNumber,
            actorUserId: null,
          });
          if (order.voucher_id) {
            await client.query(DECREMENT_PROMO_VOUCHER_USAGE_SQL, [
              org.id,
              String(order.voucher_id),
            ]);
          }
          if (order.invoice_id) {
            const invRes = await client.query<StorefrontLinkedInvoiceRow>(
              SELECT_STOREFRONT_LINKED_INVOICE_FOR_UPDATE_SQL,
              [org.id, String(order.invoice_id)],
            );
            const inv = invRes.rows[0];
            if (inv) {
              const saleActorRes = await client.query<{ created_by: string }>(
                FIND_STOREFRONT_SALE_MOVEMENT_ACTOR_SQL,
                [org.id, orderId],
              );
              let fallbackActorId = saleActorRes.rows[0]?.created_by ?? null;
              if (!fallbackActorId) {
                const memberRes = await client.query<{ user_id: string }>(
                  FIND_ORG_FALLBACK_ACTOR_USER_SQL,
                  [org.id],
                );
                fallbackActorId = memberRes.rows[0]?.user_id ?? null;
              }

              if (inv.status === 'ISSUED' || inv.status === 'DRAFT') {
                await client.query(VOID_STOREFRONT_INVOICE_SQL, [
                  org.id,
                  inv.id,
                  fallbackActorId,
                  `Pembatalan otomatis akibat kurir membatalkan/mengembalikan pesanan ${orderNumber}`,
                ]);
                await client.query(RELEASE_STOREFRONT_INVOICE_LINE_CLAIMS_SQL, [org.id, inv.id]);
                await this.audit.recordInTx(client, {
                  organizationId: org.id,
                  branchId,
                  actorType: 'WEBHOOK',
                  actorUserId: fallbackActorId ?? undefined,
                  action: 'STOREFRONT_INVOICE_VOIDED_BY_COURIER_CANCEL',
                  resourceType: 'Invoice',
                  resourceId: inv.id,
                  outcome: 'SUCCESS',
                  metadata: {
                    order_id: orderId,
                    order_number: orderNumber,
                    invoice_number: inv.invoice_number,
                  },
                });
              } else if (inv.status === 'PAID' || inv.status === 'PARTIALLY_PAID') {
                const grandScaled = parseMoneyScaled(inv.grand_total);
                const creditedScaled = parseMoneyScaled(inv.amount_credited);
                const remainingCreditScaled =
                  grandScaled > creditedScaled ? grandScaled - creditedScaled : 0n;
                if (remainingCreditScaled > 0n && fallbackActorId) {
                  const creditAmount = formatMoneyScaled(remainingCreditScaled);
                  const cnSeq = await this.sequences.nextInTx(client, {
                    organizationId: org.id,
                    branchId,
                    documentType: 'CREDIT_NOTE',
                    periodKey: this.sequences.currentYearMonthPeriod(),
                    prefix: 'CN',
                  });
                  const reason = `Pengembalian/pembatalan pengiriman kurir untuk pesanan ${orderNumber}`;
                  const cnIns = await client.query<{ id: string }>(
                    INSERT_STOREFRONT_CREDIT_NOTE_SQL,
                    [
                      org.id,
                      branchId,
                      inv.id,
                      inv.customer_id,
                      cnSeq.formattedCode,
                      inv.currency_code,
                      creditAmount,
                      reason,
                      fallbackActorId,
                    ],
                  );
                  const creditNoteId = cnIns.rows[0]?.id;
                  if (creditNoteId) {
                    await client.query(INSERT_STOREFRONT_CREDIT_NOTE_LINE_SQL, [
                      org.id,
                      creditNoteId,
                      `Reversal pesanan toko online ${orderNumber} (${inv.invoice_number})`,
                      creditAmount,
                    ]);
                    await client.query(INCREMENT_INVOICE_CREDITED_AMOUNT_SQL, [
                      org.id,
                      inv.id,
                      creditAmount,
                    ]);
                    await this.audit.recordInTx(client, {
                      organizationId: org.id,
                      branchId,
                      actorType: 'WEBHOOK',
                      actorUserId: fallbackActorId,
                      action: 'STOREFRONT_CREDIT_NOTE_ISSUED_BY_COURIER_CANCEL',
                      resourceType: 'CreditNote',
                      resourceId: creditNoteId,
                      outcome: 'SUCCESS',
                      metadata: {
                        order_id: orderId,
                        order_number: orderNumber,
                        invoice_id: inv.id,
                        invoice_number: inv.invoice_number,
                        credit_note_number: cnSeq.formattedCode,
                        amount: creditAmount,
                      },
                    });
                  }
                }
              }
            }
          }
        }

        const biteshipLabelMap: Record<string, string> = {
          COMPLETED: 'Diterima',
          SHIPPED: 'Dalam Pengiriman',
          CANCELLED: 'Dibatalkan',
          PACKING: 'Sedang Dikemas',
          PAID: 'Dibayar',
          PENDING_PAYMENT: 'Menunggu Pembayaran',
          READY_FOR_PICKUP: 'Siap Diambil',
        };
        const desc =
          payload?.note?.trim() ||
          `Update kurir Biteship: ${biteshipLabelMap[nextStatus] ?? 'Dalam Proses'}.`;
        await client.query(INSERT_SHIPMENT_TRACKING_SQL, [
          org.id,
          orderId,
          nextStatus,
          'Biteship Tracking',
          desc,
        ]);

        let customerEmailJob: TransactionalEmailParams | null = null;
        const custName = String(order.customer_name ?? 'Pelanggan');
        const custEmail = order.customer_email ? String(order.customer_email) : null;
        const branchName = String(order.branch_name ?? '').trim() || 'Toko';

        if (mappedStatus === 'COMPLETED') {
          const deliveredMsg = `Halo ${custName}, pesanan ${orderNumber} (Resi ${displayTrackingRef}) telah berstatus Diterima oleh kurir. Terima kasih telah berbelanja di ${branchName}!`;
          await this.autoNotify.enqueueWhatsappInTx(client, {
            organizationId: org.id,
            recipientPhone: String(order.customer_phone ?? ''),
            subject: `Pesanan ${orderNumber} Telah Diterima`,
            body: deliveredMsg,
            idempotencyKey: `auto:biteship-delivered:${orderId}`,
          });
          if (custEmail) {
            customerEmailJob = {
              to: custEmail,
              brandName: branchName,
              brandSubtitle: 'Pembaruan Pengiriman Kurir',
              badge: { text: 'PAKET DITERIMA', tone: 'forest' },
              subject: `Pesanan ${orderNumber} Telah Diterima — ${branchName}`,
              heading: `Paket pesanan ${orderNumber} sudah tiba`,
              body: deliveredMsg,
              highlightBox: {
                label: 'Nomor Resi Kurir',
                value: displayTrackingRef,
                hint: `Pesanan ${orderNumber} · Status: Selesai Diterima`,
              },
              details: [
                { label: 'Nomor Pesanan', value: orderNumber },
                { label: 'Penerima', value: custName },
                { label: 'Toko / Cabang', value: branchName },
                { label: 'Status Pengiriman', value: 'Diterima', emphasize: true },
              ],
              noticeBox: {
                tone: 'forest',
                title: 'Terima Kasih Telah Berbelanja',
                text: 'Semoga produk bermanfaat untuk anabul Anda. Jangan ragu berbagi ulasan melalui Portal Anabul!',
              },
            };
          }
        } else if (mappedStatus === 'CANCELLED') {
          const cancelMsg = `Halo ${custName}, pengiriman pesanan ${orderNumber} (Resi ${displayTrackingRef}) dibatalkan/dikembalikan oleh kurir. Silakan hubungi ${branchName} untuk bantuan lebih lanjut.`;
          await this.autoNotify.enqueueWhatsappInTx(client, {
            organizationId: org.id,
            recipientPhone: String(order.customer_phone ?? ''),
            subject: `Pengiriman Pesanan ${orderNumber} Dibatalkan`,
            body: cancelMsg,
            idempotencyKey: `auto:biteship-cancelled:${orderId}`,
          });
          if (custEmail) {
            customerEmailJob = {
              to: custEmail,
              brandName: branchName,
              brandSubtitle: 'Pembaruan Pengiriman Kurir',
              badge: { text: 'PENGIRIMAN DIBATALKAN', tone: 'danger' },
              subject: `Pengiriman Pesanan ${orderNumber} Dibatalkan — ${branchName}`,
              heading: `Pengiriman pesanan ${orderNumber} dibatalkan kurir`,
              body: cancelMsg,
              highlightBox: {
                label: 'Nomor Resi Kurir',
                value: displayTrackingRef,
                hint: `Pesanan ${orderNumber} · Dibatalkan / Dikembalikan`,
              },
              details: [
                { label: 'Nomor Pesanan', value: orderNumber },
                { label: 'Pelanggan', value: custName },
                { label: 'Toko / Cabang', value: branchName },
                {
                  label: 'Status Pengiriman',
                  value: 'Dibatalkan / Dikembalikan Kurir',
                  emphasize: true,
                },
              ],
              noticeBox: {
                tone: 'warning',
                title: 'Butuh Bantuan Pengiriman?',
                text: `Hubungi tim ${branchName} melalui menu Chat di Portal Anabul untuk penjadwalan ulang atau informasi pengembalian dana.`,
              },
            };
          }
        }

        postCommitEvent = {
          organizationId: org.id,
          branchId,
          title: `Update Kurir ${orderNumber}`,
          message: desc,
        };

        return { status: 'PROCESSED', order_number: orderNumber, customerEmailJob };
      });

      if (matched) {
        if ('customerEmailJob' in matched && matched.customerEmailJob) {
          this.autoNotify.sendCustomerEmailBestEffort(matched.customerEmailJob);
        }
        if (postCommitEvent) {
          const ev = postCommitEvent as {
            organizationId: string;
            branchId: string;
            title: string;
            message: string;
          };
          this.realtime.publishBranchEvent({
            organizationId: ev.organizationId,
            branchId: ev.branchId,
            eventType: 'ecommerce.updated',
            title: ev.title,
            message: ev.message,
            invalidateKeys: ['ecommerce-orders'],
          });
        }
        return matched;
      }
    }

    return { status: 'ORDER_NOT_FOUND' };
  }

  async convertOnlineBookingToAppointment(
    auth: AuthContext,
    bookingId: string,
    correlationId: string,
  ): Promise<ConvertBookingResultView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const converted = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const bookingRes = await client.query<Record<string, unknown>>(
        CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_PUBLIC_BOOKING_REQUESTS_SQL,
        [orgId, bookingId],
      );
      const booking = bookingRes.rows[0];
      if (!booking || String(booking.branch_id) !== branchId) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Permintaan booking online tidak ditemukan.',
        });
      }
      if (String(booking.status) === 'CONVERTED' || String(booking.status) === 'REJECTED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Booking ini sudah dikonversi atau ditolak sebelumnya.',
        });
      }
      const depositStatus = String(
        booking.deposit_status ?? 'NOT_REQUIRED',
      ) as PublicBookingDepositStatus;
      if (depositStatus === 'PENDING') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          details: [{ field: 'deposit_status', code: 'DEPOSIT_REQUIRED' }],
          message:
            'Verifikasi pembayaran DP terlebih dahulu sebelum mengonversi booking ke jadwal.',
        });
      }

      // 1. Cari atau buat Customer berdasarkan nomor telepon (+ auto-link verified portal_user_id)
      const custPhone = String(booking.customer_phone).trim();
      const custPhoneNormalized = normalizeIndonesianPhone(custPhone);
      const custEmail = booking.customer_email
        ? String(booking.customer_email).trim().toLowerCase()
        : null;

      let matchedPortalUserId: string | null = null;
      if (custEmail || custPhoneNormalized) {
        const verifiedUsers = await client.query<{ id: string }>(
          ECOMMERCE_FIND_VERIFIED_PORTAL_USERS_SQL,
          [custEmail, custPhoneNormalized],
        );
        if (verifiedUsers.rows.length === 1) {
          matchedPortalUserId = verifiedUsers.rows[0]!.id;
        }
      }

      const existingCust = await client.query<{ id: string; portal_user_id: string | null }>(
        CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_CUSTOMERS_SQL,
        [orgId, custPhone, custPhoneNormalized],
      );
      let customerId = existingCust.rows[0]?.id;
      let customerPortalUserId = existingCust.rows[0]?.portal_user_id ?? null;
      if (!customerId) {
        const custCode = `CUS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const createdCust = await client.query<CreatePublicStorefrontOrderQueryRow4>(
          CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_CUSTOMERS_SQL,
          [
            orgId,
            custCode,
            String(booking.customer_name),
            custPhone,
            custEmail,
            matchedPortalUserId,
          ],
        );
        customerId = createdCust.rows[0]!.id;
        customerPortalUserId = matchedPortalUserId;
      } else if (!customerPortalUserId && matchedPortalUserId) {
        await client.query(CONVERT_ONLINE_BOOKING_LINK_CUSTOMER_PORTAL_USER_SQL, [
          orgId,
          customerId,
          matchedPortalUserId,
        ]);
        customerPortalUserId = matchedPortalUserId;
      }

      // 2. Cari spesies & buat/temukan Pet + PetOwner (+ link user_pet_id bila valid)
      let validBookingUserPetId: string | null = null;
      if (booking.user_pet_id) {
        const upRes = await client.query<{ id: string; owner_user_id: string }>(
          VERIFY_ACTIVE_USER_PET_SQL,
          [String(booking.user_pet_id)],
        );
        const up = upRes.rows[0];
        if (up && (!customerPortalUserId || customerPortalUserId === up.owner_user_id)) {
          validBookingUserPetId = up.id;
        }
      }

      const speciesRes = await client.query<CreatePublicStorefrontOrderQueryRow4>(
        CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_SPECIES_SQL,
        [String(booking.species_label)],
      );
      let speciesId = speciesRes.rows[0]?.id;
      if (!speciesId) {
        const fallbackSp = await client.query<CreatePublicStorefrontOrderQueryRow4>(
          CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_SPECIES_2_SQL,
        );
        speciesId = fallbackSp.rows[0]?.id;
      }
      if (!speciesId) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Katalog spesies belum tersedia.',
        });
      }

      const existingPet = await client.query<{ id: string; user_pet_id: string | null }>(
        CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_PETS_SQL,
        [orgId, customerId, String(booking.pet_name), validBookingUserPetId],
      );
      let petId = existingPet.rows[0]?.id;
      if (!petId) {
        const createdPet = await client.query<CreatePublicStorefrontOrderQueryRow4>(
          CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_PETS_SQL,
          [orgId, speciesId, String(booking.pet_name), validBookingUserPetId],
        );
        petId = createdPet.rows[0]!.id;
        await client.query(CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_PET_OWNERS_SQL, [
          orgId,
          petId,
          customerId,
        ]);
      } else if (validBookingUserPetId && !existingPet.rows[0]?.user_pet_id) {
        await client.query(CONVERT_ONLINE_BOOKING_LINK_PET_USER_PET_SQL, [
          orgId,
          petId,
          validBookingUserPetId,
        ]);
      }

      // 3. Tentukan target jadwal (Antrean Grooming vs Janji Temu Klinik)
      let serviceCategory = 'CONSULTATION';
      let durationMinutes = 30;
      let servicePrice = String(booking.service_price_snapshot ?? '0.0000');
      if (booking.service_id) {
        const svcRes = await client.query<ConvertOnlineBookingToAppointmentQueryRow>(
          CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_SERVICES_SQL,
          [orgId, String(booking.service_id)],
        );
        if (svcRes.rows[0]) {
          serviceCategory = String(svcRes.rows[0].category ?? 'CONSULTATION').toUpperCase();
          durationMinutes = Math.max(15, Number(svcRes.rows[0].duration_minutes));
          servicePrice = svcRes.rows[0].base_price;
        }
      }

      const depositPaidAmount = String(booking.deposit_paid_amount ?? '0.0000');
      const hasDepositPaid = Number(depositPaidAmount) > 0;
      const startsAt = new Date(String(booking.requested_start_at));
      const endsAt = new Date(startsAt.getTime() + durationMinutes * 60_000);
      const convertedNotes = `Dikonversi dari Booking Online ${String(booking.booking_code)}${booking.voucher_code ? ` · Klaim Promo: ${String(booking.voucher_code)}` : ''}${hasDepositPaid ? ` · DP Lunas Rp ${Math.round(Number(depositPaidAmount)).toLocaleString('id-ID')}` : ''}${booking.notes ? ` — ${String(booking.notes)}` : ''}`;

      if (booking.service_id && serviceCategory === 'GROOMING') {
        await validateGroomingScheduleInTx(client, {
          orgId,
          branchId,
          customerId,
          petId,
          serviceId: String(booking.service_id),
          stationResourceId: null,
          groomerUserId: null,
          scheduledStartsAt: startsAt.toISOString(),
          scheduledEndsAt: endsAt.toISOString(),
        });

        const groomingRes = await client.query<CreatePublicStorefrontOrderQueryRow4>(
          CONVERT_ONLINE_BOOKING_INSERT_GROOMING_BOOKING_SQL,
          [
            orgId,
            branchId,
            customerId,
            petId,
            String(booking.service_id),
            startsAt.toISOString(),
            endsAt.toISOString(),
            convertedNotes,
            depositPaidAmount,
          ],
        );
        const groomingBookingId = groomingRes.rows[0]!.id;

        const updatedRes = await client.query<Record<string, unknown>>(
          CONVERT_ONLINE_BOOKING_UPDATE_GROOMING_SQL,
          [orgId, bookingId, groomingBookingId],
        );

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorType: 'USER',
          actorUserId: auth.userId,
          action: 'ONLINE_BOOKING_CONVERTED_TO_GROOMING',
          resourceType: 'PublicBookingRequest',
          resourceId: bookingId,
          outcome: 'SUCCESS',
          correlationId,
          metadata: {
            grooming_booking_id: groomingBookingId,
            customer_id: customerId,
            pet_id: petId,
            deposit_paid_amount: depositPaidAmount,
          },
        });

        return {
          booking_id: bookingId,
          booking: this.mapBookingRow(updatedRes.rows[0]!),
          converted_target: 'GROOMING' as const,
          appointment_id: null,
          grooming_booking_id: groomingBookingId,
          customer_id: customerId,
          pet_id: petId,
        };
      }

      const apptRes = await client.query<CreatePublicStorefrontOrderQueryRow4>(
        CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_APPOINTMENTS_SQL,
        [
          orgId,
          branchId,
          petId,
          startsAt.toISOString(),
          endsAt.toISOString(),
          String(booking.service_name_snapshot),
          convertedNotes,
          hasDepositPaid ? 'PAID' : 'NOT_REQUIRED',
          depositPaidAmount,
        ],
      );
      const appointmentId = apptRes.rows[0]!.id;

      if (booking.service_id) {
        await client.query(CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_APPOINTMENT_SERVICES_SQL, [
          orgId,
          appointmentId,
          String(booking.service_id),
          durationMinutes,
          servicePrice,
        ]);
      }

      const updatedRes = await client.query<Record<string, unknown>>(
        CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_UPDATE_PUBLIC_BOOKING_REQUESTS_SQL,
        [orgId, bookingId, appointmentId],
      );

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'ONLINE_BOOKING_CONVERTED_TO_APPOINTMENT',
        resourceType: 'PublicBookingRequest',
        resourceId: bookingId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          appointment_id: appointmentId,
          customer_id: customerId,
          pet_id: petId,
          deposit_paid_amount: depositPaidAmount,
        },
      });

      return {
        booking_id: bookingId,
        booking: this.mapBookingRow(updatedRes.rows[0]!),
        converted_target: 'APPOINTMENT' as const,
        appointment_id: appointmentId,
        grooming_booking_id: null,
        customer_id: customerId,
        pet_id: petId,
      };
    });

    if (converted.converted_target === 'APPOINTMENT' && converted.appointment_id) {
      this.calendarSync.dispatchAppointmentBestEffort(orgId, converted.appointment_id, 'UPSERT');
    } else if (converted.converted_target === 'GROOMING') {
      this.realtime.publishBranchEvent({
        organizationId: orgId,
        branchId,
        eventType: 'ecommerce.updated',
        invalidateKeys: ['ecommerce-bookings', 'grooming', 'dashboard'],
      });
    }
    return converted;
  }

  async getBranchPublicProfile(auth: AuthContext): Promise<PublicDirectoryBranchView | null> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(SELECT_BRANCH_PROFILE_BY_BRANCH_SQL, [
        orgId,
        branchId,
      ]);
      if (!res.rows[0]) return null;
      const mapped = mapDirectoryRow(res.rows[0]);
      const showcaseMeta = await this.showcase.getShowcaseInTx(client, orgId, branchId);
      return this.showcase.enrichBranchView(mapped, showcaseMeta, true);
    });
  }

  async upsertBranchPublicProfile(
    auth: AuthContext,
    dto: UpsertBranchPublicProfileDto,
    correlationId: string,
  ): Promise<PublicDirectoryBranchView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const validated = validateStoreProfilePayload(dto);

    return this.prisma
      .withTenantTransaction(orgId, async (client) => {
        const snapRes = await client.query<Record<string, unknown>>(
          SELECT_BRANCH_SNAPSHOT_FOR_PROFILE_SQL,
          [orgId, branchId],
        );
        const snap = snapRes.rows[0];
        if (!snap) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Cabang tidak ditemukan.',
          });
        }
        if (!snap.is_active && dto.is_listed) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message:
              'Cabang ini sedang tidak aktif beroperasi. Aktifkan kembali cabang di menu Cabang sebelum menampilkannya di Direktori Publik.',
          });
        }
        const hoursRes = await client.query(SELECT_BRANCH_HOURS_SQL, [orgId, branchId]);

        const res = await client.query<Record<string, unknown>>(UPSERT_BRANCH_PUBLIC_PROFILE_SQL, [
          orgId,
          branchId,
          snap.org_slug,
          snap.org_name,
          snap.business_type,
          snap.branch_code,
          snap.branch_name,
          snap.address ?? null,
          snap.city ?? null,
          snap.province ?? null,
          snap.phone ?? null,
          snap.latitude ?? null,
          snap.longitude ?? null,
          Boolean(snap.is_24_hours),
          Boolean(snap.is_emergency_ready),
          JSON.stringify(hoursRes.rows),
          dto.is_listed,
          dto.headline?.trim() || null,
          dto.description?.trim() || null,
          dto.accepts_online_booking,
          dto.accepts_ecommerce,
          validated.deliveryRadiusKm,
          JSON.stringify(validated.couriers),
          validated.baseShippingFee,
          dto.district?.trim() || (snap.district ? String(snap.district) : null),
          dto.subdistrict?.trim() || (snap.subdistrict ? String(snap.subdistrict) : null),
          snap.postal_code ? String(snap.postal_code) : null,
          snap.biteship_area_id ? String(snap.biteship_area_id) : null,
          validated.requireBookingDeposit,
          validated.bookingDepositType,
          validated.bookingDepositValue,
        ]);

        await client.query(SYNC_BRANCH_PUBLIC_LISTED_SQL, [orgId, branchId, dto.is_listed]);

        // Kontrol slot Mitra Unggulan (is_featured / featured_tagline / featured_until)
        // dikelola eksklusif oleh Pemilik SaaS melalui Konsol /platform agar tidak bisa diaktifkan gratis oleh tenant.
        const showcaseMeta = await this.showcase.upsertShowcaseMetaInTx(client, orgId, branchId, {
          video_url: validated.videoUrl,
          instagram_handle: validated.instagramHandle,
          tiktok_handle: validated.tiktokHandle,
          website_url: validated.websiteUrl,
        });

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorType: 'USER',
          actorUserId: auth.userId,
          action: 'BRANCH_PUBLIC_PROFILE_UPDATED',
          resourceType: 'BranchPublicProfile',
          resourceId: String(res.rows[0]?.id ?? branchId),
          outcome: 'SUCCESS',
          correlationId,
          metadata: {
            is_listed: dto.is_listed,
            accepts_ecommerce: dto.accepts_ecommerce,
            accepts_online_booking: dto.accepts_online_booking,
            require_booking_deposit: validated.requireBookingDeposit,
            booking_deposit_type: validated.bookingDepositType,
            booking_deposit_value: validated.bookingDepositValue,
            couriers_count: validated.couriers.length,
          },
        });

        return this.showcase.enrichBranchView(
          mapDirectoryRow(res.rows[0] as Record<string, unknown>),
          showcaseMeta,
          true,
        );
      })
      .then(async (view) => {
        await Promise.all([
          this.cache.deleteKey(`org:${orgId}:public:products:v2:${branchId}`),
          this.cache.deleteKey(`org:${orgId}:public:products:v3:${branchId}`),
          this.cache.deleteKey(`org:${orgId}:public:qris:v1:${branchId}`),
          this.cache.deleteKey('public:promos:all:v1'),
        ]);
        return view;
      });
  }

  async listStorefrontOrders(
    auth: AuthContext,
    query: { q?: string; status?: string; page?: string; page_size?: string } = {},
  ): Promise<EnvelopedPayload<StorefrontOrderView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 50,
      maxPageSize: 100,
    });
    const statusFilter = query.status?.trim() || null;
    const search = query.q?.trim() || null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const countRes = await client.query<{ total: number }>(COUNT_STOREFRONT_ORDERS_SQL, [
        orgId,
        branchId,
        statusFilter,
        search,
      ]);
      const total = Number(countRes.rows[0]?.total ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
      const safePage = Math.min(pag.page, totalPages);
      const safeOffset = (safePage - 1) * pag.pageSize;

      const res = await client.query<Record<string, unknown>>(LIST_STOREFRONT_ORDERS_PAGED_SQL, [
        orgId,
        branchId,
        statusFilter,
        search,
        pag.pageSize,
        safeOffset,
      ]);
      const orders: StorefrontOrderView[] = [];
      for (const row of res.rows) {
        orders.push(await this.loadOrderViewInTx(client, orgId, row));
      }
      return envelopedPaginated(orders, safePage, pag.pageSize, total);
    });
  }

  async advanceStorefrontOrder(
    auth: AuthContext,
    orderId: string,
    dto: AdvanceStorefrontOrderDto,
    correlationId: string,
  ): Promise<StorefrontOrderView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);

    const orderView = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const currentRes = await client.query<Record<string, unknown>>(
        SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL,
        [orgId, orderId],
      );
      const current = currentRes.rows[0];
      if (!current || String(current.branch_id) !== branchId) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pesanan tidak ditemukan.',
        });
      }
      const prevStatus = String(current.status) as StorefrontOrderStatus;
      const deliveryMethod = String(current.delivery_method);
      if (prevStatus === 'COMPLETED' || prevStatus === 'CANCELLED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Pesanan yang sudah selesai atau dibatalkan tidak dapat diubah statusnya.',
        });
      }
      if (dto.status === prevStatus) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Pesanan sudah berada pada status tersebut.',
        });
      }
      if (deliveryMethod === 'PICKUP' && dto.status === 'SHIPPED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Pesanan Ambil di Toko tidak dapat diubah ke status Dikirim via Kurir.',
        });
      }
      if (deliveryMethod !== 'PICKUP' && dto.status === 'READY_FOR_PICKUP') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Pesanan pengantaran kurir menggunakan status Dikirim, bukan Siap Diambil di Toko.',
        });
      }

      const payRefForGuard = await client.query<StorefrontOrderPaymentRefRow>(
        FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL,
        [orgId, orderId],
      );
      const payMethodMeta = String(payRefForGuard.rows[0]?.metadata?.payment_method ?? '');
      const isPayOnDelivery = payMethodMeta === 'PAY_ON_DELIVERY';

      const allowedNextByStatus: Record<StorefrontOrderStatus, readonly StorefrontOrderStatus[]> = {
        PENDING_PAYMENT: isPayOnDelivery ? ['PACKING', 'CANCELLED'] : ['PAID', 'CANCELLED'],
        PAID: ['PACKING', 'CANCELLED'],
        PACKING:
          deliveryMethod === 'PICKUP'
            ? ['READY_FOR_PICKUP', 'CANCELLED']
            : ['SHIPPED', 'CANCELLED'],
        READY_FOR_PICKUP: ['COMPLETED', 'CANCELLED'],
        SHIPPED: ['COMPLETED'],
        COMPLETED: [],
        CANCELLED: [],
      };

      if (!allowedNextByStatus[prevStatus].includes(dto.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            isPayOnDelivery && prevStatus === 'PENDING_PAYMENT' && dto.status === 'PAID'
              ? 'Pesanan Bayar di Lokasi langsung diproses ke tahap Sedang Dikemas, lalu pelunasan dicatat saat pelanggan mengambil di kasir.'
              : 'Urutan perubahan status tidak valid. Lanjutkan sesuai tahapan pesanan yang berlaku.',
        });
      }

      const isQrisVerification = dto.status === 'PAID';
      const isPodSettlement = isPayOnDelivery && dto.status === 'COMPLETED';
      if (isQrisVerification || isPodSettlement) {
        const effectivePerms = auth.effectivePermissions ?? [];
        if (
          !effectivePerms.includes('finance.payment.record') ||
          !effectivePerms.includes('finance.invoice.manage')
        ) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            details: [{ field: 'permissions', code: 'INSUFFICIENT_PERMISSION' }],
            message:
              'Anda memerlukan izin finance.invoice.manage dan finance.payment.record untuk mencatat pelunasan dan menerbitkan faktur pesanan.',
          });
        }
      }

      if (dto.status === 'CANCELLED' && current.invoice_id) {
        const invRes = await client.query<StorefrontLinkedInvoiceRow>(
          SELECT_STOREFRONT_LINKED_INVOICE_FOR_UPDATE_SQL,
          [orgId, String(current.invoice_id)],
        );
        const linkedInvoice = invRes.rows[0];
        if (linkedInvoice) {
          if (
            linkedInvoice.status === 'PAID' ||
            linkedInvoice.status === 'PARTIALLY_PAID'
          ) {
            const paidScaled = parseMoneyScaled(linkedInvoice.amount_paid);
            const grandScaled = parseMoneyScaled(linkedInvoice.grand_total);
            const creditedScaled = parseMoneyScaled(linkedInvoice.amount_credited);
            if (paidScaled > 0n && grandScaled > creditedScaled) {
              throw new DomainException({
                status: HttpStatus.CONFLICT,
                code: 'CONFLICT',
                subCode: 'INVOICE_HAS_ACTIVE_PAYMENTS',
                details: [{ field: 'invoice_id', code: 'INVOICE_PAID_REQUIRES_REFUND' }],
                message: `Pesanan ini terhubung ke faktur ${linkedInvoice.invoice_number} yang sudah dibayar. Terbitkan Nota Kredit / Refund di menu Keuangan terlebih dahulu sebelum membatalkan pesanan.`,
              });
            }
          } else if (
            linkedInvoice.status === 'ISSUED' ||
            linkedInvoice.status === 'DRAFT'
          ) {
            await client.query(VOID_STOREFRONT_INVOICE_SQL, [
              orgId,
              linkedInvoice.id,
              auth.userId,
              `Pembatalan pesanan toko online ${String(current.order_number)}`,
            ]);
            await client.query(RELEASE_STOREFRONT_INVOICE_LINE_CLAIMS_SQL, [
              orgId,
              linkedInvoice.id,
            ]);
            await this.audit.recordInTx(client, {
              organizationId: orgId,
              branchId,
              actorType: 'USER',
              actorUserId: auth.userId,
              action: 'STOREFRONT_INVOICE_VOIDED_ON_ORDER_CANCEL',
              resourceType: 'Invoice',
              resourceId: linkedInvoice.id,
              outcome: 'SUCCESS',
              correlationId,
              metadata: {
                order_id: orderId,
                order_number: String(current.order_number),
                invoice_number: linkedInvoice.invoice_number,
              },
            });
          }
        }
      }

      const updatedRes = await client.query<Record<string, unknown>>(
        ADVANCE_STOREFRONT_ORDER_UPDATE_STOREFRONT_ORDERS_SQL,
        [orgId, orderId, dto.status, dto.tracking_number?.trim() ?? null],
      );
      let updatedOrderRow = updatedRes.rows[0] as Record<string, unknown>;

      // Lepas reservasi & kembalikan kuota voucher + stok terjual jika CANCELLED;
      // hapus masa kedaluwarsa reservasi jika PAID;
      // atau konsumsi reservasi & posting ledger SALE berdasar alokasi FEFO via InventoryService jika SHIPPED/READY_FOR_PICKUP/COMPLETED
      if (dto.status === 'CANCELLED') {
        await client.query(ADVANCE_STOREFRONT_ORDER_UPDATE_STOCK_RESERVATIONS_SQL, [
          orgId,
          orderId,
        ]);
        await this.reverseConsumedStorefrontStockInTx(client, {
          orgId,
          branchId,
          orderId,
          orderNumber: String(current.order_number),
          actorUserId: auth.userId,
        });
        if (current.voucher_id) {
          await client.query(DECREMENT_PROMO_VOUCHER_USAGE_SQL, [
            orgId,
            String(current.voucher_id),
          ]);
        }
      } else if (dto.status === 'PAID') {
        await client.query(CLEAR_STOREFRONT_STOCK_RESERVATION_EXPIRY_SQL, [orgId, orderId]);
      } else if (
        dto.status === 'SHIPPED' ||
        dto.status === 'READY_FOR_PICKUP' ||
        dto.status === 'COMPLETED'
      ) {
        const activeRes = await client.query<AdvanceStorefrontOrderQueryRow>(
          ADVANCE_STOREFRONT_ORDER_SELECT_STOCK_RESERVATIONS_SQL,
          [orgId, orderId],
        );

        if (activeRes.rows.length > 0) {
          // Kunci saldo stok per (warehouse_id, product_variant_id) secara deterministik untuk alokasi FEFO
          const distinctPairs = [
            ...new Map(
              activeRes.rows.map((r) => [
                `${r.warehouse_id}:${r.product_variant_id}`,
                { warehouseId: r.warehouse_id, variantId: r.product_variant_id },
              ]),
            ).entries(),
          ].sort(([a], [b]) => a.localeCompare(b));

          const fefoPools = new Map<
            string,
            Array<{ batchId: string | null; remainingMicros: bigint }>
          >();

          for (const [key, pair] of distinctPairs) {
            const balRes = await client.query<StorefrontFefoStockBalanceRow>(
              SELECT_STOREFRONT_FEFO_STOCK_BALANCES_SQL,
              [orgId, pair.warehouseId, pair.variantId],
            );
            const sortedBuckets = [...balRes.rows]
              .sort((a, b) => {
                if (a.expires_date !== b.expires_date) {
                  if (a.expires_date === null) return 1;
                  if (b.expires_date === null) return -1;
                  return a.expires_date.localeCompare(b.expires_date);
                }
                const ca = a.batch_created_at
                  ? new Date(a.batch_created_at).getTime()
                  : Number.MAX_SAFE_INTEGER;
                const cb = b.batch_created_at
                  ? new Date(b.batch_created_at).getTime()
                  : Number.MAX_SAFE_INTEGER;
                if (ca !== cb) return ca - cb;
                if (a.batch_id === null && b.batch_id !== null) return 1;
                if (a.batch_id !== null && b.batch_id === null) return -1;
                return (a.batch_id ?? '').localeCompare(b.batch_id ?? '');
              })
              .map((row) => ({
                batchId: row.batch_id,
                remainingMicros: this.parseQtyMicros(row.quantity_on_hand),
              }));
            fefoPools.set(key, sortedBuckets);
          }

          const movements: Array<{
            warehouseId: string;
            branchId: string;
            productVariantId: string;
            batchId: string | null;
            movementType: 'SALE';
            quantityDelta: string;
            unitCost: null;
            referenceType: string;
            referenceId: string;
            reason: string;
          }> = [];

          for (const r of activeRes.rows) {
            const key = `${r.warehouse_id}:${r.product_variant_id}`;
            const buckets = fefoPools.get(key) ?? [];
            let neededMicros = this.parseQtyMicros(r.quantity);
            if (neededMicros <= 0n) continue;

            for (const bucket of buckets) {
              if (neededMicros <= 0n) break;
              if (bucket.remainingMicros <= 0n) continue;
              const takeMicros =
                bucket.remainingMicros >= neededMicros ? neededMicros : bucket.remainingMicros;
              bucket.remainingMicros -= takeMicros;
              neededMicros -= takeMicros;
              movements.push({
                warehouseId: r.warehouse_id,
                branchId,
                productVariantId: r.product_variant_id,
                batchId: bucket.batchId,
                movementType: 'SALE',
                quantityDelta: `-${this.formatQtyMicros(takeMicros)}`,
                unitCost: null,
                referenceType: 'STOREFRONT_ORDER',
                referenceId: orderId,
                reason: `Pengiriman pesanan toko online ${String(current.order_number)}`,
              });
            }

            if (neededMicros > 0n) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                subCode: 'INSUFFICIENT_STOCK',
                message: `Stok layak jual (FEFO) di gudang cabang tidak mencukupi untuk memenuhi pesanan ${String(current.order_number)}.`,
              });
            }
          }

          if (movements.length > 0) {
            await this.inventory.postMovementsInTx(
              client,
              {
                organizationId: orgId,
                actorUserId: auth.userId,
                lines: movements,
                consumingReservation: true,
              },
              { consumingReservation: true },
            );
          }
          await client.query(ADVANCE_STOREFRONT_ORDER_UPDATE_STOCK_RESERVATIONS_2_SQL, [
            orgId,
            orderId,
          ]);
        }
      }

      // Catat pelunasan pembayaran & terbitkan Faktur + Pembayaran Keuangan resmi otomatis (anti-double-invoice)
      let issuedInvoiceNumber: string | null = null;

      if (isQrisVerification || isPodSettlement) {
        const settlementMethod: StorefrontSettlementPaymentMethod = isPodSettlement
          ? (dto.settlement_payment_method ?? 'CASH')
          : 'QRIS';
        const settlementNote = dto.settlement_note?.trim() || null;
        const paidAtIso = new Date().toISOString();

        const paymentMetaPatch: Record<string, unknown> = {
          payment_status: 'PAID',
          paid_at: paidAtIso,
          settlement_payment_method: settlementMethod,
          ...(settlementNote ? { settlement_note: settlementNote } : {}),
        };
        const mergedPay = await client.query<{ id: string }>(
          MERGE_STOREFRONT_ORDER_PAYMENT_PROOF_SQL,
          [orgId, orderId, JSON.stringify(paymentMetaPatch)],
        );
        if (!mergedPay.rows[0]) {
          await client.query(UPSERT_STOREFRONT_ORDER_PAYMENT_REF_SQL, [
            orgId,
            'BRANCH_STATIC',
            orderId,
            `STATIC-${String(current.order_number)}`,
            JSON.stringify({
              order_number: String(current.order_number),
              payment_method: isPayOnDelivery ? 'PAY_ON_DELIVERY' : 'QRIS_STATIC',
              mode: 'STATIC',
              amount: String(current.total_amount),
              ...paymentMetaPatch,
            }),
          ]);
        }

        let hasActiveInvoice = false;
        if (current.invoice_id) {
          const existingInvRes = await client.query<{
            id: string;
            invoice_number: string;
            status: string;
          }>(SELECT_NON_VOIDED_INVOICE_BY_ID_SQL, [orgId, String(current.invoice_id)]);
          hasActiveInvoice = Boolean(existingInvRes.rows[0]);
        }

        if (!hasActiveInvoice) {
          const issued = await this.issueStorefrontSettlementInvoiceInTx(client, {
            orgId,
            branchId,
            actorUserId: auth.userId,
            correlationId,
            orderRow: current,
            settlementMethod,
            qrisMode:
              settlementMethod === 'QRIS'
                ? payMethodMeta === 'QRIS_DYNAMIC'
                  ? 'DYNAMIC'
                  : 'STATIC'
                : null,
            settlementNote,
          });
          issuedInvoiceNumber = issued.invoiceNumber;
          updatedOrderRow = { ...updatedOrderRow, invoice_id: issued.invoiceId };
        }
      }

      const statusLabels: Record<StorefrontOrderStatus, string> = {
        PENDING_PAYMENT: 'Menunggu Pembayaran',
        PAID: 'Pembayaran Diterima',
        PACKING: 'Sedang Dikemas',
        READY_FOR_PICKUP: 'Siap Diambil di Toko',
        SHIPPED: 'Dalam Pengiriman Kurir',
        COMPLETED: 'Selesai Diterima',
        CANCELLED: 'Dibatalkan',
      };
      const statusLabel = statusLabels[dto.status] ?? dto.status;
      const defaultTrackingDesc = isPodSettlement
        ? `Pembayaran diterima di kasir (${dto.settlement_payment_method ?? 'CASH'}) & pesanan diserahkan selesai${issuedInvoiceNumber ? ` · Faktur ${issuedInvoiceNumber}` : ''}.`
        : isQrisVerification && issuedInvoiceNumber
          ? `Pembayaran diverifikasi lunas · Faktur ${issuedInvoiceNumber} diterbitkan otomatis.`
          : `Status pesanan diperbarui menjadi "${statusLabel}".`;

      await client.query(INSERT_SHIPMENT_TRACKING_SQL, [
        orgId,
        orderId,
        dto.status,
        dto.location_note?.trim() ?? null,
        dto.description?.trim() ?? defaultTrackingDesc,
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'STOREFRONT_ORDER_STATUS_UPDATED',
        resourceType: 'StorefrontOrder',
        resourceId: orderId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          from: prevStatus,
          to: dto.status,
          tracking_number: dto.tracking_number ?? null,
          settlement_payment_method: isPodSettlement
            ? (dto.settlement_payment_method ?? 'CASH')
            : null,
          invoice_number: issuedInvoiceNumber,
        },
      });

      const view = await this.loadOrderViewInTx(client, orgId, updatedOrderRow);
      const trackPart = view.tracking_number ? ` Nomor resi: ${view.tracking_number}.` : '';
      let reviewInvitePart = '';
      let branchBrandName: string | undefined;
      if (dto.status === 'COMPLETED') {
        const profRes = await client.query<Record<string, unknown>>(
          SELECT_BRANCH_PROFILE_BY_BRANCH_SQL,
          [orgId, branchId],
        );
        const profRow = profRes.rows[0];
        if (profRow?.branch_name) {
          branchBrandName = String(profRow.branch_name).trim() || undefined;
        }
        if (profRow?.org_slug && profRow?.branch_code) {
          const webOrigin = (
            this.config.get('WEB_BASE_URL') || this.autoNotify.webBaseUrl
          ).replace(/\/+$/, '');
          reviewInvitePart = ` Bagikan pengalaman belanja Anda di sini: ${webOrigin}/stores/${String(profRow.org_slug)}/${String(profRow.branch_code)}?tab=reviews`;
        }
      }
      const statusMsg = `Halo ${view.customer_name}, status pesanan ${view.order_number} kini diperbarui menjadi "${statusLabel}".${trackPart}${reviewInvitePart}`;
      await this.autoNotify.enqueueWhatsappInTx(client, {
        organizationId: orgId,
        recipientPhone: view.customer_phone,
        subject: `Update Pesanan ${view.order_number}: ${statusLabel}`,
        body: statusMsg,
        idempotencyKey: `auto:order-status:${orderId}:${dto.status}`,
      });
      return { view, statusLabel, statusMsg, branchBrandName };
    });

    const statusToneMap: Record<StorefrontOrderStatus, MailBadgeTone> = {
      PENDING_PAYMENT: 'warning',
      PAID: 'forest',
      PACKING: 'info',
      READY_FOR_PICKUP: 'info',
      SHIPPED: 'info',
      COMPLETED: 'forest',
      CANCELLED: 'danger',
    };
    const updatedOrderItems = orderView.view.items ?? [];
    const updatedOrderTable =
      updatedOrderItems.length > 0
        ? {
            title: 'Ringkasan Item Pesanan',
            columns: ['Produk', 'Qty', 'Subtotal'] as [string, string, string],
            rows: updatedOrderItems.map<[string, string, string]>((item) => [
              item.product_name,
              `${Number(item.quantity)}x`,
              formatEmailIdr(item.line_total),
            ]),
            footerLabel: 'Total Pesanan',
            footerValue: formatEmailIdr(orderView.view.total_amount),
          }
        : undefined;

    this.autoNotify.sendCustomerEmailBestEffort({
      to: orderView.view.customer_email,
      brandName: orderView.branchBrandName,
      brandSubtitle: 'Pembaruan Status Pesanan',
      badge: {
        text: orderView.statusLabel.toUpperCase(),
        tone: statusToneMap[orderView.view.status] ?? 'neutral',
      },
      subject: `Update Pesanan ${orderView.view.order_number}: ${orderView.statusLabel}`,
      heading: `Pesanan ${orderView.view.order_number} — ${orderView.statusLabel}`,
      body: orderView.statusMsg,
      highlightBox: orderView.view.tracking_number
        ? {
            label: 'Nomor Resi Pengiriman',
            value: orderView.view.tracking_number,
            hint: `Pesanan ${orderView.view.order_number} · Kurir: ${orderView.view.courier_provider}`,
          }
        : {
            label: 'Nomor Pesanan',
            value: orderView.view.order_number,
            hint: `Status terkini: ${orderView.statusLabel}`,
          },
      details: [
        { label: 'Pelanggan', value: orderView.view.customer_name },
        { label: 'Status Pesanan', value: orderView.statusLabel, emphasize: true },
        { label: 'Kurir / Pengambilan', value: orderView.view.courier_provider },
        ...(orderView.view.tracking_number
          ? [{ label: 'Nomor Resi', value: orderView.view.tracking_number }]
          : []),
        ...(orderView.view.invoice_number
          ? [{ label: 'Nomor Faktur', value: orderView.view.invoice_number }]
          : []),
        {
          label: 'Total Pesanan',
          value: formatEmailIdr(orderView.view.total_amount),
          emphasize: true,
        },
      ],
      itemsTable: updatedOrderTable,
    });
    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'ecommerce.updated',
      invalidateKeys: ['ecommerce-orders'],
    });
    // Hanya kirim event SSE publik untuk transisi pembayaran (PAID/CANCELLED) tanpa PII (tanpa nama/resi)
    if (orderView.view.status === 'PAID' || orderView.view.status === 'CANCELLED') {
      this.realtime.publishPublicOrderPaymentEvent({
        orderNumber: orderView.view.order_number,
        orderStatus: orderView.view.status,
        paymentStatus: orderView.view.status === 'PAID' ? 'PAID' : 'FAILED',
        message:
          orderView.view.status === 'PAID'
            ? `Pembayaran pesanan ${orderView.view.order_number} telah diverifikasi lunas.`
            : `Pesanan ${orderView.view.order_number} telah dibatalkan.`,
      });
    }
    return orderView.view;
  }

  async listOnlineBookings(
    auth: AuthContext,
    query: { q?: string; status?: string; page?: string; page_size?: string } = {},
  ): Promise<EnvelopedPayload<PublicBookingView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 50,
      maxPageSize: 100,
    });
    const statusFilter = query.status?.trim() || null;
    const search = query.q?.trim() || null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const countRes = await client.query<{ total: number }>(COUNT_BRANCH_ONLINE_BOOKINGS_SQL, [
        orgId,
        branchId,
        statusFilter,
        search,
      ]);
      const total = Number(countRes.rows[0]?.total ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
      const safePage = Math.min(pag.page, totalPages);
      const safeOffset = (safePage - 1) * pag.pageSize;

      const res = await client.query<Record<string, unknown>>(
        LIST_BRANCH_ONLINE_BOOKINGS_PAGED_SQL,
        [orgId, branchId, statusFilter, search, pag.pageSize, safeOffset],
      );
      return envelopedPaginated(
        res.rows.map((r) => this.mapBookingRow(r)),
        safePage,
        pag.pageSize,
        total,
      );
    });
  }

  async decideOnlineBooking(
    auth: AuthContext,
    bookingId: string,
    status: 'CONFIRMED' | 'REJECTED',
    dto: RejectPublicBookingDto | null,
    correlationId: string,
  ): Promise<PublicBookingView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const { bookingView, decisionMsg } = await this.prisma.withTenantTransaction(
      orgId,
      async (client) => {
        const lockedRes = await client.query<Record<string, unknown>>(
          SELECT_ONLINE_BOOKING_BY_ID_BRANCH_FOR_UPDATE_SQL,
          [orgId, branchId, bookingId],
        );
        const locked = lockedRes.rows[0];
        if (!locked) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Booking online tidak ditemukan.',
          });
        }

        const currentStatus = String(locked.status) as PublicBookingStatus;
        if (currentStatus === 'CONVERTED' || currentStatus === 'REJECTED') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INVALID_STATE_TRANSITION',
            message:
              'Booking ini sudah dikonversi ke jadwal atau ditolak sehingga statusnya tidak dapat diubah.',
          });
        }

        const depositStatus = String(
          locked.deposit_status ?? 'NOT_REQUIRED',
        ) as PublicBookingDepositStatus;
        if (status === 'CONFIRMED' && depositStatus === 'PENDING') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            details: [{ field: 'deposit_status', code: 'DEPOSIT_REQUIRED' }],
            message: 'Verifikasi pembayaran DP terlebih dahulu sebelum mengonfirmasi booking.',
          });
        }
        if (status === 'REJECTED' && depositStatus === 'PAID') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'INVOICE_HAS_ACTIVE_PAYMENTS',
            details: [{ field: 'deposit_status', code: 'DEPOSIT_PAID_REQUIRES_REFUND' }],
            message:
              'Booking ini memiliki DP yang sudah lunas. Proses pengembalian dana (refund) DP terlebih dahulu sebelum menolak booking agar dana pelanggan tidak tertahan.',
          });
        }

        const res = await client.query<Record<string, unknown>>(UPDATE_ONLINE_BOOKING_STATUS_SQL, [
          orgId,
          branchId,
          bookingId,
          status,
          dto?.reason?.trim() ?? null,
        ]);
        const row = res.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Booking online tidak ditemukan.',
          });
        }
        if (status === 'REJECTED' && locked.voucher_code && String(locked.voucher_code).trim()) {
          await client.query(DECREMENT_PROMO_VOUCHER_USAGE_BY_CODE_SQL, [
            orgId,
            String(locked.voucher_code).trim(),
          ]);
        }
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorType: 'USER',
          actorUserId: auth.userId,
          action: status === 'CONFIRMED' ? 'ONLINE_BOOKING_CONFIRMED' : 'ONLINE_BOOKING_REJECTED',
          resourceType: 'PublicBookingRequest',
          resourceId: bookingId,
          outcome: 'SUCCESS',
          correlationId,
        });
        const mappedView = this.mapBookingRow(row);
        const view: PublicBookingView =
          mappedView.status === 'REJECTED'
            ? { ...mappedView, deposit_qris_instruction: null }
            : mappedView;
        const msg =
          status === 'CONFIRMED'
            ? `Halo ${view.customer_name}, kabar baik! Booking ${view.booking_code} (${view.service_name_snapshot} untuk ${view.pet_name}) telah DIKONFIRMASI.`
            : `Halo ${view.customer_name}, mohon maaf booking ${view.booking_code} tidak dapat diproses${dto?.reason ? ` (${dto.reason.trim()})` : ''}. Silakan pilih jadwal alternatif.`;
        await this.autoNotify.enqueueWhatsappInTx(client, {
          organizationId: orgId,
          recipientPhone: view.customer_phone,
          subject: `Booking ${view.booking_code} ${status === 'CONFIRMED' ? 'Dikonfirmasi' : 'Ditolak'}`,
          body: msg,
          idempotencyKey: `auto:booking-decision:${bookingId}:${status}`,
        });
        return { bookingView: view, decisionMsg: msg };
      },
    );

    const decisionStarts = new Date(bookingView.requested_start_at);
    const decisionEnds = new Date(decisionStarts.getTime() + 60 * 60 * 1000);
    const decisionTitle = `Booking ${bookingView.service_name_snapshot}: ${bookingView.pet_name}`;
    const decisionIcs = buildIcsInvite({
      method: status === 'CONFIRMED' ? 'REQUEST' : 'CANCEL',
      event: {
        uid: `public_booking-${bookingView.id}@pawsnora.com`,
        summary: decisionTitle,
        description: decisionMsg,
        startsAt: decisionStarts,
        endsAt: decisionEnds,
        status: status === 'CONFIRMED' ? 'CONFIRMED' : 'CANCELLED',
        sequence: status === 'CONFIRMED' ? 1 : 2,
        attendeeEmail: bookingView.customer_email ?? undefined,
        attendeeName: bookingView.customer_name,
        url: `${this.autoNotify.webBaseUrl}/portal`,
      },
    });
    const decisionGoogleCalUrl =
      status === 'CONFIRMED'
        ? buildGoogleCalendarTemplateUrl({
            title: decisionTitle,
            startsAt: decisionStarts,
            endsAt: decisionEnds,
            details: decisionMsg,
          })
        : undefined;

    this.autoNotify.sendCustomerEmailBestEffort({
      to: bookingView.customer_email,
      brandSubtitle: 'Status Booking Layanan Online',
      badge: {
        text: status === 'CONFIRMED' ? 'BOOKING DIKONFIRMASI' : 'BOOKING DITOLAK',
        tone: status === 'CONFIRMED' ? 'forest' : 'danger',
      },
      subject: `Status Booking ${bookingView.booking_code}: ${status === 'CONFIRMED' ? 'Dikonfirmasi' : 'Ditolak'}`,
      heading: `Booking ${bookingView.booking_code} ${status === 'CONFIRMED' ? 'Telah Dikonfirmasi' : 'Ditolak'}`,
      body: decisionMsg,
      highlightBox: {
        label: 'Kode Booking',
        value: bookingView.booking_code,
        hint:
          status === 'CONFIRMED'
            ? 'Tunjukkan kode ini saat kedatangan di cabang'
            : 'Anda dapat mengajukan jadwal alternatif melalui Portal Anabul',
      },
      details: [
        { label: 'Pemilik Anabul', value: bookingView.customer_name },
        { label: 'Anabul', value: `${bookingView.pet_name} (${bookingView.species_label})` },
        { label: 'Layanan', value: bookingView.service_name_snapshot },
        { label: 'Jadwal', value: formatEmailDateTime(decisionStarts), emphasize: true },
        {
          label: 'Status Booking',
          value: status === 'CONFIRMED' ? 'Dikonfirmasi' : 'Ditolak',
          emphasize: true,
        },
        ...(status === 'REJECTED' && dto?.reason?.trim()
          ? [{ label: 'Alasan Penolakan', value: dto.reason.trim() }]
          : []),
      ],
      noticeBox:
        status === 'CONFIRMED'
          ? {
              tone: 'forest',
              title: 'Simpan ke Kalender Anda',
              text: 'Klik "Tambahkan ke Google Calendar" atau buka lampiran .ics agar jadwal kunjungan anabul otomatis tercatat.',
            }
          : {
              tone: 'warning',
              title: 'Pilih Jadwal Alternatif',
              text: 'Lampiran .ics (CANCEL) disertakan untuk menghapus jadwal sementara. Silakan pilih waktu lain yang tersedia.',
            },
      secondaryActionLabel: decisionGoogleCalUrl ? 'Tambahkan ke Google Calendar' : undefined,
      secondaryActionUrl: decisionGoogleCalUrl,
      icalEvent: {
        method: status === 'CONFIRMED' ? 'REQUEST' : 'CANCEL',
        content: decisionIcs,
        filename: `booking-${bookingView.booking_code}.ics`,
      },
    });
    this.realtime.publishBranchEvent({
      organizationId: orgId,
      branchId,
      eventType: 'ecommerce.updated',
      invalidateKeys: ['ecommerce-bookings'],
    });
    return bookingView;
  }

  async listBranchReviews(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<EnvelopedPayload<BranchReviewView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 50,
      maxPageSize: 100,
    });
    const search = query.q?.trim() || null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const countRes = await client.query<{ total: number }>(COUNT_BRANCH_REVIEWS_SQL, [
        orgId,
        branchId,
        false,
        search,
      ]);
      const total = Number(countRes.rows[0]?.total ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
      const safePage = Math.min(pag.page, totalPages);
      const safeOffset = (safePage - 1) * pag.pageSize;

      const res = await client.query<Record<string, unknown>>(SELECT_BRANCH_REVIEWS_PAGED_SQL, [
        orgId,
        branchId,
        false,
        search,
        pag.pageSize,
        safeOffset,
      ]);
      return envelopedPaginated(
        res.rows.map((r) => this.mapReviewRow(r)),
        safePage,
        pag.pageSize,
        total,
      );
    });
  }

  async replyBranchReview(
    auth: AuthContext,
    reviewId: string,
    dto: ReplyBranchReviewDto,
    correlationId: string,
  ): Promise<BranchReviewView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(REPLY_BRANCH_REVIEW_SQL, [
        orgId,
        reviewId,
        dto.reply_text.trim(),
      ]);
      const row = res.rows[0];
      if (!row || String(row.branch_id) !== branchId) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Ulasan tidak ditemukan.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'BRANCH_REVIEW_REPLIED',
        resourceType: 'BranchReview',
        resourceId: reviewId,
        outcome: 'SUCCESS',
        correlationId,
      });
      return this.mapReviewRow(row);
    });
  }

  private async resolvePublicProfile(
    orgSlug: string,
    branchCode: string,
  ): Promise<PublicDirectoryBranchView> {
    const row = await this.prisma.withPublicDirectoryTransaction(async (client) => {
      const res = await client.query<Record<string, unknown>>(
        SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL,
        [orgSlug, branchCode],
      );
      return res.rows[0] ?? null;
    });
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Cabang tidak tersedia di direktori publik.',
      });
    }
    return mapDirectoryRow(row);
  }

  private async loadOrderViewInTx(
    client: PoolClient,
    orgId: string,
    row: Record<string, unknown>,
  ): Promise<StorefrontOrderView> {
    const orderId = String(row.id);
    const invoiceId = row.invoice_id ? String(row.invoice_id) : null;
    const [itemsRes, eventsRes, payRefRes, qrisKeyRes, invoiceRes] = await Promise.all([
      client.query<StorefrontOrderItemView>(SELECT_STOREFRONT_ITEMS_SQL, [orgId, orderId]),
      client.query<Record<string, unknown>>(SELECT_SHIPMENT_EVENTS_SQL, [orgId, orderId]),
      client.query<StorefrontOrderPaymentRefRow>(FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL, [
        orgId,
        orderId,
      ]),
      client.query<BranchStaticQrisKeyRow>(SELECT_BRANCH_STATIC_QRIS_KEY_SQL, [
        orgId,
        String(row.branch_id),
      ]),
      invoiceId
        ? client.query<{ invoice_number: string }>(SELECT_INVOICE_NUMBER_BY_ID_SQL, [
            orgId,
            invoiceId,
          ])
        : Promise.resolve({ rows: [] as Array<{ invoice_number: string }> }),
    ]);

    const trackingEvents: ShipmentTrackingEventView[] = eventsRes.rows.map((ev) => ({
      id: String(ev.id),
      status: String(ev.status) as StorefrontOrderStatus,
      location_note: ev.location_note ? String(ev.location_note) : null,
      description: String(ev.description),
      occurred_at: new Date(String(ev.occurred_at)).toISOString(),
    }));

    const payRef = payRefRes.rows[0];
    const staticKey = qrisKeyRes.rows[0]?.object_key ?? null;
    const staticQrisUrl = staticKey
      ? await this.storage
          .createPresignedGetUrl({ objectKey: staticKey, expiresInSeconds: 300 })
          .catch(() => null)
      : null;

    const orderStatus = String(row.status) as StorefrontOrderStatus;
    const meta = payRef?.metadata ?? {};
    const payMethodRaw = String(meta.payment_method ?? 'QRIS_DYNAMIC');
    const payMethod: StorefrontOrderPaymentInstructionView['payment_method'] =
      payMethodRaw === 'QRIS_STATIC' || payMethodRaw === 'PAY_ON_DELIVERY'
        ? payMethodRaw
        : 'QRIS_DYNAMIC';

    const paymentStatus: 'PENDING' | 'PAID' =
      payMethod === 'PAY_ON_DELIVERY'
        ? meta.payment_status === 'PAID' || orderStatus === 'COMPLETED'
          ? 'PAID'
          : 'PENDING'
        : meta.payment_status === 'PAID' ||
            (orderStatus !== 'PENDING_PAYMENT' && orderStatus !== 'CANCELLED')
          ? 'PAID'
          : 'PENDING';

    const rawSettlementMethod = meta.settlement_payment_method
      ? String(meta.settlement_payment_method)
      : null;
    const settlementPaymentMethod: StorefrontSettlementPaymentMethod | null =
      rawSettlementMethod === 'CASH' ||
      rawSettlementMethod === 'QRIS' ||
      rawSettlementMethod === 'CARD' ||
      rawSettlementMethod === 'BANK_TRANSFER' ||
      rawSettlementMethod === 'EWALLET'
        ? rawSettlementMethod
        : null;

    const paymentInstruction: StorefrontOrderPaymentInstructionView | null =
      payRef || staticQrisUrl
        ? {
            payment_method: payMethod,
            payment_status: paymentStatus,
            payment_reference: payRef?.external_id ?? null,
            provider: payRef?.provider ?? (staticQrisUrl ? 'BRANCH_STATIC' : null),
            mode:
              meta.mode === 'LIVE' || meta.mode === 'SANDBOX' || meta.mode === 'STATIC'
                ? meta.mode
                : staticQrisUrl
                  ? 'STATIC'
                  : null,
            qr_string: meta.qr_string ? String(meta.qr_string) : null,
            static_qris_url: staticQrisUrl,
            amount: String(meta.amount ?? row.total_amount),
            expires_at: meta.expires_at ? String(meta.expires_at) : null,
            payment_proof_url: meta.payment_proof_url ? String(meta.payment_proof_url) : null,
            payment_proof_uploaded_at: meta.payment_proof_uploaded_at
              ? String(meta.payment_proof_uploaded_at)
              : null,
            payment_proof_note: meta.payment_proof_note ? String(meta.payment_proof_note) : null,
            settlement_payment_method: settlementPaymentMethod,
            settlement_note: meta.settlement_note ? String(meta.settlement_note) : null,
            paid_at: meta.paid_at ? String(meta.paid_at) : null,
          }
        : null;

    return {
      id: orderId,
      branch_id: String(row.branch_id),
      order_number: String(row.order_number),
      customer_name: String(row.customer_name),
      customer_phone: String(row.customer_phone),
      customer_email: row.customer_email ? String(row.customer_email) : null,
      status: orderStatus,
      delivery_method: String(row.delivery_method) as StorefrontOrderView['delivery_method'],
      courier_provider: String(row.courier_provider) as StorefrontOrderView['courier_provider'],
      shipping_address: row.shipping_address ? String(row.shipping_address) : null,
      shipping_fee: String(row.shipping_fee),
      subtotal_amount: String(row.subtotal_amount),
      voucher_id: row.voucher_id ? String(row.voucher_id) : null,
      voucher_code: row.voucher_code ? String(row.voucher_code) : null,
      discount_amount: String(row.discount_amount ?? '0.0000'),
      total_amount: String(row.total_amount),
      tracking_number: row.tracking_number ? String(row.tracking_number) : null,
      notes: row.notes ? String(row.notes) : null,
      destination_latitude:
        row.destination_latitude != null ? String(row.destination_latitude) : null,
      destination_longitude:
        row.destination_longitude != null ? String(row.destination_longitude) : null,
      invoice_id: invoiceId,
      invoice_number: invoiceRes.rows[0]?.invoice_number ?? null,
      payment_instruction: paymentInstruction,
      created_at: new Date(String(row.created_at)).toISOString(),
      updated_at: new Date(String(row.updated_at)).toISOString(),
      items: itemsRes.rows,
      tracking_events: trackingEvents,
    };
  }

  private mapBookingRow(row: Record<string, unknown>): PublicBookingView {
    const rawDpStatus = String(row.deposit_status ?? 'NOT_REQUIRED').toUpperCase();
    const depositStatus: PublicBookingDepositStatus =
      rawDpStatus === 'PENDING' || rawDpStatus === 'PAID' ? rawDpStatus : 'NOT_REQUIRED';
    return {
      id: String(row.id),
      branch_id: String(row.branch_id),
      booking_code: String(row.booking_code),
      service_id: row.service_id ? String(row.service_id) : null,
      service_name_snapshot: String(row.service_name_snapshot),
      service_price_snapshot: String(row.service_price_snapshot ?? '0.0000'),
      discount_amount: String(row.discount_amount ?? '0.0000'),
      deposit_required_amount: String(row.deposit_required_amount ?? '0.0000'),
      deposit_paid_amount: String(row.deposit_paid_amount ?? '0.0000'),
      deposit_status: depositStatus,
      deposit_payment_proof_url: row.deposit_payment_proof_url
        ? String(row.deposit_payment_proof_url)
        : null,
      deposit_sender_note: row.deposit_sender_note ? String(row.deposit_sender_note) : null,
      deposit_verified_at: row.deposit_verified_at
        ? new Date(String(row.deposit_verified_at)).toISOString()
        : null,
      converted_appointment_id: row.converted_appointment_id
        ? String(row.converted_appointment_id)
        : null,
      converted_grooming_booking_id: row.converted_grooming_booking_id
        ? String(row.converted_grooming_booking_id)
        : null,
      customer_name: String(row.customer_name),
      customer_phone: String(row.customer_phone),
      customer_email: row.customer_email ? String(row.customer_email) : null,
      pet_name: String(row.pet_name),
      species_label: String(row.species_label),
      user_pet_id: row.user_pet_id ? String(row.user_pet_id) : null,
      requested_start_at: new Date(String(row.requested_start_at)).toISOString(),
      notes: row.notes ? String(row.notes) : null,
      voucher_code: row.voucher_code ? String(row.voucher_code) : null,
      status: String(row.status) as PublicBookingStatus,
      rejection_reason: row.rejection_reason ? String(row.rejection_reason) : null,
      created_at: new Date(String(row.created_at)).toISOString(),
    };
  }

  private async loadBranchDepositQrisInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    amount: string,
    fallbackBranchName: string | null,
  ): Promise<PublicBookingDepositQrisInstructionView> {
    const qrisRes = await client.query<BranchStaticQrisKeyRow>(SELECT_BRANCH_STATIC_QRIS_KEY_SQL, [
      orgId,
      branchId,
    ]);
    const row = qrisRes.rows[0];
    const staticQrisUrl = row?.object_key
      ? await this.storage
          .createPresignedGetUrl({ objectKey: row.object_key, expiresInSeconds: 600 })
          .catch(() => null)
      : null;
    return {
      static_qris_url: staticQrisUrl,
      merchant_name: row?.merchant_name || row?.branch_name || fallbackBranchName || null,
      amount,
    };
  }

  private async reverseConsumedStorefrontStockInTx(
    client: PoolClient,
    params: {
      orgId: string;
      branchId: string;
      orderId: string;
      orderNumber: string;
      actorUserId: string | null;
    },
  ): Promise<void> {
    const consumedRes = await client.query<AdvanceStorefrontOrderQueryRow>(
      SELECT_CONSUMED_STOREFRONT_STOCK_RESERVATIONS_SQL,
      [params.orgId, params.orderId],
    );
    if (consumedRes.rows.length === 0) return;

    let resolvedActorId = params.actorUserId;
    if (!resolvedActorId) {
      const saleActorRes = await client.query<{ created_by: string }>(
        FIND_STOREFRONT_SALE_MOVEMENT_ACTOR_SQL,
        [params.orgId, params.orderId],
      );
      resolvedActorId = saleActorRes.rows[0]?.created_by ?? null;
    }
    if (!resolvedActorId) {
      const fallbackMemberRes = await client.query<{ user_id: string }>(
        FIND_ORG_FALLBACK_ACTOR_USER_SQL,
        [params.orgId],
      );
      resolvedActorId = fallbackMemberRes.rows[0]?.user_id ?? null;
    }

    if (resolvedActorId) {
      const deductedRes = await client.query<StorefrontDeductedSaleMovementRow>(
        SELECT_STOREFRONT_DEDUCTED_SALE_MOVEMENTS_SQL,
        [params.orgId, params.orderId],
      );
      const returnLines =
        deductedRes.rows.length > 0
          ? deductedRes.rows.map((m) => ({
              warehouseId: m.warehouse_id,
              branchId: params.branchId,
              productVariantId: m.product_variant_id,
              batchId: m.batch_id,
              movementType: 'RETURN' as const,
              quantityDelta: String(m.quantity),
              unitCost: null,
              referenceType: 'STOREFRONT_ORDER_CANCEL_RETURN',
              referenceId: params.orderId,
              reason: `Pengembalian stok pembatalan pesanan toko online ${params.orderNumber}`,
            }))
          : consumedRes.rows.map((r) => ({
              warehouseId: r.warehouse_id,
              branchId: params.branchId,
              productVariantId: r.product_variant_id,
              batchId: null,
              movementType: 'RETURN' as const,
              quantityDelta: String(r.quantity),
              unitCost: null,
              referenceType: 'STOREFRONT_ORDER_CANCEL_RETURN',
              referenceId: params.orderId,
              reason: `Pengembalian stok pembatalan pesanan toko online ${params.orderNumber}`,
            }));
      await this.inventory.postMovementsInTx(client, {
        organizationId: params.orgId,
        actorUserId: resolvedActorId,
        lines: returnLines,
      });
    }

    await client.query(MARK_CONSUMED_STOREFRONT_STOCK_RESERVATIONS_RELEASED_SQL, [
      params.orgId,
      params.orderId,
    ]);
  }

  private async issueStorefrontSettlementInvoiceInTx(
    client: PoolClient,
    params: {
      orgId: string;
      branchId: string;
      actorUserId: string;
      correlationId: string;
      orderRow: Record<string, unknown>;
      settlementMethod: StorefrontSettlementPaymentMethod;
      qrisMode: 'STATIC' | 'DYNAMIC' | null;
      settlementNote: string | null;
    },
  ): Promise<{ invoiceId: string; invoiceNumber: string }> {
    const orderId = String(params.orderRow.id);
    const orderNumber = String(params.orderRow.order_number);

    // Idempoten: jika pesanan masih tertaut pada faktur aktif (non-VOIDED), kembalikan langsung
    if (params.orderRow.invoice_id) {
      const existingInvRes = await client.query<{
        id: string;
        invoice_number: string;
        status: string;
      }>(SELECT_NON_VOIDED_INVOICE_BY_ID_SQL, [params.orgId, String(params.orderRow.invoice_id)]);
      if (existingInvRes.rows[0]) {
        return {
          invoiceId: existingInvRes.rows[0].id,
          invoiceNumber: existingInvRes.rows[0].invoice_number,
        };
      }
    }

    const [orgCurRes, itemsRes] = await Promise.all([
      client.query<{ currency_code: string }>(SELECT_ORG_CURRENCY_CODE_SQL, [params.orgId]),
      client.query<StorefrontOrderItemView>(SELECT_STOREFRONT_ITEMS_SQL, [params.orgId, orderId]),
    ]);
    const currencyCode = orgCurRes.rows[0]?.currency_code?.trim().toUpperCase() || 'IDR';

    const shippingFeeScaled = parseMoneyScaled(
      params.orderRow.shipping_fee as string | number | null | undefined,
    );
    const orderDiscountScaled = parseMoneyScaled(
      params.orderRow.discount_amount as string | number | null | undefined,
    );
    const fallbackTotalScaled = parseMoneyScaled(
      params.orderRow.total_amount as string | number | null | undefined,
    );

    const allocation = allocateStorefrontInvoiceLines({
      itemLines: itemsRes.rows.map((item) => ({
        description: `${item.product_name} (${orderNumber})`,
        quantity: item.quantity,
        unitPriceScaled: parseMoneyScaled(item.unit_price),
        lineGrossScaled: parseMoneyScaled(item.line_total),
      })),
      shippingLine:
        shippingFeeScaled > 0n
          ? {
              description: `Ongkos Kirim Pesanan ${orderNumber}`,
              quantity: '1',
              unitPriceScaled: shippingFeeScaled,
              lineGrossScaled: shippingFeeScaled,
              isShipping: true,
            }
          : null,
      orderDiscountScaled,
      fallbackTotalScaled,
      fallbackDescription: `Pesanan Toko Online ${orderNumber}`,
    });

    let cashSessionId: string | null = null;
    if (params.settlementMethod === 'CASH' && allocation.grandTotalScaled > 0n) {
      const cashRes = await client.query<{ id: string }>(
        SELECT_OPEN_CASH_SESSION_FOR_STOREFRONT_SQL,
        [params.orgId, params.branchId],
      );
      cashSessionId = cashRes.rows[0]?.id ?? null;
      if (!cashSessionId) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'CASH_SESSION_REQUIRED',
          message:
            'Buka sesi laci kasir terlebih dahulu di menu Keuangan sebelum menerima pembayaran Tunai.',
        });
      }
    }

    const custPhone = String(params.orderRow.customer_phone ?? '').trim();
    const custRes = custPhone
      ? await client.query<{ id: string }>(
          CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_CUSTOMERS_SQL,
          [params.orgId, custPhone, normalizeIndonesianPhone(custPhone)],
        )
      : { rows: [] as Array<{ id: string }> };
    const customerId = custRes.rows[0]?.id ?? null;

    const periodKey = this.sequences.currentYearMonthPeriod();
    const invSeq = await this.sequences.nextInTx(client, {
      organizationId: params.orgId,
      branchId: params.branchId,
      documentType: 'INVOICE',
      periodKey,
      prefix: 'INV',
    });

    const invoiceSubtotal = formatMoneyScaled(allocation.subtotalScaled);
    const invoiceDiscount = formatMoneyScaled(allocation.discountTotalScaled);
    const invoiceGrandTotal = formatMoneyScaled(allocation.grandTotalScaled);

    const invIns = await client.query<{ id: string; invoice_number: string }>(
      INSERT_STOREFRONT_INVOICE_SQL,
      [
        params.orgId,
        params.branchId,
        customerId,
        invSeq.formattedCode,
        currencyCode,
        invoiceSubtotal,
        invoiceDiscount,
        invoiceGrandTotal,
        params.actorUserId,
      ],
    );
    const invoiceId = invIns.rows[0]!.id;
    const invoiceNumber = invIns.rows[0]!.invoice_number;

    for (let i = 0; i < allocation.lines.length; i++) {
      const line = allocation.lines[i]!;
      const isPrimaryClaim = i === 0;
      const sourceType = isPrimaryClaim
        ? 'STOREFRONT_ORDER'
        : line.isShipping
          ? 'STOREFRONT_SHIPPING'
          : 'STOREFRONT_ORDER_ITEM';
      const sourceId = isPrimaryClaim ? orderId : null;
      await client.query(INSERT_STOREFRONT_INVOICE_LINE_SQL, [
        params.orgId,
        invoiceId,
        line.description,
        line.quantity,
        formatMoneyScaled(line.unitPriceScaled),
        formatMoneyScaled(line.discountScaled),
        formatMoneyScaled(line.lineTotalScaled),
        sourceType,
        sourceId,
        isPrimaryClaim,
      ]);
    }

    if (allocation.grandTotalScaled > 0n) {
      const paySeq = await this.sequences.nextInTx(client, {
        organizationId: params.orgId,
        branchId: params.branchId,
        documentType: 'PAYMENT',
        periodKey,
        prefix: 'PAY',
      });
      const noteSuffix = params.settlementNote ? `:${params.settlementNote.slice(0, 60)}` : '';
      const providerRef = `${paySeq.formattedCode}:${orderId}${noteSuffix}`;

      const payIns = await client.query<{ id: string }>(INSERT_STOREFRONT_PAYMENT_SQL, [
        params.orgId,
        params.branchId,
        cashSessionId,
        params.settlementMethod,
        params.qrisMode,
        'STOREFRONT',
        providerRef,
        currencyCode,
        invoiceGrandTotal,
        params.actorUserId,
      ]);
      const paymentId = payIns.rows[0]!.id;

      await client.query(INSERT_STOREFRONT_PAYMENT_ALLOCATION_SQL, [
        params.orgId,
        paymentId,
        invoiceId,
        invoiceGrandTotal,
      ]);

      if (params.settlementMethod === 'CASH' && cashSessionId) {
        await client.query(INSERT_STOREFRONT_CASH_MOVEMENT_SQL, [
          params.orgId,
          cashSessionId,
          invoiceGrandTotal,
          orderId,
          `Pelunasan pesanan toko online ${orderNumber} — ${invoiceNumber}`,
          params.actorUserId,
        ]);
      }
    }

    await client.query(LINK_STOREFRONT_ORDER_INVOICE_SQL, [params.orgId, orderId, invoiceId]);

    await this.outbox.publishInTx(client, {
      organizationId: params.orgId,
      branchId: params.branchId,
      aggregateType: 'Invoice',
      aggregateId: invoiceId,
      eventType: 'invoice.issued',
      correlationId: params.correlationId,
      payload: {
        invoice_id: invoiceId,
        invoice_number: invoiceNumber,
        source_type: 'STOREFRONT_ORDER',
        storefront_order_id: orderId,
        order_number: orderNumber,
      },
    });

    return { invoiceId, invoiceNumber };
  }

  private async resolveTenantPaymentGatewayInTx(
    client: PoolClient,
    orgId: string,
  ): Promise<TenantGatewayCredential | null> {
    const res = await client.query<OrgPaymentCredentialRow>(SELECT_ORG_PAYMENT_CREDENTIALS_SQL, [
      orgId,
    ]);
    if (res.rows.length === 0) return null;

    const masterKey = this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64');
    for (const row of res.rows) {
      if (row.provider.trim().toUpperCase() !== 'COOLPAY') continue;
      try {
        const plain = decryptAesGcm(row.encrypted_config, masterKey);
        const parsed = JSON.parse(plain) as Record<string, unknown>;
        const rawKey =
          (typeof parsed.api_key === 'string' && parsed.api_key.trim()) ||
          (typeof parsed.secret_key === 'string' && parsed.secret_key.trim()) ||
          (typeof parsed.server_key === 'string' && parsed.server_key.trim()) ||
          '';
        if (!rawKey) continue;
        const webhookSecret =
          (typeof parsed.webhook_secret === 'string' && parsed.webhook_secret.trim()) ||
          (typeof parsed.callback_secret === 'string' && parsed.callback_secret.trim()) ||
          undefined;
        const isProd = rawKey.startsWith('cp_live_');
        return {
          provider: 'COOLPAY',
          apiKey: rawKey,
          webhookSecret,
          isProduction: isProd,
        };
      } catch {
        continue;
      }
    }
    return null;
  }

  private async buildBranchCheckoutOptionsInTx(
    client: PoolClient,
    profile: PublicDirectoryBranchView,
  ): Promise<PublicBranchCheckoutOptions> {
    const [tenantGateway, qrisKeyRes, catalog] = await Promise.all([
      this.resolveTenantPaymentGatewayInTx(client, profile.organization_id),
      client.query<BranchStaticQrisKeyRow>(SELECT_BRANCH_STATIC_QRIS_KEY_SQL, [
        profile.organization_id,
        profile.branch_id,
      ]),
      this.courierGateway.listThirdPartyCourierCatalog(),
    ]);

    const hasStaticQris = Boolean(qrisKeyRes.rows[0]?.object_key);
    const enabledSet = new Set<string>(
      profile.supported_couriers.length > 0 ? profile.supported_couriers : ['SELF_PICKUP'],
    );
    const baseFeeNum = Math.max(0, Number(profile.base_shipping_fee || 0));

    const deliveryMethods: PublicCheckoutDeliveryOption[] = [];

    if (enabledSet.has('SELF_PICKUP')) {
      deliveryMethods.push({
        method: 'PICKUP',
        label: 'Ambil Sendiri di Toko (Gratis)',
        description: 'Pesanan disiapkan cabang dan diambil langsung di kasir tanpa ongkos kirim.',
        couriers: [
          {
            provider: 'SELF_PICKUP',
            label: 'Ambil Sendiri di Cabang',
            eta_label: 'Siap diambil ±30 menit',
            estimated_fee: '0.0000',
            source: 'BRANCH',
          },
        ],
      });
    }

    if (enabledSet.has('BRANCH_DRIVER')) {
      deliveryMethods.push({
        method: 'BRANCH_COURIER',
        label: 'Kurir Internal Cabang',
        description: `Diantar langsung oleh kurir resmi ${profile.branch_name}.`,
        couriers: [
          {
            provider: 'BRANCH_DRIVER',
            label: `Kurir Resmi ${profile.branch_name}`,
            eta_label: '1–3 jam (area layanan cabang)',
            estimated_fee: baseFeeNum.toFixed(4),
            source: 'BRANCH',
          },
        ],
      });
    }

    const enabledUpper = new Set<string>(
      (profile.supported_couriers.length > 0 ? profile.supported_couriers : ['SELF_PICKUP']).map(
        (c) => this.courierGateway.parseCourierProvider(c).baseProvider,
      ),
    );
    const enabledThirdParty = catalog.couriers
      .filter((entry) => enabledUpper.has(entry.provider.toUpperCase()))
      .flatMap((entry) =>
        entry.services.map((svc) => ({
          provider: svc.provider,
          label: svc.service_label,
          eta_label: svc.eta_label,
          estimated_fee: (
            baseFeeNum + resolveCourierFallbackSurchargeIdr(svc.provider)
          ).toFixed(4),
          source: 'ESTIMATED' as const,
        })),
      );

    if (enabledThirdParty.length > 0) {
      deliveryMethods.push({
        method: 'THIRD_PARTY_COURIER',
        label: catalog.biteship_live
          ? 'Kurir Pihak Ketiga (Terhubung Biteship)'
          : 'Kurir Pihak Ketiga',
        description: 'Pengiriman instan maupun reguler sesuai layanan kurir aktif cabang.',
        couriers: enabledThirdParty,
      });
    }

    // Fallback aman bila cabang belum memilih satu pun kurir
    if (deliveryMethods.length === 0) {
      deliveryMethods.push({
        method: 'PICKUP',
        label: 'Ambil Sendiri di Toko (Gratis)',
        description: 'Pesanan diambil langsung di lokasi cabang.',
        couriers: [
          {
            provider: 'SELF_PICKUP',
            label: 'Ambil Sendiri di Cabang',
            eta_label: 'Siap diambil ±30 menit',
            estimated_fee: '0.0000',
            source: 'BRANCH',
          },
        ],
      });
    }

    const paymentMethods: PublicCheckoutPaymentOption[] = [];
    if (tenantGateway) {
      paymentMethods.push({
        method: 'QRIS_DYNAMIC',
        label: 'QRIS Dinamis (CoolPay — Otomatis Terverifikasi)',
        description: 'Nominal otomatis sesuai tagihan dan status pesanan langsung lunas real-time.',
        provider_label: 'CoolPay',
      });
    }
    if (hasStaticQris) {
      paymentMethods.push({
        method: 'QRIS_STATIC',
        label: 'QRIS Statis Cabang',
        description: 'Scan kode QRIS resmi milik cabang lalu konfirmasi ke kasir.',
        provider_label: profile.branch_name,
      });
    }
    paymentMethods.push({
      method: 'PAY_ON_DELIVERY',
      label: 'Bayar di Lokasi (Khusus Ambil di Toko)',
      description: 'Bayar langsung di kasir saat mengambil pesanan di cabang.',
      provider_label: null,
      allowed_delivery_methods: ['PICKUP'],
    });

    return {
      delivery_methods: deliveryMethods,
      payment_methods: paymentMethods,
      biteship_live: catalog.biteship_live,
      has_dynamic_qris: Boolean(tenantGateway),
      has_static_qris: hasStaticQris,
    };
  }

  private parseQtyMicros(value: string | number): bigint {
    const raw = String(value ?? '0').trim();
    if (!raw) return 0n;
    const negative = raw.startsWith('-');
    const unsigned = negative ? raw.slice(1) : raw;
    const [wholePart = '0', fracPart = ''] = unsigned.split('.');
    const whole = BigInt(wholePart.replace(/[^0-9]/g, '') || '0');
    const frac = BigInt(fracPart.replace(/[^0-9]/g, '').slice(0, 6).padEnd(6, '0') || '0');
    const scaled = whole * 1_000_000n + frac;
    return negative ? -scaled : scaled;
  }

  private formatQtyMicros(micros: bigint): string {
    const negative = micros < 0n;
    const abs = negative ? -micros : micros;
    const whole = abs / 1_000_000n;
    const frac = (abs % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '');
    return `${negative ? '-' : ''}${whole.toString()}${frac ? `.${frac}` : ''}`;
  }

  private maskPhone(phone: string): string {
    const clean = phone.trim();
    if (clean.length <= 6) return '****';
    return `${clean.slice(0, 4)}****${clean.slice(-3)}`;
  }

  private maskEmail(email: string): string {
    const at = email.indexOf('@');
    if (at <= 1) return '***';
    return `${email.slice(0, 2)}***${email.slice(at)}`;
  }

  private maskAddress(address: string): string {
    const clean = address.trim();
    if (clean.length <= 16) return clean;
    return `${clean.slice(0, 12)}...${clean.slice(-8)}`;
  }

  private mapReviewRow(row: Record<string, unknown>): BranchReviewView {
    return {
      id: String(row.id),
      branch_id: String(row.branch_id),
      customer_name: String(row.customer_name),
      rating: Number(row.rating),
      comment: row.comment ? String(row.comment) : null,
      verified_source_type: String(row.verified_source_type),
      is_published: Boolean(row.is_published),
      reply_text: row.reply_text ? String(row.reply_text) : null,
      replied_at: row.replied_at ? new Date(String(row.replied_at)).toISOString() : null,
      created_at: new Date(String(row.created_at)).toISOString(),
    };
  }
}
