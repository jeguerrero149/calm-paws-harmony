import { interactionChannels, interactionOutcomes } from './interactions';

export type MetricRow = {
  channel: string; outcome: string; created_by: string; author_email: string;
  order_id: string | null;
  orders: { id: string; status: string; total: number } | null;
};
export type MetricGroup = { key: string; label: string; count: number; withSale: number; sales: number; rate: number };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

// Same business day as the agenda: Colombia, independent of the browser timezone.
export function bogotaDay(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

export function periodBounds(from: string, to: string) {
  if (!DAY.test(from) || !DAY.test(to)) return null;
  const start = new Date(`${from}T00:00:00-05:00`);
  const last = new Date(`${to}T00:00:00-05:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(last.getTime()) || start > last) return null;
  return { start: start.toISOString(), end: new Date(last.getTime() + 86400000).toISOString() };
}

// A cancelled sale does not count as a result of the contact.
const validSale = (row: MetricRow) => (row.orders && row.orders.status !== 'cancelled' ? row.orders : null);

function group(rows: MetricRow[], key: (row: MetricRow) => string, label: (row: MetricRow) => string): MetricGroup[] {
  const groups = new Map<string, { label: string; count: number; withSale: number; sales: Set<string> }>();
  for (const row of rows) {
    const id = key(row);
    const item = groups.get(id) ?? { label: label(row), count: 0, withSale: 0, sales: new Set<string>() };
    item.count += 1;
    const sale = validSale(row);
    if (sale) { item.withSale += 1; item.sales.add(sale.id); }
    groups.set(id, item);
  }
  return [...groups.entries()]
    .map(([id, item]) => ({ key: id, label: item.label, count: item.count, withSale: item.withSale, sales: item.sales.size, rate: item.withSale / item.count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function summarizeInteractions(rows: MetricRow[]) {
  // Several contacts may share one sale: the sale and its amount count once.
  const sales = new Map<string, number>();
  let withSale = 0;
  let declaredWithoutSale = 0;
  for (const row of rows) {
    const sale = validSale(row);
    if (sale) { withSale += 1; sales.set(sale.id, Number(sale.total) || 0); }
    else if (row.outcome === 'sale_closed') declaredWithoutSale += 1;
  }
  return {
    total: rows.length,
    withSale,
    rate: rows.length ? withSale / rows.length : 0,
    sales: sales.size,
    revenue: [...sales.values()].reduce((sum, value) => sum + value, 0),
    declaredWithoutSale,
    byChannel: group(rows, row => row.channel, row => interactionChannels[row.channel as keyof typeof interactionChannels] ?? row.channel),
    byAuthor: group(rows, row => row.created_by, row => row.author_email),
    byOutcome: group(rows, row => row.outcome, row => interactionOutcomes[row.outcome as keyof typeof interactionOutcomes] ?? row.outcome),
  };
}

export type SalesRow = {
  id: string; total: number; status: string;
  order_items: { product_id: string; quantity: number; price: number; products: { title: string } | null }[];
};

export function summarizeSales(rows: SalesRow[]) {
  const unique = [...new Map(rows.map(row => [row.id, row])).values()];
  const valid = unique.filter(row => row.status !== 'cancelled');
  const revenue = valid.reduce((sum, row) => sum + Number(row.total), 0);
  const products = new Map<string, { id: string; title: string; units: number; amount: number }>();
  for (const row of valid) for (const item of row.order_items) {
    const product = products.get(item.product_id) ?? { id: item.product_id, title: item.products?.title ?? 'Producto', units: 0, amount: 0 };
    product.units += item.quantity;
    product.amount += item.quantity * Number(item.price);
    products.set(item.product_id, product);
  }
  return {
    count: valid.length, orders: unique.length, revenue, average: valid.length ? revenue / valid.length : 0,
    statuses: [...new Set(unique.map(row => row.status))].map(status => ({ status, count: unique.filter(row => row.status === status).length })),
    products: [...products.values()].sort((a, b) => b.units - a.units),
  };
}
