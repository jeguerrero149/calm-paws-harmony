import { describe, expect, it } from 'vitest';
import { periodBounds, summarizeInteractions, type MetricRow } from './metrics';

const sale = (id: string, total: number, status = 'pending') => ({ id, status, total });
const row = (channel: string, author: string, orders: MetricRow['orders'] = null, outcome = 'interested'): MetricRow => ({
  channel, outcome, created_by: author, author_email: `${author}@fil.co`, order_id: orders?.id ?? null, orders,
});

describe('métricas de gestiones', () => {
  // Llamada inicial, WhatsApp de seguimiento y visita de cierre sobre la misma venta.
  const rows = [
    row('call', 'ana', sale('v1', 139900)),
    row('whatsapp', 'ana', sale('v1', 139900)),
    row('visit', 'luis', sale('v1', 139900), 'sale_closed'),
    row('call', 'luis'),
  ];

  it('cuenta una venta una sola vez aunque tenga varias gestiones', () => {
    const summary = summarizeInteractions(rows);
    expect(summary.sales).toBe(1);
    expect(summary.revenue).toBe(139900);
  });
  it('calcula la tasa como gestiones con venta válida sobre gestiones del periodo', () => {
    const summary = summarizeInteractions(rows);
    expect(summary.total).toBe(4);
    expect(summary.withSale).toBe(3);
    expect(summary.rate).toBe(0.75);
  });
  it('muestra la misma venta en cada canal que participó, sin atribución exclusiva', () => {
    const channels = Object.fromEntries(summarizeInteractions(rows).byChannel.map(item => [item.key, item]));
    expect(channels.call).toMatchObject({ count: 2, withSale: 1, sales: 1, rate: 0.5 });
    expect(channels.whatsapp).toMatchObject({ count: 1, sales: 1 });
    expect(channels.visit).toMatchObject({ count: 1, sales: 1 });
  });
  it('agrupa la actividad por asesor', () => {
    const authors = Object.fromEntries(summarizeInteractions(rows).byAuthor.map(item => [item.key, item]));
    expect(authors.ana).toMatchObject({ count: 2, withSale: 2, sales: 1 });
    expect(authors.luis).toMatchObject({ count: 2, withSale: 1, sales: 1 });
  });
  it('no cuenta ventas canceladas y separa los cierres declarados sin venta', () => {
    const summary = summarizeInteractions([
      row('call', 'ana', sale('v2', 69900, 'cancelled')),
      row('call', 'ana', null, 'sale_closed'),
    ]);
    expect(summary).toMatchObject({ withSale: 0, sales: 0, revenue: 0, rate: 0, declaredWithoutSale: 1 });
  });
  it('usa días completos de Colombia e incluye el último día del periodo', () => {
    expect(periodBounds('2026-11-01', '2026-11-30')).toEqual({ start: '2026-11-01T05:00:00.000Z', end: '2026-12-01T05:00:00.000Z' });
    expect(periodBounds('2026-11-30', '2026-11-01')).toBeNull();
    expect(periodBounds('', '2026-11-01')).toBeNull();
  });
});

describe('ventas globales', () => {
  it('cuenta las ventas sin gestiones y no duplica ventas ni incluye canceladas en el valor', async () => {
    const { summarizeSales } = await import('./metrics');
    const first = { id: '1', total: 139900, status: 'completed', order_items: [{ product_id: 'p1', quantity: 2, price: 69950, products: { title: 'Snack' } }] };
    const result = summarizeSales([first, first, { id: '2', total: 69900, status: 'pending', order_items: [] }, { id: '3', total: 69900, status: 'cancelled', order_items: [] }]);
    expect(result).toMatchObject({ count: 2, orders: 3, revenue: 209800, average: 104900 });
    expect(result.products[0]).toMatchObject({ units: 2, amount: 139900 });
  });
  it('mantiene ventas vacías sin división por cero', async () => {
    const { summarizeSales } = await import('./metrics');
    expect(summarizeSales([])).toMatchObject({ count: 0, revenue: 0, average: 0 });
  });
});
