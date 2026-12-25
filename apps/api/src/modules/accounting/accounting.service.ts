import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import { requireOrgContext } from '../../common/utils/context.util';
import { formatDateOnly, toIso, toIsoOrNull } from '../../common/utils/format.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { DEFAULT_INDONESIAN_VET_COA, GL_JOURNAL_DOC_TYPE } from './accounting.constants';
import type {
  CreateEfakturDto,
  CreateGlAccountDto,
  CreateGlJournalDto,
  CreateGlPeriodDto,
} from './accounting.dto';
import type {
  AssertPeriodOpenForDateInTxQueryRow,
  AutoPostInvoicesQueryRow,
  AutoPostInvoicesQueryRow2,
  AutoPostInvoicesQueryRow3,
  AutoPostInvoicesResultView,
  BalanceSheetLineView,
  BalanceSheetReportView,
  ClosePeriodQueryRow,
  CreateAccountQueryRow,
  CreateEfakturQueryRow,
  CreateEfakturQueryRow2,
  CreateJournalQueryRow,
  CreateJournalQueryRow2,
  CreatePeriodQueryRow,
  ExportEfakturCsvQueryRow,
  GetBalanceSheetQueryRow,
  GetProfitLossQueryRow,
  GetTrialBalanceQueryRow,
  GlAccountView,
  GlJournalEntryView,
  GlJournalLineView,
  GlPeriodView,
  ListEfakturQueryRow,
  ListJournalsQueryRow,
  ListPeriodsQueryRow,
  LoadJournalInTxQueryRow,
  PostJournalQueryRow,
  PostJournalQueryRow2,
  ProfitLossLineView,
  ProfitLossReportView,
  ReverseJournalQueryRow,
  ReverseJournalQueryRow2,
  TaxEfakturExportView,
  TrialBalanceReportView,
  TrialBalanceRowView,
} from './accounting.types';
import {
  ASSERT_PERIOD_CLOSED_COVERING_DATE_SQL,
  ASSERT_PERIOD_OPEN_FOR_DATE_IN_TX_SELECT_GL_PERIODS_2_SQL,
  ASSERT_PERIOD_OPEN_FOR_DATE_IN_TX_SELECT_GL_PERIODS_SQL,
  AUTO_POST_ADVISORY_LOCK_SQL,
  AUTO_POST_INVOICES_INSERT_GL_JOURNAL_ENTRIES_2_SQL,
  AUTO_POST_INVOICES_INSERT_GL_JOURNAL_ENTRIES_SQL,
  AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_2_SQL,
  AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_3_SQL,
  AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_4_SQL,
  AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_SQL,
  AUTO_POST_INVOICES_SELECT_EXPENSES_SQL,
  AUTO_POST_INVOICES_SELECT_GL_ACCOUNTS_SQL,
  AUTO_POST_INVOICES_SELECT_INVOICES_SQL,
  CLOSE_PERIOD_SELECT_GL_PERIODS_SQL,
  CLOSE_PERIOD_UPDATE_GL_PERIODS_SQL,
  CREATE_ACCOUNT_INSERT_GL_ACCOUNTS_SQL,
  CREATE_EFAKTUR_INSERT_TAX_EFAKTUR_EXPORTS_SQL,
  CREATE_EFAKTUR_SELECT_BRANCHES_SQL,
  CREATE_EFAKTUR_SELECT_INVOICES_SQL,
  CREATE_EFAKTUR_SELECT_RECORDS_SQL,
  CREATE_JOURNAL_INSERT_GL_JOURNAL_ENTRIES_SQL,
  CREATE_JOURNAL_INSERT_GL_JOURNAL_LINES_SQL,
  CREATE_JOURNAL_SELECT_GL_ACCOUNTS_SQL,
  CREATE_JOURNAL_WITH_UNNEST_SQL,
  CREATE_PERIOD_INSERT_GL_PERIODS_SQL,
  CREATE_PERIOD_SELECT_RECORDS_SQL,
  EXPORT_EFAKTUR_CSV_SELECT_TAX_EFAKTUR_EXPORTS_SQL,
  EXPORT_EFAKTUR_CSV_UPDATE_TAX_EFAKTUR_EXPORTS_SQL,
  GET_BALANCE_SHEET_WITH_GL_JOURNAL_LINES_SQL,
  GET_PROFIT_LOSS_SELECT_GL_ACCOUNTS_2_SQL,
  GET_PROFIT_LOSS_SELECT_GL_ACCOUNTS_SQL,
  GET_PROFIT_LOSS_WITH_GL_JOURNAL_LINES_SQL,
  GET_TRIAL_BALANCE_SELECT_GL_ACCOUNTS_SQL,
  GET_TRIAL_BALANCE_SELECT_GL_JOURNAL_LINES_SQL,
  LIST_EFAKTUR_SELECT_TAX_EFAKTUR_EXPORTS_SQL,
  LIST_PERIODS_SELECT_GL_PERIODS_SQL,
  LOAD_JOURNAL_IN_TX_SELECT_GL_JOURNAL_ENTRIES_SQL,
  LOAD_JOURNAL_IN_TX_SELECT_GL_JOURNAL_LINES_SQL,
  POST_JOURNAL_SELECT_GL_JOURNAL_ENTRIES_SQL,
  POST_JOURNAL_SELECT_GL_JOURNAL_LINES_SQL,
  POST_JOURNAL_UPDATE_GL_JOURNAL_ENTRIES_SQL,
  REVERSE_JOURNAL_INSERT_GL_JOURNAL_ENTRIES_SQL,
  REVERSE_JOURNAL_SELECT_GL_JOURNAL_ENTRIES_SQL,
  REVERSE_JOURNAL_SELECT_GL_JOURNAL_LINES_SQL,
  REVERSE_JOURNAL_UPDATE_GL_JOURNAL_ENTRIES_SQL,
  SEED_DEFAULT_ACCOUNTS_IN_TX_INSERT_GL_ACCOUNTS_SQL,
  buildGetBalanceSheetSELECTRECORDSSql,
  buildListAccountsInTxSELECTGlAccountsSql,
  buildListJournalsSELECTGlJournalEntriesSql,
} from './accounting.queries';

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

@Injectable()
export class AccountingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequences: DocumentSequenceService,
    private readonly audit: AuditService,
  ) {}

  // ===========================================================================
  // CHART OF ACCOUNTS (gl_accounts)
  // ===========================================================================

  async seedDefaultAccounts(
    auth: AuthContext,
    correlationId?: string,
  ): Promise<{ seeded_count: number; accounts: GlAccountView[] }> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const seededCount = await this.seedDefaultAccountsInTx(client, orgId);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'accounting.coa.seeded',
        resourceType: 'GL_ACCOUNT',
        resourceId: orgId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { seeded_count: seededCount },
      });

      const accounts = await this.listAccountsInTx(client, orgId);
      return { seeded_count: seededCount, accounts };
    });
  }

  async listAccounts(auth: AuthContext, accountType?: string): Promise<{ items: GlAccountView[] }> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const items = await this.listAccountsInTx(client, orgId, accountType);
      return { items };
    });
  }

  async createAccount(
    auth: AuthContext,
    dto: CreateGlAccountDto,
    correlationId?: string,
  ): Promise<GlAccountView> {
    const orgId = requireOrgContext(auth);
    const normalBalance =
      dto.normal_balance ??
      (dto.account_type === 'ASSET' || dto.account_type === 'EXPENSE' ? 'DEBIT' : 'CREDIT');

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const res = await client.query<CreateAccountQueryRow>(
          CREATE_ACCOUNT_INSERT_GL_ACCOUNTS_SQL,
          [
            orgId,
            dto.code.trim().toUpperCase(),
            dto.name.trim(),
            dto.account_type,
            normalBalance,
            dto.parent_account_id ?? null,
          ],
        );
        const row = res.rows[0]!;

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId ?? null,
          actorUserId: auth.userId,
          action: 'accounting.account.created',
          resourceType: 'GL_ACCOUNT',
          resourceId: row.id,
          outcome: 'SUCCESS',
          correlationId,
          metadata: { code: row.code, account_type: row.account_type },
        });

        return {
          ...row,
          created_at: toIso(row.created_at),
          updated_at: toIso(row.updated_at),
        };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode akun buku besar '${dto.code}' sudah terdaftar.`,
          });
        }
        throw err;
      }
    });
  }

  // ===========================================================================
  // ACCOUNTING PERIODS (gl_periods)
  // ===========================================================================

  async listPeriods(auth: AuthContext): Promise<{ items: GlPeriodView[] }> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ListPeriodsQueryRow>(LIST_PERIODS_SELECT_GL_PERIODS_SQL, [
        orgId,
      ]);
      return {
        items: res.rows.map((r) => ({
          ...r,
          starts_on: formatDateOnly(r.starts_on),
          ends_on: formatDateOnly(r.ends_on),
          closed_at: toIsoOrNull(r.closed_at),
          created_at: toIso(r.created_at),
        })),
      };
    });
  }

  async createPeriod(
    auth: AuthContext,
    dto: CreateGlPeriodDto,
    correlationId?: string,
  ): Promise<GlPeriodView> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const dateCheck = await client.query<CreatePeriodQueryRow>(CREATE_PERIOD_SELECT_RECORDS_SQL, [
        dto.starts_on,
        dto.ends_on,
      ]);
      if (!dateCheck.rows[0]?.ok) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Tanggal berakhir periode (ends_on) harus >= tanggal mulai (starts_on).',
        });
      }

      try {
        const res = await client.query<ListPeriodsQueryRow>(CREATE_PERIOD_INSERT_GL_PERIODS_SQL, [
          orgId,
          dto.period_code.trim().toUpperCase(),
          dto.starts_on,
          dto.ends_on,
        ]);
        const row = res.rows[0]!;

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId ?? null,
          actorUserId: auth.userId,
          action: 'accounting.period.created',
          resourceType: 'GL_PERIOD',
          resourceId: row.id,
          outcome: 'SUCCESS',
          correlationId,
          metadata: { period_code: row.period_code },
        });

        return {
          ...row,
          starts_on: formatDateOnly(row.starts_on),
          ends_on: formatDateOnly(row.ends_on),
          closed_at: toIsoOrNull(row.closed_at),
          created_at: toIso(row.created_at),
        };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Periode akuntansi '${dto.period_code}' sudah terdaftar.`,
          });
        }
        throw err;
      }
    });
  }

  async closePeriod(
    auth: AuthContext,
    periodId: string,
    correlationId?: string,
  ): Promise<GlPeriodView> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const cur = await client.query<ClosePeriodQueryRow>(CLOSE_PERIOD_SELECT_GL_PERIODS_SQL, [
        periodId,
        orgId,
      ]);
      const period = cur.rows[0];
      if (!period) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Periode akuntansi tidak ditemukan.',
        });
      }
      if (period.status !== 'OPEN') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Periode akuntansi berstatus ${period.status} tidak dapat ditutup ulang.`,
        });
      }

      const upd = await client.query<ListPeriodsQueryRow>(CLOSE_PERIOD_UPDATE_GL_PERIODS_SQL, [
        periodId,
        orgId,
        auth.userId,
      ]);
      const row = upd.rows[0]!;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'accounting.period.closed',
        resourceType: 'GL_PERIOD',
        resourceId: row.id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { period_code: row.period_code },
      });

      return {
        ...row,
        starts_on: formatDateOnly(row.starts_on),
        ends_on: formatDateOnly(row.ends_on),
        closed_at: toIsoOrNull(row.closed_at),
        created_at: toIso(row.created_at),
      };
    });
  }

  // ===========================================================================
  // GENERAL LEDGER JOURNALS (gl_journal_entries + gl_journal_lines)
  // ===========================================================================

  async listJournals(
    auth: AuthContext,
    filters?: {
      status?: string;
      from?: string;
      to?: string;
      source_type?: string;
      page?: string;
      page_size?: string;
    },
  ): Promise<{ items: GlJournalEntryView[] } | EnvelopedPayload<{ items: GlJournalEntryView[] }>> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;

      if (filters?.status) {
        conds.push(`status = $${idx++}::"GlJournalStatus"`);
        vals.push(filters.status);
      }
      if (filters?.from) {
        conds.push(`entry_date >= $${idx++}::date`);
        vals.push(filters.from);
      }
      if (filters?.to) {
        conds.push(`entry_date <= $${idx++}::date`);
        vals.push(filters.to);
      }
      if (filters?.source_type) {
        conds.push(`source_type = $${idx++}`);
        vals.push(filters.source_type);
      }

      const { rows, meta } = await queryPaginatedRows<ListJournalsQueryRow>(
        client,
        buildListJournalsSELECTGlJournalEntriesSql(conds.join(' AND ')),
        vals,
        filters?.page,
        filters?.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );

      const items: GlJournalEntryView[] = [];
      for (const r of rows) {
        const view = await this.loadJournalInTx(client, orgId, r.id);
        if (view) items.push(view);
      }
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createJournal(
    auth: AuthContext,
    dto: CreateGlJournalDto,
    correlationId?: string,
  ): Promise<GlJournalEntryView> {
    const orgId = requireOrgContext(auth);
    if (!dto.lines || dto.lines.length < 2) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Jurnal buku besar wajib memiliki minimal 2 baris akun.',
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const resolvedPeriodId = await this.assertPeriodOpenForDateInTx(
        client,
        orgId,
        dto.entry_date,
        dto.period_id ?? null,
      );

      const debits = dto.lines.map((l) => l.debit ?? '0');
      const credits = dto.lines.map((l) => l.credit ?? '0');

      const checkRes = await client.query<CreateJournalQueryRow>(CREATE_JOURNAL_WITH_UNNEST_SQL, [
        debits,
        credits,
      ]);
      const check = checkRes.rows[0]!;
      if (check.invalid_lines > 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_JOURNAL_LINE',
          message:
            'Setiap baris jurnal harus mengisi tepat salah satu sisi debit atau kredit bernilai positif.',
        });
      }
      if (!check.is_balanced) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'JOURNAL_UNBALANCED',
          message: `Jurnal tidak seimbang: total debit (${check.total_debit}) != total kredit (${check.total_credit}).`,
        });
      }

      const accountIds = [...new Set(dto.lines.map((l) => l.account_id))];
      const acctRes = await client.query<CreateJournalQueryRow2>(
        CREATE_JOURNAL_SELECT_GL_ACCOUNTS_SQL,
        [orgId, accountIds],
      );
      if (Number(acctRes.rows[0]?.count ?? 0) !== accountIds.length) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Satu atau lebih akun buku besar tidak ditemukan atau tidak aktif.',
        });
      }

      const seq = await this.sequences.nextInTx(client, {
        organizationId: orgId,
        branchId: null,
        documentType: GL_JOURNAL_DOC_TYPE,
        periodKey: this.sequences.currentYearMonthPeriod(new Date(dto.entry_date)),
        prefix: 'JRN',
      });

      const ins = await client.query<ListJournalsQueryRow>(
        CREATE_JOURNAL_INSERT_GL_JOURNAL_ENTRIES_SQL,
        [
          orgId,
          dto.branch_id ?? auth.activeBranchId ?? null,
          resolvedPeriodId,
          seq.formattedCode,
          dto.entry_date,
          dto.description.trim(),
          dto.source_type?.trim().toUpperCase() ?? 'MANUAL',
          dto.source_id?.trim() ?? null,
          check.total_debit,
          check.total_credit,
          auth.userId,
        ],
      );
      const entryId = ins.rows[0]!.id;

      for (let i = 0; i < dto.lines.length; i++) {
        const line = dto.lines[i]!;
        await client.query(CREATE_JOURNAL_INSERT_GL_JOURNAL_LINES_SQL, [
          orgId,
          entryId,
          line.account_id,
          i + 1,
          line.memo?.trim() ?? null,
          line.debit ?? '0',
          line.credit ?? '0',
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: dto.branch_id ?? auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'accounting.journal.created',
        resourceType: 'GL_JOURNAL_ENTRY',
        resourceId: entryId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          entry_number: seq.formattedCode,
          total_debit: check.total_debit,
          total_credit: check.total_credit,
        },
      });

      return (await this.loadJournalInTx(client, orgId, entryId))!;
    });
  }

  async postJournal(
    auth: AuthContext,
    journalId: string,
    correlationId?: string,
  ): Promise<GlJournalEntryView> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const curRes = await client.query<PostJournalQueryRow>(
        POST_JOURNAL_SELECT_GL_JOURNAL_ENTRIES_SQL,
        [journalId, orgId],
      );
      const entry = curRes.rows[0];
      if (!entry) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Entri jurnal buku besar tidak ditemukan.',
        });
      }
      if (entry.status !== 'DRAFT') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Jurnal berstatus ${entry.status} tidak dapat di-post.`,
        });
      }

      const resolvedPeriodId = await this.assertPeriodOpenForDateInTx(
        client,
        orgId,
        formatDateOnly(entry.entry_date),
        entry.period_id,
      );

      const sumRes = await client.query<PostJournalQueryRow2>(
        POST_JOURNAL_SELECT_GL_JOURNAL_LINES_SQL,
        [orgId, journalId],
      );
      const sums = sumRes.rows[0]!;
      if (sums.line_count < 2 || !sums.is_balanced) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'JOURNAL_UNBALANCED',
          message: 'Jurnal tidak seimbang atau memiliki kurang dari 2 baris akun.',
        });
      }

      await client.query(POST_JOURNAL_UPDATE_GL_JOURNAL_ENTRIES_SQL, [
        journalId,
        orgId,
        resolvedPeriodId,
        sums.total_debit,
        sums.total_credit,
        auth.userId,
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: entry.branch_id ?? auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'accounting.journal.posted',
        resourceType: 'GL_JOURNAL_ENTRY',
        resourceId: journalId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { total_debit: sums.total_debit, total_credit: sums.total_credit },
      });

      return (await this.loadJournalInTx(client, orgId, journalId))!;
    });
  }

  async reverseJournal(
    auth: AuthContext,
    journalId: string,
    correlationId?: string,
  ): Promise<GlJournalEntryView> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const origRes = await client.query<ReverseJournalQueryRow>(
        REVERSE_JOURNAL_SELECT_GL_JOURNAL_ENTRIES_SQL,
        [journalId, orgId],
      );
      const orig = origRes.rows[0];
      if (!orig) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Entri jurnal buku besar tidak ditemukan.',
        });
      }
      if (orig.status !== 'POSTED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Hanya jurnal berstatus POSTED yang dapat dibalik (status saat ini: ${orig.status}).`,
        });
      }

      const origLines = await client.query<ReverseJournalQueryRow2>(
        REVERSE_JOURNAL_SELECT_GL_JOURNAL_LINES_SQL,
        [orgId, journalId],
      );

      const reversalDate = new Date().toISOString().slice(0, 10);
      const revPeriodId = await this.assertPeriodOpenForDateInTx(client, orgId, reversalDate, null);

      const seq = await this.sequences.nextInTx(client, {
        organizationId: orgId,
        branchId: null,
        documentType: GL_JOURNAL_DOC_TYPE,
        periodKey: this.sequences.currentYearMonthPeriod(),
        prefix: 'REV',
      });

      const revIns = await client.query<ListJournalsQueryRow>(
        REVERSE_JOURNAL_INSERT_GL_JOURNAL_ENTRIES_SQL,
        [
          orgId,
          orig.branch_id ?? auth.activeBranchId ?? null,
          revPeriodId,
          seq.formattedCode,
          reversalDate,
          `Pembalik ${orig.entry_number}: ${orig.description}`,
          orig.id,
          orig.total_credit,
          orig.total_debit,
          auth.userId,
        ],
      );
      const revId = revIns.rows[0]!.id;

      // Tukar debit <-> kredit secara eksak
      for (const line of origLines.rows) {
        await client.query(CREATE_JOURNAL_INSERT_GL_JOURNAL_LINES_SQL, [
          orgId,
          revId,
          line.account_id,
          line.line_no,
          line.memo ? `Pembalik: ${line.memo}` : `Pembalik ${orig.entry_number}`,
          line.credit,
          line.debit,
        ]);
      }

      // Tandai jurnal asal sebagai REVERSED (diizinkan oleh trigger immutability M10)
      await client.query(REVERSE_JOURNAL_UPDATE_GL_JOURNAL_ENTRIES_SQL, [orig.id, orgId, revId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: orig.branch_id ?? auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'accounting.journal.reversed',
        resourceType: 'GL_JOURNAL_ENTRY',
        resourceId: orig.id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          original_entry_number: orig.entry_number,
          reversal_entry_id: revId,
          reversal_entry_number: seq.formattedCode,
        },
      });

      return (await this.loadJournalInTx(client, orgId, revId))!;
    });
  }

  async autoPostInvoices(
    auth: AuthContext,
    correlationId?: string,
  ): Promise<AutoPostInvoicesResultView> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      // Kunci transaksi per organisasi agar auto-post konkuren tidak pernah memposting jurnal ganda
      await client.query(AUTO_POST_ADVISORY_LOCK_SQL, [orgId]);

      await this.seedDefaultAccountsInTx(client, orgId);

      const acctRows = await client.query<AutoPostInvoicesQueryRow>(
        AUTO_POST_INVOICES_SELECT_GL_ACCOUNTS_SQL,
        [orgId],
      );
      const acctByCode = new Map(acctRows.rows.map((r) => [r.code, r.id]));
      const cashId = acctByCode.get('1101');
      const arId = acctByCode.get('1103');
      const vatOutId = acctByCode.get('2102');
      const revenueId = acctByCode.get('4101');
      const expenseId = acctByCode.get('5201');
      if (!cashId || !arId || !vatOutId || !revenueId || !expenseId) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Akun standar (1101, 1103, 2102, 4101, 5201) diperlukan untuk auto-post.',
        });
      }

      const journalIds: string[] = [];
      let postedInvoicesCount = 0;
      let postedExpensesCount = 0;
      let skippedClosedPeriodCount = 0;

      // 1. Auto-post PAID / PARTIALLY_PAID / ISSUED invoices yang belum pernah diposting ke GL
      const invRes = await client.query<AutoPostInvoicesQueryRow2>(
        AUTO_POST_INVOICES_SELECT_INVOICES_SQL,
        [orgId],
      );

      for (const inv of invRes.rows) {
        const entryDateStr = formatDateOnly(inv.entry_date);
        let resolvedPeriodId: string | null = null;
        try {
          resolvedPeriodId = await this.assertPeriodOpenForDateInTx(
            client,
            orgId,
            entryDateStr,
            null,
          );
        } catch (err) {
          if (err instanceof DomainException && err.subCode === 'PERIOD_CLOSED') {
            skippedClosedPeriodCount++;
            continue;
          }
          throw err;
        }

        const seq = await this.sequences.nextInTx(client, {
          organizationId: orgId,
          branchId: null,
          documentType: GL_JOURNAL_DOC_TYPE,
          periodKey: this.sequences.currentYearMonthPeriod(inv.entry_date),
          prefix: 'JRN',
        });

        const jIns = await client.query<ListJournalsQueryRow>(
          AUTO_POST_INVOICES_INSERT_GL_JOURNAL_ENTRIES_SQL,
          [
            orgId,
            inv.branch_id,
            seq.formattedCode,
            entryDateStr,
            `Auto-post faktur ${inv.invoice_number}`,
            inv.id,
            inv.grand_total,
            auth.userId,
            resolvedPeriodId,
          ],
        );
        const entryId = jIns.rows[0]!.id;

        let lineNo = 1;
        if (inv.has_cash_debit) {
          await client.query(AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_SQL, [
            orgId,
            entryId,
            cashId,
            lineNo++,
            `Penerimaan kas faktur ${inv.invoice_number}`,
            inv.cash_debit,
          ]);
        }

        if (inv.has_ar_debit) {
          await client.query(AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_SQL, [
            orgId,
            entryId,
            arId,
            lineNo++,
            `Piutang faktur ${inv.invoice_number}`,
            inv.ar_debit,
          ]);
        }

        if (inv.has_revenue) {
          await client.query(AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_2_SQL, [
            orgId,
            entryId,
            revenueId,
            lineNo++,
            `Pendapatan ${inv.invoice_number}`,
            inv.net_revenue,
          ]);
        }

        if (inv.has_tax) {
          await client.query(AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_2_SQL, [
            orgId,
            entryId,
            vatOutId,
            lineNo++,
            `PPN Keluaran ${inv.invoice_number}`,
            inv.tax_total,
          ]);
        }

        journalIds.push(entryId);
        postedInvoicesCount++;
      }

      // 2. Auto-post expenses yang belum pernah diposting ke GL
      const expRes = await client.query<AutoPostInvoicesQueryRow3>(
        AUTO_POST_INVOICES_SELECT_EXPENSES_SQL,
        [orgId],
      );

      for (const exp of expRes.rows) {
        const entryDateStr = formatDateOnly(exp.incurred_date);
        let resolvedPeriodId: string | null = null;
        try {
          resolvedPeriodId = await this.assertPeriodOpenForDateInTx(
            client,
            orgId,
            entryDateStr,
            null,
          );
        } catch (err) {
          if (err instanceof DomainException && err.subCode === 'PERIOD_CLOSED') {
            skippedClosedPeriodCount++;
            continue;
          }
          throw err;
        }

        const seq = await this.sequences.nextInTx(client, {
          organizationId: orgId,
          branchId: null,
          documentType: GL_JOURNAL_DOC_TYPE,
          periodKey: this.sequences.currentYearMonthPeriod(exp.incurred_date),
          prefix: 'JRN',
        });

        const jIns = await client.query<ListJournalsQueryRow>(
          AUTO_POST_INVOICES_INSERT_GL_JOURNAL_ENTRIES_2_SQL,
          [
            orgId,
            exp.branch_id,
            seq.formattedCode,
            entryDateStr,
            `Auto-post beban [${exp.category}]: ${exp.description}`,
            exp.id,
            exp.amount,
            auth.userId,
            resolvedPeriodId,
          ],
        );
        const entryId = jIns.rows[0]!.id;
        const targetExpenseAccountId = exp.resolved_coa_account_id ?? expenseId;

        await client.query(AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_3_SQL, [
          orgId,
          entryId,
          targetExpenseAccountId,
          exp.description,
          exp.amount,
        ]);
        await client.query(AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_4_SQL, [
          orgId,
          entryId,
          cashId,
          `Pembayaran ${exp.category}`,
          exp.amount,
        ]);

        journalIds.push(entryId);
        postedExpensesCount++;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'accounting.journals.auto_posted',
        resourceType: 'GL_JOURNAL_ENTRY',
        resourceId: orgId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          posted_invoices_count: postedInvoicesCount,
          posted_expenses_count: postedExpensesCount,
          skipped_closed_period_count: skippedClosedPeriodCount,
          total_journals_created: journalIds.length,
        },
      });

      return {
        posted_invoices_count: postedInvoicesCount,
        posted_expenses_count: postedExpensesCount,
        skipped_closed_period_count: skippedClosedPeriodCount,
        total_journals_created: journalIds.length,
        journal_ids: journalIds,
      };
    });
  }

  // ===========================================================================
  // FINANCIAL STATEMENTS (STRICT SQL NUMERIC(20,4) FROM POSTED JOURNALS)
  // ===========================================================================

  async getTrialBalance(
    auth: AuthContext,
    from?: string,
    to?: string,
  ): Promise<TrialBalanceReportView> {
    const orgId = requireOrgContext(auth);
    const fromDate = from?.trim() || null;
    const toDate = to?.trim() || null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const rowsRes = await client.query<TrialBalanceRowView>(
        GET_TRIAL_BALANCE_SELECT_GL_ACCOUNTS_SQL,
        [orgId, fromDate, toDate],
      );

      const totRes = await client.query<GetTrialBalanceQueryRow>(
        GET_TRIAL_BALANCE_SELECT_GL_JOURNAL_LINES_SQL,
        [orgId, fromDate, toDate],
      );

      const tot = totRes.rows[0] ?? {
        total_debit: '0.0000',
        total_credit: '0.0000',
        is_balanced: true,
      };

      return {
        from_date: fromDate,
        to_date: toDate,
        total_debit: tot.total_debit,
        total_credit: tot.total_credit,
        is_balanced: tot.is_balanced,
        rows: rowsRes.rows,
      };
    });
  }

  async getProfitLoss(
    auth: AuthContext,
    from?: string,
    to?: string,
  ): Promise<ProfitLossReportView> {
    const orgId = requireOrgContext(auth);
    const fromDate = from?.trim() || null;
    const toDate = to?.trim() || null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const revRes = await client.query<ProfitLossLineView>(
        GET_PROFIT_LOSS_SELECT_GL_ACCOUNTS_SQL,
        [orgId, fromDate, toDate],
      );

      const expRes = await client.query<ProfitLossLineView>(
        GET_PROFIT_LOSS_SELECT_GL_ACCOUNTS_2_SQL,
        [orgId, fromDate, toDate],
      );

      const totRes = await client.query<GetProfitLossQueryRow>(
        GET_PROFIT_LOSS_WITH_GL_JOURNAL_LINES_SQL,
        [orgId, fromDate, toDate],
      );

      const tot = totRes.rows[0] ?? {
        total_revenue: '0.0000',
        total_expense: '0.0000',
        net_income: '0.0000',
      };

      return {
        from_date: fromDate,
        to_date: toDate,
        revenues: revRes.rows,
        expenses: expRes.rows,
        total_revenue: tot.total_revenue,
        total_expense: tot.total_expense,
        net_income: tot.net_income,
      };
    });
  }

  async getBalanceSheet(auth: AuthContext, asOf?: string): Promise<BalanceSheetReportView> {
    const orgId = requireOrgContext(auth);
    const asOfDate = asOf?.trim() || null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const fetchGroup = async (
        accountType: 'ASSET' | 'LIABILITY' | 'EQUITY',
        isDebitNormal: boolean,
      ): Promise<BalanceSheetLineView[]> => {
        const expr = isDebitNormal ? 'l.debit - l.credit' : 'l.credit - l.debit';
        const res = await client.query<BalanceSheetLineView>(
          buildGetBalanceSheetSELECTRECORDSSql(expr, accountType),
          [orgId, asOfDate],
        );
        return res.rows;
      };

      const assets = await fetchGroup('ASSET', true);
      const liabilities = await fetchGroup('LIABILITY', false);
      const equities = await fetchGroup('EQUITY', false);

      const totRes = await client.query<GetBalanceSheetQueryRow>(
        GET_BALANCE_SHEET_WITH_GL_JOURNAL_LINES_SQL,
        [orgId, asOfDate],
      );

      const tot = totRes.rows[0] ?? {
        total_assets: '0.0000',
        total_liabilities: '0.0000',
        retained_earnings: '0.0000',
        total_equity: '0.0000',
        liabilities_plus_equity: '0.0000',
        is_balanced: true,
      };

      return {
        as_of_date: asOfDate,
        assets,
        liabilities,
        equities,
        retained_earnings: tot.retained_earnings,
        total_assets: tot.total_assets,
        total_liabilities: tot.total_liabilities,
        total_equity: tot.total_equity,
        liabilities_plus_equity: tot.liabilities_plus_equity,
        is_balanced: tot.is_balanced,
      };
    });
  }

  // ===========================================================================
  // TAX e-FAKTUR (tax_efaktur_exports)
  // ===========================================================================

  async listEfaktur(
    auth: AuthContext,
    taxPeriod?: string,
    query: { page?: string; page_size?: string } = {},
  ): Promise<
    { items: TaxEfakturExportView[] } | EnvelopedPayload<{ items: TaxEfakturExportView[] }>
  > {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<ListEfakturQueryRow>(
        client,
        LIST_EFAKTUR_SELECT_TAX_EFAKTUR_EXPORTS_SQL,
        [orgId, taxPeriod?.trim() || null],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      const items = rows.map((r) => ({
        ...r,
        exported_at: toIsoOrNull(r.exported_at),
        created_at: toIso(r.created_at),
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createEfaktur(
    auth: AuthContext,
    dto: CreateEfakturDto,
    correlationId?: string,
  ): Promise<TaxEfakturExportView> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      let branchId = dto.branch_id ?? auth.activeBranchId ?? null;
      let buyerName = dto.buyer_name?.trim() ?? '';
      let dppAmount = dto.dpp_amount ?? null;
      let ppnAmount = dto.ppn_amount ?? null;
      const now = new Date();
      const defaultTaxPeriod = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
      let taxPeriod = dto.tax_period ?? defaultTaxPeriod;

      if (dto.invoice_id) {
        const invRes = await client.query<CreateEfakturQueryRow>(
          CREATE_EFAKTUR_SELECT_INVOICES_SQL,
          [dto.invoice_id, orgId],
        );
        const inv = invRes.rows[0];
        if (!inv) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Faktur rujukan untuk e-Faktur tidak ditemukan.',
          });
        }
        if (!['ISSUED', 'PARTIALLY_PAID', 'PAID'].includes(inv.status)) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INVALID_STATE_TRANSITION',
            message:
              'e-Faktur hanya dapat diterbitkan untuk faktur yang sudah diterbitkan atau dibayar.',
          });
        }
        branchId = branchId ?? inv.branch_id;
        if (!buyerName) buyerName = inv.customer_name ?? 'Pelanggan Umum';
        if (!dto.tax_period) taxPeriod = inv.tax_period;
        if (!dppAmount) dppAmount = inv.computed_dpp;
        if (!ppnAmount) ppnAmount = inv.computed_ppn;
      } else {
        if (!buyerName || !dppAmount) {
          throw new DomainException({
            status: HttpStatus.BAD_REQUEST,
            code: 'VALIDATION_ERROR',
            message: 'buyer_name dan dpp_amount wajib diisi jika invoice_id tidak disertakan.',
          });
        }
        if (!ppnAmount) {
          const ppnCalc = await client.query<CreateEfakturQueryRow2>(
            CREATE_EFAKTUR_SELECT_RECORDS_SQL,
            [dppAmount],
          );
          ppnAmount = ppnCalc.rows[0]!.ppn;
        }
      }

      if (!branchId) {
        const bRes = await client.query<ListJournalsQueryRow>(CREATE_EFAKTUR_SELECT_BRANCHES_SQL, [
          orgId,
        ]);
        branchId = bRes.rows[0]?.id ?? null;
      }
      if (!branchId) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Cabang aktif diperlukan untuk menerbitkan catatan e-Faktur.',
        });
      }

      const yy = String(now.getUTCFullYear()).slice(-2);
      const randDigits = String(crypto.randomInt(10000000, 99999999));
      const serial = dto.faktur_serial_number?.trim() || `010.000-${yy}.${randDigits}`;

      try {
        const ins = await client.query<ListEfakturQueryRow>(
          CREATE_EFAKTUR_INSERT_TAX_EFAKTUR_EXPORTS_SQL,
          [
            orgId,
            branchId,
            dto.invoice_id ?? null,
            serial,
            buyerName,
            dto.buyer_npwp?.trim() ?? null,
            taxPeriod,
            dppAmount,
            ppnAmount,
            auth.userId,
          ],
        );
        const row = ins.rows[0]!;

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'accounting.efaktur.created',
          resourceType: 'TAX_EFAKTUR_EXPORT',
          resourceId: row.id,
          outcome: 'SUCCESS',
          correlationId,
          metadata: {
            faktur_serial_number: row.faktur_serial_number,
            tax_period: row.tax_period,
            dpp_amount: row.dpp_amount,
            ppn_amount: row.ppn_amount,
          },
        });

        return {
          ...row,
          exported_at: toIsoOrNull(row.exported_at),
          created_at: toIso(row.created_at),
        };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Nomor seri e-Faktur '${serial}' sudah terdaftar.`,
          });
        }
        throw err;
      }
    });
  }

  async exportEfakturCsv(
    auth: AuthContext,
    taxPeriod?: string,
  ): Promise<{ filename: string; content: string }> {
    const orgId = requireOrgContext(auth);
    const periodFilter = taxPeriod?.trim() || null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ExportEfakturCsvQueryRow>(
        EXPORT_EFAKTUR_CSV_SELECT_TAX_EFAKTUR_EXPORTS_SQL,
        [orgId, periodFilter],
      );

      const headers = [
        'FK',
        'KD_JENIS_TRANSAKSI',
        'FG_PENGGANTI',
        'NOMOR_FAKTUR',
        'MASA_PAJAK',
        'TAHUN_PAJAK',
        'TANGGAL_FAKTUR',
        'NPWP',
        'NAMA',
        'ALAMAT_LENGKAP',
        'JUMLAH_DPP',
        'JUMLAH_PPN',
        'JUMLAH_PPNBM',
        'ID_KETERANGAN_TAMBAHAN',
        'FG_UANG_MUKA',
        'UANG_MUKA_DPP',
        'UANG_MUKA_PPN',
        'UANG_MUKA_PPNBM',
        'REFERENSI',
      ];

      const lines = [headers.map(escapeCsvCell).join(',')];
      for (const r of res.rows) {
        const [yearPart, monthPart] = r.tax_period.split('-');
        const dt = r.created_at;
        const dd = String(dt.getUTCDate()).padStart(2, '0');
        const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
        const yyyy = String(dt.getUTCFullYear());
        const cleanNpwp = (r.buyer_npwp ?? '').replace(/\D/g, '') || '000000000000000';
        const cleanSerial = r.faktur_serial_number.replace(/\D/g, '') || r.faktur_serial_number;

        const cols = [
          'FK',
          '01',
          '0',
          cleanSerial,
          String(Number(monthPart ?? mm)),
          yearPart ?? yyyy,
          `${dd}/${mm}/${yyyy}`,
          cleanNpwp,
          r.buyer_name,
          '-',
          r.dpp_amount,
          r.ppn_amount,
          '0',
          '0',
          '0',
          '0',
          '0',
          '0',
          r.invoice_id ?? r.id,
        ];
        lines.push(cols.map(escapeCsvCell).join(','));
      }

      const stamp = periodFilter ?? new Date().toISOString().slice(0, 10);
      return {
        filename: `djp-efaktur-${stamp}.csv`,
        content: lines.join('\r\n'),
      };
    });
  }

  async markEfakturExported(
    auth: AuthContext,
    taxPeriod?: string,
    correlationId?: string,
  ): Promise<{ updated_count: number; tax_period: string | null }> {
    const orgId = requireOrgContext(auth);
    const periodFilter = taxPeriod?.trim() || null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const upd = await client.query(EXPORT_EFAKTUR_CSV_UPDATE_TAX_EFAKTUR_EXPORTS_SQL, [
        orgId,
        periodFilter,
      ]);
      const updatedCount = upd.rowCount ?? 0;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'accounting.efaktur.marked_exported',
        resourceType: 'TAX_EFAKTUR_EXPORT',
        resourceId: orgId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { tax_period: periodFilter, updated_count: updatedCount },
      });

      return { updated_count: updatedCount, tax_period: periodFilter };
    });
  }

  // ===========================================================================
  // PRIVATE HELPERS
  // ===========================================================================

  private async seedDefaultAccountsInTx(client: PoolClient, orgId: string): Promise<number> {
    let inserted = 0;
    for (const acc of DEFAULT_INDONESIAN_VET_COA) {
      const res = await client.query<ListJournalsQueryRow>(
        SEED_DEFAULT_ACCOUNTS_IN_TX_INSERT_GL_ACCOUNTS_SQL,
        [orgId, acc.code, acc.name, acc.account_type, acc.normal_balance],
      );
      if (res.rows[0]) inserted++;
    }
    return inserted;
  }

  private async listAccountsInTx(
    client: PoolClient,
    orgId: string,
    accountType?: string,
  ): Promise<GlAccountView[]> {
    const conds = ['organization_id = $1'];
    const vals: unknown[] = [orgId];
    if (accountType) {
      conds.push(`account_type = $2::"GlAccountType"`);
      vals.push(accountType);
    }

    const res = await client.query<CreateAccountQueryRow>(
      buildListAccountsInTxSELECTGlAccountsSql(conds.join(' AND ')),
      vals,
    );
    return res.rows.map((r) => ({
      ...r,
      created_at: toIso(r.created_at),
      updated_at: toIso(r.updated_at),
    }));
  }

  private async assertPeriodOpenForDateInTx(
    client: PoolClient,
    orgId: string,
    entryDate: string,
    explicitPeriodId: string | null,
  ): Promise<string | null> {
    // Pastikan tidak ada periode berstatus tertutup yang mencakup entryDate
    const closedCoverRes = await client.query<AssertPeriodOpenForDateInTxQueryRow>(
      ASSERT_PERIOD_CLOSED_COVERING_DATE_SQL,
      [orgId, entryDate],
    );
    if (closedCoverRes.rows[0]) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'PERIOD_CLOSED',
        message: 'Tanggal jurnal jatuh pada periode akuntansi yang sudah ditutup.',
      });
    }

    if (explicitPeriodId) {
      const res = await client.query<AssertPeriodOpenForDateInTxQueryRow>(
        ASSERT_PERIOD_OPEN_FOR_DATE_IN_TX_SELECT_GL_PERIODS_SQL,
        [explicitPeriodId, orgId, entryDate],
      );
      const p = res.rows[0];
      if (!p) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Periode akuntansi yang dipilih tidak ditemukan.',
        });
      }
      if (p.status !== 'OPEN') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'PERIOD_CLOSED',
          message: 'Periode akuntansi yang dipilih sudah ditutup dan tidak menerima jurnal baru.',
        });
      }
      if (!p.date_in_range) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Tanggal jurnal tidak berada dalam rentang periode akuntansi yang dipilih.',
        });
      }
      return p.id;
    }

    const coverRes = await client.query<AssertPeriodOpenForDateInTxQueryRow>(
      ASSERT_PERIOD_OPEN_FOR_DATE_IN_TX_SELECT_GL_PERIODS_2_SQL,
      [orgId, entryDate],
    );
    const cover = coverRes.rows[0];
    if (cover && cover.status !== 'OPEN') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'PERIOD_CLOSED',
        message: 'Tanggal jurnal jatuh pada periode akuntansi yang sudah ditutup.',
      });
    }
    return cover?.id ?? null;
  }

  private async loadJournalInTx(
    client: PoolClient,
    orgId: string,
    journalId: string,
  ): Promise<GlJournalEntryView | null> {
    const res = await client.query<LoadJournalInTxQueryRow>(
      LOAD_JOURNAL_IN_TX_SELECT_GL_JOURNAL_ENTRIES_SQL,
      [journalId, orgId],
    );
    const entry = res.rows[0];
    if (!entry) return null;

    const linesRes = await client.query<GlJournalLineView>(
      LOAD_JOURNAL_IN_TX_SELECT_GL_JOURNAL_LINES_SQL,
      [orgId, journalId],
    );

    return {
      ...entry,
      entry_date: formatDateOnly(entry.entry_date),
      posted_at: toIsoOrNull(entry.posted_at),
      created_at: toIso(entry.created_at),
      updated_at: toIso(entry.updated_at),
      lines: linesRes.rows,
    };
  }
}
