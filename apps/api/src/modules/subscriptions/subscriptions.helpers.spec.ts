import {
  computeUnusedActivePeriodCredit,
  parsePositiveMoneyAmount,
} from './subscriptions.helpers';

describe('subscriptions.helpers — computeUnusedActivePeriodCredit', () => {
  const DAY_MS = 86_400_000;

  it('uses settledCyclePrice instead of raised CMS plans.price_amount for monthly upgrades', () => {
    const start = new Date('2026-12-01T00:00:00.000Z');
    const end = new Date(start.getTime() + 30 * DAY_MS);
    const midpoint = start.getTime() + 15 * DAY_MS;

    // Tenant paid Rp 150.000/mo earlier, CMS later raised plan catalog price to Rp 300.000/mo
    const res = computeUnusedActivePeriodCredit({
      status: 'ACTIVE',
      periodStart: start,
      periodEnd: end,
      currentMonthlyPrice: 300_000,
      settledCyclePrice: 150_000,
      billingInterval: 'MONTHLY',
      planBillingInterval: 'MONTHLY',
      nowMs: midpoint,
    });

    expect(res.remainingDays).toBe(15);
    expect(res.creditNumeric).toBe(75_000);
  });

  it('uses settledCyclePrice cleanly for yearly subscriptions even after CMS price decrease/increase', () => {
    const start = new Date('2026-01-01T00:00:00.000Z');
    const end = new Date(start.getTime() + 365 * DAY_MS);
    const atDay200 = start.getTime() + 200 * DAY_MS; // 165 days remaining

    // Tenant paid Rp 1.500.000 for 1 year; CMS later changed monthly price to Rp 99.000
    const res = computeUnusedActivePeriodCredit({
      status: 'ACTIVE',
      periodStart: start,
      periodEnd: end,
      currentMonthlyPrice: 99_000,
      settledCyclePrice: 1_500_000,
      billingInterval: 'YEARLY',
      planBillingInterval: 'MONTHLY',
      nowMs: atDay200,
    });

    expect(res.remainingDays).toBe(165);
    expect(res.creditNumeric).toBe(Math.round((1_500_000 / 365) * 165));
  });

  it('falls back to currentMonthlyPrice when no settled checkout exists (direct activation)', () => {
    const start = new Date('2026-12-01T00:00:00.000Z');
    const end = new Date(start.getTime() + 30 * DAY_MS);
    const atDay10 = start.getTime() + 10 * DAY_MS; // 20 days remaining

    const res = computeUnusedActivePeriodCredit({
      status: 'ACTIVE',
      periodStart: start,
      periodEnd: end,
      currentMonthlyPrice: 240_000,
      settledCyclePrice: null,
      billingInterval: null,
      planBillingInterval: 'MONTHLY',
      nowMs: atDay10,
    });

    expect(res.remainingDays).toBe(20);
    expect(res.creditNumeric).toBe(160_000);
  });

  it('returns zero credit for TRIALING or expired periods', () => {
    const start = new Date('2026-12-01T00:00:00.000Z');
    const end = new Date(start.getTime() + 30 * DAY_MS);

    expect(
      computeUnusedActivePeriodCredit({
        status: 'TRIALING',
        periodStart: start,
        periodEnd: end,
        currentMonthlyPrice: 150_000,
        settledCyclePrice: 150_000,
        nowMs: start.getTime() + 5 * DAY_MS,
      }),
    ).toEqual({ creditNumeric: 0, remainingDays: 0 });

    expect(
      computeUnusedActivePeriodCredit({
        status: 'ACTIVE',
        periodStart: start,
        periodEnd: end,
        currentMonthlyPrice: 150_000,
        settledCyclePrice: 150_000,
        nowMs: end.getTime() + DAY_MS,
      }),
    ).toEqual({ creditNumeric: 0, remainingDays: 0 });
  });

  it('parses positive money amounts safely', () => {
    expect(parsePositiveMoneyAmount('150000.0000')).toBe(150_000);
    expect(parsePositiveMoneyAmount('0.0000')).toBeNull();
    expect(parsePositiveMoneyAmount('-100')).toBeNull();
    expect(parsePositiveMoneyAmount(null)).toBeNull();
  });
});
