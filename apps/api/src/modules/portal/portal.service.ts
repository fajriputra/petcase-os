import crypto from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  paginateArray,
  parsePaginationQuery,
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { formatEmailDateTime } from '../../common/mail/mail-template.builder';
import { MailService } from '../../common/mail/mail.service';
import { sha256Hex } from '../../common/security/crypto.util';
import {
  normalizeIndonesianPhone,
  phonesMatchNormalized,
} from '../../common/utils/phone-normalize.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EcommerceService } from '../ecommerce/ecommerce.service';
import {
  PortalPersonalPetsService,
  type ClinicPetSummaryRow,
} from './portal-personal-pets.service';
import type { PortalLinkedClinicPetRef } from './portal-personal-pets.types';
import type { CreatePortalReviewDto, LinkPhoneDto, RequestPhoneLinkOtpDto } from './portal.dto';
import {
  PORTAL_CHECK_PHONE_OWNED_BY_OTHER_USER_SQL,
  PORTAL_COUNT_LINKED_CUSTOMERS_SQL,
  PORTAL_COUNT_UNREAD_CHAT_SQL,
  PORTAL_LINK_CUSTOMERS_BY_PHONE_AND_EMAIL_SQL,
  PORTAL_LINK_CUSTOMERS_BY_PHONE_SQL,
  PORTAL_LIST_BOOKINGS_SQL,
  PORTAL_LIST_ORDERS_SQL,
  PORTAL_SELECT_BOARDING_LOGS_BATCH_SQL,
  PORTAL_SELECT_BOARDING_RESERVATIONS_SQL,
  PORTAL_SELECT_BOARDING_STAYS_BATCH_SQL,
  PORTAL_SELECT_BRANCHES_BY_IDS_SQL,
  PORTAL_SELECT_ENCOUNTER_DIAGNOSES_BATCH_SQL,
  PORTAL_SELECT_FIRST_BRANCH_SQL,
  PORTAL_SELECT_GROOMING_BOOKINGS_SQL,
  PORTAL_SELECT_GROOMING_CHECKLISTS_BATCH_SQL,
  PORTAL_SELECT_LINKED_CUSTOMERS_SQL,
  PORTAL_SELECT_ORDER_EVENTS_BATCH_SQL,
  PORTAL_SELECT_ORDER_ITEMS_BATCH_SQL,
  PORTAL_SELECT_ORG_LOYALTY_PROGRAM_SQL,
  PORTAL_SELECT_PET_ALLERGIES_SQL,
  PORTAL_SELECT_PET_FINALIZED_ENCOUNTERS_SQL,
  PORTAL_SELECT_PET_OWNERSHIP_CHECK_SQL,
  PORTAL_SELECT_PET_PHOTOS_BATCH_SQL,
  PORTAL_SELECT_PET_PRESCRIPTIONS_SQL,
  PORTAL_SELECT_PET_VACCINATIONS_SQL,
  PORTAL_SELECT_PET_WEIGHT_HISTORY_SQL,
  PORTAL_SELECT_PETS_BY_CUSTOMERS_SQL,
  PORTAL_SELECT_POS_SALE_LINES_BATCH_SQL,
  PORTAL_SELECT_POS_SALE_PAYMENT_METHODS_BATCH_SQL,
  PORTAL_SELECT_POS_SALES_BY_CUSTOMERS_SQL,
  PORTAL_SELECT_PRESCRIPTION_ITEMS_BATCH_SQL,
  PORTAL_SELECT_USER_PROFILE_SQL,
  PORTAL_UPDATE_USER_PHONE_SQL,
  PORTAL_UPDATE_USER_PHONE_VERIFIED_SQL,
} from './portal.queries';
import type {
  GetDashboardQueryRow,
  GetPetHealthPassportQueryRow,
  LinkPhoneQueryRow,
  LinkPhoneQueryRow2,
  ListOrdersForProfileQueryRow,
  LoadUserProfileQueryRow,
  PortalBoardingPhotoItemView,
  PortalBookingItemView,
  PortalDashboardView,
  PortalGroomingLiveItemView,
  PortalHealthPassportView,
  PortalLinkPhoneResult,
  PortalLinkedClinicView,
  PortalLoyaltyProgramRow,
  PortalMembershipCardView,
  PortalOrderItemLineView,
  PortalOrderTrackingEventView,
  PortalOrderView,
  PortalPetSummaryView,
  PortalPhoneOtpChannel,
  PortalPhoneOtpRequestResult,
  PortalPosSaleLineView,
  PortalPosSaleView,
  PortalPrescriptionItemView,
  PortalUserProfile,
} from './portal.types';
import { resolveTierForPoints } from '../finance/loyalty.service';

const PHONE_OTP_TTL_SECONDS = 600;
const PHONE_OTP_MAX_ATTEMPTS = 5;

interface PortalPhoneOtpRecord {
  phone: string;
  otpHash: string;
  attempts: number;
  expiresAt: number;
}

interface OrgCustomerGroup {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  customerIds: string[];
}

@Injectable()
export class PortalService {
  private readonly logger = new Logger(PortalService.name);
  private readonly phoneOtpMemoryFallback = new Map<
    string,
    { value: PortalPhoneOtpRecord; expiresAt: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly ecommerce: EcommerceService,
    private readonly cache: AuthCacheService,
    private readonly config: AppConfigService,
    private readonly personalPets: PortalPersonalPetsService,
    private readonly mail: MailService,
  ) {}

  async getDashboard(auth: AuthContext): Promise<PortalDashboardView> {
    const profile = await this.loadUserProfile(auth.userId);
    const { linkedClinics, unreadChatCount } = await this.prisma.withPortalUserTransaction(
      this.buildPortalRlsContext(profile),
      async (client) => {
        const custRes = await client.query<Record<string, unknown>>(
          PORTAL_SELECT_LINKED_CUSTOMERS_SQL,
        );
        const unreadRes = await client.query<GetDashboardQueryRow>(PORTAL_COUNT_UNREAD_CHAT_SQL, [
          profile.id,
        ]);
        return {
          linkedClinics: custRes.rows.map((row) => this.mapLinkedClinic(row)),
          unreadChatCount: Number(unreadRes.rows[0]?.unread_count ?? 0),
        };
      },
    );

    const clinicPets = await this.loadPetsForLinkedClinics(linkedClinics);
    const pets = await this.personalPets.buildUnifiedPetSummaries(profile.id, clinicPets);
    const { items: allBookings } = await this.listBookingsForProfile(profile);
    const { items: allOrders } = await this.listOrdersForProfile(profile);
    const allPosSales = await this.loadPosSalesForLinkedClinics(linkedClinics);

    const nowMs = Date.now();
    const upcomingBookings = allBookings.filter(
      (b) =>
        (b.status === 'PENDING' || b.status === 'CONFIRMED' || b.status === 'CONVERTED') &&
        new Date(b.requested_start_at).getTime() >= nowMs - 24 * 60 * 60 * 1000,
    );

    const uniqueOrgCount = new Set(linkedClinics.map((c) => c.organization_id)).size;

    return {
      profile,
      summary: {
        linked_clinics_count: uniqueOrgCount,
        linked_customers_count: linkedClinics.length,
        pets_count: pets.length,
        upcoming_bookings_count: upcomingBookings.length,
        recent_orders_count: allOrders.length,
        recent_pos_sales_count: allPosSales.length,
        unread_chat_count: unreadChatCount,
      },
      linked_clinics: linkedClinics,
      upcoming_bookings: upcomingBookings.slice(0, 10),
      recent_orders: allOrders.slice(0, 10),
    };
  }

  async requestPhoneLinkOtp(
    auth: AuthContext,
    dto: RequestPhoneLinkOtpDto,
    correlationId?: string,
  ): Promise<PortalPhoneOtpRequestResult> {
    const rawPhone = dto.phone.trim();
    const canonicalPhone = normalizeIndonesianPhone(rawPhone);
    const otpPhoneKey = canonicalPhone ?? rawPhone;
    const profile = await this.loadUserProfile(auth.userId);
    if (!profile.email_verified_at) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verifikasi email akun Anda terlebih dahulu sebelum memverifikasi nomor telepon.',
      });
    }

    const otherOwner = await this.prisma.queryGlobal<{ id: string }>(
      PORTAL_CHECK_PHONE_OWNED_BY_OTHER_USER_SQL,
      [canonicalPhone, rawPhone, auth.userId],
    );
    if (otherOwner.rows[0]) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: 'Nomor telepon tersebut sudah tertaut ke akun pengguna lain.',
      });
    }

    if (profile.phone_verified_at && phonesMatchNormalized(profile.phone, rawPhone)) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message:
          'Nomor telepon ini sudah terverifikasi pada akun Anda. Gunakan Sinkronkan Ulang Klinik tanpa perlu kode OTP baru.',
      });
    }

    const otpCode = String(crypto.randomInt(100_000, 1_000_000));
    const otpHash = sha256Hex(`${auth.userId}:${otpPhoneKey}:${otpCode}`);
    const otpKey = `portal:phone-otp:${auth.userId}`;
    const record: PortalPhoneOtpRecord = {
      phone: otpPhoneKey,
      otpHash,
      attempts: 0,
      expiresAt: Date.now() + PHONE_OTP_TTL_SECONDS * 1000,
    };

    await this.setPhoneOtpEphemeral(otpKey, record, PHONE_OTP_TTL_SECONDS);

    const isTestOnly = this.config.get('NODE_ENV') === 'test';
    const channels: PortalPhoneOtpChannel[] = [];
    const expiresAt = new Date(record.expiresAt);
    const ttlMinutes = Math.max(1, Math.round(PHONE_OTP_TTL_SECONDS / 60));

    // 1. Kirim via WhatsApp Cloud API level platform jika dikonfigurasi (non-test)
    const waToken = this.config.get('WHATSAPP_CLOUD_ACCESS_TOKEN')?.trim() || null;
    const waPhoneNumberId = this.config.get('WHATSAPP_PHONE_NUMBER_ID')?.trim() || null;
    if (!isTestOnly && waToken && waPhoneNumberId) {
      const waTargetDigits = otpPhoneKey.replace(/\D/g, '');
      if (waTargetDigits.length >= 9) {
        const waSent = await this.sendPhoneOtpViaWhatsappCloud({
          accessToken: waToken,
          phoneNumberId: waPhoneNumberId,
          recipientDigits: waTargetDigits,
          otpCode,
          ttlMinutes,
        });
        if (waSent) {
          channels.push('WHATSAPP');
        }
      }
    }

    // 2. Selalu kirim salinan kode OTP 6 digit ke email terverifikasi pemilik akun (Mailpit/SMTP)
    const emailSent = await this.mail.sendActionEmail({
      to: profile.email,
      subject: `Kode Verifikasi Nomor HP Pawsnora: ${otpCode}`,
      brandName: 'Pawsnora',
      brandSubtitle: 'Verifikasi Nomor Telepon Portal Anabul',
      badge: { text: 'VERIFIKASI NOMOR HP', tone: 'forest' },
      heading: 'Kode verifikasi penautan nomor telepon Anda',
      body: `Halo ${profile.full_name}, gunakan kode OTP 6 digit di bawah ini pada Portal Anabul untuk memverifikasi dan menautkan nomor telepon Anda dengan riwayat klinik mitra.`,
      highlightBox: {
        label: 'Kode Verifikasi (OTP)',
        value: otpCode,
        hint: `Berlaku selama ${ttlMinutes} menit · Jangan bagikan ke siapa pun`,
      },
      details: [
        { label: 'Nama Akun', value: profile.full_name },
        { label: 'Nomor HP Ditautkan', value: rawPhone, emphasize: true },
        { label: 'Email Akun', value: profile.email },
        {
          label: 'Berlaku Hingga',
          value: formatEmailDateTime(expiresAt, 'Asia/Jakarta'),
        },
      ],
      noticeBox: {
        tone: 'warning',
        title: 'Peringatan Keamanan',
        text: 'Pawsnora tidak pernah meminta kode OTP Anda melalui telepon, WhatsApp, atau email. Jika Anda tidak mengajukan penautan nomor ini, segera abaikan pesan ini.',
      },
      footnote: 'Email keamanan otomatis dari Pawsnora. Kode OTP hanya berlaku untuk satu kali pakai.',
    });
    if (emailSent) {
      channels.push('EMAIL');
    }

    if (!isTestOnly && channels.length === 0) {
      await this.consumePhoneOtpEphemeral(otpKey);
      throw new DomainException({
        status: HttpStatus.SERVICE_UNAVAILABLE,
        code: 'DEPENDENCY_UNAVAILABLE',
        message:
          'Gagal mengirim kode OTP verifikasi saat ini. Periksa konfigurasi email/WhatsApp server atau coba lagi beberapa saat lagi.',
      });
    }

    const deliveryTargetLabel =
      channels.includes('WHATSAPP') && channels.includes('EMAIL')
        ? `WhatsApp ${rawPhone} & email ${profile.email}`
        : channels.includes('WHATSAPP')
          ? `WhatsApp ${rawPhone}`
          : `email ${profile.email}`;

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      action: 'PORTAL_PHONE_OTP_REQUESTED',
      resourceType: 'User',
      resourceId: auth.userId,
      outcome: 'SUCCESS',
      correlationId,
      metadata: {
        channels,
      },
    });

    return {
      sent: true,
      phone: rawPhone,
      expires_in_seconds: PHONE_OTP_TTL_SECONDS,
      channels,
      delivery_target_label: deliveryTargetLabel,
      ...(isTestOnly ? { dev_otp_code: otpCode } : {}),
    };
  }

  private async sendPhoneOtpViaWhatsappCloud(params: {
    accessToken: string;
    phoneNumberId: string;
    recipientDigits: string;
    otpCode: string;
    ttlMinutes: number;
  }): Promise<boolean> {
    try {
      const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(params.phoneNumberId)}/messages`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.accessToken}`,
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: params.recipientDigits,
          type: 'text',
          text: {
            body: `Kode OTP verifikasi nomor HP Pawsnora Anda: ${params.otpCode}\n\nBerlaku selama ${params.ttlMinutes} menit. Jangan bagikan kode ini kepada siapa pun.`,
          },
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!resp.ok) {
        this.logger.warn(
          { status: resp.status },
          'Pengiriman OTP via WhatsApp Cloud API gagal; melanjutkan fallback email.',
        );
        return false;
      }
      return true;
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Timeout/galat jaringan WhatsApp Cloud API saat kirim OTP; melanjutkan fallback email.',
      );
      return false;
    }
  }

  async linkPhone(
    auth: AuthContext,
    dto: LinkPhoneDto,
    correlationId?: string,
  ): Promise<PortalLinkPhoneResult> {
    const rawPhone = dto.phone.trim();
    const canonicalPhone = normalizeIndonesianPhone(rawPhone);
    const otpPhoneKey = canonicalPhone ?? rawPhone;
    const profile = await this.loadUserProfile(auth.userId);
    if (!profile.email_verified_at) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verifikasi email akun Anda terlebih dahulu sebelum menautkan nomor telepon.',
      });
    }

    const otherOwner = await this.prisma.queryGlobal<{ id: string }>(
      PORTAL_CHECK_PHONE_OWNED_BY_OTHER_USER_SQL,
      [canonicalPhone, rawPhone, auth.userId],
    );
    if (otherOwner.rows[0]) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: 'Nomor telepon tersebut sudah tertaut ke akun pengguna lain.',
      });
    }

    const otpCode = dto.otp_code?.trim();
    let phoneVerified = false;

    if (otpCode) {
      const otpKey = `portal:phone-otp:${auth.userId}`;
      const record = await this.consumePhoneOtpEphemeral(otpKey);
      if (!record || record.expiresAt <= Date.now()) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Kode OTP telepon tidak valid atau telah kedaluwarsa. Minta kode OTP baru.',
        });
      }
      if (record.attempts >= PHONE_OTP_MAX_ATTEMPTS) {
        throw new DomainException({
          status: HttpStatus.TOO_MANY_REQUESTS,
          code: 'RATE_LIMITED',
          message: 'Terlalu banyak percobaan OTP gagal. Silakan minta kode OTP baru.',
        });
      }

      const expectedBuf = Buffer.from(record.otpHash, 'hex');
      const actualBuf = Buffer.from(
        sha256Hex(`${auth.userId}:${otpPhoneKey}:${otpCode}`),
        'hex',
      );
      const isMatch =
        record.phone === otpPhoneKey &&
        expectedBuf.length === actualBuf.length &&
        crypto.timingSafeEqual(expectedBuf, actualBuf);

      if (!isMatch) {
        const nextAttempts = record.attempts + 1;
        if (nextAttempts < PHONE_OTP_MAX_ATTEMPTS) {
          const remainingTtl = Math.max(1, Math.ceil((record.expiresAt - Date.now()) / 1000));
          await this.setPhoneOtpEphemeral(
            otpKey,
            { ...record, attempts: nextAttempts },
            remainingTtl,
          );
        }
        throw new DomainException({
          status:
            nextAttempts >= PHONE_OTP_MAX_ATTEMPTS
              ? HttpStatus.TOO_MANY_REQUESTS
              : HttpStatus.BAD_REQUEST,
          code: nextAttempts >= PHONE_OTP_MAX_ATTEMPTS ? 'RATE_LIMITED' : 'VALIDATION_ERROR',
          message:
            nextAttempts >= PHONE_OTP_MAX_ATTEMPTS
              ? 'Terlalu banyak percobaan OTP gagal. Silakan minta kode OTP baru.'
              : 'Kode OTP telepon tidak cocok dengan nomor telepon yang dimasukkan.',
        });
      }

      phoneVerified = true;
      await this.prisma.queryGlobal(PORTAL_UPDATE_USER_PHONE_VERIFIED_SQL, [
        auth.userId,
        rawPhone,
      ]);
    } else {
      const isSameAlreadyVerifiedPhone =
        Boolean(profile.phone_verified_at) && phonesMatchNormalized(profile.phone, rawPhone);
      if (isSameAlreadyVerifiedPhone) {
        phoneVerified = true;
      } else {
        await this.prisma.queryGlobal(PORTAL_UPDATE_USER_PHONE_SQL, [auth.userId, rawPhone]);
      }
    }

    const { newlyLinkedIds, totalLinked } = await this.prisma.withPortalUserTransaction(
      {
        userId: auth.userId,
        email: profile.email,
        phone: phoneVerified ? otpPhoneKey : null,
      },
      async (client) => {
        const updated = await client.query<LinkPhoneQueryRow>(
          phoneVerified
            ? PORTAL_LINK_CUSTOMERS_BY_PHONE_SQL
            : PORTAL_LINK_CUSTOMERS_BY_PHONE_AND_EMAIL_SQL,
          phoneVerified
            ? [auth.userId, rawPhone, profile.email, canonicalPhone]
            : [auth.userId, profile.email],
        );
        const countRes = await client.query<LinkPhoneQueryRow2>(PORTAL_COUNT_LINKED_CUSTOMERS_SQL, [
          auth.userId,
        ]);
        return {
          newlyLinkedIds: updated.rows.map((r) => r.id),
          totalLinked: Number(countRes.rows[0]?.cnt ?? 0),
        };
      },
    );

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      action: 'PORTAL_PHONE_LINKED',
      resourceType: 'User',
      resourceId: auth.userId,
      outcome: 'SUCCESS',
      correlationId,
      metadata: {
        phone_verified: phoneVerified,
        newly_linked_count: newlyLinkedIds.length,
        total_linked_customers: totalLinked,
      },
    });

    return {
      phone: rawPhone,
      phone_verified: phoneVerified,
      newly_linked_count: newlyLinkedIds.length,
      total_linked_customers: totalLinked,
      linked_customer_ids: newlyLinkedIds,
    };
  }

  async listPets(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<PortalPetSummaryView[] | EnvelopedPayload<PortalPetSummaryView[]>> {
    const profile = await this.loadUserProfile(auth.userId);
    const linkedClinics = await this.loadLinkedClinics(profile);
    const clinicPets = await this.loadPetsForLinkedClinics(linkedClinics);
    const allPets = await this.personalPets.buildUnifiedPetSummaries(profile.id, clinicPets);
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 50,
    });
    if (!pag.requested) {
      return allPets;
    }
    const { slice, pagination } = paginateArray(allPets, pag.page, pag.pageSize);
    return envelopedPaginated(slice, pagination.page, pagination.page_size, pagination.total);
  }

  async getPetHealthPassport(auth: AuthContext, petId: string): Promise<PortalHealthPassportView> {
    const profile = await this.loadUserProfile(auth.userId);
    const linkedClinics = await this.loadLinkedClinics(profile);

    // 1. Jika petId adalah profil anabul pribadi (user_pets.id) milik user -> bangun Unified Passport lintas-klinik
    if (await this.personalPets.hasOwnedPersonalPet(profile.id, petId)) {
      return this.personalPets.buildUnifiedPassportForUserPet(profile, linkedClinics, petId);
    }

    const groups = this.groupByOrganization(linkedClinics);

    for (const group of groups) {
      const match = await this.prisma.withTenantTransaction(
        group.organizationId,
        async (client) => {
          const petRes = await client.query<Record<string, unknown>>(
            PORTAL_SELECT_PET_OWNERSHIP_CHECK_SQL,
            [group.organizationId, group.customerIds, petId],
          );
          const petRow = petRes.rows[0];
          if (!petRow) {
            return null;
          }

          // Bila rekam klinik ini tertaut ke user_pet aktif milik user, delegasikan ke Unified Passport
          if (
            petRow.user_pet_id &&
            petRow.active_user_pet_owner_id &&
            String(petRow.active_user_pet_owner_id) === profile.id
          ) {
            return { linkedUserPetId: String(petRow.user_pet_id) } as const;
          }

          const [branchRes, vacRes, weightRes, allergyRes, encRes, rxRes] = await Promise.all([
            client.query<GetPetHealthPassportQueryRow>(PORTAL_SELECT_FIRST_BRANCH_SQL, [
              group.organizationId,
            ]),
            client.query<Record<string, unknown>>(PORTAL_SELECT_PET_VACCINATIONS_SQL, [
              group.organizationId,
              petId,
            ]),
            client.query<Record<string, unknown>>(PORTAL_SELECT_PET_WEIGHT_HISTORY_SQL, [
              group.organizationId,
              petId,
            ]),
            client.query<Record<string, unknown>>(PORTAL_SELECT_PET_ALLERGIES_SQL, [
              group.organizationId,
              petId,
            ]),
            client.query<Record<string, unknown>>(PORTAL_SELECT_PET_FINALIZED_ENCOUNTERS_SQL, [
              group.organizationId,
              petId,
            ]),
            client.query<Record<string, unknown>>(PORTAL_SELECT_PET_PRESCRIPTIONS_SQL, [
              group.organizationId,
              petId,
            ]),
          ]);

          const rxIds = rxRes.rows.map((r) => String(r.id));
          const rxItemsByRx = new Map<string, PortalPrescriptionItemView[]>();
          if (rxIds.length > 0) {
            const rxItemRes = await client.query<Record<string, unknown>>(
              PORTAL_SELECT_PRESCRIPTION_ITEMS_BATCH_SQL,
              [group.organizationId, rxIds],
            );
            for (const item of rxItemRes.rows) {
              const rxId = String(item.prescription_id);
              const list = rxItemsByRx.get(rxId) ?? [];
              list.push({
                id: String(item.id),
                product_name: String(item.product_name),
                instructions: String(item.instructions),
                dosage_notes: item.dosage_notes ? String(item.dosage_notes) : null,
                quantity_prescribed: String(item.quantity_prescribed),
                quantity_dispensed: String(item.quantity_dispensed),
              });
              rxItemsByRx.set(rxId, list);
            }
          }

          const encounterIds = encRes.rows.map((e) => String(e.id));
          const diagByEncounter = new Map<
            string,
            Array<{ code: string; display_name: string; certainty: string; is_primary: boolean }>
          >();
          if (encounterIds.length > 0) {
            const diagRes = await client.query<Record<string, unknown>>(
              PORTAL_SELECT_ENCOUNTER_DIAGNOSES_BATCH_SQL,
              [group.organizationId, encounterIds],
            );
            for (const d of diagRes.rows) {
              const encId = String(d.encounter_id);
              const list = diagByEncounter.get(encId) ?? [];
              list.push({
                code: String(d.code),
                display_name: String(d.display_name),
                certainty: String(d.certainty),
                is_primary: Boolean(d.is_primary),
              });
              diagByEncounter.set(encId, list);
            }
          }

          const latestWeight = weightRes.rows[0];
          const primaryBranchName = branchRes.rows[0]?.name ?? null;
          const singleClinicRef: PortalLinkedClinicPetRef = {
            organization_id: group.organizationId,
            organization_name: group.organizationName,
            organization_slug: group.organizationSlug,
            pet_id: String(petRow.id),
            clinic_pet_id: String(petRow.id),
            customer_id: String(petRow.customer_id),
            clinic_pet_name: String(petRow.name),
            primary_branch_name: primaryBranchName,
            species_code: String(petRow.species_code),
            species_name: String(petRow.species_name),
            breed_name: petRow.breed_name ? String(petRow.breed_name) : null,
            microchip_no: petRow.microchip_no ? String(petRow.microchip_no) : null,
          };

          const petSummary: PortalPetSummaryView = {
            id: String(petRow.id),
            organization_id: group.organizationId,
            organization_name: group.organizationName,
            organization_slug: group.organizationSlug,
            primary_branch_name: primaryBranchName,
            customer_id: String(petRow.customer_id),
            name: String(petRow.name),
            species_code: String(petRow.species_code),
            species_name: String(petRow.species_name),
            species_label: String(petRow.species_name),
            breed_name: petRow.breed_name ? String(petRow.breed_name) : null,
            gender: String(petRow.gender),
            is_neutered: petRow.is_neutered == null ? null : Boolean(petRow.is_neutered),
            birth_date: petRow.birth_date
              ? new Date(String(petRow.birth_date)).toISOString().slice(0, 10)
              : null,
            microchip_no: petRow.microchip_no ? String(petRow.microchip_no) : null,
            color: petRow.color ? String(petRow.color) : null,
            latest_weight_kg: latestWeight?.weight_kg ? String(latestWeight.weight_kg) : null,
            latest_weight_measured_at: latestWeight?.measured_at
              ? new Date(String(latestWeight.measured_at)).toISOString()
              : null,
            active_allergies_count: allergyRes.rows.length,
            vaccinations_count: vacRes.rows.length,
            source: 'CLINIC_LINKED',
            user_pet_id: null,
            primary_clinic_pet_id: String(petRow.id),
            linked_clinics: [singleClinicRef],
            photo_url: null,
            allergies_note: null,
            temperament_note: null,
          };

          const passportCode = `PCO-VP-${String(petRow.id).slice(0, 8).toUpperCase()}`;

          return {
            passport: {
              passport_code: passportCode,
              generated_at: new Date().toISOString(),
              pet: petSummary,
              personal_pet: null,
              linked_clinics: [singleClinicRef],
              vaccinations: vacRes.rows.map((v) => ({
                id: String(v.id),
                vaccine_name: String(v.vaccine_name),
                manufacturer: v.manufacturer ? String(v.manufacturer) : null,
                batch_number: v.batch_number ? String(v.batch_number) : null,
                dose_description: v.dose_description ? String(v.dose_description) : null,
                administered_at: new Date(String(v.administered_at)).toISOString(),
                next_due_date: v.next_due_date
                  ? new Date(String(v.next_due_date)).toISOString().slice(0, 10)
                  : null,
                branch_name: v.branch_name ? String(v.branch_name) : null,
                administered_by_name: v.administered_by_name ? String(v.administered_by_name) : null,
                provenance: String(v.provenance),
                notes: v.notes ? String(v.notes) : null,
                source: 'CLINIC_VERIFIED' as const,
                is_official_certificate_eligible: true,
                record_kind: 'VACCINE' as const,
                clinic_name: group.organizationName,
                clinic_or_vet_note: null,
                organization_id: group.organizationId,
                book_photo_url: null,
              })),
              weight_history: weightRes.rows.map((w) => ({
                id: String(w.id),
                encounter_id: w.encounter_id ? String(w.encounter_id) : null,
                weight_kg: String(w.weight_kg),
                provenance: String(w.provenance),
                measured_at: new Date(String(w.measured_at)).toISOString(),
                source: 'CLINIC_VERIFIED' as const,
                clinic_name: group.organizationName,
                organization_id: group.organizationId,
                note: null,
              })),
              allergies: allergyRes.rows.map((a) => ({
                id: String(a.id),
                allergen_name: String(a.allergen_name),
                allergen_category: a.allergen_category ? String(a.allergen_category) : null,
                reaction: a.reaction ? String(a.reaction) : null,
                severity: String(a.severity),
                provenance: String(a.provenance),
                notes: a.notes ? String(a.notes) : null,
                source: 'CLINIC_VERIFIED' as const,
                clinic_name: group.organizationName,
                organization_id: group.organizationId,
              })),
              encounters: encRes.rows.map((e) => ({
                id: String(e.id),
                organization_id: group.organizationId,
                organization_slug: group.organizationSlug,
                clinic_name: group.organizationName,
                branch_code: e.branch_code ? String(e.branch_code) : null,
                branch_name: e.branch_name ? String(e.branch_name) : null,
                occurred_at: new Date(String(e.occurred_at)).toISOString(),
                status: String(e.status),
                chief_complaint: e.chief_complaint ? String(e.chief_complaint) : null,
                assessment: e.assessment ? String(e.assessment) : null,
                plan: e.plan ? String(e.plan) : null,
                finalized_at: e.finalized_at ? new Date(String(e.finalized_at)).toISOString() : null,
                attending_vet_name: e.attending_vet_name ? String(e.attending_vet_name) : null,
                diagnoses: diagByEncounter.get(String(e.id)) ?? [],
              })),
              prescriptions: rxRes.rows.map((rx) => ({
                id: String(rx.id),
                organization_id: group.organizationId,
                clinic_name: group.organizationName,
                encounter_id: String(rx.encounter_id),
                branch_name: rx.branch_name ? String(rx.branch_name) : null,
                prescribed_by_name: rx.prescribed_by_name ? String(rx.prescribed_by_name) : null,
                status: String(rx.status),
                authorized_at: rx.authorized_at
                  ? new Date(String(rx.authorized_at)).toISOString()
                  : null,
                expires_at: rx.expires_at ? new Date(String(rx.expires_at)).toISOString() : null,
                notes: rx.notes ? String(rx.notes) : null,
                created_at: new Date(String(rx.created_at)).toISOString(),
                items: rxItemsByRx.get(String(rx.id)) ?? [],
              })),
            } satisfies PortalHealthPassportView,
          } as const;
        },
      );

      if (match && 'linkedUserPetId' in match && match.linkedUserPetId) {
        if (await this.personalPets.hasOwnedPersonalPet(profile.id, match.linkedUserPetId)) {
          return this.personalPets.buildUnifiedPassportForUserPet(
            profile,
            linkedClinics,
            match.linkedUserPetId,
          );
        }
      }
      if (match && 'passport' in match && match.passport) {
        return match.passport;
      }
    }

    throw new DomainException({
      status: HttpStatus.NOT_FOUND,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Paspor kesehatan hewan tidak ditemukan atau tidak tertaut ke akun Anda.',
    });
  }

  async listGroomingLive(
    auth: AuthContext,
    pagination?: { page?: string; page_size?: string },
  ): Promise<PortalGroomingLiveItemView[] | EnvelopedPayload<PortalGroomingLiveItemView[]>> {
    const pag = parsePaginationQuery(pagination?.page, pagination?.page_size, {
      defaultPageSize: 8,
      maxPageSize: 50,
    });
    const profile = await this.loadUserProfile(auth.userId);
    const linkedClinics = await this.loadLinkedClinics(profile);
    const groups = this.groupByOrganization(linkedClinics);

    const results: PortalGroomingLiveItemView[] = [];
    for (const group of groups) {
      const orgItems = await this.prisma.withTenantTransaction(
        group.organizationId,
        async (client) => {
          const bookingsRes = await client.query<Record<string, unknown>>(
            PORTAL_SELECT_GROOMING_BOOKINGS_SQL,
            [group.organizationId, group.customerIds],
          );
          if (bookingsRes.rows.length === 0) {
            return [];
          }
          const bookingIds = bookingsRes.rows.map((r) => String(r.id));
          const checkRes = await client.query<Record<string, unknown>>(
            PORTAL_SELECT_GROOMING_CHECKLISTS_BATCH_SQL,
            [group.organizationId, bookingIds],
          );

          const checklistsByBooking = new Map<string, Array<Record<string, unknown>>>();
          for (const row of checkRes.rows) {
            const bId = String(row.grooming_booking_id);
            const list = checklistsByBooking.get(bId) ?? [];
            list.push(row);
            checklistsByBooking.set(bId, list);
          }

          return bookingsRes.rows.map((b) => {
            const bId = String(b.id);
            const clRows = checklistsByBooking.get(bId) ?? [];
            const { total, completed } = this.computeChecklistProgress(clRows, String(b.status));

            return {
              id: bId,
              organization_id: group.organizationId,
              organization_name: group.organizationName,
              branch_id: String(b.branch_id),
              branch_name: String(b.branch_name),
              pet_id: String(b.pet_id),
              pet_name: String(b.pet_name),
              service_name: String(b.service_name),
              groomer_name: b.groomer_name ? String(b.groomer_name) : null,
              status: String(b.status),
              scheduled_starts_at: new Date(String(b.scheduled_starts_at)).toISOString(),
              scheduled_ends_at: new Date(String(b.scheduled_ends_at)).toISOString(),
              intake_condition_note: b.intake_condition_note
                ? String(b.intake_condition_note)
                : null,
              completion_notes: b.completion_notes ? String(b.completion_notes) : null,
              checklist_progress: {
                total_items: total,
                completed_items: completed,
                progress_percent: total > 0 ? Math.round((completed / total) * 100) : 0,
              },
              checklists: clRows.map((c) => ({
                id: String(c.id),
                phase: String(c.phase),
                items: c.items_json,
                notes: c.notes ? String(c.notes) : null,
                created_at: new Date(String(c.created_at)).toISOString(),
              })),
              updated_at: new Date(String(b.updated_at)).toISOString(),
            } satisfies PortalGroomingLiveItemView;
          });
        },
      );
      results.push(...orgItems);
    }

    results.sort(
      (a, b) =>
        new Date(b.scheduled_starts_at).getTime() - new Date(a.scheduled_starts_at).getTime(),
    );
    if (pag.requested) {
      const { slice, pagination: meta } = paginateArray(results, pag.page, pag.pageSize);
      return envelopedPaginated(slice, meta.page, meta.page_size, meta.total);
    }
    return results;
  }

  async listBoardingPhotos(
    auth: AuthContext,
    pagination?: { page?: string; page_size?: string },
  ): Promise<PortalBoardingPhotoItemView[] | EnvelopedPayload<PortalBoardingPhotoItemView[]>> {
    const pag = parsePaginationQuery(pagination?.page, pagination?.page_size, {
      defaultPageSize: 8,
      maxPageSize: 50,
    });
    const profile = await this.loadUserProfile(auth.userId);
    const linkedClinics = await this.loadLinkedClinics(profile);
    const groups = this.groupByOrganization(linkedClinics);

    const results: PortalBoardingPhotoItemView[] = [];
    for (const group of groups) {
      const orgItems = await this.prisma.withTenantTransaction(
        group.organizationId,
        async (client) => {
          const resvRes = await client.query<Record<string, unknown>>(
            PORTAL_SELECT_BOARDING_RESERVATIONS_SQL,
            [group.organizationId, group.customerIds],
          );
          if (resvRes.rows.length === 0) {
            return [];
          }

          const reservationIds = resvRes.rows.map((r) => String(r.reservation_id));
          const petIds = [...new Set(resvRes.rows.map((r) => String(r.pet_id)))];

          const [staysRes, photosRes] = await Promise.all([
            client.query<Record<string, unknown>>(PORTAL_SELECT_BOARDING_STAYS_BATCH_SQL, [
              group.organizationId,
              reservationIds,
            ]),
            client.query<Record<string, unknown>>(PORTAL_SELECT_PET_PHOTOS_BATCH_SQL, [
              group.organizationId,
              petIds,
            ]),
          ]);

          const stayIds = staysRes.rows.map((s) => String(s.id));
          const logsRes =
            stayIds.length > 0
              ? await client.query<Record<string, unknown>>(PORTAL_SELECT_BOARDING_LOGS_BATCH_SQL, [
                  group.organizationId,
                  stayIds,
                ])
              : { rows: [] };

          const staysByResv = new Map<string, Array<Record<string, unknown>>>();
          for (const s of staysRes.rows) {
            const rId = String(s.reservation_id);
            const list = staysByResv.get(rId) ?? [];
            list.push(s);
            staysByResv.set(rId, list);
          }

          const logsByStay = new Map<string, Array<Record<string, unknown>>>();
          for (const l of logsRes.rows) {
            const sId = String(l.boarding_stay_id);
            const list = logsByStay.get(sId) ?? [];
            list.push(l);
            logsByStay.set(sId, list);
          }

          const photosByPet = new Map<string, Array<Record<string, unknown>>>();
          for (const p of photosRes.rows) {
            const pId = String(p.pet_id);
            const list = photosByPet.get(pId) ?? [];
            list.push(p);
            photosByPet.set(pId, list);
          }

          return resvRes.rows.map((r) => {
            const rId = String(r.reservation_id);
            const pId = String(r.pet_id);
            const stays = staysByResv.get(rId) ?? [];
            const dailyLogs = stays.flatMap((s) => logsByStay.get(String(s.id)) ?? []);
            const photos = photosByPet.get(pId) ?? [];

            return {
              reservation_id: rId,
              organization_id: group.organizationId,
              organization_name: group.organizationName,
              branch_id: String(r.branch_id),
              branch_name: String(r.branch_name),
              pet_id: pId,
              pet_name: String(r.pet_name),
              status: String(r.status),
              planned_check_in: new Date(String(r.planned_check_in)).toISOString(),
              planned_check_out: new Date(String(r.planned_check_out)).toISOString(),
              feeding_instructions: r.feeding_instructions ? String(r.feeding_instructions) : null,
              medication_instructions: r.medication_instructions
                ? String(r.medication_instructions)
                : null,
              special_notes: r.special_notes ? String(r.special_notes) : null,
              stays: stays.map((s) => ({
                id: String(s.id),
                room_code: String(s.room_code),
                room_name: String(s.room_name),
                room_tier: String(s.room_tier),
                checked_in_at: new Date(String(s.checked_in_at)).toISOString(),
                checked_out_at: s.checked_out_at
                  ? new Date(String(s.checked_out_at)).toISOString()
                  : null,
                check_in_assessment: s.check_in_assessment ? String(s.check_in_assessment) : null,
              })),
              daily_logs: dailyLogs.map((l) => ({
                id: String(l.id),
                boarding_stay_id: String(l.boarding_stay_id),
                log_date: new Date(String(l.log_date)).toISOString().slice(0, 10),
                appetite_notes: l.appetite_notes ? String(l.appetite_notes) : null,
                activity_notes: l.activity_notes ? String(l.activity_notes) : null,
                medication_given_notes: l.medication_given_notes
                  ? String(l.medication_given_notes)
                  : null,
                recorded_by_name: l.recorded_by_name ? String(l.recorded_by_name) : null,
                created_at: new Date(String(l.created_at)).toISOString(),
              })),
              photos: photos.map((ph) => ({
                id: String(ph.id),
                file_asset_id: String(ph.file_asset_id),
                original_filename: String(ph.original_filename),
                mime_type: String(ph.mime_type),
                caption: ph.caption ? String(ph.caption) : null,
                is_primary: Boolean(ph.is_primary),
                created_at: new Date(String(ph.created_at)).toISOString(),
              })),
            } satisfies PortalBoardingPhotoItemView;
          });
        },
      );
      results.push(...orgItems);
    }

    results.sort(
      (a, b) => new Date(b.planned_check_in).getTime() - new Date(a.planned_check_in).getTime(),
    );
    if (pag.requested) {
      const { slice, pagination: meta } = paginateArray(results, pag.page, pag.pageSize);
      return envelopedPaginated(slice, meta.page, meta.page_size, meta.total);
    }
    return results;
  }

  async listOrders(
    auth: AuthContext,
    pagination?: { page?: string; page_size?: string },
  ): Promise<PortalOrderView[] | EnvelopedPayload<PortalOrderView[]>> {
    const profile = await this.loadUserProfile(auth.userId);
    const { items, meta } = await this.listOrdersForProfile(profile, pagination);
    return wrapOptionalPagination(items, meta);
  }

  async listBookings(
    auth: AuthContext,
    pagination?: { page?: string; page_size?: string },
  ): Promise<PortalBookingItemView[] | EnvelopedPayload<PortalBookingItemView[]>> {
    const profile = await this.loadUserProfile(auth.userId);
    const { items, meta } = await this.listBookingsForProfile(profile, pagination);
    return wrapOptionalPagination(items, meta);
  }

  async listPosSales(
    auth: AuthContext,
    pagination?: { page?: string; page_size?: string },
  ): Promise<PortalPosSaleView[] | EnvelopedPayload<PortalPosSaleView[]>> {
    const profile = await this.loadUserProfile(auth.userId);
    const linkedClinics = await this.loadLinkedClinics(profile);
    const allSales = await this.loadPosSalesForLinkedClinics(linkedClinics);
    const pag = parsePaginationQuery(pagination?.page, pagination?.page_size, {
      defaultPageSize: 10,
      maxPageSize: 50,
    });
    if (!pag.requested) {
      return allSales;
    }
    const { slice, pagination: meta } = paginateArray(allSales, pag.page, pag.pageSize);
    return envelopedPaginated(slice, meta.page, meta.page_size, meta.total);
  }

  private async loadPosSalesForLinkedClinics(
    linkedClinics: PortalLinkedClinicView[],
  ): Promise<PortalPosSaleView[]> {
    const groups = this.groupByOrganization(linkedClinics);
    const results: PortalPosSaleView[] = [];

    for (const group of groups) {
      const orgSales = await this.prisma.withTenantTransaction(
        group.organizationId,
        async (client) => {
          const salesRes = await client.query<Record<string, unknown>>(
            PORTAL_SELECT_POS_SALES_BY_CUSTOMERS_SQL,
            [group.organizationId, group.customerIds],
          );
          if (salesRes.rows.length === 0) return [];

          const saleIds = salesRes.rows.map((r) => String(r.id));
          const invoiceIds = [
            ...new Set(
              salesRes.rows
                .map((r) => (r.invoice_id ? String(r.invoice_id) : null))
                .filter((id): id is string => Boolean(id)),
            ),
          ];

          const linesRes = await client.query<Record<string, unknown>>(
            PORTAL_SELECT_POS_SALE_LINES_BATCH_SQL,
            [group.organizationId, saleIds],
          );

          const linesBySale = new Map<string, PortalPosSaleLineView[]>();
          for (const row of linesRes.rows) {
            const sId = String(row.sale_id);
            const arr = linesBySale.get(sId) ?? [];
            arr.push({
              id: String(row.id),
              description: String(row.description),
              quantity: String(row.quantity),
              unit_price: String(row.unit_price),
              discount_amount: String(row.discount_amount ?? '0'),
              line_total: String(row.line_total),
            });
            linesBySale.set(sId, arr);
          }

          const methodsByInvoice = new Map<string, string[]>();
          if (invoiceIds.length > 0) {
            const payRes = await client.query<Record<string, unknown>>(
              PORTAL_SELECT_POS_SALE_PAYMENT_METHODS_BATCH_SQL,
              [group.organizationId, invoiceIds],
            );
            for (const row of payRes.rows) {
              const invId = String(row.invoice_id);
              const method = String(row.payment_method);
              const list = methodsByInvoice.get(invId) ?? [];
              if (!list.includes(method)) list.push(method);
              methodsByInvoice.set(invId, list);
            }
          }

          return salesRes.rows.map((r): PortalPosSaleView => {
            const saleId = String(r.id);
            const invId = r.invoice_id ? String(r.invoice_id) : null;
            return {
              id: saleId,
              organization_id: group.organizationId,
              organization_name: group.organizationName,
              organization_slug: group.organizationSlug,
              branch_id: String(r.branch_id),
              branch_code: r.branch_code ? String(r.branch_code) : null,
              branch_name: r.branch_name ? String(r.branch_name) : null,
              sale_number: String(r.sale_number),
              status: String(r.status),
              currency_code: String(r.currency_code ?? 'IDR'),
              subtotal: String(r.subtotal ?? '0'),
              discount_total: String(r.discount_total ?? '0'),
              tax_total: String(r.tax_total ?? '0'),
              grand_total: String(r.grand_total ?? '0'),
              payment_methods: invId ? (methodsByInvoice.get(invId) ?? []) : [],
              completed_at: r.completed_at ? new Date(String(r.completed_at)).toISOString() : null,
              created_at: new Date(String(r.created_at)).toISOString(),
              items: linesBySale.get(saleId) ?? [],
            };
          });
        },
      );
      results.push(...orgSales);
    }

    results.sort(
      (a, b) =>
        new Date(b.completed_at ?? b.created_at).getTime() -
        new Date(a.completed_at ?? a.created_at).getTime(),
    );
    return results;
  }

  private async loadUserProfile(userId: string): Promise<PortalUserProfile> {
    const res = await this.prisma.queryGlobal<LoadUserProfileQueryRow>(
      PORTAL_SELECT_USER_PROFILE_SQL,
      [userId],
    );

    const u = res.rows[0];
    if (!u) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Pengguna tidak ditemukan.',
      });
    }

    return {
      id: u.id,
      email: u.email,
      full_name: u.full_name,
      phone: u.phone,
      principal_type: u.principal_type,
      email_verified_at: u.email_verified_at?.toISOString() ?? null,
      phone_verified_at: u.phone_verified_at?.toISOString() ?? null,
    };
  }

  private buildPortalRlsContext(profile: PortalUserProfile) {
    return {
      userId: profile.id,
      email: profile.email_verified_at ? profile.email : null,
      phone: profile.phone_verified_at
        ? (normalizeIndonesianPhone(profile.phone) ?? profile.phone)
        : null,
    };
  }

  private async setPhoneOtpEphemeral(
    key: string,
    value: PortalPhoneOtpRecord,
    ttlSeconds: number,
  ): Promise<void> {
    if (this.phoneOtpMemoryFallback.size >= 1000) {
      const now = Date.now();
      for (const [k, entry] of this.phoneOtpMemoryFallback.entries()) {
        if (entry.expiresAt <= now) this.phoneOtpMemoryFallback.delete(k);
      }
    }
    this.phoneOtpMemoryFallback.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
    await this.cache.setJson(key, value, ttlSeconds);
  }

  private async consumePhoneOtpEphemeral(key: string): Promise<PortalPhoneOtpRecord | null> {
    const fromRedis = await this.cache.consumeJson<PortalPhoneOtpRecord>(key);
    if (fromRedis !== null) {
      this.phoneOtpMemoryFallback.delete(key);
      return fromRedis;
    }
    const local = this.phoneOtpMemoryFallback.get(key);
    this.phoneOtpMemoryFallback.delete(key);
    if (!local || local.expiresAt <= Date.now()) {
      return null;
    }
    return local.value;
  }

  private async loadLinkedClinics(profile: PortalUserProfile): Promise<PortalLinkedClinicView[]> {
    return this.prisma.withPortalUserTransaction(
      this.buildPortalRlsContext(profile),
      async (client) => {
        const res = await client.query<Record<string, unknown>>(PORTAL_SELECT_LINKED_CUSTOMERS_SQL);
        return res.rows.map((r) => this.mapLinkedClinic(r));
      },
    );
  }

  private async loadPetsForLinkedClinics(
    linkedClinics: PortalLinkedClinicView[],
  ): Promise<ClinicPetSummaryRow[]> {
    const groups = this.groupByOrganization(linkedClinics);
    const pets: ClinicPetSummaryRow[] = [];

    for (const group of groups) {
      const orgPets = await this.prisma.withTenantTransaction(
        group.organizationId,
        async (client) => {
          const [branchRes, petRes] = await Promise.all([
            client.query<GetPetHealthPassportQueryRow>(PORTAL_SELECT_FIRST_BRANCH_SQL, [
              group.organizationId,
            ]),
            client.query<Record<string, unknown>>(PORTAL_SELECT_PETS_BY_CUSTOMERS_SQL, [
              group.organizationId,
              group.customerIds,
            ]),
          ]);
          const primaryBranchName = branchRes.rows[0]?.name ?? null;

          return petRes.rows.map(
            (row) =>
              ({
                id: String(row.id),
                user_pet_id: row.user_pet_id ? String(row.user_pet_id) : null,
                organization_id: group.organizationId,
                organization_name: group.organizationName,
                organization_slug: group.organizationSlug,
                primary_branch_name: primaryBranchName,
                customer_id: String(row.customer_id),
                name: String(row.name),
                species_code: String(row.species_code),
                species_name: String(row.species_name),
                breed_name: row.breed_name ? String(row.breed_name) : null,
                gender: String(row.gender),
                is_neutered: row.is_neutered == null ? null : Boolean(row.is_neutered),
                birth_date: row.birth_date
                  ? new Date(String(row.birth_date)).toISOString().slice(0, 10)
                  : null,
                microchip_no: row.microchip_no ? String(row.microchip_no) : null,
                color: row.color ? String(row.color) : null,
                latest_weight_kg: row.latest_weight_kg ? String(row.latest_weight_kg) : null,
                latest_weight_measured_at: row.latest_weight_measured_at
                  ? new Date(String(row.latest_weight_measured_at)).toISOString()
                  : null,
                active_allergies_count: Number(row.active_allergies_count ?? 0),
                vaccinations_count: Number(row.vaccinations_count ?? 0),
              }) satisfies ClinicPetSummaryRow,
          );
        },
      );
      pets.push(...orgPets);
    }

    return pets;
  }

  private async listBookingsForProfile(
    profile: PortalUserProfile,
    pagination?: { page?: string; page_size?: string },
  ): Promise<{
    items: PortalBookingItemView[];
    meta: Awaited<ReturnType<typeof queryPaginatedRows>>['meta'];
  }> {
    const { rows: rawRows, meta } = await this.prisma.withPortalUserTransaction(
      this.buildPortalRlsContext(profile),
      async (client) =>
        queryPaginatedRows<Record<string, unknown>>(
          client,
          PORTAL_LIST_BOOKINGS_SQL,
          [],
          pagination?.page,
          pagination?.page_size,
          { defaultPageSize: 8, maxPageSize: 50, legacyLimit: 100 },
        ),
    );

    const branchMap = await this.loadBranchLookupForRows(rawRows);
    const items = rawRows.map((row) => {
      const branch = branchMap.get(String(row.branch_id));
      return {
        id: String(row.id),
        organization_id: String(row.organization_id),
        organization_name: String(row.organization_name),
        organization_slug: String(row.organization_slug),
        branch_id: String(row.branch_id),
        branch_code: branch?.code ?? null,
        branch_name: branch?.name ?? null,
        booking_code: String(row.booking_code),
        service_id: row.service_id ? String(row.service_id) : null,
        service_name_snapshot: String(row.service_name_snapshot),
        customer_name: String(row.customer_name),
        customer_phone: String(row.customer_phone),
        customer_email: row.customer_email ? String(row.customer_email) : null,
        pet_name: String(row.pet_name),
        species_label: String(row.species_label),
        requested_start_at: new Date(String(row.requested_start_at)).toISOString(),
        notes: row.notes ? String(row.notes) : null,
        voucher_code: row.voucher_code ? String(row.voucher_code) : null,
        status: String(row.status),
        rejection_reason: row.rejection_reason ? String(row.rejection_reason) : null,
        converted_appointment_id: row.converted_appointment_id
          ? String(row.converted_appointment_id)
          : null,
        created_at: new Date(String(row.created_at)).toISOString(),
      };
    });
    return { items, meta };
  }

  private async listOrdersForProfile(
    profile: PortalUserProfile,
    pagination?: { page?: string; page_size?: string },
  ): Promise<{
    items: PortalOrderView[];
    meta: Awaited<ReturnType<typeof queryPaginatedRows>>['meta'];
  }> {
    const { rows: rawRows, meta } = await this.prisma.withPortalUserTransaction(
      this.buildPortalRlsContext(profile),
      async (client) =>
        queryPaginatedRows<Record<string, unknown>>(
          client,
          PORTAL_LIST_ORDERS_SQL,
          [],
          pagination?.page,
          pagination?.page_size,
          { defaultPageSize: 8, maxPageSize: 50, legacyLimit: 100 },
        ),
    );

    if (rawRows.length === 0) {
      return { items: [], meta };
    }

    const ordersByOrg = new Map<string, Array<Record<string, unknown>>>();
    for (const row of rawRows) {
      const orgId = String(row.organization_id);
      const list = ordersByOrg.get(orgId) ?? [];
      list.push(row);
      ordersByOrg.set(orgId, list);
    }

    const itemsByOrder = new Map<string, PortalOrderItemLineView[]>();
    const eventsByOrder = new Map<string, PortalOrderTrackingEventView[]>();
    const branchMap = new Map<string, { code: string; name: string }>();

    for (const [orgId, rows] of ordersByOrg.entries()) {
      const orderIds = rows.map((r) => String(r.id));
      const branchIds = [...new Set(rows.map((r) => String(r.branch_id)))];
      await this.prisma.withTenantTransaction(orgId, async (client) => {
        const [branchesRes, itemsRes, eventsRes] = await Promise.all([
          client.query<ListOrdersForProfileQueryRow>(PORTAL_SELECT_BRANCHES_BY_IDS_SQL, [
            orgId,
            branchIds,
          ]),
          client.query<Record<string, unknown>>(PORTAL_SELECT_ORDER_ITEMS_BATCH_SQL, [
            orgId,
            orderIds,
          ]),
          client.query<Record<string, unknown>>(PORTAL_SELECT_ORDER_EVENTS_BATCH_SQL, [
            orgId,
            orderIds,
          ]),
        ]);

        for (const b of branchesRes.rows) {
          branchMap.set(b.id, { code: b.code, name: b.name });
        }
        for (const item of itemsRes.rows) {
          const oId = String(item.order_id);
          const list = itemsByOrder.get(oId) ?? [];
          list.push({
            id: String(item.id),
            product_variant_id: String(item.product_variant_id),
            product_name: String(item.product_name),
            sku: String(item.sku),
            quantity: String(item.quantity),
            unit_price: String(item.unit_price),
            line_total: String(item.line_total),
          });
          itemsByOrder.set(oId, list);
        }
        for (const ev of eventsRes.rows) {
          const oId = String(ev.order_id);
          const list = eventsByOrder.get(oId) ?? [];
          list.push({
            id: String(ev.id),
            status: String(ev.status),
            location_note: ev.location_note ? String(ev.location_note) : null,
            description: String(ev.description),
            occurred_at: new Date(String(ev.occurred_at)).toISOString(),
          });
          eventsByOrder.set(oId, list);
        }
      });
    }

    const items = rawRows.map((row) => {
      const orderId = String(row.id);
      const branch = branchMap.get(String(row.branch_id));
      return {
        id: orderId,
        organization_id: String(row.organization_id),
        organization_name: String(row.organization_name),
        organization_slug: String(row.organization_slug),
        branch_id: String(row.branch_id),
        branch_code: branch?.code ?? null,
        branch_name: branch?.name ?? null,
        order_number: String(row.order_number),
        customer_name: String(row.customer_name),
        customer_phone: String(row.customer_phone),
        customer_email: row.customer_email ? String(row.customer_email) : null,
        status: String(row.status),
        delivery_method: String(row.delivery_method),
        courier_provider: String(row.courier_provider),
        shipping_address: row.shipping_address ? String(row.shipping_address) : null,
        shipping_fee: String(row.shipping_fee),
        subtotal_amount: String(row.subtotal_amount),
        voucher_code: row.voucher_code ? String(row.voucher_code) : null,
        discount_amount: String(row.discount_amount ?? '0.0000'),
        total_amount: String(row.total_amount),
        tracking_number: row.tracking_number ? String(row.tracking_number) : null,
        notes: row.notes ? String(row.notes) : null,
        created_at: new Date(String(row.created_at)).toISOString(),
        updated_at: new Date(String(row.updated_at)).toISOString(),
        items: itemsByOrder.get(orderId) ?? [],
        tracking_events: eventsByOrder.get(orderId) ?? [],
      };
    });
    return { items, meta };
  }

  private async loadBranchLookupForRows(
    rows: Array<Record<string, unknown>>,
  ): Promise<Map<string, { code: string; name: string }>> {
    const branchIdsByOrg = new Map<string, Set<string>>();
    for (const row of rows) {
      const orgId = String(row.organization_id);
      const branchId = String(row.branch_id);
      let set = branchIdsByOrg.get(orgId);
      if (!set) {
        set = new Set<string>();
        branchIdsByOrg.set(orgId, set);
      }
      set.add(branchId);
    }

    const result = new Map<string, { code: string; name: string }>();
    for (const [orgId, branchIdSet] of branchIdsByOrg.entries()) {
      await this.prisma.withTenantTransaction(orgId, async (client) => {
        const res = await client.query<ListOrdersForProfileQueryRow>(
          PORTAL_SELECT_BRANCHES_BY_IDS_SQL,
          [orgId, [...branchIdSet]],
        );
        for (const b of res.rows) {
          result.set(b.id, { code: b.code, name: b.name });
        }
      });
    }
    return result;
  }

  private groupByOrganization(linkedClinics: PortalLinkedClinicView[]): OrgCustomerGroup[] {
    const map = new Map<string, OrgCustomerGroup>();
    for (const clinic of linkedClinics) {
      let group = map.get(clinic.organization_id);
      if (!group) {
        group = {
          organizationId: clinic.organization_id,
          organizationName: clinic.organization_name,
          organizationSlug: clinic.organization_slug,
          customerIds: [],
        };
        map.set(clinic.organization_id, group);
      }
      if (!group.customerIds.includes(clinic.customer_id)) {
        group.customerIds.push(clinic.customer_id);
      }
    }
    return [...map.values()];
  }

  async listMembershipCards(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<PortalMembershipCardView[] | EnvelopedPayload<PortalMembershipCardView[]>> {
    const profile = await this.loadUserProfile(auth.userId);
    const linkedClinics = await this.loadLinkedClinics(profile);
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 50,
    });
    if (linkedClinics.length === 0) {
      return pag.requested ? envelopedPaginated([], 1, pag.pageSize, 0) : [];
    }

    const uniqueOrgIds = [...new Set(linkedClinics.map((c) => c.organization_id))];
    const programByOrg = new Map<string, PortalLoyaltyProgramRow | null>();
    for (const orgId of uniqueOrgIds) {
      const prog = await this.prisma.withTenantTransaction(orgId, async (client) => {
        const res = await client.query<PortalLoyaltyProgramRow>(
          PORTAL_SELECT_ORG_LOYALTY_PROGRAM_SQL,
          [orgId],
        );
        return res.rows[0] ?? null;
      });
      programByOrg.set(orgId, prog);
    }

    const cards = linkedClinics.map((clinic) => {
      const prog = programByOrg.get(clinic.organization_id);
      const { tier, nextTier } = resolveTierForPoints(
        clinic.loyalty_points_balance,
        prog?.tiers_json ?? null,
      );
      return {
        organization_id: clinic.organization_id,
        organization_name: clinic.organization_name,
        organization_slug: clinic.organization_slug,
        customer_id: clinic.customer_id,
        customer_code: clinic.customer_code,
        customer_name: clinic.customer_name,
        qr_token: `PCO-MBR-${clinic.customer_id.slice(0, 8).toUpperCase()}`,
        loyalty_points_balance: clinic.loyalty_points_balance,
        tier_code: tier.code,
        tier_name: tier.name,
        discount_percent: prog?.is_active ? tier.discount_percent : 0,
        perk_label: tier.perk_label ?? null,
        next_tier_name: nextTier?.name ?? null,
        points_to_next_tier: nextTier
          ? Math.max(0, nextTier.min_points - clinic.loyalty_points_balance)
          : null,
      };
    });

    if (!pag.requested) {
      return cards;
    }
    const { slice, pagination } = paginateArray(cards, pag.page, pag.pageSize);
    return envelopedPaginated(slice, pagination.page, pagination.page_size, pagination.total);
  }

  async createVerifiedReview(auth: AuthContext, dto: CreatePortalReviewDto) {
    const profile = await this.loadUserProfile(auth.userId);
    return this.ecommerce.createPublicReview(
      {
        org_slug: dto.org_slug,
        branch_code: dto.branch_code,
        customer_name: profile.full_name,
        rating: dto.rating,
        comment: dto.comment,
        verified_source_type: dto.verified_source_type,
        source_reference: dto.source_reference,
      },
      { fromAuthenticatedPortal: true, portalUserId: auth.userId },
    );
  }

  private mapLinkedClinic(row: Record<string, unknown>): PortalLinkedClinicView {
    return {
      organization_id: String(row.organization_id),
      organization_name: String(row.organization_name),
      organization_slug: String(row.organization_slug),
      customer_id: String(row.customer_id),
      customer_code: String(row.customer_code),
      customer_name: String(row.customer_name),
      loyalty_points_balance: Number(row.loyalty_points_balance ?? 0),
      loyalty_tier: row.loyalty_tier ? String(row.loyalty_tier) : null,
      is_explicitly_linked: row.portal_user_id != null,
    };
  }

  private computeChecklistProgress(
    checklists: Array<Record<string, unknown>>,
    status: string,
  ): { total: number; completed: number } {
    let total = 0;
    let completed = 0;
    for (const cl of checklists) {
      const items = cl.items_json;
      if (Array.isArray(items)) {
        for (const entry of items) {
          total += 1;
          if (
            typeof entry === 'object' &&
            entry !== null &&
            ((entry as Record<string, unknown>).checked === true ||
              (entry as Record<string, unknown>).done === true ||
              (entry as Record<string, unknown>).completed === true)
          ) {
            completed += 1;
          }
        }
      } else if (typeof items === 'object' && items !== null) {
        for (const val of Object.values(items as Record<string, unknown>)) {
          total += 1;
          if (val === true || val === 'DONE' || val === 'COMPLETED') {
            completed += 1;
          }
        }
      }
    }
    if (total === 0) {
      const stageMap: Record<string, number> = {
        BOOKED: 0,
        CHECKED_IN: 25,
        IN_PROGRESS: 60,
        COMPLETED: 100,
      };
      const pct = stageMap[status] ?? 0;
      return { total: 4, completed: Math.round((pct / 100) * 4) };
    }
    return { total, completed };
  }
}
