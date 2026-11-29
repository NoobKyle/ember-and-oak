import { assetSeeds } from '../assets';
import { EMERGENCY_OWNER_CONTRIBUTION, INITIAL_OWNER_CONTRIBUTION_CENTS } from '../constants';
import type { BillBook } from './bills';
import type { LedgerBuilder } from './ledger';

/** Owner capital, lease deposit, buildout, equipment and pre-opening costs. */
export function simulateStartup(ledger: LedgerBuilder, bills: BillBook) {
  ledger.post({
    date: '2025-01-22', source: 'EQUITY', reference: 'OWNER-CAP-1',
    memo: 'Initial owner capital contribution – Tendai Moyo',
    lines: [
      { account: '1000', debit: INITIAL_OWNER_CONTRIBUTION_CENTS },
      { account: '3000', credit: INITIAL_OWNER_CONTRIBUTION_CENTS },
    ],
  });

  ledger.post({
    date: '2025-01-23', source: 'ADJUSTMENT', reference: 'REIMB-0001',
    memo: 'Reimburse owner: Texas Certificate of Formation filing fee (paid 1/14)',
    lines: [
      { account: '6850', debit: 300_00 },
      { account: '1000', credit: 300_00 },
    ],
  });

  bills.add({
    vendor: 'accountant', issueDate: '2025-01-20', amountCents: 1_200_00, account: '6850',
    description: 'Entity formation consult, chart of accounts and bookkeeping setup',
  });

  ledger.post({
    date: '2025-02-03', source: 'ADJUSTMENT', reference: 'LEASE-DEP',
    memo: 'Lease security deposit – Davis Street Properties (2 months base rent)',
    lines: [
      { account: '1400', debit: 8_500_00, vendor: 'landlord' },
      { account: '1000', credit: 8_500_00 },
    ],
  });

  // Permits and licenses, paid directly to the city/state.
  const permits: Array<[string, number, string]> = [
    ['2025-03-05', 1_450_00, 'City of Dallas building permit – interior finish-out'],
    ['2025-05-20', 180_00, 'Sign permit – blade sign'],
    ['2025-05-29', 935_00, 'Food establishment permit (annual)'],
    ['2025-05-29', 250_00, 'Certificate of occupancy fee'],
    ['2026-05-28', 935_00, 'Food establishment permit renewal'],
  ];
  for (const [date, amount, memo] of permits) {
    ledger.post({
      date, source: 'ADJUSTMENT', reference: 'PERMIT', memo,
      lines: [
        { account: '6800', debit: amount },
        { account: '1000', credit: amount },
      ],
    });
  }

  // Buildout progress billing: 30% / 40% / 30%.
  const buildout = assetSeeds.find((x) => x.assetTag === 'LH-001')!.costCents;
  const draws: Array<[string, number, string]> = [
    ['2025-03-20', 0.3, 'Progress billing 1 – demolition, rough plumbing and electrical'],
    ['2025-04-18', 0.4, 'Progress billing 2 – bar millwork, flooring, restroom'],
    ['2025-05-30', 0.3, 'Final billing – finishes, punch list, CO inspection'],
  ];
  let billed = 0;
  draws.forEach(([date, share, description], i) => {
    const amount = i === draws.length - 1 ? buildout - billed : Math.round(buildout * share);
    billed += amount;
    bills.add({ vendor: 'contractor', issueDate: date, amountCents: amount, account: '1530', description });
  });

  // Equipment & furniture lots from the restaurant supply dealer (COD).
  const lots = new Map<string, typeof assetSeeds>();
  for (const asset of assetSeeds) {
    if (!asset.lot) continue;
    lots.set(asset.lot, [...(lots.get(asset.lot) ?? []), asset]);
  }
  for (const [lot, assets] of lots) {
    const first = assets[0]!;
    const total = assets.reduce((s, x) => s + x.costCents, 0);
    if (first.vendor) {
      bills.add({
        vendor: first.vendor, issueDate: first.purchaseDate, amountCents: total, account: first.account,
        description: `Equipment purchase (${lot}): ${assets.map((x) => x.assetTag).join(', ')}`,
      });
    } else {
      // Bought online / by debit card: no AP.
      const byAccount = new Map<string, number>();
      for (const x of assets) byAccount.set(x.account, (byAccount.get(x.account) ?? 0) + x.costCents);
      ledger.post({
        date: first.purchaseDate, source: 'ADJUSTMENT', reference: `ASSET-${lot.toUpperCase()}`,
        memo: `Technology and security purchases: ${assets.map((x) => x.assetTag).join(', ')}`,
        lines: [
          ...[...byAccount].map(([account, amount]) => ({ account: account as (typeof assets)[number]['account'], debit: amount })),
          { account: '1000', credit: total },
        ],
      });
    }
  }

  bills.add({
    vendor: 'restaurantSupply', issueDate: '2025-05-27', amountCents: 3_400_00, account: '6960',
    description: 'Opening smallwares: pitchers, scales, tampers, knock boxes, ceramics, glassware',
  });
  bills.add({
    vendor: 'restaurantSupply', issueDate: '2026-06-15', amountCents: 420_00, account: '6960',
    description: 'Replacement ceramics and steaming pitchers',
  });

  bills.add({
    vendor: 'marketing', issueDate: '2025-05-28', amountCents: 3_200_00, account: '6500',
    description: 'Grand opening campaign: print, social ads, launch event',
  });

  ledger.post({
    date: EMERGENCY_OWNER_CONTRIBUTION.date, source: 'EQUITY', reference: 'OWNER-CAP-2',
    memo: 'Additional owner capital contribution to cover winter cash shortfall',
    lines: [
      { account: '1000', debit: EMERGENCY_OWNER_CONTRIBUTION.cents },
      { account: '3000', credit: EMERGENCY_OWNER_CONTRIBUTION.cents },
    ],
  });
}
