export const ACCOUNT_CODE_ADVISORY_LOCK_SQL = `SELECT pg_advisory_xact_lock(hashtext('gl-account-code:' || $1))`;

export const LIST_ACCOUNT_CODES_FOR_ORG_SQL = `SELECT code, account_type::text AS account_type
         FROM gl_accounts
         WHERE organization_id = $1
         ORDER BY code ASC`;

export const CREATE_ACCOUNT_INSERT_GL_ACCOUNTS_SQL = `INSERT INTO gl_accounts (
             id, organization_id, code, name, account_type, normal_balance,
             parent_account_id, is_system, is_active, created_at, updated_at
           )
           VALUES (
             gen_random_uuid(), $1, $2, $3, $4::"GlAccountType", $5,
             $6, false, true, NOW(), NOW()
           )
           RETURNING id, organization_id, code, name, account_type::text AS account_type,
                     normal_balance, parent_account_id, is_system, is_active,
                     created_at, updated_at`;

export const FIND_GL_PARENT_ACCOUNT_SQL = `SELECT id, is_active
         FROM gl_accounts
         WHERE id = $1 AND organization_id = $2
         LIMIT 1`;

export const LOCK_GL_ACCOUNT_BY_ID_SQL = `SELECT id, organization_id, code, name, account_type::text AS account_type,
                normal_balance, parent_account_id, is_system, is_active,
                created_at, updated_at
         FROM gl_accounts
         WHERE id = $1 AND organization_id = $2
         FOR UPDATE`;

export const UPDATE_GL_ACCOUNT_SQL = `UPDATE gl_accounts
         SET name = $3,
             is_active = $4,
             updated_at = NOW()
         WHERE id = $1 AND organization_id = $2
         RETURNING id, organization_id, code, name, account_type::text AS account_type,
                   normal_balance, parent_account_id, is_system, is_active,
                   created_at, updated_at`;

export const CHECK_GL_ACCOUNT_USAGE_SQL = `SELECT
           EXISTS(
             SELECT 1 FROM gl_journal_lines
             WHERE organization_id = $1 AND account_id = $2
           ) AS used_in_journals,
           EXISTS(
             SELECT 1 FROM expenses
             WHERE organization_id = $1 AND coa_account_id = $2
           ) AS used_in_expenses,
           EXISTS(
             SELECT 1 FROM gl_accounts
             WHERE organization_id = $1 AND parent_account_id = $2
           ) AS used_as_parent`;

export const DELETE_GL_ACCOUNT_SQL = `DELETE FROM gl_accounts
         WHERE id = $1 AND organization_id = $2`;

export const LIST_PERIODS_SELECT_GL_PERIODS_SQL = `SELECT id, organization_id, period_code, starts_on, ends_on,
                status::text AS status, closed_at, closed_by_user_id, created_at
         FROM gl_periods
         WHERE organization_id = $1
         ORDER BY starts_on DESC
         LIMIT 120`;

export function buildListPeriodsSql(whereClause: string): string {
  return `SELECT id, organization_id, period_code, starts_on, ends_on,
                status::text AS status, closed_at, closed_by_user_id, created_at
         FROM gl_periods
         WHERE ${whereClause}
         ORDER BY starts_on DESC
         LIMIT 120`;
}

export const CREATE_PERIOD_SELECT_RECORDS_SQL = `SELECT ($2::date >= $1::date) AS ok`;

export const CREATE_PERIOD_INSERT_GL_PERIODS_SQL = `INSERT INTO gl_periods (
             id, organization_id, period_code, starts_on, ends_on, status, created_at
           )
           VALUES (gen_random_uuid(), $1, $2, $3::date, $4::date, 'OPEN'::"GlPeriodStatus", NOW())
           RETURNING id, organization_id, period_code, starts_on, ends_on,
                     status::text AS status, closed_at, closed_by_user_id, created_at`;

export const CLOSE_PERIOD_SELECT_GL_PERIODS_SQL = `SELECT id, status::text AS status, period_code
         FROM gl_periods
         WHERE id = $1 AND organization_id = $2
         FOR UPDATE`;

export const CLOSE_PERIOD_UPDATE_GL_PERIODS_SQL = `UPDATE gl_periods
         SET status = 'CLOSED'::"GlPeriodStatus",
             closed_at = NOW(),
             closed_by_user_id = $3
         WHERE id = $1 AND organization_id = $2
         RETURNING id, organization_id, period_code, starts_on, ends_on,
                   status::text AS status, closed_at, closed_by_user_id, created_at`;

export const CHECK_BRANCH_BELONGS_TO_ORG_SQL = `SELECT id
         FROM branches
         WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
         LIMIT 1`;

export const CREATE_JOURNAL_WITH_UNNEST_SQL = `WITH rows AS (
           SELECT a::uuid AS account_id, d::numeric(20,4) AS debit, c::numeric(20,4) AS credit
           FROM unnest($1::uuid[], $2::text[], $3::text[]) AS t(a, d, c)
         ),
         opposite_accounts AS (
           SELECT account_id
           FROM rows
           GROUP BY account_id
           HAVING BOOL_OR(debit > 0) AND BOOL_OR(credit > 0)
         )
         SELECT
           COALESCE(SUM(debit), 0)::numeric(20,4)::text AS total_debit,
           COALESCE(SUM(credit), 0)::numeric(20,4)::text AS total_credit,
           (COALESCE(SUM(debit), 0) = COALESCE(SUM(credit), 0) AND COALESCE(SUM(debit), 0) > 0) AS is_balanced,
           COUNT(*) FILTER (
             WHERE debit < 0 OR credit < 0
                OR (debit = 0 AND credit = 0)
                OR (debit > 0 AND credit > 0)
           )::int AS invalid_lines,
           (SELECT COUNT(*)::int FROM opposite_accounts) AS duplicate_opposite_accounts
         FROM rows`;

export const CREATE_JOURNAL_SELECT_GL_ACCOUNTS_SQL = `SELECT COUNT(*)::text AS count
         FROM gl_accounts
         WHERE organization_id = $1 AND id = ANY($2::uuid[]) AND is_active = true`;

export const CREATE_JOURNAL_INSERT_GL_JOURNAL_ENTRIES_SQL = `INSERT INTO gl_journal_entries (
           id, organization_id, branch_id, period_id, entry_number, entry_date,
           description, source_type, source_id, status, total_debit, total_credit,
           created_by_user_id, created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, $3, $4, $5::date,
           $6, $7, $8, 'DRAFT'::"GlJournalStatus", $9::numeric(20,4), $10::numeric(20,4),
           $11, NOW(), NOW()
         )
         RETURNING id`;

export const CREATE_JOURNAL_INSERT_GL_JOURNAL_LINES_SQL = `INSERT INTO gl_journal_lines (
             id, organization_id, journal_entry_id, account_id, line_no, memo, debit, credit
           )
           VALUES (
             gen_random_uuid(), $1, $2, $3, $4, $5, $6::numeric(20,4), $7::numeric(20,4)
           )`;

export const UPDATE_JOURNAL_ENTRY_SQL = `UPDATE gl_journal_entries
         SET branch_id = $3,
             period_id = $4,
             entry_date = $5::date,
             description = $6,
             total_debit = $7::numeric(20,4),
             total_credit = $8::numeric(20,4),
             updated_at = NOW()
         WHERE id = $1 AND organization_id = $2`;

export const DELETE_JOURNAL_LINES_BY_ENTRY_SQL = `DELETE FROM gl_journal_lines
         WHERE organization_id = $1 AND journal_entry_id = $2`;

export const DELETE_JOURNAL_ENTRY_SQL = `DELETE FROM gl_journal_entries
         WHERE id = $1 AND organization_id = $2`;

export const POST_JOURNAL_SELECT_GL_JOURNAL_ENTRIES_SQL = `SELECT id, branch_id, period_id, entry_number, entry_date, description, status::text AS status
         FROM gl_journal_entries
         WHERE id = $1 AND organization_id = $2
         FOR UPDATE`;

export const POST_JOURNAL_SELECT_GL_JOURNAL_LINES_SQL = `SELECT
           COUNT(*)::int AS line_count,
           COALESCE(SUM(debit), 0)::numeric(20,4)::text AS total_debit,
           COALESCE(SUM(credit), 0)::numeric(20,4)::text AS total_credit,
           (COALESCE(SUM(debit), 0) = COALESCE(SUM(credit), 0) AND COALESCE(SUM(debit), 0) > 0) AS is_balanced
         FROM gl_journal_lines
         WHERE organization_id = $1 AND journal_entry_id = $2`;

export const POST_JOURNAL_UPDATE_GL_JOURNAL_ENTRIES_SQL = `UPDATE gl_journal_entries
         SET status = 'POSTED'::"GlJournalStatus",
             period_id = COALESCE(period_id, $3),
             total_debit = $4::numeric(20,4),
             total_credit = $5::numeric(20,4),
             posted_by_user_id = $6,
             posted_at = NOW(),
             updated_at = NOW()
         WHERE id = $1 AND organization_id = $2`;

export const REVERSE_JOURNAL_SELECT_GL_JOURNAL_ENTRIES_SQL = `SELECT id, branch_id, period_id, entry_number, entry_date, description,
                source_type, status::text AS status, total_debit::text, total_credit::text
         FROM gl_journal_entries
         WHERE id = $1 AND organization_id = $2
         FOR UPDATE`;

export const REVERSE_JOURNAL_SELECT_GL_JOURNAL_LINES_SQL = `SELECT account_id, line_no, memo, debit::text, credit::text
         FROM gl_journal_lines
         WHERE organization_id = $1 AND journal_entry_id = $2
         ORDER BY line_no ASC`;

export const REVERSE_JOURNAL_INSERT_GL_JOURNAL_ENTRIES_SQL = `INSERT INTO gl_journal_entries (
           id, organization_id, branch_id, period_id, entry_number, entry_date,
           description, source_type, source_id, status, total_debit, total_credit,
           created_by_user_id, posted_by_user_id, posted_at, created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, $3, $4, $5::date,
           $6, 'REVERSAL', $7, 'POSTED'::"GlJournalStatus", $8::numeric(20,4), $9::numeric(20,4),
           $10, $10, NOW(), NOW(), NOW()
         )
         RETURNING id`;

export const REVERSE_JOURNAL_UPDATE_GL_JOURNAL_ENTRIES_SQL = `UPDATE gl_journal_entries
         SET status = 'REVERSED'::"GlJournalStatus",
             reversed_by_entry_id = $3,
             updated_at = NOW()
         WHERE id = $1 AND organization_id = $2`;

export const AUTO_POST_ADVISORY_LOCK_SQL = `SELECT pg_advisory_xact_lock(hashtext('gl-autopost:' || $1))`;

export const AUTO_POST_INVOICES_SELECT_GL_ACCOUNTS_SQL = `SELECT id, code FROM gl_accounts
         WHERE organization_id = $1 AND code IN ('1101', '1103', '2102', '4101', '5201')`;

export const AUTO_POST_INVOICES_SELECT_INVOICES_SQL = `SELECT
           i.id,
           i.branch_id,
           i.invoice_number,
           i.status::text AS status,
           COALESCE(i.issued_at::date, i.created_at::date) AS entry_date,
           i.grand_total::numeric(20,4)::text AS grand_total,
           i.tax_total::numeric(20,4)::text AS tax_total,
           (i.grand_total - i.tax_total)::numeric(20,4)::text AS net_revenue,
           CASE
             WHEN i.status = 'PAID'::"InvoiceStatus" THEN i.grand_total::numeric(20,4)
             WHEN i.status = 'PARTIALLY_PAID'::"InvoiceStatus" THEN LEAST(GREATEST(i.amount_paid, 0), i.grand_total)::numeric(20,4)
             ELSE 0::numeric(20,4)
           END::text AS cash_debit,
           CASE
             WHEN i.status = 'PAID'::"InvoiceStatus" THEN 0::numeric(20,4)
             WHEN i.status = 'PARTIALLY_PAID'::"InvoiceStatus" THEN (i.grand_total - LEAST(GREATEST(i.amount_paid, 0), i.grand_total))::numeric(20,4)
             ELSE i.grand_total::numeric(20,4)
           END::text AS ar_debit,
           (
             CASE
               WHEN i.status = 'PAID'::"InvoiceStatus" THEN i.grand_total
               WHEN i.status = 'PARTIALLY_PAID'::"InvoiceStatus" THEN LEAST(GREATEST(i.amount_paid, 0), i.grand_total)
               ELSE 0
             END > 0
           ) AS has_cash_debit,
           (
             CASE
               WHEN i.status = 'PAID'::"InvoiceStatus" THEN 0
               WHEN i.status = 'PARTIALLY_PAID'::"InvoiceStatus" THEN (i.grand_total - LEAST(GREATEST(i.amount_paid, 0), i.grand_total))
               ELSE i.grand_total
             END > 0
           ) AS has_ar_debit,
           (i.tax_total > 0) AS has_tax,
           ((i.grand_total - i.tax_total) > 0) AS has_revenue
         FROM invoices i
         WHERE i.organization_id = $1
           AND i.status IN ('PAID', 'PARTIALLY_PAID', 'ISSUED')
           AND i.grand_total > 0
           AND NOT EXISTS (
             SELECT 1 FROM gl_journal_entries ge
             WHERE ge.organization_id = i.organization_id
               AND ge.source_type = 'INVOICE'
               AND ge.source_id = i.id::text
               AND ge.status <> 'REVERSED'::"GlJournalStatus"
           )
         ORDER BY i.created_at ASC
         LIMIT 200
         FOR SHARE OF i`;

export const AUTO_POST_INVOICES_INSERT_GL_JOURNAL_ENTRIES_SQL = `INSERT INTO gl_journal_entries (
             id, organization_id, branch_id, period_id, entry_number, entry_date, description,
             source_type, source_id, status, total_debit, total_credit,
             created_by_user_id, posted_by_user_id, posted_at, created_at, updated_at
           )
           VALUES (
             gen_random_uuid(), $1, $2, $9, $3, $4::date, $5,
             'INVOICE', $6, 'POSTED'::"GlJournalStatus", $7::numeric(20,4), $7::numeric(20,4),
             $8, $8, NOW(), NOW(), NOW()
           )
           RETURNING id`;

export const AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_SQL = `INSERT INTO gl_journal_lines (
             id, organization_id, journal_entry_id, account_id, line_no, memo, debit, credit
           )
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::numeric(20,4), 0)`;

export const AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_2_SQL = `INSERT INTO gl_journal_lines (
               id, organization_id, journal_entry_id, account_id, line_no, memo, debit, credit
             )
             VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 0, $6::numeric(20,4))`;

export const AUTO_POST_INVOICES_SELECT_EXPENSES_SQL = `SELECT e.id, e.branch_id, e.coa_account_id, ga.id AS resolved_coa_account_id,
                e.category, e.description,
                e.amount::numeric(20,4)::text AS amount, e.incurred_date
         FROM expenses e
         LEFT JOIN gl_accounts ga
           ON ga.id = e.coa_account_id
          AND ga.organization_id = e.organization_id
          AND ga.is_active = true
         WHERE e.organization_id = $1
           AND e.amount > 0
           AND NOT EXISTS (
             SELECT 1 FROM gl_journal_entries ge
             WHERE ge.organization_id = e.organization_id
               AND ge.source_type = 'EXPENSE'
               AND ge.source_id = e.id::text
               AND ge.status <> 'REVERSED'::"GlJournalStatus"
           )
         ORDER BY e.incurred_date ASC
         LIMIT 200
         FOR SHARE OF e`;

export const AUTO_POST_INVOICES_INSERT_GL_JOURNAL_ENTRIES_2_SQL = `INSERT INTO gl_journal_entries (
             id, organization_id, branch_id, period_id, entry_number, entry_date, description,
             source_type, source_id, status, total_debit, total_credit,
             created_by_user_id, posted_by_user_id, posted_at, created_at, updated_at
           )
           VALUES (
             gen_random_uuid(), $1, $2, $9, $3, $4::date, $5,
             'EXPENSE', $6, 'POSTED'::"GlJournalStatus", $7::numeric(20,4), $7::numeric(20,4),
             $8, $8, NOW(), NOW(), NOW()
           )
           RETURNING id`;

export const AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_3_SQL = `INSERT INTO gl_journal_lines (
             id, organization_id, journal_entry_id, account_id, line_no, memo, debit, credit
           )
           VALUES (gen_random_uuid(), $1, $2, $3, 1, $4, $5::numeric(20,4), 0)`;

export const AUTO_POST_INVOICES_INSERT_GL_JOURNAL_LINES_4_SQL = `INSERT INTO gl_journal_lines (
             id, organization_id, journal_entry_id, account_id, line_no, memo, debit, credit
           )
           VALUES (gen_random_uuid(), $1, $2, $3, 2, $4, 0, $5::numeric(20,4))`;

export function buildTrialBalanceRowsSql(extraAccountWhereClause = ''): string {
  const extraFilter = extraAccountWhereClause ? ` AND ${extraAccountWhereClause}` : '';
  return `WITH qualifying_lines AS (
           SELECT l.account_id, l.debit, l.credit
           FROM gl_journal_lines l
           JOIN gl_journal_entries ge
             ON ge.id = l.journal_entry_id
            AND ge.organization_id = l.organization_id
           WHERE l.organization_id = $1
             AND ge.status IN ('POSTED', 'REVERSED')
             AND ($2::date IS NULL OR ge.entry_date >= $2::date)
             AND ($3::date IS NULL OR ge.entry_date <= $3::date)
         )
         SELECT
           a.id AS account_id,
           a.code AS account_code,
           a.name AS account_name,
           a.account_type::text AS account_type,
           a.normal_balance,
           COALESCE(SUM(ql.debit), 0)::numeric(20,4)::text AS total_debit,
           COALESCE(SUM(ql.credit), 0)::numeric(20,4)::text AS total_credit,
           (
             CASE
               WHEN a.normal_balance = 'DEBIT'
                 THEN COALESCE(SUM(ql.debit), 0) - COALESCE(SUM(ql.credit), 0)
               ELSE COALESCE(SUM(ql.credit), 0) - COALESCE(SUM(ql.debit), 0)
             END
           )::numeric(20,4)::text AS ending_balance
         FROM gl_accounts a
         LEFT JOIN qualifying_lines ql
           ON ql.account_id = a.id
         WHERE a.organization_id = $1${extraFilter}
         GROUP BY a.id, a.code, a.name, a.account_type, a.normal_balance, a.is_active
         HAVING a.is_active = true OR COUNT(ql.account_id) > 0
         ORDER BY a.code ASC`;
}

export const GET_TRIAL_BALANCE_SELECT_GL_JOURNAL_LINES_SQL = `SELECT
           COALESCE(SUM(l.debit), 0)::numeric(20,4)::text AS total_debit,
           COALESCE(SUM(l.credit), 0)::numeric(20,4)::text AS total_credit,
           (COALESCE(SUM(l.debit), 0) = COALESCE(SUM(l.credit), 0)) AS is_balanced
         FROM gl_journal_lines l
         JOIN gl_journal_entries ge
           ON ge.id = l.journal_entry_id AND ge.organization_id = l.organization_id
         WHERE l.organization_id = $1
           AND ge.status IN ('POSTED', 'REVERSED')
           AND ($2::date IS NULL OR ge.entry_date >= $2::date)
           AND ($3::date IS NULL OR ge.entry_date <= $3::date)`;

export const GET_PROFIT_LOSS_SELECT_GL_ACCOUNTS_SQL = `WITH qualifying_lines AS (
           SELECT l.account_id, l.debit, l.credit
           FROM gl_journal_lines l
           JOIN gl_journal_entries ge
             ON ge.id = l.journal_entry_id
            AND ge.organization_id = l.organization_id
           WHERE l.organization_id = $1
             AND ge.status IN ('POSTED', 'REVERSED')
             AND ($2::date IS NULL OR ge.entry_date >= $2::date)
             AND ($3::date IS NULL OR ge.entry_date <= $3::date)
         )
         SELECT
           a.id AS account_id,
           a.code AS account_code,
           a.name AS account_name,
           COALESCE(SUM(ql.credit - ql.debit), 0)::numeric(20,4)::text AS amount
         FROM gl_accounts a
         LEFT JOIN qualifying_lines ql
           ON ql.account_id = a.id
         WHERE a.organization_id = $1
           AND a.account_type = 'REVENUE'
         GROUP BY a.id, a.code, a.name, a.is_active
         HAVING a.is_active = true OR COUNT(ql.account_id) > 0
         ORDER BY a.code ASC`;

export const GET_PROFIT_LOSS_SELECT_GL_ACCOUNTS_2_SQL = `WITH qualifying_lines AS (
           SELECT l.account_id, l.debit, l.credit
           FROM gl_journal_lines l
           JOIN gl_journal_entries ge
             ON ge.id = l.journal_entry_id
            AND ge.organization_id = l.organization_id
           WHERE l.organization_id = $1
             AND ge.status IN ('POSTED', 'REVERSED')
             AND ($2::date IS NULL OR ge.entry_date >= $2::date)
             AND ($3::date IS NULL OR ge.entry_date <= $3::date)
         )
         SELECT
           a.id AS account_id,
           a.code AS account_code,
           a.name AS account_name,
           COALESCE(SUM(ql.debit - ql.credit), 0)::numeric(20,4)::text AS amount
         FROM gl_accounts a
         LEFT JOIN qualifying_lines ql
           ON ql.account_id = a.id
         WHERE a.organization_id = $1
           AND a.account_type = 'EXPENSE'
         GROUP BY a.id, a.code, a.name, a.is_active
         HAVING a.is_active = true OR COUNT(ql.account_id) > 0
         ORDER BY a.code ASC`;

export const GET_PROFIT_LOSS_WITH_GL_JOURNAL_LINES_SQL = `WITH agg AS (
           SELECT
             COALESCE(SUM(CASE WHEN a.account_type = 'REVENUE' THEN l.credit - l.debit ELSE 0 END), 0)::numeric(20,4) AS total_revenue,
             COALESCE(SUM(CASE WHEN a.account_type = 'EXPENSE' THEN l.debit - l.credit ELSE 0 END), 0)::numeric(20,4) AS total_expense
           FROM gl_journal_lines l
           JOIN gl_accounts a
             ON a.id = l.account_id AND a.organization_id = l.organization_id
           JOIN gl_journal_entries ge
             ON ge.id = l.journal_entry_id AND ge.organization_id = l.organization_id
           WHERE l.organization_id = $1
             AND ge.status IN ('POSTED', 'REVERSED')
             AND ($2::date IS NULL OR ge.entry_date >= $2::date)
             AND ($3::date IS NULL OR ge.entry_date <= $3::date)
         )
         SELECT
           total_revenue::text,
           total_expense::text,
           (total_revenue - total_expense)::numeric(20,4)::text AS net_income
         FROM agg`;

export const GET_BALANCE_SHEET_WITH_GL_JOURNAL_LINES_SQL = `WITH agg AS (
           SELECT
             COALESCE(SUM(CASE WHEN a.account_type = 'ASSET' THEN l.debit - l.credit ELSE 0 END), 0)::numeric(20,4) AS total_assets,
             COALESCE(SUM(CASE WHEN a.account_type = 'LIABILITY' THEN l.credit - l.debit ELSE 0 END), 0)::numeric(20,4) AS total_liabilities,
             COALESCE(SUM(CASE WHEN a.account_type = 'EQUITY' THEN l.credit - l.debit ELSE 0 END), 0)::numeric(20,4) AS base_equity,
             COALESCE(SUM(CASE WHEN a.account_type = 'REVENUE' THEN l.credit - l.debit ELSE 0 END), 0)::numeric(20,4)
             - COALESCE(SUM(CASE WHEN a.account_type = 'EXPENSE' THEN l.debit - l.credit ELSE 0 END), 0)::numeric(20,4) AS retained_earnings
           FROM gl_journal_lines l
           JOIN gl_accounts a
             ON a.id = l.account_id AND a.organization_id = l.organization_id
           JOIN gl_journal_entries ge
             ON ge.id = l.journal_entry_id AND ge.organization_id = l.organization_id
           WHERE l.organization_id = $1
             AND ge.status IN ('POSTED', 'REVERSED')
             AND ($2::date IS NULL OR ge.entry_date <= $2::date)
         )
         SELECT
           total_assets::text,
           total_liabilities::text,
           retained_earnings::text,
           (base_equity + retained_earnings)::numeric(20,4)::text AS total_equity,
           (total_liabilities + base_equity + retained_earnings)::numeric(20,4)::text AS liabilities_plus_equity,
           (total_assets = (total_liabilities + base_equity + retained_earnings)) AS is_balanced
         FROM agg`;

export const LIST_EFAKTUR_SELECT_TAX_EFAKTUR_EXPORTS_SQL = `SELECT te.id, te.organization_id, te.branch_id, te.invoice_id,
                i.invoice_number,
                te.faktur_serial_number,
                te.buyer_name, te.buyer_npwp, te.tax_period,
                te.dpp_amount::text, te.ppn_amount::text,
                te.status, te.created_by_user_id, te.exported_at, te.created_at
         FROM tax_efaktur_exports te
         LEFT JOIN invoices i
           ON i.id = te.invoice_id AND i.organization_id = te.organization_id
         WHERE te.organization_id = $1
           AND ($2::text IS NULL OR te.tax_period = $2)
         ORDER BY te.created_at DESC
         LIMIT 200`;

export const LOCK_EFAKTUR_BY_ID_SQL = `SELECT te.id, te.organization_id, te.branch_id, te.invoice_id,
                i.invoice_number,
                te.faktur_serial_number,
                te.buyer_name, te.buyer_npwp, te.tax_period,
                te.dpp_amount::text, te.ppn_amount::text,
                te.status, te.created_by_user_id, te.exported_at, te.created_at
         FROM tax_efaktur_exports te
         LEFT JOIN invoices i
           ON i.id = te.invoice_id AND i.organization_id = te.organization_id
         WHERE te.id = $1 AND te.organization_id = $2
         FOR UPDATE OF te`;

export const CHECK_EFAKTUR_INVOICE_DUPLICATE_SQL = `SELECT id
         FROM tax_efaktur_exports
         WHERE organization_id = $1
           AND invoice_id = $2
           AND ($3::uuid IS NULL OR id <> $3::uuid)
         LIMIT 1`;

export const CHECK_EFAKTUR_AMOUNTS_SQL = `SELECT
           ($1::numeric(20,4) > 0) AS dpp_positive,
           ($2::numeric(20,4) >= 0 AND $2::numeric(20,4) <= $1::numeric(20,4)) AS ppn_valid`;

export const FIND_ORG_TIMEZONE_SQL = `SELECT COALESCE(NULLIF(TRIM(timezone), ''), 'Asia/Jakarta') AS timezone
         FROM organizations
         WHERE id = $1
         LIMIT 1`;

export const FIND_ORG_DEFAULT_TAX_RATE_SQL = `SELECT rate_percent::text AS rate_percent
         FROM tax_rates
         WHERE organization_id = $1
           AND is_active = true
           AND (effective_from IS NULL OR effective_from <= CURRENT_DATE)
           AND (effective_until IS NULL OR effective_until >= CURRENT_DATE)
         ORDER BY
           CASE
             WHEN UPPER(code) LIKE '%PPN%' OR UPPER(name) LIKE '%PPN%' OR UPPER(code) LIKE '%VAT%' THEN 0
             ELSE 1
           END ASC,
           effective_from DESC,
           created_at ASC
         LIMIT 1`;

export const CREATE_EFAKTUR_SELECT_INVOICES_SQL = `SELECT
             i.id,
             i.branch_id,
             i.status::text AS status,
             c.full_name AS customer_name,
             TO_CHAR(
               (COALESCE(i.issued_at, i.created_at) AT TIME ZONE COALESCE(NULLIF(TRIM(o.timezone), ''), 'Asia/Jakarta')),
               'YYYY-MM'
             ) AS tax_period,
             CASE
               WHEN i.tax_total > 0 THEN GREATEST(i.subtotal - i.discount_total, 0)::numeric(20,4)::text
               ELSE ROUND(i.grand_total / (1 + ($3::numeric(10,4) / 100)), 4)::numeric(20,4)::text
             END AS computed_dpp,
             CASE
               WHEN i.tax_total > 0 THEN i.tax_total::numeric(20,4)::text
               ELSE (i.grand_total - ROUND(i.grand_total / (1 + ($3::numeric(10,4) / 100)), 4))::numeric(20,4)::text
             END AS computed_ppn
           FROM invoices i
           JOIN organizations o
             ON o.id = i.organization_id
           LEFT JOIN customers c
             ON c.id = i.customer_id AND c.organization_id = i.organization_id
           WHERE i.id = $1 AND i.organization_id = $2
           LIMIT 1`;

export const LIST_ELIGIBLE_EFAKTUR_INVOICES_SQL = `SELECT
           i.id,
           i.branch_id,
           i.invoice_number,
           i.status::text AS status,
           COALESCE(c.full_name, 'Pelanggan Umum') AS customer_name,
           TO_CHAR(
             (COALESCE(i.issued_at, i.created_at) AT TIME ZONE COALESCE(NULLIF(TRIM(o.timezone), ''), 'Asia/Jakarta')),
             'YYYY-MM'
           ) AS tax_period,
           i.grand_total::numeric(20,4)::text AS grand_total,
           CASE
             WHEN i.tax_total > 0 THEN GREATEST(i.subtotal - i.discount_total, 0)::numeric(20,4)::text
             ELSE ROUND(i.grand_total / (1 + ($4::numeric(10,4) / 100)), 4)::numeric(20,4)::text
           END AS computed_dpp,
           CASE
             WHEN i.tax_total > 0 THEN i.tax_total::numeric(20,4)::text
             ELSE (i.grand_total - ROUND(i.grand_total / (1 + ($4::numeric(10,4) / 100)), 4))::numeric(20,4)::text
           END AS computed_ppn,
           COALESCE(i.issued_at, i.created_at) AS issued_at
         FROM invoices i
         JOIN organizations o
           ON o.id = i.organization_id
         LEFT JOIN customers c
           ON c.id = i.customer_id AND c.organization_id = i.organization_id
         WHERE i.organization_id = $1
           AND i.status IN ('ISSUED', 'PARTIALLY_PAID', 'PAID')
           AND i.grand_total > 0
           AND (
             ($3::uuid IS NOT NULL AND i.id = $3::uuid)
             OR NOT EXISTS (
               SELECT 1 FROM tax_efaktur_exports te
               WHERE te.organization_id = i.organization_id
                 AND te.invoice_id = i.id
             )
           )
           AND (
             $2::text IS NULL
             OR i.invoice_number ILIKE $2
             OR COALESCE(c.full_name, '') ILIKE $2
           )
         ORDER BY COALESCE(i.issued_at, i.created_at) DESC
         LIMIT 50`;

export const CREATE_EFAKTUR_SELECT_RECORDS_SQL = `SELECT ROUND($1::numeric(20,4) * ($2::numeric(10,4) / 100), 4)::numeric(20,4)::text AS ppn`;

export const CREATE_EFAKTUR_SELECT_BRANCHES_SQL = `SELECT id FROM branches WHERE organization_id = $1 AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`;

export const CREATE_EFAKTUR_INSERT_TAX_EFAKTUR_EXPORTS_SQL = `INSERT INTO tax_efaktur_exports (
             id, organization_id, branch_id, invoice_id, faktur_serial_number,
             buyer_name, buyer_npwp, tax_period, dpp_amount, ppn_amount,
             status, created_by_user_id, created_at
           )
           VALUES (
             gen_random_uuid(), $1, $2, $3, $4,
             $5, $6, $7, $8::numeric(20,4), $9::numeric(20,4),
             'READY', $10, NOW()
           )
           RETURNING id, organization_id, branch_id, invoice_id, faktur_serial_number,
                     buyer_name, buyer_npwp, tax_period, dpp_amount::text, ppn_amount::text,
                     status, created_by_user_id, exported_at, created_at`;

export const UPDATE_EFAKTUR_SQL = `UPDATE tax_efaktur_exports
         SET invoice_id = $3,
             faktur_serial_number = $4,
             buyer_name = $5,
             buyer_npwp = $6,
             tax_period = $7,
             dpp_amount = $8::numeric(20,4),
             ppn_amount = $9::numeric(20,4)
         WHERE id = $1 AND organization_id = $2
         RETURNING id, organization_id, branch_id, invoice_id, faktur_serial_number,
                   buyer_name, buyer_npwp, tax_period, dpp_amount::text, ppn_amount::text,
                   status, created_by_user_id, exported_at, created_at`;

export const DELETE_EFAKTUR_SQL = `DELETE FROM tax_efaktur_exports
         WHERE id = $1 AND organization_id = $2`;

export const EXPORT_EFAKTUR_CSV_SELECT_TAX_EFAKTUR_EXPORTS_SQL = `SELECT id, invoice_id, faktur_serial_number, buyer_name, buyer_npwp,
                tax_period, ROUND(dpp_amount, 0)::text AS dpp_amount,
                ROUND(ppn_amount, 0)::text AS ppn_amount, created_at
         FROM tax_efaktur_exports
         WHERE organization_id = $1
           AND ($2::text IS NULL OR tax_period = $2)
         ORDER BY created_at ASC`;

export const EXPORT_EFAKTUR_CSV_UPDATE_TAX_EFAKTUR_EXPORTS_SQL = `UPDATE tax_efaktur_exports
           SET status = 'EXPORTED', exported_at = COALESCE(exported_at, NOW())
           WHERE organization_id = $1
             AND status = 'READY'
             AND ($2::text IS NULL OR tax_period = $2)`;

export const SEED_DEFAULT_ACCOUNTS_IN_TX_INSERT_GL_ACCOUNTS_SQL = `INSERT INTO gl_accounts (
           id, organization_id, code, name, account_type, normal_balance,
           is_system, is_active, created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, $3, $4::"GlAccountType", $5,
           true, true, NOW(), NOW()
         )
         ON CONFLICT (organization_id, code) DO NOTHING
         RETURNING id`;

export const ASSERT_PERIOD_OPEN_FOR_DATE_IN_TX_SELECT_GL_PERIODS_SQL = `SELECT id, status::text AS status,
                ($3::date >= starts_on AND $3::date <= ends_on) AS date_in_range
         FROM gl_periods
         WHERE id = $1 AND organization_id = $2
         LIMIT 1`;

export const ASSERT_PERIOD_CLOSED_COVERING_DATE_SQL = `SELECT id, status::text AS status
       FROM gl_periods
       WHERE organization_id = $1
         AND starts_on <= $2::date
         AND ends_on >= $2::date
         AND status <> 'OPEN'::"GlPeriodStatus"
       LIMIT 1`;

export const ASSERT_PERIOD_OPEN_FOR_DATE_IN_TX_SELECT_GL_PERIODS_2_SQL = `SELECT id, status::text AS status
       FROM gl_periods
       WHERE organization_id = $1
         AND starts_on <= $2::date
         AND ends_on >= $2::date
       ORDER BY created_at DESC
       LIMIT 1`;

export const LOAD_JOURNAL_IN_TX_SELECT_GL_JOURNAL_ENTRIES_SQL = `SELECT id, organization_id, branch_id, period_id, entry_number, entry_date,
              description, source_type, source_id, status::text AS status,
              total_debit::text, total_credit::text, reversed_by_entry_id,
              created_by_user_id, posted_by_user_id, posted_at, created_at, updated_at
       FROM gl_journal_entries
       WHERE id = $1 AND organization_id = $2
       LIMIT 1`;

export const LOAD_JOURNAL_IN_TX_SELECT_GL_JOURNAL_LINES_SQL = `SELECT l.id, l.journal_entry_id, l.account_id, a.code AS account_code,
              a.name AS account_name, a.account_type::text AS account_type,
              l.line_no, l.memo, l.debit::text, l.credit::text
       FROM gl_journal_lines l
       JOIN gl_accounts a
         ON a.id = l.account_id AND a.organization_id = l.organization_id
       WHERE l.organization_id = $1 AND l.journal_entry_id = $2
       ORDER BY l.line_no ASC`;

export function buildListJournalsSELECTGlJournalEntriesSql(whereClause: string): string {
  return `SELECT id FROM gl_journal_entries
         WHERE ${whereClause}
         ORDER BY entry_date DESC, created_at DESC
         LIMIT 100`;
}

export function buildGetBalanceSheetSELECTRECORDSSql(
  balanceExpr: string,
  accountType: string,
): string {
  return `WITH qualifying_lines AS (
             SELECT l.account_id, l.debit, l.credit
             FROM gl_journal_lines l
             JOIN gl_journal_entries ge
               ON ge.id = l.journal_entry_id
              AND ge.organization_id = l.organization_id
             WHERE l.organization_id = $1
               AND ge.status IN ('POSTED', 'REVERSED')
               AND ($2::date IS NULL OR ge.entry_date <= $2::date)
           )
           SELECT
             a.id AS account_id,
             a.code AS account_code,
             a.name AS account_name,
             COALESCE(SUM(${balanceExpr}), 0)::numeric(20,4)::text AS balance
           FROM gl_accounts a
           LEFT JOIN qualifying_lines ql
             ON ql.account_id = a.id
           WHERE a.organization_id = $1
             AND a.account_type = '${accountType}'
           GROUP BY a.id, a.code, a.name, a.is_active
           HAVING a.is_active = true OR COUNT(ql.account_id) > 0
           ORDER BY a.code ASC`;
}

export function buildListAccountsInTxSELECTGlAccountsSql(whereClause: string): string {
  return `SELECT id, organization_id, code, name, account_type::text AS account_type,
              normal_balance, parent_account_id, is_system, is_active,
              created_at, updated_at
       FROM gl_accounts
       WHERE ${whereClause}
       ORDER BY code ASC`;
}
