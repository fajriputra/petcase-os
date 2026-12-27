import { HttpStatus, Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  parsePaginationQuery,
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import { decryptAesGcm, sha256Hex } from '../../common/security/crypto.util';
import { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import { formatDateOnly } from '../../common/utils/format.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { InventoryService } from '../inventory/inventory.service';
import type { StockMovementLineInput } from '../inventory/inventory.types';
import { AutoNotificationService } from '../notifications/auto-notification.service';
import { RealtimeService } from '../realtime/realtime.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import {
  CASH_SESSION_DOC_TYPE,
  CREDIT_NOTE_DOC_TYPE,
  INVOICE_DOC_TYPE,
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
  VoidInvoiceDto,
} from './finance.dto';
import type {
  AddCashMovementQueryRow,
  AddCashMovementQueryRow2,
  ApplyAllocationsToInvoicesInTxQueryRow,
  ApplyAllocationsToInvoicesInTxQueryRow2,
  CashSessionView,
  CloseCashSessionQueryRow,
  CloseCashSessionQueryRow2,
  CloseCashSessionQueryRow3,
  CompletePosSaleQueryRow,
  CompletePosSaleQueryRow2,
  CompletePosSaleQueryRow3,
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
  ExpenseView,
  HandleInboundPaymentWebhookQueryRow,
  HandleInboundPaymentWebhookQueryRow2,
  InboundPaymentWebhookPayload,
  InvoiceLineView,
  InvoiceView,
  IssueCreditNoteQueryRow,
  IssueInvoiceQueryRow,
  ListCashSessionsQueryRow,
  ListExpensesQueryRow,
  LoadInvoiceInTxQueryRow,
  LoadPaymentInTxQueryRow,
  OpenCashSessionQueryRow,
  OpenCashSessionQueryRow2,
  OrgActiveGatewayRow,
  PaymentView,
  PosBranchStaticQrisRow,
  PosCheckoutOptionsView,
  PosCheckoutPaymentOptionView,
  SaleView,
  StorefrontOrderWebhookMatchRow,
  VoidInvoiceQueryRow,
} from './finance.types';
import { LoyaltyService } from './loyalty.service';
import {
  ADD_CASH_MOVEMENT_INSERT_CASH_MOVEMENTS_SQL,
  ADD_CASH_MOVEMENT_SELECT_CASH_SESSIONS_SQL,
  APPLY_ALLOCATIONS_TO_INVOICES_IN_TX_SELECT_INVOICES_SQL,
  APPLY_ALLOCATIONS_TO_INVOICES_IN_TX_SELECT_PAYMENT_ALLOCATIONS_SQL,
  APPLY_ALLOCATIONS_TO_INVOICES_IN_TX_UPDATE_INVOICES_SQL,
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
  COMPLETE_POS_SALE_SELECT_SQL,
  COMPLETE_POS_SALE_SELECT_UNNEST_SQL,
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
  ISSUE_CREDIT_NOTE_INSERT_CREDIT_NOTES_SQL,
  ISSUE_CREDIT_NOTE_SELECT_INVOICES_SQL,
  ISSUE_CREDIT_NOTE_UPDATE_INVOICES_SQL,
  ISSUE_INVOICE_SELECT_INVOICES_SQL,
  ISSUE_INVOICE_UPDATE_INVOICES_SQL,
  LIST_CASH_SESSIONS_SELECT_CASH_SESSIONS_SQL,
  LIST_EXPENSE_COA_ACCOUNTS_SQL,
  buildListExpensesSql,
  LOAD_INVOICE_IN_TX_SELECT_INVOICES_SQL,
  LOAD_INVOICE_IN_TX_SELECT_INVOICE_LINES_SQL,
  LOAD_PAYMENT_IN_TX_SELECT_PAYMENTS_SQL,
  LOAD_PAYMENT_IN_TX_SELECT_PAYMENT_ALLOCATIONS_SQL,
  OPEN_CASH_SESSION_INSERT_CASH_MOVEMENTS_SQL,
  OPEN_CASH_SESSION_INSERT_CASH_SESSIONS_SQL,
  OPEN_CASH_SESSION_SELECT_CASH_SESSIONS_SQL,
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

      const res = await client.query<OpenCashSessionQueryRow2>(
        OPEN_CASH_SESSION_INSERT_CASH_SESSIONS_SQL,
        [
          orgId,
          branchId,
          seq.formattedCode,
          businessDate,
          dto.currency_code?.trim().toUpperCase() ?? 'IDR',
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

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['organization_id = $1', 'branch_id = $2'];
      const vals: unknown[] = [orgId, branchId];
      let idx = 3;
      if (opts.status?.trim()) {
        conds.push(`status = $${idx++}::"InvoiceStatus"`);
        vals.push(opts.status.trim());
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
      const tempNum = `DRAFT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      const invRes = await client.query<OpenCashSessionQueryRow>(
        CREATE_INVOICE_INSERT_INVOICES_SQL,
        [
          orgId,
          branchId,
          dto.customer_id ?? null,
          tempNum,
          dto.currency_code?.trim().toUpperCase() ?? 'IDR',
        ],
      );
      const id = invRes.rows[0]!.id;

      try {
        for (const l of dto.lines) {
          let taxRatePercent = '0';
          if (l.tax_rate_id) {
            const trRes = await client.query<CreateInvoiceQueryRow>(
              CREATE_INVOICE_SELECT_TAX_RATES_SQL,
              [l.tax_rate_id, orgId],
            );
            taxRatePercent = trRes.rows[0]?.rate_percent ?? '0';
          }

          await client.query(CREATE_INVOICE_INSERT_INVOICE_LINES_SQL, [
            orgId,
            id,
            l.description.trim(),
            l.quantity,
            l.unit_price,
            l.discount_amount ?? '0',
            l.tax_rate_id ?? null,
            taxRatePercent,
            l.source_type ?? null,
            l.source_id ?? null,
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

      await client.query(CREATE_INVOICE_UPDATE_INVOICES_SQL, [orgId, id]);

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
          if (inv.status === 'DRAFT' || inv.status === 'VOIDED') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message: 'Nota kredit tidak dapat diterbitkan untuk faktur berstatus draf atau batal (VOID).',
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
          if (inv.status !== 'DRAFT') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INVALID_STATE_TRANSITION',
              message: 'Hanya faktur berstatus DRAFT yang dapat diterbitkan.',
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
          if (inv.status === 'DRAFT' || inv.status === 'VOIDED') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message: 'Nota kredit tidak dapat diterbitkan untuk faktur berstatus draf atau batal (VOID).',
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
          // Validasi total alokasi <= payment.amount di PostgreSQL NUMERIC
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

          let cashSessionId: string | null = null;
          if (dto.payment_method === 'CASH') {
            cashSessionId = await this.requireOpenCashSessionIdInTx(client, orgId, branchId);
          }

          const isAsyncDynamicQris = dto.payment_method === 'QRIS' && dto.qris_mode === 'DYNAMIC';
          const initialStatus = isAsyncDynamicQris ? 'PENDING' : 'SUCCEEDED';
          const providerRef =
            dto.provider_ref ??
            (isAsyncDynamicQris
              ? `QRIS-${crypto.randomBytes(6).toString('hex').toUpperCase()}`
              : null);
          const qrString = isAsyncDynamicQris
            ? `00020101021226300014ID.PETCARE.OS0112${providerRef}53033605406${dto.amount}5802ID6304ABCD`
            : null;

          const pRes = await client.query<CreatePaymentQueryRow2>(
            CREATE_PAYMENT_INSERT_PAYMENTS_SQL,
            [
              orgId,
              branchId,
              cashSessionId,
              dto.payment_method,
              dto.qris_mode ?? null,
              dto.provider ?? (isAsyncDynamicQris ? 'MIDTRANS' : 'MANUAL'),
              providerRef,
              qrString,
              dto.proof_file_asset_id ?? null,
              dto.currency_code?.trim().toUpperCase() ?? 'IDR',
              dto.amount,
              initialStatus,
              auth.userId,
              initialStatus === 'SUCCEEDED' ? new Date() : null,
            ],
          );
          const pay = pRes.rows[0]!;

          for (const alloc of dto.allocations) {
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
    meta: { rawBody?: Buffer; webhookSignature?: string; xenditCallbackToken?: string },
    orgSlug?: string,
  ) {
    const rawBody = meta.rawBody ? meta.rawBody.toString('utf8') : JSON.stringify(payload ?? {});
    return this.handleInboundPaymentWebhook({
      provider,
      rawBody,
      signatureHeader: meta.webhookSignature,
      xenditCallbackToken: meta.xenditCallbackToken,
      payload: payload ?? {},
      orgSlug,
    });
  }

  private verifySignatureWithKeySet(params: {
    provider: string;
    rawBody: string;
    signatureHeader?: string;
    xenditCallbackToken?: string;
    payload: InboundPaymentWebhookPayload;
    midtransKeys: string[];
    xenditTokens: string[];
    hmacSecrets: string[];
  }): boolean {
    const {
      provider,
      rawBody,
      signatureHeader,
      xenditCallbackToken,
      payload,
      midtransKeys,
      xenditTokens,
      hmacSecrets,
    } = params;

    if (
      provider === 'MIDTRANS' &&
      midtransKeys.length > 0 &&
      payload.signature_key &&
      payload.order_id &&
      payload.status_code &&
      payload.gross_amount
    ) {
      const providedMidtrans = payload.signature_key.trim().toLowerCase();
      for (const candidateKey of midtransKeys) {
        const expectedMidtrans = crypto
          .createHash('sha512')
          .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${candidateKey}`)
          .digest('hex');
        if (
          providedMidtrans.length === expectedMidtrans.length &&
          crypto.timingSafeEqual(
            Buffer.from(providedMidtrans, 'utf8'),
            Buffer.from(expectedMidtrans, 'utf8'),
          )
        ) {
          return true;
        }
      }
    }

    if (provider === 'XENDIT' && xenditTokens.length > 0 && xenditCallbackToken) {
      const providedXendit = xenditCallbackToken.trim();
      for (const token of xenditTokens) {
        if (
          providedXendit.length === token.length &&
          crypto.timingSafeEqual(Buffer.from(providedXendit, 'utf8'), Buffer.from(token, 'utf8'))
        ) {
          return true;
        }
      }
    }

    if (provider === 'MIDTRANS') {
      return false;
    }
    if (provider === 'XENDIT') {
      return false;
    }

    const provided = (signatureHeader ?? '').trim();
    if (provided) {
      for (const secret of hmacSecrets) {
        const expectedSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
        if (
          provided.length === expectedSig.length &&
          crypto.timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(expectedSig, 'utf8'))
        ) {
          return true;
        }
      }
    }

    return false;
  }

  private verifyGlobalPaymentWebhookAuth(params: {
    provider: string;
    rawBody: string;
    signatureHeader?: string;
    xenditCallbackToken?: string;
    payload: InboundPaymentWebhookPayload;
  }): boolean {
    const midtransKeys = [
      process.env['MIDTRANS_SIGNATURE_KEY']?.trim(),
      process.env['MIDTRANS_SERVER_KEY']?.trim(),
      process.env['PAYMENT_WEBHOOK_SECRET']?.trim(),
    ].filter((k): k is string => Boolean(k));
    const xenditTokens = [process.env['XENDIT_WEBHOOK_TOKEN']?.trim()].filter((k): k is string =>
      Boolean(k),
    );
    const configuredSecret = process.env['PAYMENT_WEBHOOK_SECRET']?.trim();
    // Jangan pernah pakai fallback rahasia hardcoded di luar environment test Jest!
    const hmacSecrets = configuredSecret
      ? [configuredSecret]
      : this.config.get('NODE_ENV') === 'test'
        ? [WEBHOOK_DEFAULT_SECRET]
        : [];

    return this.verifySignatureWithKeySet({
      ...params,
      midtransKeys,
      xenditTokens,
      hmacSecrets,
    });
  }

  /**
   * Memverifikasi signature webhook menggunakan kredensial Midtrans/Xendit milik organisasi tenant
   * sendiri (dari tabel `integration_credentials`) untuk pelunasan transaksi POS / Toko Online cabang.
   */
  private async verifyTenantPaymentWebhookAuth(params: {
    provider: string;
    rawBody: string;
    signatureHeader?: string;
    xenditCallbackToken?: string;
    payload: InboundPaymentWebhookPayload;
    orgSlug?: string;
  }): Promise<string | null> {
    let candidateOrgId: string | null = null;

    if (params.orgSlug?.trim()) {
      const slugRes = await this.prisma.queryGlobal<{ id: string }>(
        FIND_ORG_BY_SLUG_FOR_WEBHOOK_SQL,
        [params.orgSlug.trim()],
      );
      candidateOrgId = slugRes.rows[0]?.id ?? null;
    }

    if (!candidateOrgId && params.payload.order_id?.startsWith('PCORD-')) {
      const orderNumber = params.payload.order_id.slice('PCORD-'.length).trim();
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
      }>(FIND_ORG_ACTIVE_GATEWAY_CREDENTIALS_SQL, [candidateOrgId, params.provider]);
      return r.rows;
    });

    const midtransKeys: string[] = [];
    const xenditTokens: string[] = [];
    const hmacSecrets: string[] = [];

    for (const row of creds) {
      if (!row.encrypted_config) continue;
      try {
        const plain = decryptAesGcm(row.encrypted_config, encKey);
        const cfg = JSON.parse(plain) as Record<string, unknown>;
        for (const field of ['signature_key', 'server_key', 'api_key', 'secret_key']) {
          const val = typeof cfg[field] === 'string' ? cfg[field].trim() : '';
          if (val) midtransKeys.push(val);
        }
        for (const field of ['webhook_token', 'callback_token', 'xendit_webhook_token']) {
          const val = typeof cfg[field] === 'string' ? cfg[field].trim() : '';
          if (val) xenditTokens.push(val);
        }
        for (const field of ['webhook_secret', 'signing_secret', 'server_key']) {
          const val = typeof cfg[field] === 'string' ? cfg[field].trim() : '';
          if (val) hmacSecrets.push(val);
        }
      } catch {
        // lewati kredensial yang format enkripsinya tidak cocok
      }
    }

    if (midtransKeys.length === 0 && xenditTokens.length === 0 && hmacSecrets.length === 0) {
      return null;
    }

    const ok = this.verifySignatureWithKeySet({
      provider: params.provider,
      rawBody: params.rawBody,
      signatureHeader: params.signatureHeader,
      xenditCallbackToken: params.xenditCallbackToken,
      payload: params.payload,
      midtransKeys,
      xenditTokens,
      hmacSecrets,
    });
    return ok ? candidateOrgId : null;
  }

  private normalizeWebhookStatus(
    payload: InboundPaymentWebhookPayload,
  ): 'SUCCEEDED' | 'FAILED' | 'PENDING' {
    const raw = (payload.status ?? payload.transaction_status ?? 'SUCCEEDED').trim().toUpperCase();
    const fraud = (payload.fraud_status ?? '').trim().toUpperCase();
    if (raw === 'CAPTURE') {
      if (fraud === 'DENY') return 'FAILED';
      if (fraud === 'CHALLENGE') return 'PENDING';
      return 'SUCCEEDED';
    }
    if (['SUCCEEDED', 'SETTLEMENT', 'PAID', 'COMPLETED', 'ACTIVE'].includes(raw)) {
      return 'SUCCEEDED';
    }
    if (['FAILED', 'EXPIRE', 'EXPIRED', 'DENY', 'CANCEL', 'CANCELLED', 'VOID'].includes(raw)) {
      return 'FAILED';
    }
    return 'PENDING';
  }

  async handleInboundPaymentWebhook(params: {
    provider: string;
    rawBody: string;
    signatureHeader: string | undefined;
    xenditCallbackToken?: string;
    payload: InboundPaymentWebhookPayload;
    orgSlug?: string;
  }) {
    const provider = params.provider.trim().toUpperCase();
    const verifiedByPlatform = this.verifyGlobalPaymentWebhookAuth({
      provider,
      rawBody: params.rawBody,
      signatureHeader: params.signatureHeader,
      xenditCallbackToken: params.xenditCallbackToken,
      payload: params.payload,
    });

    let scopedTenantOrgId: string | null = null;
    if (!verifiedByPlatform) {
      scopedTenantOrgId = await this.verifyTenantPaymentWebhookAuth({
        provider,
        rawBody: params.rawBody,
        signatureHeader: params.signatureHeader,
        xenditCallbackToken: params.xenditCallbackToken,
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

    const rawTxStatus = (params.payload.transaction_status ?? params.payload.status ?? '')
      .trim()
      .toLowerCase();
    // Di Midtrans, `transaction_id` sama untuk transisi pending -> settlement / expire / cancel / deny.
    // Gabungkan dengan status transaksi agar webhook `settlement` tidak ditolak sebagai duplikat dari `pending`.
    const eventId =
      params.payload.event_id ??
      (params.payload.transaction_id
        ? rawTxStatus
          ? `${params.payload.transaction_id}:${rawTxStatus}`
          : params.payload.transaction_id
        : undefined) ??
      params.payload.id ??
      sha256Hex(params.rawBody);
    const providerRef =
      params.payload.provider_ref ??
      params.payload.transaction_id ??
      params.payload.order_id ??
      params.payload.external_id ??
      params.payload.reference_id ??
      params.payload.payment_id;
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
      } | null = null;
      let postCommitOrderPaymentEvent: {
        orderNumber: string;
        orderStatus: string;
        paymentStatus: string;
        message: string;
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
        const pRes = await client.query<HandleInboundPaymentWebhookQueryRow>(
          HANDLE_INBOUND_PAYMENT_WEBHOOK_SELECT_PAYMENTS_SQL,
          [org.id, providerRef],
        );
        const pay = pRes.rows[0];
        if (pay) {
          await client.query(HANDLE_INBOUND_PAYMENT_WEBHOOK_INSERT_PAYMENT_WEBHOOK_EVENTS_SQL, [
            org.id,
            provider,
            eventId,
            params.payload.event_type ?? 'payment.settled',
            sha256Hex(params.rawBody),
            JSON.stringify({
              event_id: eventId,
              provider_ref: providerRef,
              status: normalizedStatus,
            }),
          ]);

          if (pay.status === 'PENDING' && normalizedStatus === 'SUCCEEDED') {
            if (params.payload.gross_amount !== undefined) {
              const incomingAmt = Number(params.payload.gross_amount);
              const expectedAmt = Number(pay.amount);
              if (
                Number.isFinite(incomingAmt) &&
                Number.isFinite(expectedAmt) &&
                Math.abs(incomingAmt - expectedAmt) > 1
              ) {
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
              eventId,
              normalizedStatus,
              rawTransactionStatus: params.payload.transaction_status ?? params.payload.status,
            })
          : { matched: false as const };
        if (!subOutcome.matched) {
          // C. Cek pelunasan QRIS Dinamis Pesanan Toko Online Publik (PCORD-*)
          const ordRes = await client.query<StorefrontOrderWebhookMatchRow>(
            FIND_STOREFRONT_ORDER_PAYMENT_BY_REF_SQL,
            [org.id, providerRef],
          );
          const ord = ordRes.rows[0];
          if (!ord) {
            return null;
          }

          await client.query(HANDLE_INBOUND_PAYMENT_WEBHOOK_INSERT_PAYMENT_WEBHOOK_EVENTS_SQL, [
            org.id,
            provider,
            eventId,
            params.payload.event_type ?? 'storefront.order.payment.settled',
            sha256Hex(params.rawBody),
            JSON.stringify({
              event_id: eventId,
              provider_ref: providerRef,
              order_id: ord.order_id,
              order_number: ord.order_number,
              status: normalizedStatus,
            }),
          ]);

          if (normalizedStatus === 'SUCCEEDED') {
            await client.query(MARK_STOREFRONT_ORDER_PAID_BY_WEBHOOK_SQL, [ord.order_id, org.id]);
            await client.query(MARK_STOREFRONT_PAYMENT_REF_PAID_SQL, [ord.id, org.id]);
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

        await client.query(HANDLE_INBOUND_PAYMENT_WEBHOOK_INSERT_PAYMENT_WEBHOOK_EVENTS_SQL, [
          org.id,
          provider,
          eventId,
          params.payload.event_type ?? 'subscription.payment.settled',
          sha256Hex(params.rawBody),
          JSON.stringify({
            event_id: eventId,
            provider_ref: providerRef,
            status: normalizedStatus,
            subscription_id: subOutcome.subscriptionId ?? null,
            plan_code: subOutcome.planCode ?? null,
          }),
        ]);

        if (subOutcome.terminalStatus) {
          postCommitSub = {
            organizationId: org.id,
            terminalStatus: subOutcome.terminalStatus,
            planName: subOutcome.planName,
            ownerContact: subOutcome.ownerContact,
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

          // Ambil harga otoritatif dari server (product_variants.sell_price)
          const resolvedLines: {
            variantId: string;
            batchId: string | null;
            description: string;
            quantity: string;
            unitPrice: string;
            lineSubtotal: string;
          }[] = [];

          for (const l of dto.lines) {
            const vRes = await client.query<CompletePosSaleQueryRow>(
              COMPLETE_POS_SALE_SELECT_PRODUCT_VARIANTS_SQL,
              [l.product_variant_id, orgId, l.quantity],
            );
            const v = vRes.rows[0];
            if (!v) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Varian produk tidak ditemukan.',
              });
            }
            resolvedLines.push({
              variantId: l.product_variant_id,
              batchId: l.batch_id ?? null,
              description: v.name,
              quantity: l.quantity,
              unitPrice: v.sell_price,
              lineSubtotal: v.line_sub,
            });
          }

          const subRes = await client.query<CompletePosSaleQueryRow2>(
            COMPLETE_POS_SALE_SELECT_UNNEST_SQL,
            [resolvedLines.map((l) => l.lineSubtotal)],
          );
          const subtotal = subRes.rows[0]!.subtotal;

          let discountTotal = '0.0000';
          let voucherDiscountOnly = '0.0000';
          let voucherId: string | null = null;
          if (dto.voucher_code?.trim()) {
            const evaluated = await this.loyalty.evaluateVoucherInTx(
              client,
              orgId,
              dto.voucher_code,
              subtotal,
              true,
              branchId,
              dto.customer_id,
            );
            discountTotal = evaluated.discount_applied;
            voucherDiscountOnly = evaluated.discount_applied;
            voucherId = evaluated.voucher_id;
          }

          // Terapkan diskon benefit tier loyalitas otomatis bila pelanggan terdaftar
          if (dto.customer_id) {
            const remainingAfterVoucher = Math.max(
              0,
              Number(subtotal) - Number(discountTotal),
            ).toFixed(4);
            const tierDisc = await this.loyalty.evaluateCustomerTierDiscountInTx(
              client,
              orgId,
              dto.customer_id,
              remainingAfterVoucher,
            );
            if (Number(tierDisc.discountAmount) > 0) {
              discountTotal = Math.min(
                Number(subtotal),
                Number(discountTotal) + Number(tierDisc.discountAmount),
              ).toFixed(4);
            }
          }

          const grandRes = await client.query<CompletePosSaleQueryRow3>(
            COMPLETE_POS_SALE_SELECT_SQL,
            [subtotal, discountTotal],
          );
          const grandTotal = grandRes.rows[0]!.grand;

          // 1. Buat Invoice (ISSUED + PAID untuk sync POS)
          const invRes = await client.query<OpenCashSessionQueryRow>(
            COMPLETE_POS_SALE_INSERT_INVOICES_SQL,
            [
              orgId,
              branchId,
              dto.customer_id ?? null,
              invSeq.formattedCode,
              subtotal,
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
              subtotal,
              discountTotal,
              grandTotal,
              auth.userId,
            ],
          );
          const sale = saleRes.rows[0]!;

          const saleLinesOut: SaleView['lines'] = [];
          const movements: StockMovementLineInput[] = [];

          for (const rl of resolvedLines) {
            const slRes = await client.query<OpenCashSessionQueryRow>(
              COMPLETE_POS_SALE_INSERT_SALE_LINES_SQL,
              [
                orgId,
                sale.id,
                rl.variantId,
                rl.description,
                rl.quantity,
                rl.unitPrice,
                rl.lineSubtotal,
              ],
            );
            const saleLineId = slRes.rows[0]!.id;

            await client.query(COMPLETE_POS_SALE_INSERT_INVOICE_LINES_SQL, [
              orgId,
              invoiceId,
              rl.description,
              rl.quantity,
              rl.unitPrice,
              rl.lineSubtotal,
              saleLineId,
            ]);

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

            saleLinesOut.push({
              id: saleLineId,
              product_variant_id: rl.variantId,
              description: rl.description,
              quantity: rl.quantity,
              unit_price: rl.unitPrice,
              line_total: rl.lineSubtotal,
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
          if (Number(grandTotal) > 0) {
            const payRes = await client.query<OpenCashSessionQueryRow>(
              COMPLETE_POS_SALE_INSERT_PAYMENTS_SQL,
              [
                orgId,
                branchId,
                cashSessionId,
                dto.payment_method,
                dto.qris_mode ?? null,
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

          // 6. Tambah poin loyalitas pelanggan bila program aktif
          if (dto.customer_id) {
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

          return {
            id: sale.id,
            branch_id: branchId,
            customer_id: dto.customer_id ?? null,
            cash_session_id: cashSessionId,
            invoice_id: invoiceId,
            sale_number: saleSeq.formattedCode,
            status: 'COMPLETED',
            currency_code: 'IDR',
            subtotal,
            discount_total: discountTotal,
            tax_total: '0.0000',
            grand_total: grandTotal,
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

      if (hasDynamicQris) {
        const providerLabel = dynamicProvider === 'XENDIT' ? 'Xendit' : 'Midtrans';
        methods.push({
          code: 'QRIS_DYNAMIC',
          payment_method: 'QRIS',
          qris_mode: 'DYNAMIC',
          label: `QRIS Dinamis (${providerLabel})`,
          description:
            'Nominal otomatis sesuai tagihan dan diverifikasi langsung dari payment gateway.',
        });
      }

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

  async listExpenseCategories(auth: AuthContext): Promise<{ items: ExpenseCategoryOptionView[] }> {
    const orgId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ExpenseCoaAccountRow>(LIST_EXPENSE_COA_ACCOUNTS_SQL, [orgId]);
      if (res.rows.length > 0) {
        return {
          items: res.rows.map((r) => ({
            coa_account_id: r.id,
            code: r.code,
            name: r.name,
            label: `${r.code} — ${r.name}`,
            from_coa: true,
          })),
        };
      }
      // Fallback kategori COA beban standar bila modul Buku Besar belum diinisialisasi
      return {
        items: [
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
        ],
      };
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
      const items = rows.map((r) => ({
        ...r,
        incurred_date: formatDateOnly(r.incurred_date),
        created_at: r.created_at.toISOString(),
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createExpense(auth: AuthContext, dto: CreateExpenseDto): Promise<ExpenseView> {
    const orgId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    const incurred = dto.incurred_date
      ? dto.incurred_date.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListExpensesQueryRow>(CREATE_EXPENSE_INSERT_EXPENSES_SQL, [
        orgId,
        branchId,
        dto.category.trim(),
        dto.description.trim(),
        dto.amount,
        incurred,
        dto.vendor_name?.trim() ?? null,
        auth.userId,
        dto.coa_account_id ?? null,
      ]);
      const r = res.rows[0]!;
      return {
        ...r,
        incurred_date: formatDateOnly(r.incurred_date),
        created_at: r.created_at.toISOString(),
      };
    });
  }

  // ==================== HELPERS ====================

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

    const lineRes = await client.query<InvoiceLineView>(
      LOAD_INVOICE_IN_TX_SELECT_INVOICE_LINES_SQL,
      [orgId, invoiceId],
    );
    return {
      ...inv,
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
