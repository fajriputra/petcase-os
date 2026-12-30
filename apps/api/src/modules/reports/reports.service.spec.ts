import type { AuthContext } from '../../common/auth/auth.types';
import type { PrismaService } from '../../database/prisma.service';
import {
  EXPORT_CSV_SELECT_LAB_ORDERS_SQL,
  EXPORT_CSV_SELECT_STOREFRONT_ORDERS_SQL,
  SELECT_INVENTORY_VALUATION_SQL,
  SELECT_REPORTS_BY_BRANCH_SQL,
  SELECT_REPORTS_TOTALS_SQL,
  buildSelectInventoryValuationSql,
} from './reports.queries';
import { ReportsService } from './reports.service';

const mockAuth: AuthContext = {
  userId: '11111111-1111-4111-8111-111111111111',
  sessionId: '22222222-2222-4222-8222-222222222222',
  email: 'owner@klinik-demo.test',
  fullName: 'Owner Klinik',
  principalType: 'TENANT_STAFF',
  mfaVerified: true,
  transport: 'COOKIE',
  organizationId: '33333333-3333-4333-8333-333333333333',
  membershipId: '44444444-4444-4444-8444-444444444444',
  branchScopeMode: 'ALL_BRANCHES',
  allowedBranchIds: [],
  effectivePermissions: ['reports.read', 'reports.export'],
};

describe('Reports SQL & ReportsService', () => {
  it('enforces net credited revenue, non-expired reservations, and active status counts in BI overview SQL', () => {
    expect(SELECT_REPORTS_TOTALS_SQL).toContain(
      'GREATEST(0, COALESCE(amount_paid, 0) - COALESCE(amount_credited, 0))',
    );
    expect(SELECT_REPORTS_TOTALS_SQL).toContain('(expires_at IS NULL OR expires_at > NOW())');
    expect(SELECT_REPORTS_TOTALS_SQL).toContain('status <> \'VOIDED\'::"InvoiceStatus"');
    expect(SELECT_REPORTS_TOTALS_SQL).toContain('status <> \'VOIDED\'::"EncounterStatus"');
    expect(SELECT_REPORTS_TOTALS_SQL).toContain(
      'status <> \'CANCELLED\'::"StorefrontOrderStatus"',
    );
    expect(SELECT_REPORTS_TOTALS_SQL).toContain('status <> \'CANCELLED\'::"LabOrderStatus"');

    expect(SELECT_REPORTS_BY_BRANCH_SQL).toContain(
      'GREATEST(0, COALESCE(i.amount_paid, 0) - COALESCE(i.amount_credited, 0))',
    );
    expect(SELECT_REPORTS_BY_BRANCH_SQL).toContain('b.deleted_at IS NULL');
    expect(SELECT_REPORTS_BY_BRANCH_SQL).toContain('en.status <> \'VOIDED\'::"EncounterStatus"');
    expect(SELECT_REPORTS_BY_BRANCH_SQL).toContain(
      'so.status <> \'CANCELLED\'::"StorefrontOrderStatus"',
    );
    expect(SELECT_REPORTS_BY_BRANCH_SQL).toContain('lo.status <> \'CANCELLED\'::"LabOrderStatus"');
  });

  it('filters soft-deleted entities, excludes expired reservations, and removes hardcoded LIMIT 200 in inventory valuation SQL', () => {
    const dynamicSql = buildSelectInventoryValuationSql('sb.organization_id = $1');
    for (const sql of [SELECT_INVENTORY_VALUATION_SQL, dynamicSql]) {
      expect(sql).toContain('w.deleted_at IS NULL');
      expect(sql).toContain('p.deleted_at IS NULL');
      expect(sql).toContain('pv.deleted_at IS NULL');
      expect(sql).toContain('(sr.expires_at IS NULL OR sr.expires_at > NOW())');
      expect(sql).not.toMatch(/LIMIT\s+200/i);
    }
  });

  it('returns array data with meta.summary when getInventoryValuation is paginated', async () => {
    const sampleRow = {
      warehouse_id: '55555555-5555-4555-8555-555555555555',
      warehouse_name: 'Gudang Utama',
      product_variant_id: '66666666-6666-4666-8666-666666666666',
      sku: 'RC-1KG',
      product_name: 'Royal Canin — 1kg',
      base_unit: 'BAG',
      quantity_on_hand: '12.0000',
      quantity_reserved: '2.0000',
      quantity_available: '10.0000',
      unit_sell_price: '150000.0000',
      estimated_retail_value: '1800000.0000',
    };
    const sampleSummary = {
      total_sku_count: 250,
      total_quantity_on_hand: '1000.0000',
      total_quantity_reserved: '25.0000',
      total_quantity_available: '975.0000',
      total_retail_value: '125000000.0000',
    };

    const queryMock = jest
      .fn()
      .mockResolvedValueOnce({ rows: [{ total: 250 }] })
      .mockResolvedValueOnce({ rows: [sampleRow] })
      .mockResolvedValueOnce({ rows: [sampleSummary] });

    const prismaMock = {
      withTenantTransaction: jest.fn(
        async (_orgId: string, fn: (client: { query: typeof queryMock }) => Promise<unknown>) =>
          fn({ query: queryMock }),
      ),
    } as unknown as PrismaService;

    const service = new ReportsService(prismaMock);
    const result = await service.getInventoryValuation(mockAuth, undefined, {
      page: '2',
      page_size: '10',
      q: 'Royal',
    });

    expect(Array.isArray(result)).toBe(false);
    const enveloped = result as { data: unknown[]; meta: Record<string, unknown> };
    expect(enveloped.data).toEqual([sampleRow]);
    expect(enveloped.meta.total).toBe(250);
    expect(enveloped.meta.page).toBe(2);
    expect(enveloped.meta.summary).toEqual(sampleSummary);
  });

  it('forwards date range filters to lab and ecommerce CSV export queries', async () => {
    const executedCalls: Array<{ sql: string; params: unknown[] }> = [];
    const queryMock = jest.fn(async (sql: string, params: unknown[]) => {
      executedCalls.push({ sql, params });
      if (sql.includes('FROM organizations')) {
        return { rows: [{ currency_code: 'IDR', slug: 'klinik-demo', name: 'Klinik Demo' }] };
      }
      return { rows: [] };
    });

    const prismaMock = {
      withTenantTransaction: jest.fn(
        async (_orgId: string, fn: (client: { query: typeof queryMock }) => Promise<unknown>) =>
          fn({ query: queryMock }),
      ),
    } as unknown as PrismaService;

    const service = new ReportsService(prismaMock);
    await service.exportCsv(mockAuth, 'lab', {
      from: '2026-04-01',
      to: '2026-04-15',
      branch_id: '77777777-7777-4777-8777-777777777777',
    });
    await service.exportCsv(mockAuth, 'ecommerce', {
      from: '2026-04-01',
      to: '2026-04-15',
    });

    const labCall = executedCalls.find((c) => c.sql === EXPORT_CSV_SELECT_LAB_ORDERS_SQL);
    expect(labCall?.params[1]).toBe('77777777-7777-4777-8777-777777777777');
    expect(labCall?.params[3]).toBe('2026-04-01T00:00:00.000Z');
    expect(labCall?.params[4]).toBe('2026-04-15T23:59:59.999Z');

    const ecomCall = executedCalls.find((c) => c.sql === EXPORT_CSV_SELECT_STOREFRONT_ORDERS_SQL);
    expect(ecomCall?.params[3]).toBe('2026-04-01T00:00:00.000Z');
    expect(ecomCall?.params[4]).toBe('2026-04-15T23:59:59.999Z');
  });
});
