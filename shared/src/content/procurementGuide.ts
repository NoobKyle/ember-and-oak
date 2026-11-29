/**
 * Plain-language procurement explanations shown beside the figures they describe.
 * Educational context for a fictional company, not legal or accounting advice.
 */
export const PROCUREMENT_GUIDE = {
  procurement: {
    title: 'Procurement',
    body:
      'Procurement is how a business buys the goods and services it needs to run: choosing suppliers, agreeing prices, ordering, receiving and paying. ' +
      'For a cafe, it is the difference between beans arriving every Tuesday at the agreed price and running out of oat milk on a Saturday.',
  },
  purchaseOrders: {
    title: 'Purchase orders',
    body:
      'A purchase order (PO) is the buyer’s written commitment: what, how many, at what price, delivered when. Once the vendor accepts it, it is the reference both sides check deliveries and invoices against. ' +
      'Requiring approval before a PO is sent keeps spending deliberate, not reactive.',
  },
  paymentTerms: {
    title: 'Payment terms',
    body:
      '“Net 15” means the full invoice is due 15 days after the invoice date; “due on receipt” and COD mean pay now; autopay is drafted on a set day. ' +
      'Paying on the due date, not early, keeps cash in the business longer; paying late costs goodwill and sometimes fees.',
  },
  payablesProcess: {
    title: 'Accounts payable',
    body:
      'Accounts payable (AP) is money the business owes vendors for things already received. Approving an invoice records the cost and the liability (Dr expense or inventory, Cr AP); paying it reduces AP and cash. ' +
      'Here, goods receipts track quantities only, and the inventory cost is recorded when the matched invoice is approved.',
  },
  threeWayMatch: {
    title: 'Three-way matching',
    body:
      'Before paying, compare three documents: the purchase order (what we agreed), the goods receipt (what actually arrived) and the vendor invoice (what we are asked to pay). ' +
      'Price above the PO, quantities billed but not received, duplicate invoices and invoices without a PO are held for review instead of being approved automatically.',
  },
  vendorManagement: {
    title: 'Vendor management',
    body:
      'Good vendor management means tracking each supplier’s reliability (on-time deliveries, lead time), accuracy (invoice discrepancies), cost and contract dates, then acting on it: renegotiating, consolidating or lining up a backup.',
  },
  concentration: {
    title: 'Supplier concentration risk',
    body:
      'When one supplier accounts for a large share of spending, a price increase, shortage or closure at that supplier hits the whole business. ' +
      'A common rule of thumb flags any single supplier above about 30% of spend. A cafe can’t avoid relying on its roaster, but it can keep a qualified backup and know its contract dates.',
  },
} as const;

export type ProcurementGuideTopic = keyof typeof PROCUREMENT_GUIDE;
