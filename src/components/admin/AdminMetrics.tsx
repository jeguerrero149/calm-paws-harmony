import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { bogotaDay, periodBounds, summarizeInteractions, type MetricGroup, type MetricRow, summarizeSales, type SalesRow } from '@/lib/metrics';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const BATCH = 1000;
const percent = (value: number) => `${(value * 100).toLocaleString('es-CO', { maximumFractionDigits: 1 })}%`;
const money = (value: number) => value.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const daysAgo = (days: number) => bogotaDay(new Date(Date.now() - days * 86400000));

async function loadRows(start: string, end: string) {
  const rows: MetricRow[] = [];
  for (let from = 0; ; from += BATCH) {
    const { data, error } = await supabase.from('client_interactions')
      .select('channel, outcome, created_by, author_email, order_id, orders(id, status, total)')
      .gte('occurred_at', start).lt('occurred_at', end)
      .order('occurred_at').order('id').range(from, from + BATCH - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as MetricRow[]));
    if (!data || data.length < BATCH) return rows;
  }
}

function Breakdown({ title, firstColumn, groups, showSales = true }: { title: string; firstColumn: string; groups: MetricGroup[]; showSales?: boolean }) {
  return (
    <div className="space-y-2">
      <h3 className="font-display text-xl font-bold">{title}</h3>
      <div className="overflow-x-auto border-y border-border">
        <table className="w-full min-w-[28rem] text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-bold">{firstColumn}</th>
              <th scope="col" className="py-2 pr-3 text-right font-bold">Gestiones</th>
              {showSales && <th scope="col" className="py-2 pr-3 text-right font-bold">Con venta</th>}
              {showSales && <th scope="col" className="py-2 pr-3 text-right font-bold">Ventas</th>}
              {showSales && <th scope="col" className="py-2 text-right font-bold">Conversión</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {groups.map(item => (
              <tr key={item.key}>
                <th scope="row" className="break-all py-2 pr-3 text-left font-medium">{item.label}</th>
                <td className="py-2 pr-3 text-right tabular-nums">{item.count}</td>
                {showSales && <td className="py-2 pr-3 text-right tabular-nums">{item.withSale}</td>}
                {showSales && <td className="py-2 pr-3 text-right tabular-nums">{item.sales}</td>}
                {showSales && <td className="py-2 text-right tabular-nums">{percent(item.rate)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminMetrics() {
  const [params, setParams] = useSearchParams();
  const from = params.get('desde') ?? daysAgo(29);
  const to = params.get('hasta') ?? bogotaDay();
  const bounds = periodBounds(from, to);
  const setPeriod = (desde: string, hasta: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    next.set('desde', desde);
    next.set('hasta', hasta);
    return next;
  }, { replace: true });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['crm-metrics', bounds?.start, bounds?.end],
    enabled: Boolean(bounds),
    queryFn: () => {
      if (!bounds) throw new Error('Periodo inválido');
      return loadRows(bounds.start, bounds.end).then(summarizeInteractions);
    },
  });
  const salesQuery = useQuery({
    queryKey: ['global-sales', bounds?.start, bounds?.end], enabled: Boolean(bounds),
    queryFn: async () => {
      if (!bounds) throw new Error('Periodo inválido');
      const rows: SalesRow[] = [];
      for (let offset = 0; ; offset += BATCH) {
        const { data, error } = await supabase.from('orders')
          .select('id, total, status, order_items(product_id, quantity, price, products(title))')
          .gte('created_at', bounds.start).lt('created_at', bounds.end)
          .order('created_at').order('id').range(offset, offset + BATCH - 1);
        if (error) throw error;
        rows.push(...((data ?? []) as SalesRow[]));
        if (!data || data.length < BATCH) return summarizeSales(rows);
      }
    },
  });
  const presets = [
    { label: 'Hoy', from: bogotaDay() },
    { label: '7 días', from: daysAgo(6) },
    { label: '30 días', from: daysAgo(29) },
    { label: 'Este mes', from: `${bogotaDay().slice(0, 8)}01` },
  ];

  return (
    <section className="space-y-6 text-foreground" aria-label="Métricas">
      <h2 className="font-display text-2xl font-bold">Métricas</h2>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-2">
          <label htmlFor="metrics-from" className="text-sm font-bold">Desde</label>
          <Input id="metrics-from" type="date" value={from} max={to} onChange={event => setPeriod(event.target.value, to)} />
        </div>
        <div className="space-y-2">
          <label htmlFor="metrics-to" className="text-sm font-bold">Hasta</label>
          <Input id="metrics-to" type="date" value={to} min={from} onChange={event => setPeriod(from, event.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Periodos rápidos">
          {presets.map(item => {
            const active = from === item.from && to === bogotaDay();
            return <Button key={item.label} variant={active ? 'secondary' : 'outline'} aria-pressed={active} onClick={() => setPeriod(item.from, bogotaDay())}>{item.label}</Button>;
          })}
        </div>
      </div>

      {bounds && <section aria-label="Ventas del periodo" className="space-y-4 border-y-2 border-border py-6">
        <h3 className="font-display text-xl">Ventas del periodo</h3>
        {salesQuery.isLoading ? <p role="status">Cargando ventas…</p>
          : salesQuery.isError ? <div role="alert"><p>No se pudieron cargar las ventas.</p><Button variant="outline" onClick={() => salesQuery.refetch()}>Reintentar ventas</Button></div>
          : salesQuery.data && <>
            <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'Ventas totales', value: salesQuery.data.count },
                { label: 'Valor de pedidos', value: money(salesQuery.data.revenue) },
                { label: 'Ticket promedio', value: money(salesQuery.data.average) },
                { label: 'Canceladas', value: salesQuery.data.statuses.find(item => item.status === 'cancelled')?.count ?? 0 },
              ].map(item => <div key={item.label} className="rounded-md border-2 border-foreground bg-card p-4"><dt className="text-sm text-muted-foreground">{item.label}</dt><dd className="break-words font-display text-3xl tabular-nums">{item.value}</dd></div>)}
            </dl>
            <p className="text-sm text-muted-foreground">Incluye pedidos pendientes y completados, con o sin gestión; excluye cancelados del valor. No equivale a pagos recibidos.</p>
            <div className="flex flex-wrap gap-4 text-sm">{salesQuery.data.statuses.map(item => <span key={item.status}>{({ pending: 'Pendientes', completed: 'Completadas', cancelled: 'Canceladas', paid: 'Pagadas', shipped: 'Despachadas' } as Record<string, string>)[item.status] ?? item.status}: <strong>{item.count}</strong></span>)}</div>
            {salesQuery.data.products.length > 0 && <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left"><th className="py-2">Producto</th><th className="px-3 text-right">Unidades</th><th className="text-right">Valor</th></tr></thead><tbody>{salesQuery.data.products.map(item => <tr key={item.id} className="border-b border-border"><td className="py-2">{item.title}</td><td className="px-3 text-right">{item.units}</td><td className="text-right">{money(item.amount)}</td></tr>)}</tbody></table></div>}
          </>}
      </section>}
      <h3 className="font-display text-xl">Efectividad de gestiones</h3>
      {!bounds ? <p role="alert" className="text-sm text-destructive">Elige un periodo válido: la fecha inicial no puede ser posterior a la final.</p>
        : isLoading ? <p role="status" className="flex items-center gap-2 py-8 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Calculando métricas…</p>
          : isError || !data ? <div role="alert" className="space-y-3"><p>No se pudieron cargar las métricas.</p><Button variant="outline" onClick={() => refetch()}>Reintentar</Button></div>
            : data.total === 0 ? <p className="py-8 text-center text-muted-foreground">No hay gestiones registradas en este periodo.</p>
              : <>
                <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: 'Gestiones', value: data.total, hint: 'Registradas en el periodo' },
                    { label: 'Conversión', value: percent(data.rate), hint: `${data.withSale} gestiones con venta` },
                    { label: 'Ventas vinculadas', value: data.sales, hint: 'Cada venta se cuenta una vez' },
                    { label: 'Valor vendido', value: money(data.revenue), hint: 'Sin ventas canceladas' },
                  ].map(card => (
                    <div key={card.label} className="rounded-xl border-2 border-foreground p-4">
                      <dt className="text-sm font-bold text-muted-foreground">{card.label}</dt>
                      <dd className="break-words font-display text-3xl font-bold tabular-nums">{card.value}</dd>
                      <p className="text-xs text-muted-foreground">{card.hint}</p>
                    </div>
                  ))}
                </dl>
                {data.declaredWithoutSale > 0 && <p className="text-sm text-muted-foreground">{data.declaredWithoutSale} {data.declaredWithoutSale === 1 ? 'gestión marcada' : 'gestiones marcadas'} como “Venta cerrada” sin una venta relacionada: no cuentan en la conversión hasta vincular la venta.</p>}
                <Breakdown title="Por canal" firstColumn="Canal" groups={data.byChannel} />
                <Breakdown title="Por asesor" firstColumn="Asesor" groups={data.byAuthor} />
                <p className="text-sm text-muted-foreground">Una misma venta puede aparecer en varios canales o asesores si participaron en ella, así que la columna “Ventas” de estos desgloses no se suma. El total real es el de arriba.</p>
                <Breakdown title="Por resultado" firstColumn="Resultado" groups={data.byOutcome} showSales={false} />
              </>}
    </section>
  );
}
