import { HttpStatus, Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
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
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { formatEmailIdr } from '../../common/mail/mail-template.builder';
import { OutboxService } from '../../common/outbox/outbox.service';
import { decryptAesGcm, sha256Hex } from '../../common/security/crypto.util';
import { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import { formatDateOnly } from '../../common/utils/format.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { FilesService } from '../files/files.service';
import { InventoryService } from '../inventory/inventory.service';
import type { StockMovementLineInput } from '../inventory/inventory.types';
import { AutoNotificationService } from '../notifications/auto-notification.service';
import { RealtimeService } from '../realtime/realtime.service';
import { verifyCoolpayHmacSignature } from '../subscriptions/coolpay-gateway.helpers';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import type { SubscriptionLatePaymentAlert } from '../subscriptions/subscriptions.types';
import { BillingIntegrationService } from './billing-integration.service';
import {
  CASH_SESSION_DOC_TYPE,
  CREDIT_NOTE_DOC_TYPE,
  INVOICE_DOC_TYPE,
  INVOICE_STATUSES,
  SALE_DOC_TYPE,
  WEBHOOK_DEFAULT_SECRET,
} from './finance.constants';
import type {
  AddCashMovementDto,
  CloseCashSessionDto,
  CompletePosSaleDto,
  CreateCreditNoteDto,
  CreateExpenseDto,
  CreateInvoiceDto,
  CreatePaymentDto,
  CreateRefundDto,
  FinanceVersionDto,
  OpenCashSessionDto,
  UpdateExpenseDto,
  VoidInvoiceDto,
} from './finance.dto';
import type {
  AddCashMovementQueryRow,
  AddCashMovementQueryRow2,
  ApplyAllocationsToInvoicesInTxQueryRow,
  ApplyAllocationsToInvoicesInTxQueryRow2,
  BranchCurrencyCodeRow,
  BranchTimezoneRow,
  CashSessionView,
  CloseCashSessionQueryRow,
  CloseCashSessionQueryRow2,
  CloseCashSessionQueryRow3,
  CompletePosSaleQueryRow,
  CompletePosSaleQueryRow4,
  CompletePosSaleQueryRow5,
  CompletePosSaleQueryRow6,
  CreateInvoiceQueryRow,
  CreatePaymentQueryRow,
  CreatePaymentQueryRow2,
  CreateRefundQueryRow,
  CreateRefundQueryRow2,
  ExpenseCategoryOptionView,
  ExpenseCoaAccountRow,
  ExpenseCoaVerifyRow,
  ExpenseGlJournalCheckRow,
  ExpenseGlPeriodCheckRow,
  ExpenseLockQueryRow,
  ExpenseView,
  HandleInboundPaymentWebhookQueryRow,
  HandleInboundPaymentWebhookQueryRow2,
  HasExpenseCoaAccountsRow,
  InboundPaymentWebhookPayload,
  InvoiceLineView,
  InvoiceView,
  IssueCreditNoteQueryRow,
  IssueInvoiceQueryRow,
  ListCashSessionsQueryRow,
  ListExpensesQueryRow,
  LoadInvoiceInTxQueryRow,
  LoadPaymentInTxQueryRow,
  LoadSaleLineQueryRow,
  LoadSaleQueryRow,
  OpenCashSessionQueryRow,
  OpenCashSessionQueryRow2,
  OrgActiveGatewayRow,
  PaymentView,
  PosBranchStaticQrisRow,
  PosCheckoutOptionsView,
  PosCheckoutPaymentOptionView,
  PosFefoStockBalanceRow,
  SaleView,
  StorefrontOrderWebhookMatchRow,
  VerifyActiveCustomerRow,
  VerifyCreditNoteForRefundRow,
  VoidInvoiceQueryRow,
} from './finance.types';
import {
  allocateDiscountProportionally,
  assertValidExpensePayload,
  computeLineGrossScaled,
  computeLineTaxScaled,
  formatDateInTimeZone,
  formatMoneyScaled,
  parseMoneyScaled,
  parseQtyMicros,
} from './finance.validators';
import { LoyaltyService } from './loyalty.service';
import {
  ADD_CASH_MOVEMENT_INSERT_CASH_MOVEMENTS_SQL,
  ADD_CASH_MOVEMENT_SELECT_CASH_SESSIONS_SQL,
  APPLY_ALLOCATIONS_TO_INVOICES_IN_TX_SELECT_INVOICES_SQL,
  APPLY_ALLOCATIONS_TO_INVOICES_IN_TX_SELECT_PAYMENT_ALLOCATIONS_SQL,
  APPLY_ALLOCATIONS_TO_INVOICES_IN_TX_UPDATE_INVOICES_SQL,
  CHECK_ORG_LOYALTY_ENTITLEMENT_SQL,
  CLOSE_CASH_SESSION_SELECT_CASH_MOVEMENTS_SQL,
  CLOSE_CASH_SESSION_SELECT_CASH_SESSIONS_SQL,
  CLOSE_CASH_SESSION_UPDATE_CASH_SESSIONS_SQL,
  COMPLETE_POS_SALE_INSERT_CASH_MOVEMENTS_SQL,
  COMPLETE_POS_SALE_INSERT_INVOICES_SQL,
  COMPLETE_POS_SALE_INSERT_INVOICE_LINES_SQL,
  COMPLETE_POS_SALE_INSERT_LOYALTY_POINT_LEDGERS_SQL,
  COMPLETE_POS_SALE_INSERT_PAYMENTS_SQL,
  COMPLETE_POS_SALE_INSERT_SALES_SQL,
  COMPLETE_POS_SALE_INSERT_SALE_LINES_SQL,
  COMPLETE_POS_SALE_INSERT_VOUCHER_REDEMPTIONS_SQL,
  COMPLETE_POS_SALE_SELECT_LOYALTY_PROGRAMS_SQL,
  COMPLETE_POS_SALE_SELECT_PRODUCT_VARIANTS_SQL,
  COMPLETE_POS_SALE_UPDATE_CUSTOMERS_SQL,
  COMPLETE_POS_SALE_UPDATE_PROMO_VOUCHERS_SQL,
  CREATE_EXPENSE_INSERT_EXPENSES_SQL,
  CREATE_INVOICE_INSERT_INVOICES_SQL,
  CREATE_INVOICE_INSERT_INVOICE_LINES_SQL,
  CREATE_INVOICE_SELECT_TAX_RATES_SQL,
  CREATE_INVOICE_UPDATE_INVOICES_SQL,
  CREATE_PAYMENT_INSERT_CASH_MOVEMENTS_SQL,
  CREATE_PAYMENT_INSERT_PAYMENTS_SQL,
  CREATE_PAYMENT_INSERT_PAYMENT_ALLOCATIONS_SQL,
  CREATE_PAYMENT_SELECT_UNNEST_SQL,
  CREATE_REFUND_INSERT_CASH_MOVEMENTS_SQL,
  CREATE_REFUND_INSERT_REFUNDS_SQL,
  CREATE_REFUND_SELECT_PAYMENTS_SQL,
  CREATE_REFUND_SELECT_REFUNDS_SQL,
  DELETE_EXPENSE_SQL,
  FIND_ACTIVE_GL_JOURNAL_FOR_EXPENSE_SQL,
  FIND_BRANCH_CURRENCY_CODE_SQL,
  FIND_BRANCH_TIMEZONE_SQL,
  FIND_CLOSED_GL_PERIOD_FOR_DATE_SQL,
  FIND_ORG_ACTIVE_PAYMENT_GATEWAY_SQL,
  CANCEL_STOREFRONT_ORDER_BY_WEBHOOK_SQL,
  DECREMENT_STOREFRONT_VOUCHER_USAGE_BY_WEBHOOK_SQL,
  FIND_ORG_ACTIVE_GATEWAY_CREDENTIALS_SQL,
  FIND_ORG_BY_SLUG_FOR_WEBHOOK_SQL,
  FIND_POS_BRANCH_STATIC_QRIS_SQL,
  FIND_STOREFRONT_ORDER_ORG_BY_NUMBER_SQL,
  FIND_STOREFRONT_ORDER_PAYMENT_BY_REF_SQL,
  HANDLE_INBOUND_PAYMENT_WEBHOOK_INSERT_PAYMENT_WEBHOOK_EVENTS_SQL,
  HANDLE_INBOUND_PAYMENT_WEBHOOK_MARK_PAYMENT_FAILED_SQL,
  HANDLE_INBOUND_PAYMENT_WEBHOOK_SELECT_ORGANIZATIONS_SQL,
  HANDLE_INBOUND_PAYMENT_WEBHOOK_SELECT_PAYMENTS_SQL,
  HANDLE_INBOUND_PAYMENT_WEBHOOK_SELECT_PAYMENT_WEBHOOK_EVENTS_SQL,
  HANDLE_INBOUND_PAYMENT_WEBHOOK_UPDATE_PAYMENTS_SQL,
  INSERT_STOREFRONT_CANCELLED_TRACKING_EVENT_SQL,
  INSERT_STOREFRONT_PAID_TRACKING_EVENT_SQL,
  MARK_STOREFRONT_ORDER_PAID_BY_WEBHOOK_SQL,
  MARK_STOREFRONT_PAYMENT_REF_PAID_SQL,
  RELEASE_STOREFRONT_STOCK_RESERVATIONS_BY_WEBHOOK_SQL,
  HAS_EXPENSE_COA_ACCOUNTS_SQL,
  ISSUE_CREDIT_NOTE_INSERT_CREDIT_NOTES_SQL,
  ISSUE_CREDIT_NOTE_SELECT_INVOICES_SQL,
  ISSUE_CREDIT_NOTE_UPDATE_INVOICES_SQL,
  ISSUE_INVOICE_SELECT_INVOICES_SQL,
  ISSUE_INVOICE_UPDATE_INVOICES_SQL,
  LIST_CASH_SESSIONS_SELECT_CASH_SESSIONS_SQL,
  LOAD_EXPENSE_BY_ID_SQL,
  LOAD_SALE_BY_ID_SQL,
  LOAD_SALE_LINES_SQL,
  SELECT_EXPENSE_FOR_UPDATE_SQL,
  UPDATE_EXPENSE_SQL,
  VERIFY_ACTIVE_CUSTOMER_IN_ORG_SQL,
  VERIFY_CREDIT_NOTE_FOR_REFUND_SQL,
  VERIFY_EXPENSE_COA_ACCOUNT_SQL,
  buildCountSalesSql,
  buildListExpenseCoaAccountsSql,
  buildListExpensesSql,
  buildListSalesSql,
  LOAD_INVOICE_IN_TX_SELECT_INVOICES_SQL,
  LOAD_INVOICE_IN_TX_SELECT_INVOICE_LINES_SQL,
  LOAD_PAYMENT_IN_TX_SELECT_PAYMENTS_SQL,
  LOAD_PAYMENT_IN_TX_SELECT_PAYMENT_ALLOCATIONS_SQL,
  OPEN_CASH_SESSION_INSERT_CASH_MOVEMENTS_SQL,
  OPEN_CASH_SESSION_INSERT_CASH_SESSIONS_SQL,
  OPEN_CASH_SESSION_SELECT_CASH_SESSIONS_SQL,
  SELECT_POS_FEFO_STOCK_BALANCES_SQL,
  VOID_INVOICE_SELECT_INVOICES_SQL,
  VERIFY_WAREHOUSE_FOR_POS_BRANCH_SQL,
  VOID_INVOICE_UPDATE_INVOICES_SQL,
  VOID_INVOICE_UPDATE_INVOICE_LINES_SQL,
  buildCountInvoicesSELECTInvoicesSql,
  buildListInvoicesSELECTInvoicesSql,
} from './finance.queries';

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequences: DocumentSequenceService,
    private readonly idempotency: IdempotencyService,
    private readonly inventory: InventoryService,
    private readonly loyalty: LoyaltyService,
    private readonly subscriptions: SubscriptionsService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
    private readonly autoNotify: AutoNotificationService,
    private readonly realtime: RealtimeService,
    private readonly billingIntegration: BillingIntegrationService,
    private readonly storage: StorageService,
    private readonly files: FilesService,
  ) {}

  // ==================== CASH SESSIONS ====================

  async listCashSessions(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<{ items: CashSessionView[] } | EnvelopedPayload<{ items: CashSessionView[] }>> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<ListCashSessionsQueryRow>(
        client,
        LIST_CASH_SESSIONS_SELECT_CASH_SESSIONS_SQL,
        [orgId, branchId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 50 },
      );
      const items = rows.map((r) => ({
        ...r,
        business_date: formatDateOnly(r.business_date),
        opened_at: r.opened_at.toISOString(),
        closed_at: r.closed_at ? r.closed_at.toISOString() : null,
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async openCashSession(auth: AuthContext, dto: OpenCashSessionDto): Promise<CashSessionView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    const businessDate = dto.business_date
      ? dto.business_date.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const openRes = await client.query<OpenCashSessionQueryRow>(
        OPEN_CASH_SESSION_SELECT_CASH_SESSIONS_SQL,
        [orgId, branchId],
      );
      if (openRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: 'Masih ada sesi kas OPEN pada cabang ini. Tutup sesi aktif terlebih dahulu.',
        });
      }

      const seq = await this.sequences.nextInTx(client, {
        organizationId: orgId,
        branchId,
        documentType: CASH_SESSION_DOC_TYPE,
        periodKey: businessDate.replaceAll('-', ''),
        prefix: 'KAS',
        padLength: 3,
      });

      const currencyCode = await this.resolveBranchCurrencyCodeInTx(
        client,
        orgId,
        branchId,
        dto.currency_code,
      );

      const res = await client.query<OpenCashSessionQueryRow2>(
        OPEN_CASH_SESSION_INSERT_CASH_SESSIONS_SQL,
        [
          orgId,
          branchId,
          seq.formattedCode,
          businessDate,
          currencyCode,
          dto.opening_balance,
          auth.userId,
        ],
      );
      const s = res.rows[0]!;

      await client.query(OPEN_CASH_SESSION_INSERT_CASH_MOVEMENTS_SQL, [
        orgId,
        s.id,
        dto.opening_balance,
        auth.userId,
      ]);

      return {
        id: s.id,
        organization_id: orgId,
        branch_id: branchId,
        session_number: s.session_number,
        business_date: formatDateOnly(s.business_date),
        currency_code: s.currency_code,
        status: s.status,
        opening_balance: s.opening_balance,
        expected_close_amount: null,
        counted_close_amount: null,
        variance_amount: null,
        variance_note: null,
        opened_at: s.opened_at.toISOString(),
        closed_at: null,
        version: s.version,
      };
    });
  }

  async addCashMovement(auth: AuthContext, sessionId: string, dto: AddCashMovementDto) {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const sRes = await client.query<AddCashMovementQueryRow>(
        ADD_CASH_MOVEMENT_SELECT_CASH_SESSIONS_SQL,
        [sessionId, orgId],
      );
      const s = sRes.rows[0];
      if (!s) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Sesi kas tidak ditemukan.',
        });
      }
      if (s.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Sesi kas milik cabang lain.',
        });
      }
      if (s.status !== 'OPEN') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Sesi kas sudah ditutup.',
        });
      }
      const delta = dto.movement_type === 'CASH_OUT' ? `-${dto.amount}` : dto.amount;
      const res = await client.query<AddCashMovementQueryRow2>(
        ADD_CASH_MOVEMENT_INSERT_CASH_MOVEMENTS_SQL,
        [orgId, sessionId, dto.movement_type, delta, dto.notes.trim(), auth.userId],
      );
      return {
        id: res.rows[0]!.id,
        movement_type: dto.movement_type,
        amount_delta: res.rows[0]!.amount_delta,
        occurred_at: res.rows[0]!.occurred_at.toISOString(),
      };
    });
  }

  async closeCashSession(
    auth: AuthContext,
    sessionId: string,
    dto: CloseCashSessionDto,
    correlationId?: string,
  ): Promise<CashSessionView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const sRes = await client.query<CloseCashSessionQueryRow>(
        CLOSE_CASH_SESSION_SELECT_CASH_SESSIONS_SQL,
        [sessionId, orgId],
      );
      const s = sRes.rows[0];
      if (!s) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Sesi kas tidak ditemukan.',
        });
      }
      if (s.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Sesi kas milik cabang lain.',
        });
      }
      if (s.status !== 'OPEN') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Sesi kas sudah ditutup.',
        });
      }
      if (s.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Versi sesi kas sudah berubah.',
        });
      }

      // Hitung expected & variance secara eksak di PostgreSQL NUMERIC(20,4)
      const calcRes = await client.query<CloseCashSessionQueryRow2>(
        CLOSE_CASH_SESSION_SELECT_CASH_MOVEMENTS_SQL,
        [orgId, sessionId, dto.counted_close_amount],
      );
      const { expected, variance } = calcRes.rows[0]!;

      const upd = await client.query<CloseCashSessionQueryRow3>(
        CLOSE_CASH_SESSION_UPDATE_CASH_SESSIONS_SQL,
        [
          sessionId,
          orgId,
          expected,
          dto.counted_close_amount,
          variance,
          dto.variance_note?.trim() ?? null,
          auth.userId,
        ],
      );

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'cash_session.closed',
        resourceType: 'CASH_SESSION',
        resourceId: sessionId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          session_number: s.session_number,
          expected,
          counted: dto.counted_close_amount,
          variance,
        },
      });

      return {
        id: s.id,
        organization_id: orgId,
        branch_id: branchId,
        session_number: s.session_number,
        business_date: formatDateOnly(s.business_date),
        currency_code: s.currency_code,
        status: 'CLOSED',
        opening_balance: s.opening_balance,
        expected_close_amount: expected,
        counted_close_amount: dto.counted_close_amount,
        variance_amount: variance,
        variance_note: dto.variance_note?.trim() ?? null,
        opened_at: s.opened_at.toISOString(),
        closed_at: upd.rows[0]!.closed_at.toISOString(),
        version: upd.rows[0]!.version,
      };
    });
  }

  // ==================== INVOICES (ADR-0006 & ANTI-DOUBLE-BILLING) ====================

  async listInvoices(
    auth: AuthContext,
    query: { status?: string; q?: string; page?: string; page_size?: string } | string = {},
  ): Promise<EnvelopedPayload<{ items: InvoiceView[] }>> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    const opts = typeof query === 'string' ? { status: query } : query;
    const pag = parsePaginationQuery(opts.page, opts.page_size, {
      defaultPageSize: 100,
      maxPageSize: 100,
    });

    let validatedStatus: string | null = null;
    if (opts.status?.trim()) {
      const normalizedStatus = opts.status.trim().toUpperCase();
      if (!(INVOICE_STATUSES as readonly string[]).includes(normalizedStatus)) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: `Status faktur '${opts.status.trim()}' tidak valid. Gunakan salah satu dari: ${INVOICE_STATUSES.join(', ')}.`,
        });
      }
      validatedStatus = normalizedStatus;
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['organization_id = $1', 'branch_id = $2'];
      const vals: unknown[] = [orgId, branchId];
      let idx = 3;
      if (validatedStatus) {
        conds.push(`status = $${idx++}::"InvoiceStatus"`);
        vals.push(validatedStatus);
      }
      if (opts.q?.trim()) {
        conds.push(
          `(invoice_number ILIKE $${idx} OR status::text ILIKE $${idx} OR EXISTS (SELECT 1 FROM customers c WHERE c.id = invoices.customer_id AND c.full_name ILIKE $${idx}))`,
        );
        vals.push(`%${opts.q.trim()}%`);
        idx++;
      }

      const whereClause = conds.join(' AND ');
      const countRes = await client.query<{ total: number }>(
        buildCountInvoicesSELECTInvoicesSql(whereClause),
        vals,
      );
      const total = Number(countRes.rows[0]?.total ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
      const safePage = Math.min(pag.page, totalPages);
      const safeOffset = (safePage - 1) * pag.pageSize;

      const res = await client.query<OpenCashSessionQueryRow>(
        buildListInvoicesSELECTInvoicesSql(
          whereClause,
          `LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`,
        ),
        [...vals, pag.pageSize, safeOffset],
      );
      const items: InvoiceView[] = [];
      for (const r of res.rows) {
        const view = await this.loadInvoiceInTx(client, orgId, r.id);
        if (view) items.push(view);
      }
      return envelopedPaginated({ items }, safePage, pag.pageSize, total);
    });
  }

  async getInvoiceById(auth: AuthContext, invoiceId: string): Promise<InvoiceView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    const view = await this.prisma.withTenantTransaction(orgId, (client) =>
      this.loadInvoiceInTx(client, orgId, invoiceId),
    );
    if (!view) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Faktur tidak ditemukan.',
      });
    }
    if (view.branch_id !== branchId) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message: 'Faktur ini milik cabang lain.',
      });
    }
    return view;
  }

  async createInvoice(auth: AuthContext, dto: CreateInvoiceDto): Promise<InvoiceView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const invoiceId = await this.prisma.withTenantTransaction(orgId, async (client) => {
      if (dto.customer_id) {
        await this.assertActiveCustomerInOrgInTx(client, orgId, dto.customer_id);
      }
      const currencyCode = await this.resolveBranchCurrencyCodeInTx(
        client,
        orgId,
        branchId,
        dto.currency_code,
      );

      // Validasi seluruh baris & tarif pajak secara eksak dengan BigInt sebelum menyisipkan faktur
      const preparedLines: Array<{
        description: string;
        quantity: string;
        unitPrice: string;
        discountAmount: string;
        taxRateId: string | null;
        taxAmount: string;
        lineTotal: string;
        sourceType: string | null;
        sourceId: string | null;
        headerSubtotalContribScaled: bigint;
        discountScaled: bigint;
        taxAmountScaled: bigint;
        lineTotalScaled: bigint;
      }> = [];

      for (let i = 0; i < dto.lines.length; i++) {
        const l = dto.lines[i]!;
        const rowNum = i + 1;
        const qtyMicros = parseQtyMicros(l.quantity);
        if (qtyMicros === null || qtyMicros <= 0n) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: `Kuantitas item baris #${rowNum} harus lebih besar dari 0.`,
          });
        }
        const unitPriceScaled = parseMoneyScaled(l.unit_price);
        if (unitPriceScaled === null || unitPriceScaled < 0n) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: `Harga satuan item baris #${rowNum} tidak boleh negatif.`,
          });
        }
        const discountScaled =
          l.discount_amount !== undefined && l.discount_amount.trim() !== ''
            ? parseMoneyScaled(l.discount_amount)
            : 0n;
        if (discountScaled === null || discountScaled < 0n) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: `Diskon item baris #${rowNum} tidak boleh negatif.`,
          });
        }

        const lineGrossScaled = computeLineGrossScaled(qtyMicros, unitPriceScaled);
        if (discountScaled > lineGrossScaled) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: `Diskon baris #${rowNum} (${formatMoneyScaled(discountScaled)}) tidak boleh melebihi subtotal baris (${formatMoneyScaled(lineGrossScaled)}).`,
          });
        }

        let taxRatePercentScaled = 0n;
        let isInclusive = false;
        let resolvedTaxRateId: string | null = null;
        if (l.tax_rate_id) {
          const trRes = await client.query<CreateInvoiceQueryRow>(
            CREATE_INVOICE_SELECT_TAX_RATES_SQL,
            [l.tax_rate_id, orgId],
          );
          const tr = trRes.rows[0];
          if (!tr) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: `Tarif pajak pada baris #${rowNum} tidak ditemukan pada organisasi aktif.`,
            });
          }
          if (!tr.is_active || !tr.is_effective) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'VALIDATION_ERROR',
              message: `Tarif pajak pada baris #${rowNum} sedang nonaktif atau di luar masa berlaku.`,
            });
          }
          resolvedTaxRateId = tr.id;
          taxRatePercentScaled = parseMoneyScaled(tr.rate_percent) ?? 0n;
          isInclusive = tr.is_inclusive;
        }

        const taxCalc = computeLineTaxScaled({
          lineGrossScaled,
          discountScaled,
          taxRatePercentScaled,
          isInclusive,
        });

        preparedLines.push({
          description: l.description.trim(),
          quantity: l.quantity.trim(),
          unitPrice: formatMoneyScaled(unitPriceScaled),
          discountAmount: formatMoneyScaled(discountScaled),
          taxRateId: resolvedTaxRateId,
          taxAmount: formatMoneyScaled(taxCalc.taxAmountScaled),
          lineTotal: formatMoneyScaled(taxCalc.lineTotalScaled),
          sourceType: l.source_type ?? null,
          sourceId: l.source_id ?? null,
          headerSubtotalContribScaled: taxCalc.headerSubtotalContribScaled,
          discountScaled,
          taxAmountScaled: taxCalc.taxAmountScaled,
          lineTotalScaled: taxCalc.lineTotalScaled,
        });
      }

      const tempNum = `DRAFT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      const invRes = await client.query<OpenCashSessionQueryRow>(
        CREATE_INVOICE_INSERT_INVOICES_SQL,
        [orgId, branchId, dto.customer_id ?? null, tempNum, currencyCode],
      );
      const id = invRes.rows[0]!.id;

      let subtotalScaled = 0n;
      let discountTotalScaled = 0n;
      let taxTotalScaled = 0n;
      let grandTotalScaled = 0n;

      try {
        for (const pl of preparedLines) {
          subtotalScaled += pl.headerSubtotalContribScaled;
          discountTotalScaled += pl.discountScaled;
          taxTotalScaled += pl.taxAmountScaled;
          grandTotalScaled += pl.lineTotalScaled;

          await client.query(CREATE_INVOICE_INSERT_INVOICE_LINES_SQL, [
            orgId,
            id,
            pl.description,
            pl.quantity,
            pl.unitPrice,
            pl.discountAmount,
            pl.taxRateId,
            pl.taxAmount,
            pl.lineTotal,
            pl.sourceType,
            pl.sourceId,
          ]);
        }
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'DOUBLE_BILLING_CONFLICT',
            message: 'Item sumber sudah ditagihkan pada faktur aktif lain (anti-double-billing).',
          });
        }
        throw err;
      }

      await client.query(CREATE_INVOICE_UPDATE_INVOICES_SQL, [
        orgId,
        id,
        formatMoneyScaled(subtotalScaled),
        formatMoneyScaled(discountTotalScaled),
        formatMoneyScaled(taxTotalScaled),
        formatMoneyScaled(grandTotalScaled),
      ]);

      return id;
    });

    return this.getInvoiceById(auth, invoiceId);
  }

  async issueInvoice(
    auth: AuthContext,
    invoiceId: string,
    dto: FinanceVersionDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<InvoiceView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<InvoiceView>(client, {
        organizationId: orgId,
        endpointKey: `POST:/invoices/${invoiceId}/issue`,
        idempotencyKey,
        payload: dto,
        statusCode: 200,
        handler: async () => {
          const res = await client.query<IssueInvoiceQueryRow>(ISSUE_INVOICE_SELECT_INVOICES_SQL, [
            invoiceId,
            orgId,
          ]);
          const inv = res.rows[0];
          if (!inv) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Faktur tidak ditemukan.',
            });
          }
          if (inv.branch_id !== branchId) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'BRANCH_SCOPE_MISMATCH',
              message: 'Faktur milik cabang lain.',
            });
          }
          if (inv.status !== 'DRAFT') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INVALID_STATE_TRANSITION',
              message: 'Hanya faktur berstatus DRAFT yang dapat diterbitkan.',
            });
          }
          if (inv.version !== dto.version) {
            throw new DomainException({
              status: HttpStatus.CONFLICT,
              code: 'OPTIMISTIC_LOCK_CONFLICT',
              subCode: 'STALE_VERSION',
              message: 'Versi faktur sudah berubah.',
            });
          }

          const seq = await this.sequences.nextInTx(client, {
            organizationId: orgId,
            branchId,
            documentType: INVOICE_DOC_TYPE,
            periodKey: this.sequences.currentYearMonthPeriod(),
            prefix: 'INV',
          });

          await client.query(ISSUE_INVOICE_UPDATE_INVOICES_SQL, [
            invoiceId,
            orgId,
            seq.formattedCode,
            auth.userId,
          ]);

          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId,
            actorUserId: auth.userId,
            action: 'invoice.issued',
            resourceType: 'INVOICE',
            resourceId: invoiceId,
            outcome: 'SUCCESS',
            correlationId,
            metadata: { invoice_number: seq.formattedCode },
          });

          await this.outbox.publishInTx(client, {
            organizationId: orgId,
            branchId,
            aggregateType: 'Invoice',
            aggregateId: invoiceId,
            eventType: 'invoice.issued',
            correlationId,
            payload: { invoice_id: invoiceId, invoice_number: seq.formattedCode },
          });

          return (await this.loadInvoiceInTx(client, orgId, invoiceId))!;
        },
      });
    });

    return exec.body;
  }

  async voidInvoice(
    auth: AuthContext,
    invoiceId: string,
    dto: VoidInvoiceDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<InvoiceView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<InvoiceView>(client, {
        organizationId: orgId,
        endpointKey: `POST:/invoices/${invoiceId}/void`,
        idempotencyKey,
        payload: dto,
        statusCode: 200,
        handler: async () => {
          const res = await client.query<VoidInvoiceQueryRow>(VOID_INVOICE_SELECT_INVOICES_SQL, [
            invoiceId,
            orgId,
          ]);
          const inv = res.rows[0];
          if (!inv) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Faktur tidak ditemukan.',
            });
          }
          if (inv.branch_id !== branchId) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'BRANCH_SCOPE_MISMATCH',
              message: 'Faktur milik cabang lain.',
            });
          }
          if (inv.status === 'VOIDED') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message: 'Faktur sudah pernah dibatalkan (VOID).',
            });
          }
          if (inv.has_payments || inv.has_pending_payments) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INVOICE_HAS_ACTIVE_PAYMENTS',
              message:
                'Faktur yang sudah memiliki pembayaran aktif atau tertunda tidak boleh di-void. Gunakan Nota Kredit & Pengembalian Dana.',
            });
          }
          if (inv.has_credits) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message: 'Faktur yang sudah memiliki Nota Kredit tidak dapat di-void.',
            });
          }
          if (inv.version !== dto.version) {
            throw new DomainException({
              status: HttpStatus.CONFLICT,
              code: 'OPTIMISTIC_LOCK_CONFLICT',
              subCode: 'STALE_VERSION',
              message: 'Versi faktur sudah berubah.',
            });
          }

          await client.query(VOID_INVOICE_UPDATE_INVOICES_SQL, [
            invoiceId,
            orgId,
            auth.userId,
            dto.void_reason.trim(),
          ]);

          // Lepaskan klaim penagihan secara atomik (DBR-04) agar item sumber dapat difakturkan ulang
          await client.query(VOID_INVOICE_UPDATE_INVOICE_LINES_SQL, [orgId, invoiceId]);

          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId,
            actorUserId: auth.userId,
            action: 'invoice.voided',
            resourceType: 'INVOICE',
            resourceId: invoiceId,
            outcome: 'SUCCESS',
            reason: dto.void_reason.trim(),
            correlationId,
          });

          return (await this.loadInvoiceInTx(client, orgId, invoiceId))!;
        },
      });
    });

    return exec.body;
  }

  // ==================== PAYMENTS, QRIS, CREDIT NOTES, REFUNDS & WEBHOOK ====================

  async createPayment(
    auth: AuthContext,
    dto: CreatePaymentDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<PaymentView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<PaymentView>(client, {
        organizationId: orgId,
        endpointKey: 'POST:/payments',
        idempotencyKey,
        payload: dto,
        statusCode: 201,
        handler: async () => {
          // 1. Tolak duplikat invoice_id dalam payload alokasi
          const seenInvoiceIds = new Set<string>();
          for (const alloc of dto.allocations) {
            if (seenInvoiceIds.has(alloc.invoice_id)) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'VALIDATION_ERROR',
                message: `Duplikat invoice_id (${alloc.invoice_id}) pada alokasi pembayaran tidak diizinkan.`,
              });
            }
            seenInvoiceIds.add(alloc.invoice_id);
          }

          // 2. Validasi total alokasi <= payment.amount di PostgreSQL NUMERIC
          const allocSumRes = await client.query<CreatePaymentQueryRow>(
            CREATE_PAYMENT_SELECT_UNNEST_SQL,
            [dto.amount, dto.allocations.map((a) => a.amount)],
          );
          if (allocSumRes.rows[0]?.over) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'PAYMENT_OVER_ALLOCATION',
              message: 'Total alokasi faktur melebihi nominal pembayaran.',
            });
          }

          // 3. Validasi bukti transfer (file_asset) dimiliki organisasi dan berstatus READY
          if (dto.proof_file_asset_id) {
            await this.files.assertReadyFileOwnedByOrg(client, orgId, dto.proof_file_asset_id);
          }

          // 4. Selalu kunci (FOR UPDATE) & validasi seluruh faktur alokasi SEBELUM insert —
          //    termasuk saat status awal PENDING (QRIS DYNAMIC)!
          const sortedAllocations = [...dto.allocations].sort((a, b) =>
            a.invoice_id.localeCompare(b.invoice_id),
          );
          for (const alloc of sortedAllocations) {
            const invRes = await client.query<ApplyAllocationsToInvoicesInTxQueryRow2>(
              APPLY_ALLOCATIONS_TO_INVOICES_IN_TX_SELECT_INVOICES_SQL,
              [alloc.invoice_id, orgId, alloc.amount],
            );
            const inv = invRes.rows[0];
            if (!inv) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Faktur target alokasi tidak ditemukan.',
              });
            }
            if (inv.branch_id !== branchId) {
              throw new DomainException({
                status: HttpStatus.FORBIDDEN,
                code: 'FORBIDDEN',
                subCode: 'BRANCH_SCOPE_MISMATCH',
                message: 'Faktur target alokasi milik cabang lain.',
              });
            }
            if (inv.status !== 'ISSUED' && inv.status !== 'PARTIALLY_PAID') {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                message:
                  'Pembayaran hanya dapat dialokasikan ke faktur berstatus ISSUED atau PARTIALLY_PAID.',
              });
            }
            if (inv.over) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                subCode: 'PAYMENT_OVER_ALLOCATION',
                message: 'Alokasi pembayaran melebihi sisa tagihan faktur.',
              });
            }
          }

          let cashSessionId: string | null = null;
          if (dto.payment_method === 'CASH') {
            cashSessionId = await this.requireOpenCashSessionIdInTx(client, orgId, branchId);
          }

          const currencyCode = await this.resolveBranchCurrencyCodeInTx(
            client,
            orgId,
            branchId,
            dto.currency_code,
          );

          const isAsyncDynamicQris = dto.payment_method === 'QRIS' && dto.qris_mode === 'DYNAMIC';
          const initialStatus = isAsyncDynamicQris ? 'PENDING' : 'SUCCEEDED';
          const providerRef =
            dto.provider_ref?.trim() ||
            (isAsyncDynamicQris
              ? `QRIS-${crypto.randomBytes(6).toString('hex').toUpperCase()}`
              : null);
          const qrString = isAsyncDynamicQris
            ? `00020101021226300014ID.PETCARE.OS0112${providerRef}53033605406${dto.amount}5802ID6304ABCD`
            : null;

          let pay: CreatePaymentQueryRow2;
          try {
            const pRes = await client.query<CreatePaymentQueryRow2>(
              CREATE_PAYMENT_INSERT_PAYMENTS_SQL,
              [
                orgId,
                branchId,
                cashSessionId,
                dto.payment_method,
                dto.qris_mode ?? null,
                dto.provider ?? (isAsyncDynamicQris ? 'COOLPAY' : 'MANUAL'),
                providerRef,
                qrString,
                dto.proof_file_asset_id ?? null,
                currencyCode,
                dto.amount,
                initialStatus,
                auth.userId,
                initialStatus === 'SUCCEEDED' ? new Date() : null,
              ],
            );
            pay = pRes.rows[0]!;
          } catch (err) {
            if (isPgUniqueViolation(err)) {
              throw new DomainException({
                status: HttpStatus.CONFLICT,
                code: 'CONFLICT',
                message: 'Referensi pembayaran (provider_ref) sudah digunakan oleh transaksi lain.',
              });
            }
            throw err;
          }

          for (const alloc of sortedAllocations) {
            await client.query(CREATE_PAYMENT_INSERT_PAYMENT_ALLOCATIONS_SQL, [
              orgId,
              pay.id,
              alloc.invoice_id,
              alloc.amount,
            ]);
          }

          if (initialStatus === 'SUCCEEDED') {
            await this.applyAllocationsToInvoicesInTx(client, orgId, pay.id, branchId);
            if (cashSessionId) {
              await client.query(CREATE_PAYMENT_INSERT_CASH_MOVEMENTS_SQL, [
                orgId,
                cashSessionId,
                dto.amount,
                pay.id,
                auth.userId,
              ]);
            }
          }

          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId,
            actorUserId: auth.userId,
            action: 'payment.recorded',
            resourceType: 'PAYMENT',
            resourceId: pay.id,
            outcome: 'SUCCESS',
            correlationId,
            metadata: { payment_method: dto.payment_method, status: initialStatus },
          });

          return (await this.loadPaymentInTx(client, orgId, pay.id))!;
        },
      });
    });

    return exec.body;
  }

  async handlePaymentWebhookFromRequest(
    provider: string,
    payload: InboundPaymentWebhookPayload,
    meta: { rawBody?: Buffer; webhookSignature?: string; coolpaySignature?: string },
    orgSlug?: string,
  ) {
    const rawBody = meta.rawBody ? meta.rawBody.toString('utf8') : JSON.stringify(payload ?? {});
    return this.handleInboundPaymentWebhook({
      provider,
      rawBody,
      signatureHeader: meta.webhookSignature,
      coolpaySignature: meta.coolpaySignature,
      payload: payload ?? {},
      orgSlug,
    });
  }

  private verifyGlobalPaymentWebhookAuth(params: {
    provider: string;
    rawBody: string;
    signatureHeader?: string;
    coolpaySignature?: string;
  }): boolean {
    if (params.provider !== 'COOLPAY') {
      return false;
    }
    const candidateSecrets = [
      this.config.get('COOLPAY_WEBHOOK_SECRET')?.trim(),
      this.config.get('PAYMENT_WEBHOOK_SECRET')?.trim(),
      ...(this.config.get('NODE_ENV') === 'test' ? [WEBHOOK_DEFAULT_SECRET] : []),
    ].filter((k): k is string => Boolean(k));

    return verifyCoolpayHmacSignature(
      params.rawBody,
      params.coolpaySignature ?? params.signatureHeader,
      candidateSecrets,
    );
  }

  /**
   * Memverifikasi signature webhook menggunakan kredensial CoolPay milik organisasi tenant
   * sendiri (dari tabel `integration_credentials`) untuk pelunasan transaksi POS / Toko Online cabang.
   */
  private async verifyTenantPaymentWebhookAuth(params: {
    provider: string;
    rawBody: string;
    signatureHeader?: string;
    coolpaySignature?: string;
    payload: InboundPaymentWebhookPayload;
    orgSlug?: string;
  }): Promise<string | null> {
    if (params.provider !== 'COOLPAY') {
      return null;
    }

    let candidateOrgId: string | null = null;

    if (params.orgSlug?.trim()) {
      const slugRes = await this.prisma.queryGlobal<{ id: string }>(
        FIND_ORG_BY_SLUG_FOR_WEBHOOK_SQL,
        [params.orgSlug.trim()],
      );
      candidateOrgId = slugRes.rows[0]?.id ?? null;
    }

    if (!candidateOrgId && params.payload.merchant_ref?.startsWith('PCORD-')) {
      const orderNumber = params.payload.merchant_ref.slice('PCORD-'.length).trim();
      if (orderNumber) {
        candidateOrgId = await this.prisma.withPublicLookupTransaction(
          orderNumber,
          async (client) => {
            const r = await client.query<{ organization_id: string }>(
              FIND_STOREFRONT_ORDER_ORG_BY_NUMBER_SQL,
              [orderNumber],
            );
            return r.rows[0]?.organization_id ?? null;
          },
        );
      }
    }

    if (!candidateOrgId) return null;

    const encKey = this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64');
    const creds = await this.prisma.withTenantTransaction(candidateOrgId, async (client) => {
      const r = await client.query<{
        id: string;
        provider: string;
        encrypted_config: string | null;
      }>(FIND_ORG_ACTIVE_GATEWAY_CREDENTIALS_SQL, [candidateOrgId, 'COOLPAY']);
      return r.rows;
    });

    const tenantSecrets: string[] = [];

    for (const row of creds) {
      if (!row.encrypted_config) continue;
      try {
        const plain = decryptAesGcm(row.encrypted_config, encKey);
        const cfg = JSON.parse(plain) as Record<string, unknown>;
        for (const field of ['webhook_secret', 'callback_secret', 'signing_secret']) {
          const val = typeof cfg[field] === 'string' ? cfg[field].trim() : '';
          if (val) tenantSecrets.push(val);
        }
      } catch {
        // lewati kredensial yang format enkripsinya tidak cocok
      }
    }

    if (tenantSecrets.length === 0) {
      return null;
    }

    const ok = verifyCoolpayHmacSignature(
      params.rawBody,
      params.coolpaySignature ?? params.signatureHeader,
      tenantSecrets,
    );
    return ok ? candidateOrgId : null;
  }

  private normalizeWebhookStatus(
    payload: InboundPaymentWebhookPayload,
  ): 'SUCCEEDED' | 'FAILED' | 'PENDING' {
    const eventLower = (payload.event ?? '').trim().toLowerCase();
    const raw = (payload.status ?? '').trim().toUpperCase();
    if (
      eventLower === 'payment.succeeded' ||
      ['PAID', 'SUCCEEDED', 'SETTLEMENT'].includes(raw)
    ) {
      return 'SUCCEEDED';
    }
    if (
      eventLower === 'payment.failed' ||
      eventLower === 'payment.expired' ||
      ['FAILED', 'EXPIRED', 'CANCELED', 'CANCELLED', 'DENY'].includes(raw)
    ) {
      return 'FAILED';
    }
    return 'PENDING';
  }

  async handleInboundPaymentWebhook(params: {
    provider: string;
    rawBody: string;
    signatureHeader: string | undefined;
    coolpaySignature?: string;
    payload: InboundPaymentWebhookPayload;
    orgSlug?: string;
  }) {
    const provider = params.provider.trim().toUpperCase();
    const verifiedByPlatform = this.verifyGlobalPaymentWebhookAuth({
      provider,
      rawBody: params.rawBody,
      signatureHeader: params.signatureHeader,
      coolpaySignature: params.coolpaySignature,
    });

    let scopedTenantOrgId: string | null = null;
    if (!verifiedByPlatform) {
      scopedTenantOrgId = await this.verifyTenantPaymentWebhookAuth({
        provider,
        rawBody: params.rawBody,
        signatureHeader: params.signatureHeader,
        coolpaySignature: params.coolpaySignature,
        payload: params.payload,
        orgSlug: params.orgSlug,
      });
    }

    if (!verifiedByPlatform && !scopedTenantOrgId) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Tanda tangan verifikasi webhook pembayaran tidak valid.',
      });
    }

    const coolpayEventLower = (params.payload.event ?? '').trim().toLowerCase();
    if (coolpayEventLower === 'withdrawal.completed') {
      return { status: 'IGNORED_NON_PAYMENT_EVENT' as const, event: 'withdrawal.completed' };
    }

    const eventSuffix = (params.payload.event ?? params.payload.status ?? '').trim().toLowerCase();
    const eventId =
      params.payload.event_id ??
      (params.payload.reference
        ? eventSuffix
          ? `${params.payload.reference}:${eventSuffix}`
          : params.payload.reference
        : sha256Hex(params.rawBody));

    const providerRef =
      params.payload.provider_ref ?? params.payload.reference ?? params.payload.merchant_ref;
    const fallbackRef =
      params.payload.merchant_ref && params.payload.merchant_ref !== providerRef
        ? params.payload.merchant_ref
        : undefined;
    const rawIncomingAmount = params.payload.amount;
    const incomingGrossAmount =
      rawIncomingAmount !== undefined && rawIncomingAmount !== null
        ? String(rawIncomingAmount)
        : undefined;
    const normalizedStatus = this.normalizeWebhookStatus(params.payload);

    // Patuhi strict RLS (ADR-0002): bila terverifikasi dengan kunci tenant, batasi ketat ke organisasi tersebut saja.
    const candidateOrgIds: string[] = scopedTenantOrgId
      ? [scopedTenantOrgId]
      : (
          await this.prisma.queryGlobal<HandleInboundPaymentWebhookQueryRow2>(
            HANDLE_INBOUND_PAYMENT_WEBHOOK_SELECT_ORGANIZATIONS_SQL,
          )
        ).rows.map((r) => r.id);

    for (const orgId of candidateOrgIds) {
      const org = { id: orgId };
      let postCommitSub: {
        organizationId: string;
        terminalStatus?: 'SETTLEMENT' | 'EXPIRED' | 'CANCELLED' | 'DENY';
        planName?: string;
        ownerContact?: { email: string; full_name: string; organization_name: string } | null;
        invoiceNumber?: string;
        billingInterval?: string;
        amount?: string;
        paymentMethod?: string;
        latePaymentAlert?: SubscriptionLatePaymentAlert | null;
      } | null = null;
      let postCommitOrderPaymentEvent: {
        orderNumber: string;
        orderStatus: string;
        paymentStatus: string;
        message: string;
      } | null = null;
      let postCommitLateStorefrontAlert: {
        to: string;
        orgName: string;
        orgSlug: string;
        branchName: string;
        orderNumber: string;
        providerRef: string;
        amount: string;
      } | null = null;

      const outcome = await this.prisma.withTenantTransaction(org.id, async (client) => {
        const dupRes = await client.query<OpenCashSessionQueryRow>(
          HANDLE_INBOUND_PAYMENT_WEBHOOK_SELECT_PAYMENT_WEBHOOK_EVENTS_SQL,
          [org.id, provider, eventId],
        );
        if (dupRes.rows[0]) {
          return { status: 'IGNORED_DUPLICATE' as const, provider_event_id: eventId };
        }

        if (!providerRef) return null;

        // A. Cek pembayaran faktur POS / Toko cabang
        let pRes = await client.query<HandleInboundPaymentWebhookQueryRow>(
          HANDLE_INBOUND_PAYMENT_WEBHOOK_SELECT_PAYMENTS_SQL,
          [org.id, providerRef],
        );
        if (!pRes.rows[0] && fallbackRef) {
          pRes = await client.query<HandleInboundPaymentWebhookQueryRow>(
            HANDLE_INBOUND_PAYMENT_WEBHOOK_SELECT_PAYMENTS_SQL,
            [org.id, fallbackRef],
          );
        }
        const pay = pRes.rows[0];
        if (pay) {
          const payEvtRes = await client.query<{ id: string }>(
            HANDLE_INBOUND_PAYMENT_WEBHOOK_INSERT_PAYMENT_WEBHOOK_EVENTS_SQL,
            [
              org.id,
              provider,
              eventId,
              params.payload.event_type ?? params.payload.event ?? 'payment.settled',
              sha256Hex(params.rawBody),
              JSON.stringify({
                event_id: eventId,
                provider_ref: providerRef,
                status: normalizedStatus,
              }),
            ],
          );
          if (payEvtRes.rows.length === 0) {
            return { status: 'IGNORED_DUPLICATE' as const, provider_event_id: eventId };
          }

          if (pay.status === 'PENDING' && normalizedStatus === 'SUCCEEDED') {
            if (incomingGrossAmount !== undefined) {
              const incomingAmt = Number(incomingGrossAmount);
              const expectedAmt = Number(pay.amount);
              if (
                !Number.isFinite(incomingAmt) ||
                !Number.isFinite(expectedAmt) ||
                Math.abs(incomingAmt - expectedAmt) > 1
              ) {
                await this.audit.recordBestEffort({
                  organizationId: org.id,
                  branchId: pay.branch_id,
                  actorType: 'WEBHOOK',
                  actorUserId: null,
                  action: 'payment.webhook_amount_mismatch',
                  resourceType: 'PAYMENT',
                  resourceId: pay.id,
                  outcome: 'DENIED',
                  reason: `Nominal webhook (${incomingGrossAmount}) tidak sesuai dengan pembayaran (${pay.amount}).`,
                  metadata: {
                    provider,
                    provider_ref: providerRef,
                    provider_event_id: eventId,
                    expected_amount: pay.amount,
                    received_amount: incomingGrossAmount,
                  },
                });
                throw new DomainException({
                  status: HttpStatus.UNPROCESSABLE_ENTITY,
                  code: 'BUSINESS_RULE_VIOLATION',
                  message: 'Nominal pembayaran webhook tidak sesuai dengan tagihan asli.',
                });
              }
            }
            await client.query(HANDLE_INBOUND_PAYMENT_WEBHOOK_UPDATE_PAYMENTS_SQL, [
              pay.id,
              org.id,
            ]);
            await this.applyAllocationsToInvoicesInTx(client, org.id, pay.id, pay.branch_id);
            await this.outbox.publishInTx(client, {
              organizationId: org.id,
              aggregateType: 'Payment',
              aggregateId: pay.id,
              eventType: 'payment.settled',
              payload: { payment_id: pay.id, provider, provider_ref: providerRef },
            });
          } else if (pay.status === 'PENDING' && normalizedStatus === 'FAILED') {
            await client.query(HANDLE_INBOUND_PAYMENT_WEBHOOK_MARK_PAYMENT_FAILED_SQL, [
              pay.id,
              org.id,
            ]);
          }

          return {
            status: 'PROCESSED' as const,
            payment_id: pay.id,
            provider_event_id: eventId,
          };
        }

        // B. Cek pelunasan Checkout Langganan SaaS Platform (PCSUB-*) — hanya bila terverifikasi kunci Platform SaaS!
        const subOutcome = verifiedByPlatform
          ? await this.subscriptions.trySettleSubscriptionWebhookInTx(client, {
              organizationId: org.id,
              provider,
              providerRef,
              fallbackRef,
              eventId,
              normalizedStatus,
              rawTransactionStatus: params.payload.status ?? params.payload.event,
              grossAmount: incomingGrossAmount,
            })
          : { matched: false as const };
        if (!subOutcome.matched) {
          // C. Cek pelunasan QRIS Dinamis Pesanan Toko Online Publik (PCORD-*)
          let ordRes = await client.query<StorefrontOrderWebhookMatchRow>(
            FIND_STOREFRONT_ORDER_PAYMENT_BY_REF_SQL,
            [org.id, providerRef],
          );
          if (!ordRes.rows[0] && fallbackRef) {
            ordRes = await client.query<StorefrontOrderWebhookMatchRow>(
              FIND_STOREFRONT_ORDER_PAYMENT_BY_REF_SQL,
              [org.id, fallbackRef],
            );
          }
          const ord = ordRes.rows[0];
          if (!ord) {
            return null;
          }

          if (normalizedStatus === 'SUCCEEDED' && incomingGrossAmount !== undefined) {
            const incomingAmt = Number(incomingGrossAmount);
            const expectedAmt = Number(ord.total_amount);
            if (
              !Number.isFinite(incomingAmt) ||
              !Number.isFinite(expectedAmt) ||
              Math.abs(incomingAmt - expectedAmt) > 1
            ) {
              await this.audit.recordBestEffort({
                organizationId: org.id,
                branchId: ord.branch_id,
                actorType: 'WEBHOOK',
                actorUserId: null,
                action: 'storefront.webhook_amount_mismatch',
                resourceType: 'STOREFRONT_ORDER',
                resourceId: ord.order_id,
                outcome: 'DENIED',
                reason: `Nominal webhook (${incomingGrossAmount}) tidak sesuai dengan total pesanan ${ord.order_number} (${ord.total_amount}).`,
                metadata: {
                  order_id: ord.order_id,
                  order_number: ord.order_number,
                  provider,
                  provider_ref: providerRef,
                  provider_event_id: eventId,
                  expected_amount: ord.total_amount,
                  received_amount: incomingGrossAmount,
                },
              });
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                message: 'Nominal pembayaran webhook tidak sesuai dengan total pesanan toko online.',
              });
            }
          }

          const ordEvtRes = await client.query<{ id: string }>(
            HANDLE_INBOUND_PAYMENT_WEBHOOK_INSERT_PAYMENT_WEBHOOK_EVENTS_SQL,
            [
              org.id,
              provider,
              eventId,
              params.payload.event_type ?? params.payload.event ?? 'storefront.order.payment.settled',
              sha256Hex(params.rawBody),
              JSON.stringify({
                event_id: eventId,
                provider_ref: providerRef,
                order_id: ord.order_id,
                order_number: ord.order_number,
                status: normalizedStatus,
              }),
            ],
          );
          if (ordEvtRes.rows.length === 0) {
            return { status: 'IGNORED_DUPLICATE' as const, provider_event_id: eventId };
          }

          if (normalizedStatus === 'SUCCEEDED') {
            if (ord.order_status === 'CANCELLED') {
              await this.audit.recordInTx(client, {
                organizationId: org.id,
                branchId: ord.branch_id,
                actorType: 'WEBHOOK',
                actorUserId: null,
                action: 'storefront.late_payment_on_cancelled_order',
                resourceType: 'STOREFRONT_ORDER',
                resourceId: ord.order_id,
                outcome: 'SUCCESS',
                reason: `Pembayaran terlambat (${provider}) diterima setelah pesanan ${ord.order_number} berstatus CANCELLED; memerlukan refund manual.`,
                metadata: {
                  order_id: ord.order_id,
                  order_number: ord.order_number,
                  provider,
                  provider_ref: providerRef,
                  requires_manual_refund: true,
                },
              });
              await client.query(INSERT_STOREFRONT_CANCELLED_TRACKING_EVENT_SQL, [
                org.id,
                ord.order_id,
                `Pembayaran terlambat dari payment gateway (${provider}, ref: ${providerRef}) diterima setelah pesanan ${ord.order_number} dibatalkan — memerlukan refund manual.`,
              ]);
              const branchTarget = await this.autoNotify.findBranchNotifyTargetInTx(
                client,
                org.id,
                ord.branch_id,
              );
              if (branchTarget?.admin_user_id) {
                await this.autoNotify.enqueueInAppInTx(client, {
                  organizationId: org.id,
                  recipientUserId: branchTarget.admin_user_id,
                  subject: `Dana Terlambat Masuk — Perlu Refund Manual (${ord.order_number})`,
                  body: `Pembayaran CoolPay (ref: ${providerRef}) sebesar ${formatEmailIdr(incomingGrossAmount ?? ord.total_amount)} diterima untuk pesanan ${ord.order_number} yang sudah berstatus CANCELLED. Segera lakukan refund manual kepada pembeli.`,
                  idempotencyKey: `late-pay:storefront:${ord.order_id}:${eventId}`,
                });
              }
              if (branchTarget?.admin_email) {
                postCommitLateStorefrontAlert = {
                  to: branchTarget.admin_email,
                  orgName: branchTarget.organization_name,
                  orgSlug: branchTarget.organization_slug,
                  branchName: branchTarget.branch_name,
                  orderNumber: ord.order_number,
                  providerRef,
                  amount: incomingGrossAmount ?? ord.total_amount,
                };
              }
              return {
                status: 'PROCESSED' as const,
                order_id: ord.order_id,
                order_number: ord.order_number,
                provider_event_id: eventId,
              };
            }

            await client.query(MARK_STOREFRONT_ORDER_PAID_BY_WEBHOOK_SQL, [ord.order_id, org.id]);
            await client.query(MARK_STOREFRONT_PAYMENT_REF_PAID_SQL, [ord.id, org.id]);
            if (!ord.invoice_id) {
              await this.billingIntegration.ensureStorefrontOrderInvoiceInTx(client, {
                orgId: org.id,
                branchId: ord.branch_id,
                orderId: ord.order_id,
                actorUserId: null,
                paymentMethod: 'QRIS',
                qrisMode: 'DYNAMIC',
                provider,
                providerRef,
              });
            }
            if (ord.order_status === 'PENDING_PAYMENT') {
              await client.query(INSERT_STOREFRONT_PAID_TRACKING_EVENT_SQL, [
                org.id,
                ord.order_id,
                `Pembayaran QRIS untuk pesanan ${ord.order_number} berhasil diverifikasi otomatis.`,
              ]);
            }
            postCommitOrderPaymentEvent = {
              orderNumber: ord.order_number,
              orderStatus: 'PAID',
              paymentStatus: 'PAID',
              message: `Pembayaran QRIS untuk pesanan ${ord.order_number} berhasil diverifikasi otomatis.`,
            };
          } else if (normalizedStatus === 'FAILED' && ord.order_status === 'PENDING_PAYMENT') {
            const cancelRes = await client.query<{ id: string; voucher_id: string | null }>(
              CANCEL_STOREFRONT_ORDER_BY_WEBHOOK_SQL,
              [ord.order_id, org.id],
            );
            if (cancelRes.rows[0]) {
              await client.query(RELEASE_STOREFRONT_STOCK_RESERVATIONS_BY_WEBHOOK_SQL, [
                org.id,
                ord.order_id,
              ]);
              if (cancelRes.rows[0].voucher_id) {
                await client.query(DECREMENT_STOREFRONT_VOUCHER_USAGE_BY_WEBHOOK_SQL, [
                  org.id,
                  cancelRes.rows[0].voucher_id,
                ]);
              }
              await client.query(INSERT_STOREFRONT_CANCELLED_TRACKING_EVENT_SQL, [
                org.id,
                ord.order_id,
                `Pembayaran QRIS pesanan ${ord.order_number} kedaluwarsa atau dibatalkan; reservasi stok dilepaskan otomatis.`,
              ]);
              postCommitOrderPaymentEvent = {
                orderNumber: ord.order_number,
                orderStatus: 'CANCELLED',
                paymentStatus: 'FAILED',
                message: `Pembayaran QRIS pesanan ${ord.order_number} kedaluwarsa atau dibatalkan.`,
              };
            }
          }

          return {
            status: 'PROCESSED' as const,
            order_id: ord.order_id,
            order_number: ord.order_number,
            provider_event_id: eventId,
          };
        }

        const subEvtRes = await client.query<{ id: string }>(
          HANDLE_INBOUND_PAYMENT_WEBHOOK_INSERT_PAYMENT_WEBHOOK_EVENTS_SQL,
          [
            org.id,
            provider,
            eventId,
            params.payload.event_type ?? params.payload.event ?? 'subscription.payment.settled',
            sha256Hex(params.rawBody),
            JSON.stringify({
              event_id: eventId,
              provider_ref: providerRef,
              status: normalizedStatus,
              subscription_id: subOutcome.subscriptionId ?? null,
              plan_code: subOutcome.planCode ?? null,
            }),
          ],
        );
        if (subEvtRes.rows.length === 0) {
          return { status: 'IGNORED_DUPLICATE' as const, provider_event_id: eventId };
        }

        if (subOutcome.terminalStatus || subOutcome.latePaymentAlert) {
          postCommitSub = {
            organizationId: org.id,
            terminalStatus: subOutcome.terminalStatus,
            planName: subOutcome.planName,
            ownerContact: subOutcome.ownerContact,
            invoiceNumber: subOutcome.invoiceNumber,
            billingInterval: subOutcome.billingInterval,
            amount: subOutcome.amount,
            paymentMethod: subOutcome.paymentMethod,
            latePaymentAlert: subOutcome.latePaymentAlert,
          };
        }

        return {
          status: 'PROCESSED' as const,
          subscription_id: subOutcome.subscriptionId,
          plan_code: subOutcome.planCode,
          activated: Boolean(subOutcome.activated),
          settlement_status: subOutcome.terminalStatus ?? 'PENDING',
          provider_event_id: eventId,
        };
      });

      if (postCommitLateStorefrontAlert) {
        const late = postCommitLateStorefrontAlert as {
          to: string;
          orgName: string;
          orgSlug: string;
          branchName: string;
          orderNumber: string;
          providerRef: string;
          amount: string;
        };
        this.autoNotify.sendBusinessEmailBestEffort({
          to: late.to,
          brandName: late.orgName,
          brandSubtitle: late.branchName,
          badge: { text: 'PERLU REFUND MANUAL', tone: 'danger' },
          subject: `Dana Terlambat Masuk — Perlu Refund Manual (${late.orderNumber})`,
          heading: 'Dana Terlambat Masuk — Perlu Refund Manual',
          body: `Sistem menerima pembayaran CoolPay untuk pesanan toko online ${late.orderNumber} di ${late.branchName} yang sebelumnya sudah berstatus CANCELLED. Pesanan tidak diubah menjadi aktif dan dana ini memerlukan proses refund manual kepada pembeli.`,
          highlightBox: {
            label: 'Referensi CoolPay',
            value: late.providerRef,
            hint: `Nomor Pesanan: ${late.orderNumber} · Status: CANCELLED`,
          },
          details: [
            { label: 'Cabang', value: late.branchName },
            { label: 'Nomor Pesanan', value: late.orderNumber, emphasize: true },
            { label: 'Referensi CoolPay', value: late.providerRef },
            { label: 'Nominal Masuk', value: formatEmailIdr(late.amount), emphasize: true },
            { label: 'Status Pesanan', value: 'CANCELLED (Dibatalkan)' },
          ],
          noticeBox: {
            tone: 'warning',
            title: 'Tindakan Refund Manual Diperlukan',
            text: 'Verifikasi mutasi masuk pada Dashboard CoolPay Anda lalu hubungi pembeli untuk pengembalian dana secara manual.',
          },
          actionLabel: 'Buka Pesanan Toko Online',
          actionUrl: `${this.autoNotify.webBaseUrl}/org/${late.orgSlug}/ecommerce`,
        });
      }

      if (postCommitOrderPaymentEvent) {
        this.realtime.publishPublicOrderPaymentEvent(postCommitOrderPaymentEvent);
      }

      if (postCommitSub) {
        await this.subscriptions.finalizeSettledSubscriptionPostCommit(postCommitSub);
      }

      if (outcome) {
        return outcome;
      }
    }

    return { status: 'RECONCILIATION_FAILED', provider_event_id: eventId };
  }

  async issueCreditNote(
    auth: AuthContext,
    dto: CreateCreditNoteDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ) {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx(client, {
        organizationId: orgId,
        endpointKey: 'POST:/credit-notes',
        idempotencyKey,
        payload: dto,
        statusCode: 201,
        handler: async () => {
          const invRes = await client.query<IssueCreditNoteQueryRow>(
            ISSUE_CREDIT_NOTE_SELECT_INVOICES_SQL,
            [dto.invoice_id, orgId, dto.amount],
          );
          const inv = invRes.rows[0];
          if (!inv) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Faktur tidak ditemukan.',
            });
          }
          if (inv.branch_id !== branchId) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'BRANCH_SCOPE_MISMATCH',
              message: 'Faktur milik cabang lain.',
            });
          }
          if (inv.status === 'DRAFT' || inv.status === 'VOIDED') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message: 'Nota kredit tidak dapat diterbitkan untuk faktur berstatus draf atau batal (VOID).',
            });
          }
          if (inv.exceeds) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message: 'Nominal nota kredit melebihi total faktur.',
            });
          }

          const seq = await this.sequences.nextInTx(client, {
            organizationId: orgId,
            branchId,
            documentType: CREDIT_NOTE_DOC_TYPE,
            periodKey: this.sequences.currentYearMonthPeriod(),
            prefix: 'CN',
          });

          const cnRes = await client.query<OpenCashSessionQueryRow>(
            ISSUE_CREDIT_NOTE_INSERT_CREDIT_NOTES_SQL,
            [
              orgId,
              branchId,
              dto.invoice_id,
              inv.customer_id,
              seq.formattedCode,
              inv.currency_code,
              dto.amount,
              dto.reason.trim(),
              auth.userId,
            ],
          );

          await client.query(ISSUE_CREDIT_NOTE_UPDATE_INVOICES_SQL, [
            dto.invoice_id,
            orgId,
            dto.amount,
          ]);

          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId,
            actorUserId: auth.userId,
            action: 'credit_note.issued',
            resourceType: 'CREDIT_NOTE',
            resourceId: cnRes.rows[0]!.id,
            outcome: 'SUCCESS',
            reason: dto.reason.trim(),
            correlationId,
          });

          return {
            id: cnRes.rows[0]!.id,
            credit_note_number: seq.formattedCode,
            invoice_id: dto.invoice_id,
            grand_total: dto.amount,
            status: 'ISSUED',
          };
        },
      });
    });

    return exec.body;
  }

  async createRefund(
    auth: AuthContext,
    paymentId: string,
    dto: CreateRefundDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ) {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx(client, {
        organizationId: orgId,
        endpointKey: `POST:/payments/${paymentId}/refunds`,
        idempotencyKey,
        payload: dto,
        statusCode: 201,
        handler: async () => {
          const pRes = await client.query<CreateRefundQueryRow>(CREATE_REFUND_SELECT_PAYMENTS_SQL, [
            paymentId,
            orgId,
          ]);
          const pay = pRes.rows[0];
          if (!pay) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Pembayaran tidak ditemukan.',
            });
          }
          if (pay.branch_id !== branchId) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'BRANCH_SCOPE_MISMATCH',
              message: 'Pembayaran milik cabang lain.',
            });
          }
          if (pay.status !== 'SUCCEEDED') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message: 'Pengembalian dana hanya diperbolehkan untuk pembayaran yang sudah lunas (SUCCEEDED).',
            });
          }

          const refCheck = await client.query<CreateRefundQueryRow2>(
            CREATE_REFUND_SELECT_REFUNDS_SQL,
            [orgId, paymentId, dto.amount, pay.amount],
          );
          if (refCheck.rows[0]?.exceeds) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'REFUND_EXCEEDS_PAYMENT',
              message: 'Total pengembalian dana melebihi nominal pembayaran asli.',
            });
          }

          if (dto.credit_note_id) {
            const cnRes = await client.query<VerifyCreditNoteForRefundRow>(
              VERIFY_CREDIT_NOTE_FOR_REFUND_SQL,
              [dto.credit_note_id, orgId],
            );
            const cn = cnRes.rows[0];
            if (!cn) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Nota kredit tidak ditemukan pada organisasi aktif.',
              });
            }
            if (cn.branch_id !== branchId) {
              throw new DomainException({
                status: HttpStatus.FORBIDDEN,
                code: 'FORBIDDEN',
                subCode: 'BRANCH_SCOPE_MISMATCH',
                message: 'Nota kredit milik cabang lain.',
              });
            }
            if (cn.status === 'VOIDED') {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                message: 'Nota kredit yang sudah dibatalkan (VOIDED) tidak dapat ditautkan ke pengembalian dana.',
              });
            }
          }

          let cashSessionId: string | null = null;
          if (pay.payment_method === 'CASH') {
            cashSessionId = await this.requireOpenCashSessionIdInTx(client, orgId, branchId);
          }

          const ins = await client.query<OpenCashSessionQueryRow>(
            CREATE_REFUND_INSERT_REFUNDS_SQL,
            [
              orgId,
              branchId,
              paymentId,
              dto.credit_note_id ?? null,
              pay.currency_code,
              dto.amount,
              dto.reason.trim(),
              auth.userId,
            ],
          );
          const refundId = ins.rows[0]!.id;

          if (cashSessionId) {
            await client.query(CREATE_REFUND_INSERT_CASH_MOVEMENTS_SQL, [
              orgId,
              cashSessionId,
              dto.amount,
              refundId,
              dto.reason.trim(),
              auth.userId,
            ]);
          }

          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId,
            actorUserId: auth.userId,
            action: 'refund.succeeded',
            resourceType: 'REFUND',
            resourceId: refundId,
            outcome: 'SUCCESS',
            reason: dto.reason.trim(),
            correlationId,
          });

          return { id: refundId, payment_id: paymentId, amount: dto.amount, status: 'SUCCEEDED' };
        },
      });
    });

    return exec.body;
  }

  // ==================== POS SALE CHECKOUT (ACID ONE-SHOT) ====================

  async completePosSale(
    auth: AuthContext,
    dto: CompletePosSaleDto,
    idempotencyKey: string | undefined,
    correlationId?: string,
  ): Promise<SaleView> {
    if (dto.payment_method === 'QRIS' && dto.qris_mode === 'DYNAMIC') {
      const msg =
        'QRIS Dinamis tidak dapat diselesaikan secara sinkron pada POS checkout langsung. Terbitkan faktur lalu buat tagihan QRIS Dinamis melalui POST /payments agar pelunasan diverifikasi oleh webhook payment gateway.';
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: msg,
        details: [
          {
            field: 'qris_mode',
            code: 'DYNAMIC_QRIS_REQUIRES_ASYNC_PAYMENT',
            message: msg,
          },
        ],
      });
    }

    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    let posReceiptEmail: {
      to: string;
      saleCode: string;
      customerName: string;
      branchName: string;
      grandTotal: string;
      discountTotal: string;
      itemCount: number;
    } | null = null;

    const exec = await this.prisma.withTenantTransaction(orgId, async (client) => {
      return this.idempotency.executeInTenantTx<SaleView>(client, {
        organizationId: orgId,
        endpointKey: 'POST:/sales/complete',
        idempotencyKey,
        payload: dto,
        statusCode: 201,
        handler: async () => {
          // Validasi gudang POS milik cabang aktif dan berstatus aktif
          const whCheck = await client.query<OpenCashSessionQueryRow>(
            VERIFY_WAREHOUSE_FOR_POS_BRANCH_SQL,
            [dto.warehouse_id, orgId, branchId],
          );
          if (!whCheck.rows[0]) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'BRANCH_SCOPE_MISMATCH',
              message: 'Gudang tidak ditemukan, nonaktif, atau bukan milik cabang aktif.',
            });
          }

          if (dto.customer_id) {
            await this.assertActiveCustomerInOrgInTx(client, orgId, dto.customer_id);
          }

          const currencyCode = await this.resolveBranchCurrencyCodeInTx(client, orgId, branchId);

          let cashSessionId: string | null = null;
          if (dto.payment_method === 'CASH') {
            cashSessionId = await this.requireOpenCashSessionIdInTx(client, orgId, branchId);
          }

          const saleSeq = await this.sequences.nextInTx(client, {
            organizationId: orgId,
            branchId,
            documentType: SALE_DOC_TYPE,
            periodKey: this.sequences.currentYearMonthPeriod(),
            prefix: 'POS',
          });
          const invSeq = await this.sequences.nextInTx(client, {
            organizationId: orgId,
            branchId,
            documentType: INVOICE_DOC_TYPE,
            periodKey: this.sequences.currentYearMonthPeriod(),
            prefix: 'INV',
          });

          // Ambil harga otoritatif & tarif pajak aktif dari server (product_variants + tax_rates)
          const resolvedLines: Array<{
            variantId: string;
            batchId: string | null;
            description: string;
            quantity: string;
            unitPrice: string;
            lineGrossScaled: bigint;
            taxRateId: string | null;
            taxRatePercentScaled: bigint;
            taxIsInclusive: boolean;
            discountScaled: bigint;
            taxAmountScaled: bigint;
            lineTotalScaled: bigint;
            headerSubtotalContribScaled: bigint;
          }> = [];

          for (const l of dto.lines) {
            const qtyMicros = parseQtyMicros(l.quantity);
            if (qtyMicros === null || qtyMicros <= 0n) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'VALIDATION_ERROR',
                message: 'Kuantitas item POS harus lebih besar dari 0.',
              });
            }
            const vRes = await client.query<CompletePosSaleQueryRow>(
              COMPLETE_POS_SALE_SELECT_PRODUCT_VARIANTS_SQL,
              [l.product_variant_id, orgId],
            );
            const v = vRes.rows[0];
            if (!v) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Varian produk tidak ditemukan.',
              });
            }
            const unitPriceScaled = parseMoneyScaled(v.sell_price) ?? 0n;
            const lineGrossScaled = computeLineGrossScaled(qtyMicros, unitPriceScaled);
            resolvedLines.push({
              variantId: l.product_variant_id,
              batchId: l.batch_id ?? null,
              description: v.name,
              quantity: l.quantity.trim(),
              unitPrice: formatMoneyScaled(unitPriceScaled),
              lineGrossScaled,
              taxRateId: v.tax_rate_id ?? null,
              taxRatePercentScaled: parseMoneyScaled(v.tax_rate_percent) ?? 0n,
              taxIsInclusive: Boolean(v.tax_is_inclusive),
              discountScaled: 0n,
              taxAmountScaled: 0n,
              lineTotalScaled: lineGrossScaled,
              headerSubtotalContribScaled: lineGrossScaled,
            });
          }

          const grossSubtotalScaled = resolvedLines.reduce(
            (acc, l) => acc + l.lineGrossScaled,
            0n,
          );
          const grossSubtotalStr = formatMoneyScaled(grossSubtotalScaled);

          let hasLoyaltyEntitlement = false;
          if (dto.voucher_code?.trim() || dto.customer_id) {
            const entRes = await client.query<{ is_enabled: boolean }>(
              CHECK_ORG_LOYALTY_ENTITLEMENT_SQL,
              [orgId],
            );
            hasLoyaltyEntitlement = entRes.rows[0]?.is_enabled === true;
          }

          let voucherDiscountScaled = 0n;
          let tierDiscountScaled = 0n;
          let voucherId: string | null = null;
          let evaluatedVoucherCode: string | null = null;
          if (dto.voucher_code?.trim()) {
            if (!hasLoyaltyEntitlement) {
              throw new DomainException({
                status: HttpStatus.FORBIDDEN,
                code: 'FORBIDDEN',
                subCode: 'ENTITLEMENT_REQUIRED',
                message: 'Paket langganan Anda belum mengaktifkan fitur module.loyalty.',
              });
            }
            const evaluated = await this.loyalty.evaluateVoucherInTx(
              client,
              orgId,
              dto.voucher_code,
              grossSubtotalStr,
              true,
              branchId,
              dto.customer_id,
            );
            voucherDiscountScaled = parseMoneyScaled(evaluated.discount_applied) ?? 0n;
            if (voucherDiscountScaled > grossSubtotalScaled) {
              voucherDiscountScaled = grossSubtotalScaled;
            }
            voucherId = evaluated.voucher_id;
            evaluatedVoucherCode = evaluated.code;
          }

          // Terapkan diskon benefit tier loyalitas otomatis bila pelanggan terdaftar & modul loyalitas aktif
          if (dto.customer_id && hasLoyaltyEntitlement) {
            const remainingAfterVoucherScaled =
              grossSubtotalScaled > voucherDiscountScaled
                ? grossSubtotalScaled - voucherDiscountScaled
                : 0n;
            const tierDisc = await this.loyalty.evaluateCustomerTierDiscountInTx(
              client,
              orgId,
              dto.customer_id,
              formatMoneyScaled(remainingAfterVoucherScaled),
            );
            tierDiscountScaled = parseMoneyScaled(tierDisc.discountAmount) ?? 0n;
            if (tierDiscountScaled > remainingAfterVoucherScaled) {
              tierDiscountScaled = remainingAfterVoucherScaled;
            }
          }

          const totalDiscountScaled =
            voucherDiscountScaled + tierDiscountScaled > grossSubtotalScaled
              ? grossSubtotalScaled
              : voucherDiscountScaled + tierDiscountScaled;
          const voucherDiscountOnly = formatMoneyScaled(voucherDiscountScaled);

          // Alokasikan diskon header secara proporsional ke tiap baris agar SUM(invoice_lines.line_total) == invoices.grand_total
          const lineDiscounts = allocateDiscountProportionally(
            resolvedLines.map((rl) => rl.lineGrossScaled),
            totalDiscountScaled,
          );

          let subtotalScaled = 0n;
          let discountTotalScaled = 0n;
          let taxTotalScaled = 0n;
          let grandTotalScaled = 0n;

          for (let i = 0; i < resolvedLines.length; i++) {
            const rl = resolvedLines[i]!;
            const lineDiscountScaled = lineDiscounts[i] ?? 0n;
            const taxCalc = computeLineTaxScaled({
              lineGrossScaled: rl.lineGrossScaled,
              discountScaled: lineDiscountScaled,
              taxRatePercentScaled: rl.taxRatePercentScaled,
              isInclusive: rl.taxIsInclusive,
            });
            rl.discountScaled = lineDiscountScaled;
            rl.taxAmountScaled = taxCalc.taxAmountScaled;
            rl.lineTotalScaled = taxCalc.lineTotalScaled;
            rl.headerSubtotalContribScaled = taxCalc.headerSubtotalContribScaled;

            subtotalScaled += taxCalc.headerSubtotalContribScaled;
            discountTotalScaled += lineDiscountScaled;
            taxTotalScaled += taxCalc.taxAmountScaled;
            grandTotalScaled += taxCalc.lineTotalScaled;
          }

          const subtotal = formatMoneyScaled(subtotalScaled);
          const discountTotal = formatMoneyScaled(discountTotalScaled);
          const taxTotal = formatMoneyScaled(taxTotalScaled);
          const grandTotal = formatMoneyScaled(grandTotalScaled);

          let cashReceivedOut: string | null = null;
          let changeAmountOut: string | null = null;
          if (
            dto.payment_method === 'CASH' &&
            dto.cash_received !== undefined &&
            dto.cash_received.trim() !== ''
          ) {
            const cashScaled = parseMoneyScaled(dto.cash_received);
            if (cashScaled === null || cashScaled < grandTotalScaled) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                message: 'Uang tunai yang diterima kurang dari total tagihan.',
                details: [
                  {
                    field: 'cash_received',
                    code: 'INSUFFICIENT_CASH_RECEIVED',
                    message: 'Uang tunai yang diterima kurang dari total tagihan.',
                  },
                ],
              });
            }
            cashReceivedOut = formatMoneyScaled(cashScaled);
            changeAmountOut = formatMoneyScaled(cashScaled - grandTotalScaled);
          }

          // 1. Buat Invoice (ISSUED + PAID untuk sync POS)
          const invRes = await client.query<OpenCashSessionQueryRow>(
            COMPLETE_POS_SALE_INSERT_INVOICES_SQL,
            [
              orgId,
              branchId,
              dto.customer_id ?? null,
              invSeq.formattedCode,
              currencyCode,
              subtotal,
              taxTotal,
              discountTotal,
              grandTotal,
              auth.userId,
            ],
          );
          const invoiceId = invRes.rows[0]!.id;

          // 2. Buat Sale(COMPLETED)
          const saleRes = await client.query<CompletePosSaleQueryRow4>(
            COMPLETE_POS_SALE_INSERT_SALES_SQL,
            [
              orgId,
              branchId,
              dto.customer_id ?? null,
              cashSessionId,
              invoiceId,
              saleSeq.formattedCode,
              currencyCode,
              subtotal,
              discountTotal,
              taxTotal,
              grandTotal,
              auth.userId,
            ],
          );
          const sale = saleRes.rows[0]!;

          const saleLinesOut: SaleView['lines'] = [];
          const movements: StockMovementLineInput[] = [];

          // Siapkan alokasi FEFO otomatis untuk item POS tanpa batch_id eksplisit
          const autoAllocVariantIds = [
            ...new Set(resolvedLines.filter((r) => r.batchId === null).map((r) => r.variantId)),
          ].sort();

          const fefoPoolsByVariant = new Map<
            string,
            Array<{ batchId: string | null; remainingMicros: bigint }>
          >();

          for (const variantId of autoAllocVariantIds) {
            const balRes = await client.query<PosFefoStockBalanceRow>(
              SELECT_POS_FEFO_STOCK_BALANCES_SQL,
              [orgId, dto.warehouse_id, variantId],
            );

            // Urutkan prioritas: stok tanpa batch (NULL) terlebih dahulu, lalu FEFO (expires_at ASC NULLS LAST, created_at ASC)
            const sortedBuckets = [...balRes.rows]
              .sort((a, b) => {
                if (a.batch_id === null && b.batch_id !== null) return -1;
                if (a.batch_id !== null && b.batch_id === null) return 1;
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
                return (a.batch_id ?? '').localeCompare(b.batch_id ?? '');
              })
              .map((row) => ({
                batchId: row.batch_id,
                remainingMicros: this.parseQtyMicros(row.quantity_on_hand),
              }));

            fefoPoolsByVariant.set(variantId, sortedBuckets);
          }

          // Kurangi saldo pool in-memory untuk baris dengan batch_id eksplisit di keranjang yang sama agar tidak terpakai ganda
          for (const rl of resolvedLines) {
            if (rl.batchId !== null) {
              const buckets = fefoPoolsByVariant.get(rl.variantId);
              if (buckets) {
                const matched = buckets.find((b) => b.batchId === rl.batchId);
                if (matched) {
                  const explicitMicros = this.parseQtyMicros(rl.quantity);
                  matched.remainingMicros =
                    matched.remainingMicros > explicitMicros
                      ? matched.remainingMicros - explicitMicros
                      : 0n;
                }
              }
            }
          }

          for (const rl of resolvedLines) {
            const lineDiscountStr = formatMoneyScaled(rl.discountScaled);
            const lineTaxStr = formatMoneyScaled(rl.taxAmountScaled);
            const lineTotalStr = formatMoneyScaled(rl.lineTotalScaled);

            const slRes = await client.query<OpenCashSessionQueryRow>(
              COMPLETE_POS_SALE_INSERT_SALE_LINES_SQL,
              [
                orgId,
                sale.id,
                rl.variantId,
                rl.description,
                rl.quantity,
                rl.unitPrice,
                lineDiscountStr,
                lineTaxStr,
                lineTotalStr,
              ],
            );
            const saleLineId = slRes.rows[0]!.id;

            await client.query(COMPLETE_POS_SALE_INSERT_INVOICE_LINES_SQL, [
              orgId,
              invoiceId,
              rl.description,
              rl.quantity,
              rl.unitPrice,
              lineDiscountStr,
              rl.taxRateId,
              lineTaxStr,
              lineTotalStr,
              saleLineId,
            ]);

            if (rl.batchId !== null) {
              movements.push({
                warehouseId: dto.warehouse_id,
                branchId,
                productVariantId: rl.variantId,
                batchId: rl.batchId,
                movementType: 'SALE',
                quantityDelta: `-${rl.quantity}`,
                referenceType: 'SALE',
                referenceId: sale.id,
                reason: `Penjualan POS ${saleSeq.formattedCode}`,
              });
            } else {
              const needMicros = this.parseQtyMicros(rl.quantity);
              if (needMicros <= 0n) {
                movements.push({
                  warehouseId: dto.warehouse_id,
                  branchId,
                  productVariantId: rl.variantId,
                  batchId: null,
                  movementType: 'SALE',
                  quantityDelta: `-${rl.quantity}`,
                  referenceType: 'SALE',
                  referenceId: sale.id,
                  reason: `Penjualan POS ${saleSeq.formattedCode}`,
                });
              } else {
                const buckets = fefoPoolsByVariant.get(rl.variantId) ?? [];
                const nullBucket = buckets[0]?.batchId === null ? buckets[0] : undefined;

                if (nullBucket && nullBucket.remainingMicros >= needMicros) {
                  nullBucket.remainingMicros -= needMicros;
                  movements.push({
                    warehouseId: dto.warehouse_id,
                    branchId,
                    productVariantId: rl.variantId,
                    batchId: null,
                    movementType: 'SALE',
                    quantityDelta: `-${this.formatQtyMicros(needMicros)}`,
                    referenceType: 'SALE',
                    referenceId: sale.id,
                    reason: `Penjualan POS ${saleSeq.formattedCode}`,
                  });
                } else {
                  const totalAvailMicros = buckets.reduce((acc, b) => acc + b.remainingMicros, 0n);
                  if (totalAvailMicros < needMicros) {
                    throw new DomainException({
                      status: HttpStatus.UNPROCESSABLE_ENTITY,
                      code: 'BUSINESS_RULE_VIOLATION',
                      subCode: 'INSUFFICIENT_STOCK',
                      message: 'Stok gudang/batch tidak mencukupi untuk pengurangan ini.',
                    });
                  }

                  let remainingNeed = needMicros;
                  for (const bucket of buckets) {
                    if (remainingNeed <= 0n) break;
                    if (bucket.remainingMicros <= 0n) continue;
                    const takeMicros =
                      bucket.remainingMicros >= remainingNeed
                        ? remainingNeed
                        : bucket.remainingMicros;
                    bucket.remainingMicros -= takeMicros;
                    remainingNeed -= takeMicros;

                    movements.push({
                      warehouseId: dto.warehouse_id,
                      branchId,
                      productVariantId: rl.variantId,
                      batchId: bucket.batchId,
                      movementType: 'SALE',
                      quantityDelta: `-${this.formatQtyMicros(takeMicros)}`,
                      referenceType: 'SALE',
                      referenceId: sale.id,
                      reason: `Penjualan POS ${saleSeq.formattedCode}`,
                    });
                  }
                }
              }
            }

            saleLinesOut.push({
              id: saleLineId,
              product_variant_id: rl.variantId,
              description: rl.description,
              quantity: rl.quantity,
              unit_price: rl.unitPrice,
              line_total: lineTotalStr,
            });
          }

          // 3. Kurangi stok secara atomik via InventoryService facade
          await this.inventory.postMovementsInTx(client, {
            organizationId: orgId,
            actorUserId: auth.userId,
            correlationId,
            lines: movements,
          });

          // 4. Catat Payment + Allocation + CashMovement hanya jika nominal bayar > 0 (cegah crash diskon 100%)
          if (grandTotalScaled > 0n) {
            const payRes = await client.query<OpenCashSessionQueryRow>(
              COMPLETE_POS_SALE_INSERT_PAYMENTS_SQL,
              [
                orgId,
                branchId,
                cashSessionId,
                dto.payment_method,
                dto.qris_mode ?? null,
                currencyCode,
                grandTotal,
                auth.userId,
              ],
            );
            await client.query(CREATE_PAYMENT_INSERT_PAYMENT_ALLOCATIONS_SQL, [
              orgId,
              payRes.rows[0]!.id,
              invoiceId,
              grandTotal,
            ]);

            if (cashSessionId) {
              await client.query(COMPLETE_POS_SALE_INSERT_CASH_MOVEMENTS_SQL, [
                orgId,
                cashSessionId,
                grandTotal,
                sale.id,
                `Penjualan ${saleSeq.formattedCode}`,
                auth.userId,
              ]);
            }
          }

          // 5. Catat VoucherRedemption (hanya porsi diskon voucher, tidak digabung diskon tier loyalitas)
          if (voucherId) {
            await client.query(COMPLETE_POS_SALE_UPDATE_PROMO_VOUCHERS_SQL, [voucherId, orgId]);
            await client.query(COMPLETE_POS_SALE_INSERT_VOUCHER_REDEMPTIONS_SQL, [
              orgId,
              voucherId,
              dto.customer_id ?? null,
              invoiceId,
              sale.id,
              voucherDiscountOnly,
            ]);
          }

          // 6. Tambah poin loyalitas pelanggan bila program & modul loyalitas aktif
          if (dto.customer_id && hasLoyaltyEntitlement) {
            const progRes = await client.query<CompletePosSaleQueryRow5>(
              COMPLETE_POS_SALE_SELECT_LOYALTY_PROGRAMS_SQL,
              [orgId, grandTotal],
            );
            const earned = progRes.rows[0]?.points_earned ?? 0;
            if (earned > 0) {
              const custUpd = await client.query<CompletePosSaleQueryRow6>(
                COMPLETE_POS_SALE_UPDATE_CUSTOMERS_SQL,
                [dto.customer_id, orgId, earned],
              );
              const bal = custUpd.rows[0]?.loyalty_points_balance ?? earned;
              await client.query(COMPLETE_POS_SALE_INSERT_LOYALTY_POINT_LEDGERS_SQL, [
                orgId,
                branchId,
                dto.customer_id,
                earned,
                bal,
                sale.id,
                `Poin belanja ${saleSeq.formattedCode}`,
                auth.userId,
              ]);
            }
          }

          await this.outbox.publishInTx(client, {
            organizationId: orgId,
            branchId,
            aggregateType: 'Sale',
            aggregateId: sale.id,
            eventType: 'sale.completed',
            correlationId,
            payload: { sale_id: sale.id, invoice_id: invoiceId, grand_total: grandTotal },
          });

          // 7. Kirim Struk Digital (E-Receipt) otomatis ke WA & Email bila pelanggan tertaut
          if (dto.customer_id) {
            const custContact = await this.autoNotify.findCustomerContactInTx(client, {
              organizationId: orgId,
              customerId: dto.customer_id,
              branchId,
            });
            if (custContact) {
              const branchLabel = custContact.branch_name ?? 'cabang kami';
              const totalRp = Math.round(Number(grandTotal)).toLocaleString('id-ID');
              const discNum = Number(discountTotal);
              const discPart =
                discNum > 0
                  ? ` (termasuk diskon Rp ${Math.round(discNum).toLocaleString('id-ID')})`
                  : '';
              const receiptMsg = `Halo ${custContact.customer_name ?? 'Pelanggan'}, terima kasih telah bertransaksi di ${branchLabel}! Struk digital ${saleSeq.formattedCode}: ${saleLinesOut.length} item, total bayar Rp ${totalRp}${discPart}. Riwayat transaksi dapat dilihat di Portal Anabul.`;
              if (custContact.customer_phone) {
                await this.autoNotify.enqueueWhatsappInTx(client, {
                  organizationId: orgId,
                  recipientCustomerId: dto.customer_id,
                  recipientPhone: custContact.customer_phone,
                  subject: `Struk Digital ${saleSeq.formattedCode}`,
                  body: receiptMsg,
                  idempotencyKey: `auto:pos-receipt:${sale.id}`,
                });
              }
              if (custContact.customer_email) {
                posReceiptEmail = {
                  to: custContact.customer_email,
                  saleCode: saleSeq.formattedCode,
                  customerName: custContact.customer_name ?? 'Pelanggan',
                  branchName: branchLabel,
                  grandTotal,
                  discountTotal,
                  itemCount: saleLinesOut.length,
                };
              }
            }
          }

          const loadedSale = await this.loadSaleInTx(client, orgId, sale.id);
          if (loadedSale) {
            return {
              ...loadedSale,
              payment_method: loadedSale.payment_method ?? dto.payment_method,
              voucher_code: loadedSale.voucher_code ?? evaluatedVoucherCode,
              cash_received: cashReceivedOut,
              change_amount: changeAmountOut,
            };
          }

          return {
            id: sale.id,
            branch_id: branchId,
            customer_id: dto.customer_id ?? null,
            cash_session_id: cashSessionId,
            invoice_id: invoiceId,
            sale_number: saleSeq.formattedCode,
            status: 'COMPLETED',
            currency_code: currencyCode,
            subtotal,
            discount_total: discountTotal,
            tax_total: taxTotal,
            grand_total: grandTotal,
            org_name: null,
            org_logo_url: null,
            branch_name: null,
            branch_code: null,
            branch_address: null,
            branch_phone: null,
            cashier_name: null,
            customer_name: null,
            payment_method: dto.payment_method,
            voucher_code: evaluatedVoucherCode,
            cash_received: cashReceivedOut,
            change_amount: changeAmountOut,
            completed_at: sale.completed_at.toISOString(),
            version: 1,
            lines: saleLinesOut,
            created_at: sale.created_at.toISOString(),
          };
        },
      });
    });

    if (posReceiptEmail) {
      const rec = posReceiptEmail as {
        to: string;
        saleCode: string;
        customerName: string;
        branchName: string;
        grandTotal: string;
        discountTotal: string;
        itemCount: number;
      };
      const totalRp = Math.round(Number(rec.grandTotal)).toLocaleString('id-ID');
      const discNum = Number(rec.discountTotal);
      const discPart =
        discNum > 0
          ? ` (termasuk potongan diskon Rp ${Math.round(discNum).toLocaleString('id-ID')})`
          : '';
      this.autoNotify.sendCustomerEmailBestEffort({
        to: rec.to,
        subject: `Struk Digital ${rec.saleCode} — ${rec.branchName}`,
        heading: `Pembayaran ${rec.saleCode} telah diterima`,
        body: `Halo ${rec.customerName}, terima kasih atas kunjungan Anda di ${rec.branchName}. Transaksi ${rec.saleCode} (${rec.itemCount} item) dengan total Rp ${totalRp}${discPart} telah lunas.`,
      });
    }

    return exec.body;
  }

  async listSales(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<EnvelopedPayload<{ items: SaleView[] }>> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 100,
    });

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['s.organization_id = $1', 's.branch_id = $2'];
      const vals: unknown[] = [orgId, branchId];
      let idx = 3;
      if (query.q?.trim()) {
        conds.push(
          `(s.sale_number ILIKE $${idx} OR COALESCE(cust.full_name, '') ILIKE $${idx})`,
        );
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }

      const whereClause = conds.join(' AND ');
      const countRes = await client.query<{ total: number }>(
        buildCountSalesSql(whereClause),
        vals,
      );
      const total = Number(countRes.rows[0]?.total ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
      const safePage = Math.min(pag.page, totalPages);
      const safeOffset = (safePage - 1) * pag.pageSize;

      const idRes = await client.query<OpenCashSessionQueryRow>(
        buildListSalesSql(
          whereClause,
          `LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`,
        ),
        [...vals, pag.pageSize, safeOffset],
      );

      const items: SaleView[] = [];
      for (const r of idRes.rows) {
        const view = await this.loadSaleInTx(client, orgId, r.id);
        if (view) items.push(view);
      }

      return envelopedPaginated({ items }, safePage, pag.pageSize, total);
    });
  }

  async getSale(auth: AuthContext, saleId: string): Promise<SaleView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    const view = await this.prisma.withTenantTransaction(orgId, (client) =>
      this.loadSaleInTx(client, orgId, saleId),
    );
    if (!view) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Transaksi penjualan POS tidak ditemukan.',
      });
    }
    if (view.branch_id !== branchId) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message: 'Transaksi penjualan ini milik cabang lain.',
      });
    }
    return view;
  }

  async getPosCheckoutOptions(auth: AuthContext): Promise<PosCheckoutOptionsView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const gwRes = await client.query<OrgActiveGatewayRow>(FIND_ORG_ACTIVE_PAYMENT_GATEWAY_SQL, [
        orgId,
      ]);
      const branchRes = await client.query<PosBranchStaticQrisRow>(
        FIND_POS_BRANCH_STATIC_QRIS_SQL,
        [branchId, orgId],
      );
      const dynamicProvider = gwRes.rows[0]?.provider ?? null;
      const hasDynamicQris = Boolean(dynamicProvider);
      const hasStaticQris = Boolean(branchRes.rows[0]?.static_qris_file_asset_id);
      const staticMerchantName = branchRes.rows[0]?.static_qris_merchant_name ?? null;

      const methods: PosCheckoutPaymentOptionView[] = [
        {
          code: 'CASH',
          payment_method: 'CASH',
          qris_mode: null,
          label: 'Tunai (Wajib Sesi Kas)',
          description: 'Pembayaran tunai langsung di laci kasir.',
        },
      ];

      // QRIS Dinamis diverifikasi asinkron melalui webhook payment gateway (Faktur + POST /payments),
      // sehingga tidak ditawarkan pada jalur checkout POS sinkron (`POST /sales/complete`).
      if (hasStaticQris) {
        methods.push({
          code: 'QRIS_STATIC',
          payment_method: 'QRIS',
          qris_mode: 'STATIC',
          label: staticMerchantName
            ? `QRIS Statis Cabang (${staticMerchantName})`
            : 'QRIS Statis Cabang',
          description: 'Pelanggan memindai QRIS statis cabang; kasir memeriksa mutasi masuk.',
        });
      }

      methods.push(
        {
          code: 'CARD',
          payment_method: 'CARD',
          qris_mode: null,
          label: 'Kartu Debit / Kredit (EDC)',
          description: 'Pembayaran melalui mesin EDC debit/kredit cabang.',
        },
        {
          code: 'BANK_TRANSFER',
          payment_method: 'BANK_TRANSFER',
          qris_mode: null,
          label: 'Transfer Bank',
          description: 'Transfer ke rekening resmi bisnis.',
        },
        {
          code: 'EWALLET',
          payment_method: 'EWALLET',
          qris_mode: null,
          label: 'E-Wallet Manual',
          description: 'Pembayaran e-wallet langsung (GoPay/OVO/DANA/ShopeePay).',
        },
      );

      return {
        has_dynamic_qris: hasDynamicQris,
        has_static_qris: hasStaticQris,
        dynamic_provider: dynamicProvider,
        static_qris_merchant_name: staticMerchantName,
        payment_methods: methods,
      };
    });
  }

  async listExpenseCategories(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<
    { items: ExpenseCategoryOptionView[] } | EnvelopedPayload<{ items: ExpenseCategoryOptionView[] }>
  > {
    const orgId = auth.organizationId as string;
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 100,
    });
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const hasCoaRes = await client.query<HasExpenseCoaAccountsRow>(HAS_EXPENSE_COA_ACCOUNTS_SQL, [
        orgId,
      ]);
      if (hasCoaRes.rows[0]?.has_coa) {
        const conds = [
          'organization_id = $1::uuid',
          "account_type = 'EXPENSE'",
          'is_active = true',
        ];
        const vals: unknown[] = [orgId];
        let idx = 2;
        if (query.q?.trim()) {
          conds.push(`(code ILIKE $${idx} OR name ILIKE $${idx})`);
          vals.push(`%${query.q.trim()}%`);
          idx++;
        }
        const { rows, meta } = await queryPaginatedRows<ExpenseCoaAccountRow>(
          client,
          buildListExpenseCoaAccountsSql(conds.join(' AND ')),
          vals,
          query.page,
          query.page_size,
          { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
        );
        const items: ExpenseCategoryOptionView[] = rows.map((r) => ({
          coa_account_id: r.id,
          code: r.code,
          name: r.name,
          label: `${r.code} — ${r.name}`,
          from_coa: true,
        }));
        return wrapOptionalPagination({ items }, meta);
      }

      // Fallback kategori COA beban standar bila modul Buku Besar belum diinisialisasi
      const fallbackItems: ExpenseCategoryOptionView[] = [
        {
          coa_account_id: null,
          code: '5101',
          name: 'Beban Gaji & Tunjangan',
          label: '5101 — Beban Gaji & Tunjangan',
          from_coa: false,
        },
        {
          coa_account_id: null,
          code: '5201',
          name: 'Beban Listrik, Air & Internet',
          label: '5201 — Beban Listrik, Air & Internet',
          from_coa: false,
        },
        {
          coa_account_id: null,
          code: '5202',
          name: 'Beban Sewa & Kebersihan Cabang',
          label: '5202 — Beban Sewa & Kebersihan Cabang',
          from_coa: false,
        },
        {
          coa_account_id: null,
          code: '5203',
          name: 'Beban Perlengkapan Medis & Grooming',
          label: '5203 — Beban Perlengkapan Medis & Grooming',
          from_coa: false,
        },
        {
          coa_account_id: null,
          code: '5204',
          name: 'Beban Pemasaran & Promosi',
          label: '5204 — Beban Pemasaran & Promosi',
          from_coa: false,
        },
        {
          coa_account_id: null,
          code: '5299',
          name: 'Beban Operasional Lainnya',
          label: '5299 — Beban Operasional Lainnya',
          from_coa: false,
        },
      ];

      const search = query.q?.trim().toLowerCase();
      const filtered = search
        ? fallbackItems.filter(
            (item) =>
              item.code.toLowerCase().includes(search) ||
              item.name.toLowerCase().includes(search) ||
              item.label.toLowerCase().includes(search),
          )
        : fallbackItems;

      if (!pag.requested) {
        return { items: filtered };
      }
      const { slice, pagination } = paginateArray(filtered, pag.page, pag.pageSize);
      return wrapOptionalPagination({ items: slice }, pagination);
    });
  }

  async listExpenses(
    auth: AuthContext,
    query: { q?: string; category?: string; page?: string; page_size?: string } = {},
  ): Promise<{ items: ExpenseView[] } | EnvelopedPayload<{ items: ExpenseView[] }>> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['e.organization_id = $1', 'e.branch_id = $2'];
      const vals: unknown[] = [orgId, branchId];
      let idx = 3;
      if (query.category?.trim()) {
        conds.push(`e.category = $${idx++}`);
        vals.push(query.category.trim());
      }
      if (query.q?.trim()) {
        conds.push(
          `(e.description ILIKE $${idx} OR e.category ILIKE $${idx} OR COALESCE(e.vendor_name, '') ILIKE $${idx} OR COALESCE(ga.code, '') ILIKE $${idx})`,
        );
        vals.push(`%${query.q.trim()}%`);
        idx++;
      }
      const { rows, meta } = await queryPaginatedRows<ListExpensesQueryRow>(
        client,
        buildListExpensesSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );
      const items = rows.map((r) => this.mapExpenseRow(r));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createExpense(
    auth: AuthContext,
    dto: CreateExpenseDto,
    correlationId?: string,
  ): Promise<ExpenseView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const todayDate = await this.resolveBranchTodayDateInTx(client, orgId, branchId);
      const incurred = dto.incurred_date ? dto.incurred_date.slice(0, 10) : todayDate;

      assertValidExpensePayload({
        category: dto.category,
        description: dto.description,
        amount: dto.amount,
        incurredDate: incurred,
        todayDate,
      });

      await this.assertExpenseDateNotClosedInTx(client, orgId, incurred);
      await this.assertExpenseCoaAccountInTx(client, orgId, dto.coa_account_id ?? null);

      const currencyCode = await this.resolveBranchCurrencyCodeInTx(client, orgId, branchId);
      const res = await client.query<ListExpensesQueryRow>(CREATE_EXPENSE_INSERT_EXPENSES_SQL, [
        orgId,
        branchId,
        dto.category.trim(),
        dto.description.trim(),
        dto.amount,
        incurred,
        dto.vendor_name?.trim() || null,
        auth.userId,
        dto.coa_account_id ?? null,
        currencyCode,
      ]);
      const insertedId = res.rows[0]!.id;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'expense.created',
        resourceType: 'EXPENSE',
        resourceId: insertedId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          category: dto.category.trim(),
          amount: dto.amount,
          incurred_date: incurred,
        },
      });

      const loaded = await client.query<ListExpensesQueryRow>(LOAD_EXPENSE_BY_ID_SQL, [
        insertedId,
        orgId,
      ]);
      return this.mapExpenseRow(loaded.rows[0] ?? res.rows[0]!);
    });
  }

  async updateExpense(
    auth: AuthContext,
    expenseId: string,
    dto: UpdateExpenseDto,
    correlationId?: string,
  ): Promise<ExpenseView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<ExpenseLockQueryRow>(SELECT_EXPENSE_FOR_UPDATE_SQL, [
        expenseId,
        orgId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Catatan biaya operasional tidak ditemukan.',
        });
      }
      if (existing.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Biaya operasional ini milik cabang lain.',
        });
      }

      await this.assertExpenseNotPostedToGlInTx(client, orgId, expenseId);

      const todayDate = await this.resolveBranchTodayDateInTx(client, orgId, branchId);
      const existingDate = formatDateOnly(existing.incurred_date);
      const nextCategory = dto.category !== undefined ? dto.category.trim() : existing.category;
      const nextDescription =
        dto.description !== undefined ? dto.description.trim() : existing.description;
      const nextAmount = dto.amount !== undefined ? dto.amount.trim() : existing.amount;
      const nextIncurred =
        dto.incurred_date !== undefined ? dto.incurred_date.slice(0, 10) : existingDate;
      const nextCoaAccountId =
        dto.coa_account_id !== undefined ? dto.coa_account_id : existing.coa_account_id;
      const nextVendorName =
        dto.vendor_name !== undefined
          ? dto.vendor_name?.trim() || null
          : existing.vendor_name;

      assertValidExpensePayload({
        category: nextCategory,
        description: nextDescription,
        amount: nextAmount,
        incurredDate: nextIncurred,
        todayDate,
      });

      await this.assertExpenseDateNotClosedInTx(client, orgId, existingDate);
      if (nextIncurred !== existingDate) {
        await this.assertExpenseDateNotClosedInTx(client, orgId, nextIncurred);
      }
      await this.assertExpenseCoaAccountInTx(client, orgId, nextCoaAccountId);

      await client.query(UPDATE_EXPENSE_SQL, [
        expenseId,
        orgId,
        nextCoaAccountId,
        nextCategory,
        nextDescription,
        nextAmount,
        nextIncurred,
        nextVendorName,
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'expense.updated',
        resourceType: 'EXPENSE',
        resourceId: expenseId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          category: nextCategory,
          amount: nextAmount,
          incurred_date: nextIncurred,
        },
      });

      const loaded = await client.query<ListExpensesQueryRow>(LOAD_EXPENSE_BY_ID_SQL, [
        expenseId,
        orgId,
      ]);
      return this.mapExpenseRow(loaded.rows[0]!);
    });
  }

  async deleteExpense(
    auth: AuthContext,
    expenseId: string,
    correlationId?: string,
  ): Promise<{ id: string; deleted: true }> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<ExpenseLockQueryRow>(SELECT_EXPENSE_FOR_UPDATE_SQL, [
        expenseId,
        orgId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Catatan biaya operasional tidak ditemukan.',
        });
      }
      if (existing.branch_id !== branchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Biaya operasional ini milik cabang lain.',
        });
      }

      await this.assertExpenseNotPostedToGlInTx(client, orgId, expenseId);
      await this.assertExpenseDateNotClosedInTx(
        client,
        orgId,
        formatDateOnly(existing.incurred_date),
      );

      await client.query(DELETE_EXPENSE_SQL, [expenseId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'expense.deleted',
        resourceType: 'EXPENSE',
        resourceId: expenseId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          category: existing.category,
          amount: existing.amount,
          incurred_date: formatDateOnly(existing.incurred_date),
        },
      });

      return { id: expenseId, deleted: true };
    });
  }

  // ==================== HELPERS ====================

  private mapExpenseRow(r: ListExpensesQueryRow): ExpenseView {
    return {
      id: r.id,
      branch_id: r.branch_id,
      coa_account_id: r.coa_account_id,
      coa_account_code: r.coa_account_code ?? null,
      coa_account_name: r.coa_account_name ?? null,
      category: r.category,
      description: r.description,
      currency_code: r.currency_code,
      amount: r.amount,
      incurred_date: formatDateOnly(r.incurred_date),
      vendor_name: r.vendor_name,
      journal_entry_number: r.journal_entry_number ?? null,
      is_posted_to_gl: Boolean(r.is_posted_to_gl),
      created_at: r.created_at.toISOString(),
    };
  }

  private async resolveBranchCurrencyCodeInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    explicitCode?: string,
  ): Promise<string> {
    if (explicitCode?.trim()) {
      return explicitCode.trim().toUpperCase();
    }
    const res = await client.query<BranchCurrencyCodeRow>(FIND_BRANCH_CURRENCY_CODE_SQL, [
      branchId,
      orgId,
    ]);
    return res.rows[0]?.currency_code?.trim().toUpperCase() || 'IDR';
  }

  private async assertActiveCustomerInOrgInTx(
    client: PoolClient,
    orgId: string,
    customerId: string,
  ): Promise<void> {
    const res = await client.query<VerifyActiveCustomerRow>(VERIFY_ACTIVE_CUSTOMER_IN_ORG_SQL, [
      customerId,
      orgId,
    ]);
    const cust = res.rows[0];
    if (!cust) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pelanggan tidak ditemukan pada organisasi aktif.',
      });
    }
    if (!cust.is_active) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Pelanggan berstatus nonaktif dan tidak dapat digunakan pada transaksi.',
      });
    }
  }

  private async resolveBranchTodayDateInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
  ): Promise<string> {
    const res = await client.query<BranchTimezoneRow>(FIND_BRANCH_TIMEZONE_SQL, [branchId, orgId]);
    const tz = res.rows[0]?.tz ?? 'Asia/Jakarta';
    return formatDateInTimeZone(new Date(), tz);
  }

  private async assertExpenseDateNotClosedInTx(
    client: PoolClient,
    orgId: string,
    incurredDate: string,
  ): Promise<void> {
    const periodRes = await client.query<ExpenseGlPeriodCheckRow>(
      FIND_CLOSED_GL_PERIOD_FOR_DATE_SQL,
      [orgId, incurredDate],
    );
    const closed = periodRes.rows[0];
    if (closed) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'PERIOD_CLOSED',
        message: `Periode akuntansi ${closed.period_code} sudah ${closed.status === 'LOCKED' ? 'dikunci' : 'ditutup'}. Biaya pada tanggal tersebut tidak dapat dicatat, diubah, atau dihapus.`,
      });
    }
  }

  private async assertExpenseCoaAccountInTx(
    client: PoolClient,
    orgId: string,
    coaAccountId: string | null,
  ): Promise<void> {
    if (!coaAccountId) return;
    const res = await client.query<ExpenseCoaVerifyRow>(VERIFY_EXPENSE_COA_ACCOUNT_SQL, [
      coaAccountId,
      orgId,
    ]);
    const account = res.rows[0];
    if (!account || !account.is_active || account.account_type !== 'EXPENSE') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message:
          'Akun COA biaya tidak ditemukan, nonaktif, atau bukan akun bertipe Beban (EXPENSE).',
        details: [
          {
            field: 'coa_account_id',
            message: 'Pilih akun beban (EXPENSE) yang aktif dari Bagan Akun.',
          },
        ],
      });
    }
  }

  private async assertExpenseNotPostedToGlInTx(
    client: PoolClient,
    orgId: string,
    expenseId: string,
  ): Promise<void> {
    const glRes = await client.query<ExpenseGlJournalCheckRow>(
      FIND_ACTIVE_GL_JOURNAL_FOR_EXPENSE_SQL,
      [orgId, expenseId],
    );
    const gl = glRes.rows[0];
    if (gl) {
      const msg = `Biaya ini sudah tercatat pada Jurnal Umum (No. ${gl.entry_number}). Balik jurnal terlebih dahulu di menu Jurnal Umum sebelum mengubah atau menghapus.`;
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: msg,
        details: [
          {
            code: 'EXPENSE_POSTED_TO_GL',
            journal_entry_number: gl.entry_number,
            message: msg,
          },
        ],
      });
    }
  }

  private async resolveOrgLogoUrl(
    objectKey: string | null | undefined,
    mimeType: string | null | undefined,
  ): Promise<string | null> {
    if (!objectKey) return null;
    try {
      return await this.storage.createPresignedGetUrl({
        objectKey,
        expiresInSeconds: 300,
        contentType: mimeType ?? undefined,
        disposition: 'inline',
      });
    } catch {
      return null;
    }
  }

  private async loadSaleInTx(
    client: PoolClient,
    orgId: string,
    saleId: string,
  ): Promise<SaleView | null> {
    const res = await client.query<LoadSaleQueryRow>(LOAD_SALE_BY_ID_SQL, [saleId, orgId]);
    const row = res.rows[0];
    if (!row) return null;

    const [lineRes, orgLogoUrl] = await Promise.all([
      client.query<LoadSaleLineQueryRow>(LOAD_SALE_LINES_SQL, [orgId, saleId]),
      this.resolveOrgLogoUrl(row.org_logo_object_key, row.org_logo_mime_type),
    ]);
    return {
      id: row.id,
      branch_id: row.branch_id,
      customer_id: row.customer_id,
      cash_session_id: row.cash_session_id,
      invoice_id: row.invoice_id,
      sale_number: row.sale_number,
      status: row.status,
      currency_code: row.currency_code,
      subtotal: row.subtotal,
      discount_total: row.discount_total,
      tax_total: row.tax_total,
      grand_total: row.grand_total,
      org_name: row.org_name,
      org_logo_url: orgLogoUrl,
      branch_name: row.branch_name,
      branch_code: row.branch_code,
      branch_address: row.branch_address,
      branch_phone: row.branch_phone,
      cashier_name: row.cashier_name,
      customer_name: row.customer_name,
      payment_method: row.payment_method,
      voucher_code: row.voucher_code,
      cash_received: null,
      change_amount: null,
      completed_at: row.completed_at ? row.completed_at.toISOString() : null,
      version: row.version,
      lines: lineRes.rows,
      created_at: row.created_at.toISOString(),
    };
  }

  private parseQtyMicros(raw: string): bigint {
    const cleaned = raw.trim();
    const [intPart = '0', fracPart = ''] = cleaned.split('.');
    const fracPadded = fracPart.slice(0, 6).padEnd(6, '0');
    return BigInt(intPart) * 1_000_000n + BigInt(fracPadded);
  }

  private formatQtyMicros(micros: bigint): string {
    const intPart = micros / 1_000_000n;
    const fracPart = micros % 1_000_000n;
    if (fracPart === 0n) {
      return intPart.toString();
    }
    const fracStr = fracPart.toString().padStart(6, '0').replace(/0+$/, '');
    return `${intPart.toString()}.${fracStr}`;
  }

  private async requireOpenCashSessionIdInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
  ): Promise<string> {
    const res = await client.query<OpenCashSessionQueryRow>(
      OPEN_CASH_SESSION_SELECT_CASH_SESSIONS_SQL,
      [orgId, branchId],
    );
    if (!res.rows[0]) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'CASH_SESSION_REQUIRED',
        message: 'Buka sesi kas (CashSession OPEN) terlebih dahulu untuk transaksi tunai.',
      });
    }
    return res.rows[0].id;
  }

  private async applyAllocationsToInvoicesInTx(
    client: PoolClient,
    orgId: string,
    paymentId: string,
    expectedBranchId?: string,
  ): Promise<void> {
    const allocRes = await client.query<ApplyAllocationsToInvoicesInTxQueryRow>(
      APPLY_ALLOCATIONS_TO_INVOICES_IN_TX_SELECT_PAYMENT_ALLOCATIONS_SQL,
      [orgId, paymentId],
    );
    for (const a of allocRes.rows) {
      const invRes = await client.query<ApplyAllocationsToInvoicesInTxQueryRow2>(
        APPLY_ALLOCATIONS_TO_INVOICES_IN_TX_SELECT_INVOICES_SQL,
        [a.invoice_id, orgId, a.amount],
      );
      const inv = invRes.rows[0];
      if (!inv) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Faktur target alokasi tidak ditemukan.',
        });
      }
      if (expectedBranchId && inv.branch_id !== expectedBranchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Faktur target alokasi milik cabang lain.',
        });
      }
      if (inv.status === 'DRAFT' || inv.status === 'VOIDED' || inv.status === 'PAID') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Pembayaran tidak dapat dialokasikan ke faktur berstatus draf, batal, atau sudah lunas.',
        });
      }
      if (inv.over) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'PAYMENT_OVER_ALLOCATION',
          message: 'Alokasi pembayaran melebihi sisa tagihan faktur.',
        });
      }
      await client.query(APPLY_ALLOCATIONS_TO_INVOICES_IN_TX_UPDATE_INVOICES_SQL, [
        a.invoice_id,
        orgId,
        a.amount,
        inv.fully_paid ? 'PAID' : 'PARTIALLY_PAID',
      ]);
    }
  }

  private async loadInvoiceInTx(
    client: PoolClient,
    orgId: string,
    invoiceId: string,
  ): Promise<InvoiceView | null> {
    const res = await client.query<LoadInvoiceInTxQueryRow>(
      LOAD_INVOICE_IN_TX_SELECT_INVOICES_SQL,
      [invoiceId, orgId],
    );
    const inv = res.rows[0];
    if (!inv) return null;

    const [lineRes, orgLogoUrl] = await Promise.all([
      client.query<InvoiceLineView>(LOAD_INVOICE_IN_TX_SELECT_INVOICE_LINES_SQL, [
        orgId,
        invoiceId,
      ]),
      this.resolveOrgLogoUrl(inv.org_logo_object_key, inv.org_logo_mime_type),
    ]);
    const { org_logo_object_key: _k, org_logo_mime_type: _m, ...invoiceBase } = inv;
    return {
      ...invoiceBase,
      org_logo_url: orgLogoUrl,
      issued_at: inv.issued_at ? inv.issued_at.toISOString() : null,
      voided_at: inv.voided_at ? inv.voided_at.toISOString() : null,
      lines: lineRes.rows,
      created_at: inv.created_at.toISOString(),
    };
  }

  private async loadPaymentInTx(
    client: PoolClient,
    orgId: string,
    paymentId: string,
  ): Promise<PaymentView | null> {
    const res = await client.query<LoadPaymentInTxQueryRow>(
      LOAD_PAYMENT_IN_TX_SELECT_PAYMENTS_SQL,
      [paymentId, orgId],
    );
    const p = res.rows[0];
    if (!p) return null;

    const allocRes = await client.query<ApplyAllocationsToInvoicesInTxQueryRow>(
      LOAD_PAYMENT_IN_TX_SELECT_PAYMENT_ALLOCATIONS_SQL,
      [orgId, paymentId],
    );
    return {
      ...p,
      succeeded_at: p.succeeded_at ? p.succeeded_at.toISOString() : null,
      verified_at: p.verified_at ? p.verified_at.toISOString() : null,
      allocations: allocRes.rows,
      created_at: p.created_at.toISOString(),
    };
  }
}
