/**
 * Plain-language inventory and fixed-asset explanations shown beside the figures they describe.
 * Educational context for a fictional company, not accounting advice.
 */
export const INVENTORY_GUIDE = {
  inventoryVsFixedAssets: {
    title: 'Inventory vs. fixed assets',
    body:
      'Inventory is what the cafe buys to use up or sell soon: beans, milk, cups, pastries. Fixed assets are what it buys to keep using for years: the espresso machine, grinders, refrigerators, furniture. ' +
      'Both start on the balance sheet. Inventory becomes cost of goods sold as it is used; a fixed asset becomes expense gradually through depreciation.',
  },
  cogs: {
    title: 'Cost of goods sold',
    body:
      'Cost of goods sold (COGS) is what the ingredients and packaging in the drinks and food you sold actually cost. A delivery of beans is not an expense when it arrives; it is inventory. ' +
      'It becomes COGS when it is used. Recording it twice, once as an expense on purchase and again on use, would overstate costs, which is why purchases debit Inventory (1200), not an expense account.',
  },
  inventoryValuation: {
    title: 'Inventory valuation (weighted average)',
    body:
      'Prices change between deliveries, so each unit on the shelf may have cost a little differently. Weighted average cost blends them: after each delivery, the unit cost is total value on hand ÷ units on hand. ' +
      'Every bag used is charged at that average. It is simple, consistent and smooths out price swings. Ember & Oak counted stock and switched to this perpetual method on Sept 1, 2026; earlier months used a monthly estimate from sales.',
  },
  expensedSupplies: {
    title: 'Expensed supplies',
    body:
      'Cleaning chemicals are tracked here so they get reordered on time, but they are expensed when bought (6410 Cleaning supplies) rather than held as inventory. ' +
      'They are small, used continuously and not part of what is sold, so the extra bookkeeping would not change any decision. That is the materiality principle.',
  },
  straightLine: {
    title: 'Straight-line depreciation',
    body:
      'Straight-line spreads an asset’s depreciable cost (purchase cost minus salvage value) evenly across its useful life: the same expense every month. ' +
      'If an estimate changes, such as a longer useful life, the remaining book value is spread over the remaining months from then on; past months are not restated.',
  },
  usefulLife: {
    title: 'Useful life',
    body:
      'Useful life is how long the business expects to use an asset, not how long it could physically last. Commercial espresso machines are often 7 years, grinders and computers 3–5, furniture 7, leasehold improvements the remaining lease term. ' +
      'Salvage value is what you expect to recover at the end.',
  },
  accumulatedDepreciation: {
    title: 'Accumulated depreciation',
    body:
      'Accumulated depreciation is the running total of depreciation recorded on an asset since it went into service. It sits on the balance sheet as a contra-asset (1590) that reduces the asset’s cost. ' +
      'Each month-end entry debits Depreciation expense (6900) and credits Accumulated depreciation.',
  },
  bookValue: {
    title: 'Book value',
    body:
      'Book value = cost − accumulated depreciation. It is the accounting value of the asset, not its resale price. ' +
      'If you sold a grinder for more than its book value, the difference would be a gain; for less, a loss.',
  },
} as const;

export type InventoryGuideTopic = keyof typeof INVENTORY_GUIDE;
