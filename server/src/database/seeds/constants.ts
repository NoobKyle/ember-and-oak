/**
 * Fixed parameters for the Ember & Oak business simulation.
 * Every seeded record derives from these values, so tune here rather than
 * editing individual numbers elsewhere.
 */

/** Data is generated up to and including this date, regardless of when the seed runs. */
export const AS_OF = '2026-11-27';

export const SOFT_OPEN = '2025-06-05';
export const GRAND_OPENING = '2025-06-07';

/** PRNG seed: same seed → same data on every run. */
export const RANDOM_SEED = 20250607;

// ── Taxes ────────────────────────────────────────────────────────────────
/** Dallas combined sales tax (6.25% state + 1% city + 1% DART). Whole-bean retail coffee is exempt. */
export const SALES_TAX_RATE = 0.0825;
export const FICA_RATE = 0.0765; // 6.2% social security + 1.45% medicare (each side)
export const FUTA_RATE = 0.006;
export const FUTA_WAGE_BASE_CENTS = 700_000;
export const TX_SUTA_RATE = 0.027; // new-employer rate
export const TX_SUTA_WAGE_BASE_CENTS = 900_000;

// ── Card processing ──────────────────────────────────────────────────────
export const CARD_FEE_RATE = 0.0265;
export const CARD_FEE_PER_TX_CENTS = 10;

// ── Sales model ──────────────────────────────────────────────────────────
/**
 * Target net sales (ex tax) per calendar month. The daily model distributes
 * these across open days using weekday factors, so actual totals land close
 * to — but not exactly on — these numbers.
 */
export const MONTHLY_NET_SALES_TARGET: Record<string, number> = {
  '2025-06': 30_500_00,
  '2025-07': 34_000_00,
  '2025-08': 34_500_00,
  '2025-09': 39_000_00,
  '2025-10': 42_500_00,
  '2025-11': 44_000_00,
  '2025-12': 48_500_00,
  '2026-01': 35_000_00, // post-holiday slump + ice storm
  '2026-02': 36_500_00,
  '2026-03': 43_500_00,
  '2026-04': 46_000_00,
  '2026-05': 47_500_00,
  '2026-06': 45_500_00,
  '2026-07': 44_000_00, // Dallas summer heat
  '2026-08': 43_000_00,
  '2026-09': 48_500_00, // catering partnership begins
  '2026-10': 51_500_00,
  '2026-11': 52_000_00,
};

/** Sunday = 0. */
export const WEEKDAY_FACTORS = [1.18, 0.82, 0.88, 0.92, 0.96, 1.08, 1.3];

/** Days with unusual traffic. 0 = closed. */
export const SPECIAL_DAYS: Record<string, number> = {
  '2025-06-05': 0.55, // soft open
  '2025-06-06': 0.65, // soft open
  '2025-06-07': 1.65, // grand opening
  '2025-07-04': 0.6,
  '2025-11-27': 0, // Thanksgiving
  '2025-11-28': 1.2,
  '2025-12-24': 0.65,
  '2025-12-25': 0,
  '2025-12-31': 0.8,
  '2026-01-01': 0.7,
  '2026-01-26': 0, // ice storm
  '2026-01-27': 0, // ice storm
  '2026-01-28': 0.45,
  '2026-07-04': 0.6,
  '2026-11-26': 0, // Thanksgiving
};

export const AVG_TICKET_CENTS = 835;
export const MENU_PRICE_INCREASE_DATE = '2026-04-01';
export const MENU_PRICE_INDEX_AFTER = 1.03; // ≈ +$0.25 per drink

export const DISCOUNT_RATE = 0.025; // loyalty + staff + comps, as share of gross
export const SALES_MIX = { beverage: 0.71, food: 0.23, retail: 0.06 };
export const DECEMBER_RETAIL_SHARE = 0.1; // gift bags of beans
export const CARD_SHARE = 0.92;

// ── Cost of goods (share of net sales at original menu prices) ───────────
export const COGS_RATIOS = {
  coffee: 0.085, // espresso, drip, retail beans, tea
  dairy: 0.062,
  food: 0.112,
  packaging: 0.03,
  beverageSupplies: 0.019,
};
export const DAIRY_PRICE_INCREASE_DATE = '2026-03-01';
export const DAIRY_PRICE_INCREASE = 1.08;

// ── Owner equity ─────────────────────────────────────────────────────────
export const INITIAL_OWNER_CONTRIBUTION_CENTS = 85_000_00;
export const EMERGENCY_OWNER_CONTRIBUTION = { date: '2026-02-12', cents: 15_000_00 };
export const OWNER_DISTRIBUTIONS: Array<{ from: string; to: string; cents: number }> = [
  { from: '2025-10', to: '2025-12', cents: 3_000_00 },
  // paused Jan–Apr 2026 to protect cash
  { from: '2026-05', to: '2026-11', cents: 3_000_00 },
];
