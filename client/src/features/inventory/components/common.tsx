import { AlertTriangle, ArrowDownUp, CalendarX2, CircleSlash, Hash, PackageMinus, PackagePlus, ScanLine, TrendingUp, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { TabNav } from '@/components/ui/Navigation';
import { humanize } from '@/utils/format';
import type { AlertType, InventoryCategory, MaintenanceType, StockStatus, TxnType } from '../types';

export const INVENTORY_TABS = [
  { to: '/inventory', label: 'Overview', end: true },
  { to: '/inventory/items', label: 'Stock' },
  { to: '/inventory/transactions', label: 'Transactions' },
  { to: '/inventory/alerts', label: 'Alerts' },
  { to: '/inventory/valuation', label: 'Valuation' },
  { to: '/inventory/assets', label: 'Fixed assets' },
  { to: '/inventory/depreciation', label: 'Depreciation' },
];

export function InventoryTabs() {
  return <div className="print:hidden"><TabNav items={INVENTORY_TABS} label="Inventory and asset sections" /></div>;
}

export const CATEGORY_LABELS: Record<InventoryCategory, string> = {
  COFFEE_TEA: 'Coffee & tea', DAIRY: 'Dairy & alt milk', FOOD: 'Food & pastry', PACKAGING: 'Packaging', BEVERAGE_SUPPLIES: 'Syrups & beverage', CLEANING: 'Cleaning (expensed)',
};
export const categoryLabel = (c: string) => CATEGORY_LABELS[c as InventoryCategory] ?? humanize(c);

const ASSET_CATEGORY_LABELS: Record<string, string> = {
  ESPRESSO_EQUIPMENT: 'Espresso equipment', GRINDER: 'Grinder', BREWING_EQUIPMENT: 'Brewing equipment', REFRIGERATION: 'Refrigeration', FREEZER: 'Freezer',
  DISHWASHING: 'Dishwashing', FURNITURE: 'Furniture', COMPUTER: 'Computers & network', POS: 'Point of sale', SECURITY: 'Security', LEASEHOLD_IMPROVEMENT: 'Leasehold improvements', OTHER: 'Other',
};
export const assetCategoryLabel = (c: string) => ASSET_CATEGORY_LABELS[c] ?? humanize(c);

export const entryLabel = (n: number) => `JE-${String(n).padStart(5, '0')}`;

/** Whole stock units with a thousands separator. */
export const qty = (n: number) => n.toLocaleString('en-US');
/** Unit cost in dollars, with sub-cent precision for items priced per cup or lid. */
export function unitCost(cents: number) {
  const digits = cents < 100 ? 3 : 2;
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits });
}

const STOCK_META: Record<StockStatus, { label: string; tone: BadgeTone; icon?: LucideIcon }> = {
  OUT: { label: 'Out of stock', tone: 'critical', icon: CircleSlash },
  REORDER: { label: 'Reorder', tone: 'critical', icon: AlertTriangle },
  LOW: { label: 'Low · on order', tone: 'warning' },
  OK: { label: 'In stock', tone: 'good' },
};
export function StockStatusBadge({ status }: { status: StockStatus }) {
  const m = STOCK_META[status];
  const Icon = m.icon;
  return <Badge tone={m.tone}>{Icon && <Icon className="size-3" aria-hidden />}{m.label}</Badge>;
}

export const TXN_META: Record<TxnType, { label: string; tone: BadgeTone; icon: LucideIcon }> = {
  OPENING: { label: 'Opening count', tone: 'neutral', icon: ScanLine },
  RECEIPT: { label: 'Receipt', tone: 'good', icon: PackagePlus },
  CONSUMPTION: { label: 'Usage', tone: 'accent', icon: PackageMinus },
  ADJUSTMENT: { label: 'Adjustment', tone: 'warning', icon: Hash },
  DAMAGE: { label: 'Damaged', tone: 'serious', icon: AlertTriangle },
  EXPIRED: { label: 'Expired', tone: 'serious', icon: CalendarX2 },
  TRANSFER: { label: 'Transfer', tone: 'info', icon: ArrowDownUp },
  COST_ADJUSTMENT: { label: 'Cost adjustment', tone: 'neutral', icon: TrendingUp },
};
export function TxnTypeBadge({ type }: { type: TxnType }) {
  const m = TXN_META[type];
  const Icon = m.icon;
  return <Badge tone={m.tone}><Icon className="size-3" aria-hidden />{m.label}</Badge>;
}

export const ALERT_META: Record<AlertType, { label: string; icon: LucideIcon }> = {
  REORDER: { label: 'Reorder', icon: AlertTriangle },
  LOW_STOCK: { label: 'Low, on order', icon: PackageMinus },
  EXPIRED: { label: 'Expired', icon: CalendarX2 },
  DISCREPANCY: { label: 'Count discrepancy', icon: Hash },
  UNUSUAL_CONSUMPTION: { label: 'Unusual usage', icon: TrendingUp },
};
const SEVERITY_TONE = { high: 'critical', medium: 'warning', low: 'info' } as const;
export function AlertBadge({ type, severity }: { type: AlertType; severity: 'high' | 'medium' | 'low' }) {
  const m = ALERT_META[type];
  const Icon = m.icon;
  return <Badge tone={SEVERITY_TONE[severity]}><Icon className="size-3" aria-hidden />{m.label}</Badge>;
}

export const MAINTENANCE_LABELS: Record<MaintenanceType, string> = {
  REQUEST: 'Request', PREVENTIVE: 'Preventive', REPAIR: 'Repair', INSPECTION: 'Inspection', WARRANTY_CLAIM: 'Warranty claim',
};
export function MaintenanceTypeBadge({ type }: { type: MaintenanceType }) {
  const tone: BadgeTone = type === 'REPAIR' ? 'serious' : type === 'WARRANTY_CLAIM' ? 'accent' : type === 'INSPECTION' ? 'info' : 'neutral';
  return <Badge tone={tone}>{MAINTENANCE_LABELS[type]}</Badge>;
}

export function ItemLink({ id, name, sku }: { id: string; name: string; sku?: string }) {
  return (
    <Link to={`/inventory/items/${id}`} className="font-medium text-ink hover:text-accent-strong hover:underline">
      {name}{sku && <span className="ml-1.5 text-xs font-normal tabular text-ink-muted">{sku}</span>}
    </Link>
  );
}

export function AssetLink({ id, assetTag, name }: { id: string; assetTag: string; name?: string }) {
  return (
    <Link to={`/inventory/assets/${id}`} className="font-medium text-ink hover:text-accent-strong hover:underline">
      <span className="tabular text-accent-strong">{assetTag}</span>{name && <span className="ml-1.5">{name}</span>}
    </Link>
  );
}

export function MaintenanceLink({ id, title }: { id: string; title: string }) {
  return <Link to={`/operations/maintenance/${id}`} className="font-medium text-ink hover:text-accent-strong hover:underline">{title}</Link>;
}

/** Signed quantity with unit, colored by direction (and always prefixed + or −, so not color alone). */
export function QtyDelta({ value, unit }: { value: number; unit?: string }) {
  if (value === 0) return <span className="text-ink-subtle">—</span>;
  return <span className={value > 0 ? 'tabular text-good' : 'tabular text-ink'}>{value > 0 ? '+' : '−'}{qty(Math.abs(value))}{unit ? ` ${unit}` : ''}</span>;
}

const MAINT_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  OPEN: { label: 'Open', tone: 'info' }, ASSIGNED: { label: 'Assigned', tone: 'accent' }, IN_PROGRESS: { label: 'In progress', tone: 'accent' },
  WAITING_PARTS: { label: 'Waiting for parts', tone: 'warning' }, RESOLVED: { label: 'Resolved', tone: 'good' }, CLOSED: { label: 'Closed', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};
/** Maintenance workflow status (CLOSED here means done and confirmed, unlike accounting periods). */
export function MaintenanceStatusBadge({ status }: { status: string }) {
  const m = MAINT_STATUS[status] ?? { label: humanize(status), tone: 'neutral' as const };
  return <Badge tone={m.tone}>{m.label}</Badge>;
}
