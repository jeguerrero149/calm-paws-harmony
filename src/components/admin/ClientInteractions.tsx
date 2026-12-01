import { useEffect, useId, useState } from 'react';
import { CalendarClock, Loader2, Mail, MessageCircle, Pencil, Phone, Plus, Save, MapPin } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { useToast } from '@/hooks/use-toast';
import { formatPrice } from '@/hooks/useSupabaseProducts';
import { interactionChannels, interactionOutcomes, interactionSchema, localDateTime, validateInteractionOrder } from '@/lib/interactions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type Sale = { id: string; client_id: string | null; created_at: string; total: number; status: string };
const PAGE_SIZE = 10;
const channelIcons = { call: Phone, email: Mail, whatsapp: MessageCircle, visit: MapPin };
const displayDate = (date: string) => new Date(date).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
const initialForm = () => ({ channel: 'call', outcome: 'interested', occurred_at: localDateTime(), notes: '', next_follow_up_at: '', order_id: 'none' });

export default function ClientInteractions({ clientId, clientName, orders, initiallyOpen = false }: { clientId: string; clientName: string; orders: Sale[]; initiallyOpen?: boolean }) {
  const { toast } = useToast();
  const fieldId = useId();
  const [rows, setRows] = useState<Tables<'client_interactions'>[]>([]);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [open, setOpen] = useState(initiallyOpen);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null));
  }, []);
  const sales = orders.filter(order => order.client_id === clientId);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError(false);
      try {
        const { data, error } = await supabase.from('client_interactions')
          .select('id, client_id, created_by, author_email, channel, outcome, occurred_at, notes, next_follow_up_at, order_id, created_at, follow_up_due_at, follow_up_completed_at')
          .eq('client_id', clientId)
          .order('occurred_at', { ascending: false }).order('id', { ascending: false })
          .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
        if (error) throw error;
        if (!active) return;
        const next = (data ?? []).slice(0, PAGE_SIZE);
        setRows(previous => page === 0 ? next : [...previous, ...next]);
        setHasMore((data?.length ?? 0) > PAGE_SIZE);
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [clientId, page, revision]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFormError('');
    const actionDate = new Date(form.occurred_at);
    const followUp = form.next_follow_up_at ? new Date(form.next_follow_up_at) : null;
    if (Number.isNaN(actionDate.getTime()) || (followUp && Number.isNaN(followUp.getTime()))) {
      setFormError('Revisa las fechas de la gestión y del seguimiento.');
      return;
    }
    const parsed = interactionSchema.safeParse({
      ...form, client_id: clientId, occurred_at: actionDate.toISOString(),
      next_follow_up_at: followUp?.toISOString() ?? null,
      order_id: form.order_id === 'none' ? null : form.order_id,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisa los datos de la gestión.');
      return;
    }
    if (!validateInteractionOrder(parsed.data, sales)) {
      setFormError('La venta debe pertenecer a este cliente.');
      return;
    }
    setSaving(true);
    try {
      // The database replaces the author with the verified session identity.
      const values = {
        channel: form.channel, outcome: form.outcome,
        occurred_at: parsed.data.occurred_at, notes: parsed.data.notes,
        next_follow_up_at: parsed.data.next_follow_up_at, order_id: parsed.data.order_id,
      };
      if (editingId) {
        // Only the author's own rows can change; a blocked update returns no row.
        const { data, error } = await supabase.from('client_interactions').update(values).eq('id', editingId).select('id');
        if (error) throw error;
        if (!data?.length) throw new Error('not allowed');
      } else {
        const { error } = await supabase.from('client_interactions').insert({ ...values, client_id: clientId, author_email: '' });
        if (error) throw error;
      }
      setPage(0);
      setRevision(previous => previous + 1);
      setOpen(false);
      toast({ title: editingId ? 'Gestión corregida' : 'Gestión registrada' });
    } catch {
      setFormError('No se pudo guardar la gestión. Revisa tu acceso e intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mt-6 border-t border-border pt-5 text-foreground" aria-label="Gestiones del cliente">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h4 className="font-bold">Gestiones</h4>
        <Button variant="secondary" size="sm" onClick={() => { setEditingId(null); setForm(initialForm()); setFormError(''); setOpen(true); }}>
          <Plus /> Registrar gestión
        </Button>
      </div>
      {loadError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
          No se pudo cargar el historial.
          <Button variant="outline" size="sm" onClick={() => setRevision(value => value + 1)}>Reintentar</Button>
        </div>
      ) : rows.length === 0 && !loading ? (
        <p className="text-sm text-muted-foreground">Aún no hay gestiones registradas.</p>
      ) : (
        <ol className="space-y-4">
          {rows.map(row => {
            const channel = row.channel as keyof typeof interactionChannels;
            const Icon = channelIcons[channel] ?? MessageCircle;
            const order = sales.find(sale => sale.id === row.order_id);
            return (
              <li key={row.id} className="border-l-4 border-primary pl-3 text-sm">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-2 font-bold"><Icon className="h-4 w-4" />{interactionChannels[channel] ?? row.channel}</span>
                  <span className="text-muted-foreground">{interactionOutcomes[row.outcome as keyof typeof interactionOutcomes] ?? row.outcome}</span>
                  <time dateTime={row.occurred_at} className="text-muted-foreground">{displayDate(row.occurred_at)}</time>
                </div>
                <p className="mt-1 break-all text-xs text-muted-foreground">{row.author_email}</p>
                {row.created_by === userId && (
                  <Button
                    variant="ghost" size="sm" className="mt-1 h-7 px-2"
                    onClick={() => {
                      setEditingId(row.id);
                      setForm({
                        channel: row.channel, outcome: row.outcome, occurred_at: localDateTime(new Date(row.occurred_at)), notes: row.notes,
                        next_follow_up_at: row.next_follow_up_at ? localDateTime(new Date(row.next_follow_up_at)) : '', order_id: row.order_id ?? 'none',
                      });
                      setFormError('');
                      setOpen(true);
                    }}
                  >
                    <Pencil /> Corregir
                  </Button>
                )}
                {row.notes && <p className="mt-2 whitespace-pre-wrap break-words">{row.notes}</p>}
                {row.order_id && <p className="mt-2 font-medium">Venta #{row.order_id.slice(0, 8).toUpperCase()}{order ? ` · ${formatPrice(order.total)}` : ''}</p>}
                {row.outcome === 'sale_closed' && !row.order_id && <p className="mt-1 text-muted-foreground">Cierre declarado · sin venta relacionada</p>}
                {row.next_follow_up_at && <p className="mt-2 flex items-start gap-2"><CalendarClock className="mt-0.5 h-4 w-4 shrink-0" />Seguimiento original: {displayDate(row.next_follow_up_at)}</p>}
                {row.follow_up_completed_at ? <p className="mt-1 text-muted-foreground">Seguimiento completado: {displayDate(row.follow_up_completed_at)}</p> : row.follow_up_due_at && <p className="mt-1 font-medium">Seguimiento pendiente: {displayDate(row.follow_up_due_at)}</p>}
              </li>
            );
          })}
        </ol>
      )}
      {loading && <div role="status" className="flex items-center gap-2 py-3 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Cargando gestiones…</div>}
      {hasMore && !loadError && <Button className="mt-4" variant="outline" disabled={loading} onClick={() => setPage(value => value + 1)}>Cargar más</Button>}

      <Dialog open={open} onOpenChange={value => { if (!saving) setOpen(value); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto border-4 border-secondary text-foreground">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Corregir gestión' : 'Registrar gestión'}</DialogTitle>
            <DialogDescription className="break-words">{clientName}</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <fieldset disabled={saving} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor={`${fieldId}-channel`} className="text-sm font-bold">Canal</label>
                  <Select value={form.channel} onValueChange={channel => setForm(value => ({ ...value, channel }))} disabled={saving}>
                    <SelectTrigger id={`${fieldId}-channel`}><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(interactionChannels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <label htmlFor={`${fieldId}-outcome`} className="text-sm font-bold">Resultado</label>
                  <Select value={form.outcome} onValueChange={outcome => setForm(value => ({ ...value, outcome }))} disabled={saving}>
                    <SelectTrigger id={`${fieldId}-outcome`}><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(interactionOutcomes).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <label htmlFor={`${fieldId}-date`} className="text-sm font-bold">Fecha y hora de la gestión</label>
                <Input id={`${fieldId}-date`} type="datetime-local" required value={form.occurred_at} onChange={event => setForm(value => ({ ...value, occurred_at: event.target.value }))} />
              </div>
              <div className="space-y-2">
                <label htmlFor={`${fieldId}-notes`} className="text-sm font-bold">Notas</label>
                <Textarea id={`${fieldId}-notes`} rows={3} maxLength={2000} value={form.notes} onChange={event => setForm(value => ({ ...value, notes: event.target.value }))} />
              </div>
              <div className="space-y-2">
                <label htmlFor={`${fieldId}-follow-up`} className="text-sm font-bold">Próximo seguimiento (opcional)</label>
                <Input id={`${fieldId}-follow-up`} type="datetime-local" value={form.next_follow_up_at} onChange={event => setForm(value => ({ ...value, next_follow_up_at: event.target.value }))} />
              </div>
              <div className="space-y-2">
                <label htmlFor={`${fieldId}-sale`} className="text-sm font-bold">Venta relacionada (opcional)</label>
                <Select value={form.order_id} onValueChange={order_id => setForm(value => ({ ...value, order_id }))} disabled={saving}>
                  <SelectTrigger id={`${fieldId}-sale`}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin venta relacionada</SelectItem>
                    {sales.map(order => <SelectItem key={order.id} value={order.id}>#{order.id.slice(0, 8).toUpperCase()} · {new Date(order.created_at).toLocaleDateString('es-CO')} · {formatPrice(order.total)} · {order.status}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </fieldset>
            {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" disabled={saving} onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" variant="secondary" disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <Save />}Guardar gestión</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}