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
import { getPgErrorInfo, isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  CORE_AUTOPOST_ACCOUNT_CODES,
  DEFAULT_INDONESIAN_VET_COA,
  EFAKTUR_NPWP_DIGITS_REGEX,
  EFAKTUR_NSFP_REGEX,
  EFAKTUR_TAX_PERIOD_REGEX,
  GL_ACCOUNT_TYPES,
  GL_JOURNAL_DOC_TYPE,
  MANUAL_GL_ACCOUNT_CODE_REGEX,
  PSAK_ACCOUNT_CODE_SERIES,
  type AccountingReportType,
  type GlAccountType,
} from './accounting.constants';
import type {
  CreateEfakturDto,
  CreateGlAccountDto,
  CreateGlJournalDto,
  CreateGlJournalLineDto,
  CreateGlPeriodDto,
  EligibleEfakturInvoicesQueryDto,
  ListJournalsQueryDto,
  TrialBalanceQueryDto,
  UpdateEfakturDto,
  UpdateGlAccountDto,
  UpdateGlJournalDto,
} from './accounting.dto';
import type {
  AccountCodeSummaryRow,
  AccountUsageCheckRow,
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
  EfakturAmountCheckRow,
  EligibleEfakturInvoiceQueryRow,
  EligibleEfakturInvoiceView,
  ExportEfakturCsvQueryRow,
  GetBalanceSheetQueryRow,
  GetProfitLossQueryRow,
  GetTrialBalanceQueryRow,
  GlAccountView,
  GlAccountsMetaView,
  GlJournalEntryView,
  GlJournalLineView,
  GlPeriodView,
  ListEfakturQueryRow,
  ListJournalsQueryRow,
  ListPeriodsQueryRow,
  LoadJournalInTxQueryRow,
  ParentGlAccountCheckRow,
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
  ACCOUNT_CODE_ADVISORY_LOCK_SQL,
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
  CHECK_BRANCH_BELONGS_TO_ORG_SQL,
  CHECK_EFAKTUR_AMOUNTS_SQL,
  CHECK_EFAKTUR_INVOICE_DUPLICATE_SQL,
  CHECK_GL_ACCOUNT_USAGE_SQL,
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
  DELETE_EFAKTUR_SQL,
  DELETE_GL_ACCOUNT_SQL,
  DELETE_JOURNAL_ENTRY_SQL,
  DELETE_JOURNAL_LINES_BY_ENTRY_SQL,
  EXPORT_EFAKTUR_CSV_SELECT_TAX_EFAKTUR_EXPORTS_SQL,
  EXPORT_EFAKTUR_CSV_UPDATE_TAX_EFAKTUR_EXPORTS_SQL,
  FIND_GL_PARENT_ACCOUNT_SQL,
  FIND_ORG_DEFAULT_TAX_RATE_SQL,
  FIND_ORG_TIMEZONE_SQL,
  GET_BALANCE_SHEET_WITH_GL_JOURNAL_LINES_SQL,
  GET_PROFIT_LOSS_SELECT_GL_ACCOUNTS_2_SQL,
  GET_PROFIT_LOSS_SELECT_GL_ACCOUNTS_SQL,
  GET_PROFIT_LOSS_WITH_GL_JOURNAL_LINES_SQL,
  GET_TRIAL_BALANCE_SELECT_GL_JOURNAL_LINES_SQL,
  LIST_ACCOUNT_CODES_FOR_ORG_SQL,
  LIST_EFAKTUR_SELECT_TAX_EFAKTUR_EXPORTS_SQL,
  LIST_ELIGIBLE_EFAKTUR_INVOICES_SQL,
  LOAD_JOURNAL_IN_TX_SELECT_GL_JOURNAL_ENTRIES_SQL,
  LOAD_JOURNAL_IN_TX_SELECT_GL_JOURNAL_LINES_SQL,
  LOCK_EFAKTUR_BY_ID_SQL,
  LOCK_GL_ACCOUNT_BY_ID_SQL,
  POST_JOURNAL_SELECT_GL_JOURNAL_ENTRIES_SQL,
  POST_JOURNAL_SELECT_GL_JOURNAL_LINES_SQL,
  POST_JOURNAL_UPDATE_GL_JOURNAL_ENTRIES_SQL,
  REVERSE_JOURNAL_INSERT_GL_JOURNAL_ENTRIES_SQL,
  REVERSE_JOURNAL_SELECT_GL_JOURNAL_ENTRIES_SQL,
  REVERSE_JOURNAL_SELECT_GL_JOURNAL_LINES_SQL,
  REVERSE_JOURNAL_UPDATE_GL_JOURNAL_ENTRIES_SQL,
  SEED_DEFAULT_ACCOUNTS_IN_TX_INSERT_GL_ACCOUNTS_SQL,
  UPDATE_EFAKTUR_SQL,
  UPDATE_GL_ACCOUNT_SQL,
  UPDATE_JOURNAL_ENTRY_SQL,
  buildGetBalanceSheetSELECTRECORDSSql,
  buildListAccountsInTxSELECTGlAccountsSql,
  buildListJournalsSELECTGlJournalEntriesSql,
  buildListPeriodsSql,
  buildTrialBalanceRowsSql,
} from './accounting.queries';

const PURE_NEGATIVE_NUMBER_REGEX = /^-\d+(\.\d+)?$/;

function escapeCsvCell(value: unknown, allowSignedNumeric = false): string {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str) && !(allowSignedNumeric && PURE_NEGATIVE_NUMBER_REGEX.test(str))) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function computeNextSuggestedCodesFromRows(
  rows: readonly AccountCodeSummaryRow[],
): Record<GlAccountType, string> {
  const allExistingCodes = new Set(rows.map((r) => r.code.trim().toUpperCase()));
  const result = {} as Record<GlAccountType, string>;

  for (const accountType of GL_ACCOUNT_TYPES) {
    const { prefix, fallbackBase } = PSAK_ACCOUNT_CODE_SERIES[accountType];
    const minRange = Number(prefix) * 1000;
    const maxRange = minRange + 999;

    let highest = fallbackBase;
    for (const row of rows) {
      if (row.account_type !== accountType) continue;
      if (!/^\d{4}$/.test(row.code)) continue;
      const numeric = Number(row.code);
      if (numeric >= minRange && numeric <= maxRange && numeric > highest) {
        highest = numeric;
      }
    }

    let candidate = highest + 1;
    while (allExistingCodes.has(String(candidate))) {
      candidate++;
    }
    result[accountType] = String(candidate);
  }

  return result;
}

function formatDateYmdInTimeZone(timeZone: string, date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }
}

function assertValidDateRange(fromDate: string | null, toDate: string | null): void {
  if (fromDate && toDate && fromDate > toDate) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: 'Tanggal akhir (to) tidak boleh lebih awal dari tanggal mulai (from).',
    });
  }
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

  async getAccountsMeta(auth: AuthContext): Promise<GlAccountsMetaView> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<AccountCodeSummaryRow>(LIST_ACCOUNT_CODES_FOR_ORG_SQL, [
        orgId,
      ]);
      const existingCodes = new Set(res.rows.map((r) => r.code));
      const missingStandardCodes = DEFAULT_INDONESIAN_VET_COA.map((a) => a.code).filter(
        (code) => !existingCodes.has(code),
      );
      const standardTotalCount = DEFAULT_INDONESIAN_VET_COA.length;
      const standardSeededCount = standardTotalCount - missingStandardCodes.length;

      return {
        standard_seeded_count: standardSeededCount,
        standard_total_count: standardTotalCount,
        all_standard_seeded: missingStandardCodes.length === 0,
        missing_standard_codes: missingStandardCodes,
        next_suggested_codes: computeNextSuggestedCodesFromRows(res.rows),
      };
    });
  }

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

  async listAccounts(
    auth: AuthContext,
    accountType?: string,
    query: { q?: string; is_active?: string; page?: string; page_size?: string } = {},
  ): Promise<{ items: GlAccountView[] } | EnvelopedPayload<{ items: GlAccountView[] }>> {
    const orgId = requireOrgContext(auth);
    const normalizedType = accountType?.trim().toUpperCase() || undefined;
    if (
      normalizedType &&
      !(GL_ACCOUNT_TYPES as readonly string[]).includes(normalizedType)
    ) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Tipe akun harus salah satu dari: ASSET, LIABILITY, EQUITY, REVENUE, EXPENSE.',
      });
    }
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['organization_id = $1'];
      const vals: unknown[] = [orgId];
      if (normalizedType) {
        vals.push(normalizedType);
        conds.push(`account_type = $${vals.length}::"GlAccountType"`);
      }
      if (query.is_active === 'true' || query.is_active === 'false') {
        vals.push(query.is_active === 'true');
        conds.push(`is_active = $${vals.length}`);
      }
      if (query.q?.trim()) {
        vals.push(`%${query.q.trim()}%`);
        const idx = vals.length;
        conds.push(`(code ILIKE $${idx} OR name ILIKE $${idx})`);
      }

      const { rows, meta } = await queryPaginatedRows<CreateAccountQueryRow>(
        client,
        buildListAccountsInTxSELECTGlAccountsSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );

      const items = rows.map((r) => ({
        ...r,
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async createAccount(
    auth: AuthContext,
    dto: CreateGlAccountDto,
    correlationId?: string,
  ): Promise<GlAccountView> {
    const orgId = requireOrgContext(auth);
    const trimmedName = dto.name.trim();
    if (trimmedName.length < 2) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Nama akun wajib diisi minimal 2 karakter.',
      });
    }

    const manualCode = dto.code?.trim().toUpperCase() || null;
    if (manualCode && !MANUAL_GL_ACCOUNT_CODE_REGEX.test(manualCode)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message:
          'Format kode akun tidak valid. Gunakan angka 3–6 digit diawali 1–5 (opsional sub-akun .xxx), mis. 5202 atau 5202.01.',
      });
    }

    const normalBalance =
      dto.normal_balance ??
      (dto.account_type === 'ASSET' || dto.account_type === 'EXPENSE' ? 'DEBIT' : 'CREDIT');

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      // Kunci transaksi per organisasi agar auto-numbering kode COA selalu unik & aman dari race condition
      await client.query(ACCOUNT_CODE_ADVISORY_LOCK_SQL, [orgId]);

      if (dto.parent_account_id) {
        const parentRes = await client.query<ParentGlAccountCheckRow>(FIND_GL_PARENT_ACCOUNT_SQL, [
          dto.parent_account_id,
          orgId,
        ]);
        const parent = parentRes.rows[0];
        if (!parent) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Akun induk buku besar tidak ditemukan.',
          });
        }
        if (!parent.is_active) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Akun induk buku besar sedang tidak aktif.',
          });
        }
      }

      let resolvedCode = manualCode;
      if (!resolvedCode) {
        const existingRes = await client.query<AccountCodeSummaryRow>(
          LIST_ACCOUNT_CODES_FOR_ORG_SQL,
          [orgId],
        );
        const suggested = computeNextSuggestedCodesFromRows(existingRes.rows);
        resolvedCode = suggested[dto.account_type];
      }

      try {
        const res = await client.query<CreateAccountQueryRow>(
          CREATE_ACCOUNT_INSERT_GL_ACCOUNTS_SQL,
          [
            orgId,
            resolvedCode,
            trimmedName,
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
          metadata: {
            code: row.code,
            account_type: row.account_type,
            auto_generated_code: manualCode === null,
          },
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
            message: `Kode akun buku besar '${resolvedCode}' sudah terdaftar.`,
          });
        }
        throw err;
      }
    });
  }

  async updateAccount(
    auth: AuthContext,
    accountId: string,
    dto: UpdateGlAccountDto,
    correlationId?: string,
  ): Promise<GlAccountView> {
    const orgId = requireOrgContext(auth);
    if (dto.name === undefined && dto.is_active === undefined) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Minimal satu perubahan (nama akun atau status aktif) harus dikirim.',
      });
    }

    const nextNameInput = dto.name !== undefined ? dto.name.trim() : undefined;
    if (nextNameInput !== undefined && nextNameInput.length < 2) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Nama akun wajib diisi minimal 2 karakter.',
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<CreateAccountQueryRow>(LOCK_GL_ACCOUNT_BY_ID_SQL, [
        accountId,
        orgId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Akun buku besar tidak ditemukan.',
        });
      }

      const nextActive = dto.is_active ?? existing.is_active;
      const isCoreAutoPostAccount = (CORE_AUTOPOST_ACCOUNT_CODES as readonly string[]).includes(
        existing.code,
      );
      if (existing.is_system && isCoreAutoPostAccount && !nextActive) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: `Akun sistem inti (${existing.code} — ${existing.name}) diperlukan oleh fitur Auto-Post Faktur & Biaya sehingga tidak dapat dinonaktifkan.`,
        });
      }

      const nextName = nextNameInput ?? existing.name;
      const updRes = await client.query<CreateAccountQueryRow>(UPDATE_GL_ACCOUNT_SQL, [
        accountId,
        orgId,
        nextName,
        nextActive,
      ]);
      const row = updRes.rows[0]!;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'accounting.account.updated',
        resourceType: 'GL_ACCOUNT',
        resourceId: row.id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          code: row.code,
          name: row.name,
          is_active: row.is_active,
        },
      });

      return {
        ...row,
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });
  }

  async deleteAccount(
    auth: AuthContext,
    accountId: string,
    correlationId?: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await client.query(ACCOUNT_CODE_ADVISORY_LOCK_SQL, [orgId]);

      const existingRes = await client.query<CreateAccountQueryRow>(LOCK_GL_ACCOUNT_BY_ID_SQL, [
        accountId,
        orgId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Akun buku besar tidak ditemukan.',
        });
      }

      if (existing.is_system) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: `Akun sistem standar (${existing.code} — ${existing.name}) tidak dapat dihapus.`,
        });
      }

      const usageRes = await client.query<AccountUsageCheckRow>(CHECK_GL_ACCOUNT_USAGE_SQL, [
        orgId,
        accountId,
      ]);
      const usage = usageRes.rows[0];
      if (usage?.used_in_journals || usage?.used_in_expenses || usage?.used_as_parent) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Akun '${existing.code} — ${existing.name}' sudah digunakan pada jurnal, catatan biaya, atau sub-akun sehingga tidak dapat dihapus. Nonaktifkan akun sebagai gantinya.`,
        });
      }

      try {
        await client.query(DELETE_GL_ACCOUNT_SQL, [accountId, orgId]);
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Akun '${existing.code} — ${existing.name}' sudah digunakan pada jurnal, catatan biaya, atau sub-akun sehingga tidak dapat dihapus. Nonaktifkan akun sebagai gantinya.`,
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'accounting.account.deleted',
        resourceType: 'GL_ACCOUNT',
        resourceId: accountId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { code: existing.code, name: existing.name },
      });

      return { deleted: true, id: accountId };
    });
  }

  // ===========================================================================
  // ACCOUNTING PERIODS (gl_periods)
  // ===========================================================================

  async listPeriods(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<{ items: GlPeriodView[] } | EnvelopedPayload<{ items: GlPeriodView[] }>> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['organization_id = $1'];
      const vals: unknown[] = [orgId];
      if (query.q?.trim()) {
        vals.push(`%${query.q.trim()}%`);
        const idx = vals.length;
        conds.push(`(period_code ILIKE $${idx} OR status::text ILIKE $${idx})`);
      }

      const { rows, meta } = await queryPaginatedRows<ListPeriodsQueryRow>(
        client,
        buildListPeriodsSql(conds.join(' AND ')),
        vals,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 120 },
      );

      const items = rows.map((r) => ({
        ...r,
        starts_on: formatDateOnly(r.starts_on),
        ends_on: formatDateOnly(r.ends_on),
        closed_at: toIsoOrNull(r.closed_at),
        created_at: toIso(r.created_at),
      }));
      return wrapOptionalPagination({ items }, meta);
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
    filters?: ListJournalsQueryDto,
  ): Promise<{ items: GlJournalEntryView[] } | EnvelopedPayload<{ items: GlJournalEntryView[] }>> {
    const orgId = requireOrgContext(auth);
    const fromDate = filters?.from?.trim() || null;
    const toDate = filters?.to?.trim() || null;
    assertValidDateRange(fromDate, toDate);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conds = ['organization_id = $1'];
      const vals: unknown[] = [orgId];
      let idx = 2;

      if (filters?.status) {
        conds.push(`status = $${idx++}::"GlJournalStatus"`);
        vals.push(filters.status);
      }
      if (fromDate) {
        conds.push(`entry_date >= $${idx++}::date`);
        vals.push(fromDate);
      }
      if (toDate) {
        conds.push(`entry_date <= $${idx++}::date`);
        vals.push(toDate);
      }
      if (filters?.source_type?.trim()) {
        conds.push(`source_type = $${idx++}`);
        vals.push(filters.source_type.trim().toUpperCase());
      }
      if (filters?.q?.trim()) {
        vals.push(`%${filters.q.trim()}%`);
        const qIdx = idx++;
        conds.push(`(entry_number ILIKE $${qIdx} OR description ILIKE $${qIdx})`);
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
    const trimmedDesc = dto.description.trim();

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const validated = await this.validateJournalPayloadInTx(client, orgId, {
        branch_id: dto.branch_id,
        period_id: dto.period_id ?? null,
        entry_date: dto.entry_date,
        description: trimmedDesc,
        lines: dto.lines,
      });

      const seq = await this.sequences.nextInTx(client, {
        organizationId: orgId,
        branchId: null,
        documentType: GL_JOURNAL_DOC_TYPE,
        periodKey: this.sequences.currentYearMonthPeriod(new Date(dto.entry_date)),
        prefix: 'JRN',
      });

      const resolvedBranchId = dto.branch_id ?? auth.activeBranchId ?? null;
      const ins = await client.query<ListJournalsQueryRow>(
        CREATE_JOURNAL_INSERT_GL_JOURNAL_ENTRIES_SQL,
        [
          orgId,
          resolvedBranchId,
          validated.resolvedPeriodId,
          seq.formattedCode,
          dto.entry_date,
          trimmedDesc,
          'MANUAL',
          null,
          validated.totalDebit,
          validated.totalCredit,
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
          line.memo?.trim() || null,
          line.debit ?? '0',
          line.credit ?? '0',
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: resolvedBranchId,
        actorUserId: auth.userId,
        action: 'accounting.journal.created',
        resourceType: 'GL_JOURNAL_ENTRY',
        resourceId: entryId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          entry_number: seq.formattedCode,
          total_debit: validated.totalDebit,
          total_credit: validated.totalCredit,
        },
      });

      return (await this.loadJournalInTx(client, orgId, entryId))!;
    });
  }

  async updateJournal(
    auth: AuthContext,
    journalId: string,
    dto: UpdateGlJournalDto,
    correlationId?: string,
  ): Promise<GlJournalEntryView> {
    const orgId = requireOrgContext(auth);
    const trimmedDesc = dto.description.trim();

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
          message: `Hanya jurnal berstatus Draf (DRAFT) yang dapat diubah (status saat ini: ${entry.status}).`,
        });
      }

      const validated = await this.validateJournalPayloadInTx(client, orgId, {
        branch_id: dto.branch_id,
        period_id: dto.period_id ?? null,
        entry_date: dto.entry_date,
        description: trimmedDesc,
        lines: dto.lines,
      });

      const resolvedBranchId = dto.branch_id ?? entry.branch_id ?? auth.activeBranchId ?? null;

      await client.query(UPDATE_JOURNAL_ENTRY_SQL, [
        journalId,
        orgId,
        resolvedBranchId,
        validated.resolvedPeriodId,
        dto.entry_date,
        trimmedDesc,
        validated.totalDebit,
        validated.totalCredit,
      ]);

      await client.query(DELETE_JOURNAL_LINES_BY_ENTRY_SQL, [orgId, journalId]);

      for (let i = 0; i < dto.lines.length; i++) {
        const line = dto.lines[i]!;
        await client.query(CREATE_JOURNAL_INSERT_GL_JOURNAL_LINES_SQL, [
          orgId,
          journalId,
          line.account_id,
          i + 1,
          line.memo?.trim() || null,
          line.debit ?? '0',
          line.credit ?? '0',
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: resolvedBranchId,
        actorUserId: auth.userId,
        action: 'accounting.journal.updated',
        resourceType: 'GL_JOURNAL_ENTRY',
        resourceId: journalId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          entry_number: entry.entry_number,
          total_debit: validated.totalDebit,
          total_credit: validated.totalCredit,
        },
      });

      return (await this.loadJournalInTx(client, orgId, journalId))!;
    });
  }

  async deleteJournal(
    auth: AuthContext,
    journalId: string,
    correlationId?: string,
  ): Promise<{ deleted: true; id: string }> {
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
          message:
            'Hanya jurnal berstatus Draf (DRAFT) yang dapat dihapus. Gunakan fitur Balik Jurnal untuk jurnal yang sudah diposting.',
        });
      }

      await client.query(DELETE_JOURNAL_LINES_BY_ENTRY_SQL, [orgId, journalId]);
      await client.query(DELETE_JOURNAL_ENTRY_SQL, [journalId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: entry.branch_id ?? auth.activeBranchId ?? null,
        actorUserId: auth.userId,
        action: 'accounting.journal.deleted',
        resourceType: 'GL_JOURNAL_ENTRY',
        resourceId: journalId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          entry_number: entry.entry_number,
          description: entry.description,
        },
      });

      return { deleted: true, id: journalId };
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
      if (orig.source_type === 'REVERSAL') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Jurnal pembalik tidak dapat dibalik ulang.',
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

      const orgTimezone = await this.resolveOrgTimezoneInTx(client, orgId);
      const reversalDate = formatDateYmdInTimeZone(orgTimezone);
      const revPeriodId = await this.assertPeriodOpenForDateInTx(client, orgId, reversalDate, null);

      const seq = await this.sequences.nextInTx(client, {
        organizationId: orgId,
        branchId: null,
        documentType: GL_JOURNAL_DOC_TYPE,
        periodKey: reversalDate.slice(0, 7).replace('-', ''),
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

      // 1. Auto-post PAID / PARTIALLY_PAID / ISSUED invoices yang belum memiliki jurnal aktif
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

      // 2. Auto-post expenses yang belum memiliki jurnal aktif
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
    query: TrialBalanceQueryDto = {},
  ): Promise<TrialBalanceReportView | EnvelopedPayload<TrialBalanceReportView>> {
    const orgId = requireOrgContext(auth);
    const fromDate = query.from?.trim() || null;
    const toDate = query.to?.trim() || null;
    assertValidDateRange(fromDate, toDate);

    const fetchAll = query.all === 'true' || query.all === '1';

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const extraConds: string[] = [];
      const rowParams: unknown[] = [orgId, fromDate, toDate];

      if (query.account_type) {
        rowParams.push(query.account_type);
        extraConds.push(`a.account_type = $${rowParams.length}::"GlAccountType"`);
      }
      if (query.q?.trim()) {
        rowParams.push(`%${query.q.trim()}%`);
        const qIdx = rowParams.length;
        extraConds.push(`(a.code ILIKE $${qIdx} OR a.name ILIKE $${qIdx})`);
      }

      const rowsSql = buildTrialBalanceRowsSql(extraConds.join(' AND '));

      const { rows, meta } = await queryPaginatedRows<TrialBalanceRowView>(
        client,
        rowsSql,
        rowParams,
        fetchAll ? undefined : query.page,
        fetchAll ? undefined : query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: fetchAll ? 10000 : 1000 },
      );

      // Total debit/kredit & keseimbangan selalu dihitung lintas seluruh buku besar organisasi
      const totRes = await client.query<GetTrialBalanceQueryRow>(
        GET_TRIAL_BALANCE_SELECT_GL_JOURNAL_LINES_SQL,
        [orgId, fromDate, toDate],
      );

      const tot = totRes.rows[0] ?? {
        total_debit: '0.0000',
        total_credit: '0.0000',
        is_balanced: true,
      };

      const payload: TrialBalanceReportView = {
        from_date: fromDate,
        to_date: toDate,
        total_debit: tot.total_debit,
        total_credit: tot.total_credit,
        is_balanced: tot.is_balanced,
        rows,
      };

      return wrapOptionalPagination(payload, meta);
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
    assertValidDateRange(fromDate, toDate);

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
        const expr = isDebitNormal ? 'ql.debit - ql.credit' : 'ql.credit - ql.debit';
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

  async exportReportCsv(
    auth: AuthContext,
    params: { report: AccountingReportType; from?: string; to?: string; as_of?: string },
  ): Promise<{ filename: string; content: string }> {
    const orgId = requireOrgContext(auth);
    const orgTimezone = await this.prisma.withTenantTransaction(orgId, (client) =>
      this.resolveOrgTimezoneInTx(client, orgId),
    );
    const today = formatDateYmdInTimeZone(orgTimezone);

    if (params.report === 'trial-balance') {
      const tbRes = await this.getTrialBalance(auth, {
        from: params.from,
        to: params.to,
        all: 'true',
      });
      const tb = 'data' in tbRes ? tbRes.data : tbRes;
      const lines: string[] = [
        [
          'Kode Akun',
          'Nama Akun',
          'Tipe Akun',
          'Saldo Normal',
          'Total Debit',
          'Total Kredit',
          'Saldo Akhir',
        ]
          .map((c) => escapeCsvCell(c))
          .join(','),
      ];
      for (const r of tb.rows) {
        lines.push(
          [
            escapeCsvCell(r.account_code),
            escapeCsvCell(r.account_name),
            escapeCsvCell(r.account_type),
            escapeCsvCell(r.normal_balance),
            escapeCsvCell(r.total_debit, true),
            escapeCsvCell(r.total_credit, true),
            escapeCsvCell(r.ending_balance, true),
          ].join(','),
        );
      }
      lines.push(
        [
          escapeCsvCell('TOTAL'),
          escapeCsvCell(tb.is_balanced ? 'Seimbang' : 'Tidak Seimbang'),
          '',
          '',
          escapeCsvCell(tb.total_debit, true),
          escapeCsvCell(tb.total_credit, true),
          '',
        ].join(','),
      );
      const stamp = `${tb.from_date ?? 'awal'}_${tb.to_date ?? today}`;
      return {
        filename: `neraca-saldo-${stamp}.csv`,
        content: lines.join('\r\n'),
      };
    }

    if (params.report === 'profit-loss') {
      const pl = await this.getProfitLoss(auth, params.from, params.to);
      const lines: string[] = [
        ['Kategori', 'Kode Akun', 'Nama Akun', 'Jumlah'].map((c) => escapeCsvCell(c)).join(','),
      ];
      for (const r of pl.revenues) {
        lines.push(
          [
            escapeCsvCell('Pendapatan'),
            escapeCsvCell(r.account_code),
            escapeCsvCell(r.account_name),
            escapeCsvCell(r.amount, true),
          ].join(','),
        );
      }
      lines.push(
        [
          escapeCsvCell('Subtotal'),
          '',
          escapeCsvCell('Total Pendapatan'),
          escapeCsvCell(pl.total_revenue, true),
        ].join(','),
      );
      for (const e of pl.expenses) {
        lines.push(
          [
            escapeCsvCell('Beban'),
            escapeCsvCell(e.account_code),
            escapeCsvCell(e.account_name),
            escapeCsvCell(e.amount, true),
          ].join(','),
        );
      }
      lines.push(
        [
          escapeCsvCell('Subtotal'),
          '',
          escapeCsvCell('Total Beban'),
          escapeCsvCell(pl.total_expense, true),
        ].join(','),
      );
      lines.push(
        [
          escapeCsvCell('Ringkasan'),
          '',
          escapeCsvCell('Laba / Rugi Bersih'),
          escapeCsvCell(pl.net_income, true),
        ].join(','),
      );
      const stamp = `${pl.from_date ?? 'awal'}_${pl.to_date ?? today}`;
      return {
        filename: `laba-rugi-${stamp}.csv`,
        content: lines.join('\r\n'),
      };
    }

    const asOfDate = params.as_of?.trim() || params.to?.trim() || undefined;
    const bs = await this.getBalanceSheet(auth, asOfDate);
    const lines: string[] = [
      ['Kategori', 'Kode Akun', 'Nama Akun', 'Saldo'].map((c) => escapeCsvCell(c)).join(','),
    ];
    for (const a of bs.assets) {
      lines.push(
        [
          escapeCsvCell('Aset'),
          escapeCsvCell(a.account_code),
          escapeCsvCell(a.account_name),
          escapeCsvCell(a.balance, true),
        ].join(','),
      );
    }
    lines.push(
      [
        escapeCsvCell('Subtotal'),
        '',
        escapeCsvCell('Total Aset'),
        escapeCsvCell(bs.total_assets, true),
      ].join(','),
    );
    for (const l of bs.liabilities) {
      lines.push(
        [
          escapeCsvCell('Liabilitas'),
          escapeCsvCell(l.account_code),
          escapeCsvCell(l.account_name),
          escapeCsvCell(l.balance, true),
        ].join(','),
      );
    }
    lines.push(
      [
        escapeCsvCell('Subtotal'),
        '',
        escapeCsvCell('Total Liabilitas'),
        escapeCsvCell(bs.total_liabilities, true),
      ].join(','),
    );
    for (const eq of bs.equities) {
      lines.push(
        [
          escapeCsvCell('Ekuitas'),
          escapeCsvCell(eq.account_code),
          escapeCsvCell(eq.account_name),
          escapeCsvCell(eq.balance, true),
        ].join(','),
      );
    }
    lines.push(
      [
        escapeCsvCell('Ekuitas'),
        '',
        escapeCsvCell('Laba Ditahan (Periode Berjalan)'),
        escapeCsvCell(bs.retained_earnings, true),
      ].join(','),
    );
    lines.push(
      [
        escapeCsvCell('Subtotal'),
        '',
        escapeCsvCell('Total Ekuitas'),
        escapeCsvCell(bs.total_equity, true),
      ].join(','),
    );
    lines.push(
      [
        escapeCsvCell('Ringkasan'),
        '',
        escapeCsvCell(
          `Total Liabilitas + Ekuitas (${bs.is_balanced ? 'Seimbang' : 'Tidak Seimbang'})`,
        ),
        escapeCsvCell(bs.liabilities_plus_equity, true),
      ].join(','),
    );
    return {
      filename: `neraca-${bs.as_of_date ?? today}.csv`,
      content: lines.join('\r\n'),
    };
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
    const periodFilter = taxPeriod?.trim() || null;
    if (periodFilter && !EFAKTUR_TAX_PERIOD_REGEX.test(periodFilter)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Filter masa pajak harus berformat YYYY-MM dengan bulan 01 sampai 12.',
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<ListEfakturQueryRow>(
        client,
        LIST_EFAKTUR_SELECT_TAX_EFAKTUR_EXPORTS_SQL,
        [orgId, periodFilter],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );
      const items = rows.map((r) => ({
        ...r,
        invoice_number: r.invoice_number ?? null,
        exported_at: toIsoOrNull(r.exported_at),
        created_at: toIso(r.created_at),
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async listEligibleEfakturInvoices(
    auth: AuthContext,
    query: EligibleEfakturInvoicesQueryDto = {},
  ): Promise<{ items: EligibleEfakturInvoiceView[] }> {
    const orgId = requireOrgContext(auth);
    const search = query.q?.trim() ? `%${query.q.trim()}%` : null;
    const includeInvoiceId = query.include_invoice_id ?? null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const defaultTaxRate = await this.resolveOrgDefaultTaxRateInTx(client, orgId);
      const res = await client.query<EligibleEfakturInvoiceQueryRow>(
        LIST_ELIGIBLE_EFAKTUR_INVOICES_SQL,
        [orgId, search, includeInvoiceId, defaultTaxRate],
      );
      return {
        items: res.rows.map((r) => ({
          ...r,
          issued_at: toIso(r.issued_at),
        })),
      };
    });
  }

  async createEfaktur(
    auth: AuthContext,
    dto: CreateEfakturDto,
    correlationId?: string,
  ): Promise<TaxEfakturExportView> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const [orgTimezone, defaultTaxRate] = await Promise.all([
        this.resolveOrgTimezoneInTx(client, orgId),
        this.resolveOrgDefaultTaxRateInTx(client, orgId),
      ]);
      let branchId = dto.branch_id ?? auth.activeBranchId ?? null;
      let buyerName = dto.buyer_name?.trim() ?? '';
      let dppAmount = dto.dpp_amount ?? null;
      let ppnAmount = dto.ppn_amount ?? null;
      const defaultTaxPeriod = formatDateYmdInTimeZone(orgTimezone).slice(0, 7);
      let taxPeriod = dto.tax_period?.trim() || defaultTaxPeriod;

      if (dto.invoice_id) {
        const inv = await this.assertEligibleEfakturInvoiceInTx(
          client,
          orgId,
          dto.invoice_id,
          null,
          defaultTaxRate,
        );
        branchId = branchId ?? inv.branch_id;
        if (!buyerName) buyerName = inv.customer_name?.trim() || 'Pelanggan Umum';
        if (!dto.tax_period) taxPeriod = inv.tax_period;
        if (!dppAmount) dppAmount = inv.computed_dpp;
        if (!ppnAmount) ppnAmount = inv.computed_ppn;
      } else {
        if (!buyerName || !dppAmount) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Nama pembeli dan DPP wajib diisi jika faktur penjualan tidak dipilih.',
          });
        }
        if (ppnAmount === null) {
          const ppnCalc = await client.query<CreateEfakturQueryRow2>(
            CREATE_EFAKTUR_SELECT_RECORDS_SQL,
            [dppAmount, defaultTaxRate],
          );
          ppnAmount = ppnCalc.rows[0]!.ppn;
        }
      }

      const validatedBuyerName = this.validateEfakturBuyerName(buyerName);
      const validatedTaxPeriod = this.validateEfakturTaxPeriod(taxPeriod);
      const normalizedNpwp = this.normalizeAndValidateNpwp(dto.buyer_npwp);
      await this.assertEfakturAmountsValidInTx(client, dppAmount, ppnAmount);

      let serial: string;
      if (dto.faktur_serial_number?.trim()) {
        serial = this.validateNsfp(dto.faktur_serial_number);
      } else {
        const yy = validatedTaxPeriod.slice(2, 4);
        const randDigits = String(crypto.randomInt(10000000, 99999999));
        serial = `010.000-${yy}.${randDigits}`;
      }

      if (dto.branch_id) {
        await this.assertBranchBelongsToOrgInTx(client, orgId, dto.branch_id);
      }
      if (!branchId) {
        const bRes = await client.query<ListJournalsQueryRow>(CREATE_EFAKTUR_SELECT_BRANCHES_SQL, [
          orgId,
        ]);
        branchId = bRes.rows[0]?.id ?? null;
      }
      if (!branchId) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Cabang aktif diperlukan untuk menerbitkan catatan e-Faktur.',
        });
      }

      try {
        const ins = await client.query<ListEfakturQueryRow>(
          CREATE_EFAKTUR_INSERT_TAX_EFAKTUR_EXPORTS_SQL,
          [
            orgId,
            branchId,
            dto.invoice_id ?? null,
            serial,
            validatedBuyerName,
            normalizedNpwp,
            validatedTaxPeriod,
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
        this.rethrowEfakturUniqueViolation(err);
      }
    });
  }

  async updateEfaktur(
    auth: AuthContext,
    efakturId: string,
    dto: UpdateEfakturDto,
    correlationId?: string,
  ): Promise<TaxEfakturExportView> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<ListEfakturQueryRow>(LOCK_EFAKTUR_BY_ID_SQL, [
        efakturId,
        orgId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Data e-Faktur Pajak tidak ditemukan.',
        });
      }
      if (existing.status !== 'READY') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'e-Faktur yang sudah ditandai ekspor ke DJP terkunci dan tidak dapat diubah atau dihapus.',
          details: [
            {
              code: 'EFAKTUR_ALREADY_EXPORTED',
              field: 'status',
              message:
                'e-Faktur yang sudah ditandai ekspor ke DJP terkunci dan tidak dapat diubah atau dihapus.',
            },
          ],
        });
      }

      const nextInvoiceId =
        dto.invoice_id === undefined
          ? existing.invoice_id
          : dto.invoice_id === '' || dto.invoice_id === null
            ? null
            : dto.invoice_id;

      if (nextInvoiceId) {
        const defaultTaxRate = await this.resolveOrgDefaultTaxRateInTx(client, orgId);
        await this.assertEligibleEfakturInvoiceInTx(
          client,
          orgId,
          nextInvoiceId,
          efakturId,
          defaultTaxRate,
        );
      }

      const nextSerial =
        dto.faktur_serial_number !== undefined && dto.faktur_serial_number.trim() !== ''
          ? this.validateNsfp(dto.faktur_serial_number)
          : existing.faktur_serial_number;

      const nextBuyerName = this.validateEfakturBuyerName(
        dto.buyer_name !== undefined ? dto.buyer_name : existing.buyer_name,
      );

      const nextBuyerNpwp =
        dto.buyer_npwp === undefined
          ? existing.buyer_npwp
          : this.normalizeAndValidateNpwp(dto.buyer_npwp);

      const nextTaxPeriod = this.validateEfakturTaxPeriod(
        dto.tax_period !== undefined ? dto.tax_period : existing.tax_period,
      );

      const nextDpp = dto.dpp_amount !== undefined ? dto.dpp_amount : existing.dpp_amount;
      const nextPpn = dto.ppn_amount !== undefined ? dto.ppn_amount : existing.ppn_amount;
      await this.assertEfakturAmountsValidInTx(client, nextDpp, nextPpn);

      try {
        const upd = await client.query<ListEfakturQueryRow>(UPDATE_EFAKTUR_SQL, [
          efakturId,
          orgId,
          nextInvoiceId,
          nextSerial,
          nextBuyerName,
          nextBuyerNpwp,
          nextTaxPeriod,
          nextDpp,
          nextPpn,
        ]);
        const row = upd.rows[0]!;

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: row.branch_id,
          actorUserId: auth.userId,
          action: 'accounting.efaktur.updated',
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
        this.rethrowEfakturUniqueViolation(err);
      }
    });
  }

  async deleteEfaktur(
    auth: AuthContext,
    efakturId: string,
    correlationId?: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<ListEfakturQueryRow>(LOCK_EFAKTUR_BY_ID_SQL, [
        efakturId,
        orgId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Data e-Faktur Pajak tidak ditemukan.',
        });
      }
      if (existing.status !== 'READY') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'e-Faktur yang sudah ditandai ekspor ke DJP terkunci dan tidak dapat diubah atau dihapus.',
          details: [
            {
              code: 'EFAKTUR_ALREADY_EXPORTED',
              field: 'status',
              message:
                'e-Faktur yang sudah ditandai ekspor ke DJP terkunci dan tidak dapat diubah atau dihapus.',
            },
          ],
        });
      }

      await client.query(DELETE_EFAKTUR_SQL, [efakturId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: existing.branch_id,
        actorUserId: auth.userId,
        action: 'accounting.efaktur.deleted',
        resourceType: 'TAX_EFAKTUR_EXPORT',
        resourceId: efakturId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          faktur_serial_number: existing.faktur_serial_number,
          tax_period: existing.tax_period,
        },
      });

      return { deleted: true, id: efakturId };
    });
  }

  async exportEfakturCsv(
    auth: AuthContext,
    taxPeriod?: string,
  ): Promise<{ filename: string; content: string }> {
    const orgId = requireOrgContext(auth);
    const periodFilter = taxPeriod?.trim() || null;
    if (periodFilter && !EFAKTUR_TAX_PERIOD_REGEX.test(periodFilter)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Filter masa pajak harus berformat YYYY-MM dengan bulan 01 sampai 12.',
      });
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const orgTimezone = await this.resolveOrgTimezoneInTx(client, orgId);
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

      const lines = [headers.map((h) => escapeCsvCell(h)).join(',')];
      for (const r of res.rows) {
        const [yearPart, monthPart] = r.tax_period.split('-');
        const [yyyy, mm, dd] = formatDateYmdInTimeZone(orgTimezone, r.created_at).split('-') as [
          string,
          string,
          string,
        ];
        const cleanNpwp = (r.buyer_npwp ?? '').replace(/\D/g, '') || '0000000000000000';
        const digits = r.faktur_serial_number.replace(/\D/g, '');
        const kdJenisTransaksi = digits.length === 16 ? digits.slice(0, 2) : '01';
        const fgPengganti = digits.length === 16 ? digits.slice(2, 3) : '0';
        const nomorFaktur =
          digits.length === 16 ? digits.slice(3) : digits || r.faktur_serial_number;

        const cols = [
          'FK',
          kdJenisTransaksi,
          fgPengganti,
          nomorFaktur,
          String(Number(monthPart ?? mm)),
          yearPart ?? yyyy,
          `${dd}/${mm}/${yyyy}`,
          cleanNpwp,
          r.buyer_name,
          '',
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
        lines.push(cols.map((c) => escapeCsvCell(c)).join(','));
      }

      const stamp = periodFilter ?? formatDateYmdInTimeZone(orgTimezone);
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
    if (periodFilter && !EFAKTUR_TAX_PERIOD_REGEX.test(periodFilter)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Filter masa pajak harus berformat YYYY-MM dengan bulan 01 sampai 12.',
      });
    }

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

  private async validateJournalPayloadInTx(
    client: PoolClient,
    orgId: string,
    payload: {
      branch_id?: string;
      period_id: string | null;
      entry_date: string;
      description: string;
      lines: CreateGlJournalLineDto[];
    },
  ): Promise<{ resolvedPeriodId: string | null; totalDebit: string; totalCredit: string }> {
    if (payload.description.length < 3) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Deskripsi jurnal wajib diisi minimal 3 karakter.',
      });
    }

    if (!payload.lines || payload.lines.length < 2) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Jurnal buku besar wajib memiliki minimal 2 baris akun.',
      });
    }

    if (payload.branch_id) {
      await this.assertBranchBelongsToOrgInTx(client, orgId, payload.branch_id);
    }

    const resolvedPeriodId = await this.assertPeriodOpenForDateInTx(
      client,
      orgId,
      payload.entry_date,
      payload.period_id,
    );

    const lineAccountIds = payload.lines.map((l) => l.account_id);
    const debits = payload.lines.map((l) => l.debit ?? '0');
    const credits = payload.lines.map((l) => l.credit ?? '0');

    const checkRes = await client.query<CreateJournalQueryRow>(CREATE_JOURNAL_WITH_UNNEST_SQL, [
      lineAccountIds,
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
    if (check.duplicate_opposite_accounts > 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_JOURNAL_LINE',
        message:
          'Akun yang sama tidak boleh dicatat pada sisi Debit dan Kredit sekaligus dalam satu jurnal.',
        details: [
          {
            code: 'DUPLICATE_OPPOSITE_ACCOUNT',
            field: 'lines',
            message:
              'Akun yang sama tidak boleh dicatat pada sisi Debit dan Kredit sekaligus dalam satu jurnal.',
          },
        ],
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

    const uniqueAccountIds = [...new Set(lineAccountIds)];
    const acctRes = await client.query<CreateJournalQueryRow2>(
      CREATE_JOURNAL_SELECT_GL_ACCOUNTS_SQL,
      [orgId, uniqueAccountIds],
    );
    if (Number(acctRes.rows[0]?.count ?? 0) !== uniqueAccountIds.length) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Satu atau lebih akun buku besar tidak ditemukan atau tidak aktif.',
      });
    }

    return {
      resolvedPeriodId,
      totalDebit: check.total_debit,
      totalCredit: check.total_credit,
    };
  }

  private async assertBranchBelongsToOrgInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
  ): Promise<void> {
    const res = await client.query<ListJournalsQueryRow>(CHECK_BRANCH_BELONGS_TO_ORG_SQL, [
      branchId,
      orgId,
    ]);
    if (!res.rows[0]) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Cabang yang dipilih tidak ditemukan pada organisasi ini.',
      });
    }
  }

  private validateEfakturBuyerName(raw: string): string {
    const trimmed = raw.trim();
    if (trimmed.length < 2) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Nama pembeli wajib diisi minimal 2 karakter.',
      });
    }
    return trimmed;
  }

  private validateEfakturTaxPeriod(raw: string): string {
    const trimmed = raw.trim();
    if (!EFAKTUR_TAX_PERIOD_REGEX.test(trimmed)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Masa pajak harus berformat YYYY-MM dengan bulan 01 sampai 12.',
      });
    }
    return trimmed;
  }

  private normalizeAndValidateNpwp(raw?: string | null): string | null {
    if (raw === undefined || raw === null || raw.trim() === '') {
      return null;
    }
    const stripped = raw.replace(/[.\-\s]/g, '');
    if (!EFAKTUR_NPWP_DIGITS_REGEX.test(stripped)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'NPWP / NIK pembeli harus terdiri dari 15 atau 16 digit angka.',
        details: [
          {
            code: 'INVALID_NPWP',
            field: 'buyer_npwp',
            message: 'NPWP / NIK pembeli harus terdiri dari 15 atau 16 digit angka.',
          },
        ],
      });
    }
    return stripped;
  }

  private validateNsfp(raw: string): string {
    const trimmed = raw.trim();
    if (!EFAKTUR_NSFP_REGEX.test(trimmed)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message:
          'Format Nomor Seri Faktur Pajak (NSFP) harus 010.000-YY.XXXXXXXX atau 16 digit angka.',
        details: [
          {
            code: 'INVALID_NSFP',
            field: 'faktur_serial_number',
            message:
              'Format Nomor Seri Faktur Pajak (NSFP) harus 010.000-YY.XXXXXXXX atau 16 digit angka.',
          },
        ],
      });
    }
    const d = trimmed.replace(/\D/g, '');
    return `${d.slice(0, 3)}.${d.slice(3, 6)}-${d.slice(6, 8)}.${d.slice(8, 16)}`;
  }

  private async assertEfakturAmountsValidInTx(
    client: PoolClient,
    dppAmount: string,
    ppnAmount: string,
  ): Promise<void> {
    const check = await client.query<EfakturAmountCheckRow>(CHECK_EFAKTUR_AMOUNTS_SQL, [
      dppAmount,
      ppnAmount,
    ]);
    const row = check.rows[0];
    if (!row?.dpp_positive) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Nilai DPP harus lebih besar dari 0.',
      });
    }
    if (!row.ppn_valid) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Nilai PPN harus bernilai 0 atau positif dan tidak melebihi DPP.',
      });
    }
  }

  private async resolveOrgTimezoneInTx(client: PoolClient, orgId: string): Promise<string> {
    const res = await client.query<{ timezone: string }>(FIND_ORG_TIMEZONE_SQL, [orgId]);
    return res.rows[0]?.timezone || 'Asia/Jakarta';
  }

  private async resolveOrgDefaultTaxRateInTx(client: PoolClient, orgId: string): Promise<string> {
    const res = await client.query<{ rate_percent: string }>(FIND_ORG_DEFAULT_TAX_RATE_SQL, [
      orgId,
    ]);
    const rate = res.rows[0]?.rate_percent;
    if (rate !== undefined && Number.isFinite(Number(rate)) && Number(rate) >= 0) {
      return rate;
    }
    return '11';
  }

  private async assertEligibleEfakturInvoiceInTx(
    client: PoolClient,
    orgId: string,
    invoiceId: string,
    excludeEfakturId: string | null,
    defaultTaxRate: string,
  ): Promise<CreateEfakturQueryRow> {
    const invRes = await client.query<CreateEfakturQueryRow>(CREATE_EFAKTUR_SELECT_INVOICES_SQL, [
      invoiceId,
      orgId,
      defaultTaxRate,
    ]);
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

    const dupRes = await client.query<ListJournalsQueryRow>(CHECK_EFAKTUR_INVOICE_DUPLICATE_SQL, [
      orgId,
      invoiceId,
      excludeEfakturId,
    ]);
    if (dupRes.rows[0]) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: 'Faktur penjualan ini sudah memiliki e-Faktur Pajak.',
      });
    }

    return inv;
  }

  private rethrowEfakturUniqueViolation(err: unknown): never {
    if (isPgUniqueViolation(err, 'uq_tax_efaktur_exports_org_invoice')) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: 'Faktur penjualan ini sudah memiliki e-Faktur Pajak.',
      });
    }
    if (isPgUniqueViolation(err)) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: 'Nomor Seri Faktur Pajak sudah digunakan.',
      });
    }
    throw err;
  }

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
