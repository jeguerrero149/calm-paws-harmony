import { useEffect, useState } from 'react';
import { ArrowLeft, CalendarClock, Check, ChevronLeft, ChevronRight, Loader2, Plus, UserRound } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { followUpBounds, rescheduleDate, type FollowUpView } from '@/lib/followUps';
import { interactionChannels, interactionOutcomes, localDateTime } from '@/lib/interactions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import AdminClients from './AdminClients';

type FollowUp = {
  id: string; client_id: string; created_by: string; author_email: string;
  channel: string; outcome: string; notes: string; follow_up_due_at: string | null;
  clients: { full_name: string; phone: string } | null;
};
const PAGE_SIZE = 10;
const views: { value: FollowUpView; label: string }[] = [
  { value: 'overdue', label: 'Vencidos' }, { value: 'today', label: 'Hoy' }, { value: 'upcoming', label: 'Próximos' },
];
const dateLabel = (value: string) => new Date(value).toLocaleString('es-CO', {
  timeZone: 'America/Bogota', dateStyle: 'medium', timeStyle: 'short',
});

export default function AdminFollowUps({ canDelete = false }: { canDelete?: boolean }) {
  const { toast } = useToast();
  const [view, setView] = useState<FollowUpView>('today');
  const [client, setClient] = useState('all');
  const [author, setAuthor] = useState('all');
  const [clients, setClients] = useState<{ id: string; full_name: string }[]>([]);
  const [authors, setAuthors] = useState<{ user_id: string; email: string }[]>([]);
  const [rows, setRows] = useState<FollowUp[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filterError, setFilterError] = useState(false);
  const [selection, setSelection] = useState<{ clientId: string; register: boolean } | null>(null);
  const [action, setAction] = useState<{ row: FollowUp; complete: boolean } | null>(null);
  const [date, setDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { start, end } = followUpBounds();

  useEffect(() => {
    const timer = window.setInterval(() => setRevision(value => value + 1), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([
      supabase.from('clients').select('id, full_name').order('full_name'),
      supabase.rpc('client_follow_up_authors'),
    ]).then(([clientResult, authorResult]) => {
      if (!active) return;
      setFilterError(Boolean(clientResult.error || authorResult.error));
      setClients(clientResult.data ?? []);
      setAuthors(authorResult.data ?? []);
    });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError(false);
      let query = supabase.from('client_interactions')
        .select('id, client_id, created_by, author_email, channel, outcome, notes, follow_up_due_at, clients(full_name, phone)', { count: 'exact' })
        .is('follow_up_completed_at', null).not('follow_up_due_at', 'is', null);
      if (view === 'overdue') query = query.lt('follow_up_due_at', start);
      if (view === 'today') query = query.gte('follow_up_due_at', start).lt('follow_up_due_at', end);
      if (view === 'upcoming') query = query.gte('follow_up_due_at', end);
      if (client !== 'all') query = query.eq('client_id', client);
      if (author !== 'all') query = query.eq('created_by', author);
      const result = await query.order('follow_up_due_at').order('id').range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
      if (!active) return;
      setLoading(false);
      if (result.error) { setLoadError(true); setRows([]); return; }
      const count = result.count ?? 0;
      const lastPage = Math.max(0, Math.ceil(count / PAGE_SIZE) - 1);
      if (page > lastPage) { setPage(lastPage); return; }
      setRows(result.data ?? []);
      setTotal(count);
    };
    void load();
    return () => { active = false; };
  }, [view, client, author, page, revision, start, end]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!action || saving) return;
    const due = action.complete ? null : rescheduleDate(date);
    if (!action.complete && !due) { setError('Elige una fecha y hora válidas.'); return; }
    setSaving(true);
    setError('');
    try {
      const { error: failure } = await supabase.rpc('manage_client_follow_up', {
        _interaction_id: action.row.id, _complete: action.complete,
        ...(due ? { _due_at: due } : {}),
      });
      if (failure) throw failure;
      toast({ title: action.complete ? 'Seguimiento completado' : 'Seguimiento reprogramado' });
      setAction(null);
      setRevision(value => value + 1);
    } catch {
      setError('No se pudo guardar. Revisa tu acceso o si el seguimiento sigue pendiente.');
    } finally { setSaving(false); }
  };

  if (selection) return (
    <section className="space-y-5">
      <Button variant="outline" onClick={() => { setSelection(null); setRevision(value => value + 1); }}><ArrowLeft />Volver a la agenda</Button>
      <AdminClients key={selection.clientId} canDelete={canDelete} focusClientId={selection.clientId} registerInteraction={selection.register} />
    </section>
  );

  return (
    <section className="space-y-5 text-foreground" aria-label="Agenda de seguimientos">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-bold">Agenda de seguimientos</h2>
        <span className="text-sm text-muted-foreground">{loading ? '…' : total} pendientes</span>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Vistas de agenda">
        {views.map(item => <Button key={item.value} variant={view === item.value ? 'secondary' : 'outline'} aria-pressed={view === item.value} onClick={() => { setView(item.value); setPage(0); }}>{item.label}</Button>)}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <label htmlFor="agenda-client" className="text-sm font-bold">Cliente</label>
          <Select value={client} onValueChange={value => { setClient(value); setPage(0); }}>
            <SelectTrigger id="agenda-client" className="[&>span]:truncate"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos los clientes</SelectItem>{clients.map(item => <SelectItem key={item.id} value={item.id}>{item.full_name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-2">
          <label htmlFor="agenda-author" className="text-sm font-bold">Asesor</label>
          <Select value={author} onValueChange={value => { setAuthor(value); setPage(0); }}>
            <SelectTrigger id="agenda-author" className="[&>span]:truncate"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todo el equipo</SelectItem>{authors.map(item => <SelectItem key={item.user_id} value={item.user_id}>{item.email}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      {filterError && <p role="alert" className="text-sm text-destructive">No se pudieron cargar todos los filtros.</p>}
      {loading ? <p role="status" className="flex items-center gap-2 py-8 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Cargando seguimientos…</p>
        : loadError ? <div role="alert" className="space-y-3"><p>No se pudo cargar la agenda.</p><Button variant="outline" onClick={() => setRevision(value => value + 1)}>Reintentar</Button></div>
          : rows.length === 0 ? <p className="py-8 text-center text-muted-foreground">No hay seguimientos pendientes en esta vista.</p>
            : <ol className="divide-y divide-border border-y border-border">
              {rows.map(row => <li key={row.id} className="min-w-0 py-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words font-bold">{row.clients?.full_name ?? 'Cliente no disponible'}</p>
                    <p className="text-sm text-muted-foreground">{row.clients?.phone}</p>
                  </div>
                  <p className={`flex items-center gap-2 text-sm font-bold ${view === 'overdue' ? 'text-destructive' : 'text-foreground'}`}><CalendarClock className="h-4 w-4 shrink-0" />{row.follow_up_due_at && dateLabel(row.follow_up_due_at)}</p>
                </div>
                <p className="mt-2 text-sm">{interactionChannels[row.channel as keyof typeof interactionChannels] ?? row.channel} · {interactionOutcomes[row.outcome as keyof typeof interactionOutcomes] ?? row.outcome}</p>
                <p className="mt-1 break-all text-xs text-muted-foreground">{row.author_email}</p>
                {row.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{row.notes}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setSelection({ clientId: row.client_id, register: true })}><Plus />Registrar gestión</Button>
                  <Button size="sm" variant="outline" onClick={() => { setAction({ row, complete: false }); setDate(localDateTime(new Date(row.follow_up_due_at ?? Date.now()))); setError(''); }}><CalendarClock />Reprogramar</Button>
                  <Button size="sm" variant="outline" onClick={() => { setAction({ row, complete: true }); setError(''); }}><Check />Completar</Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelection({ clientId: row.client_id, register: false })}><UserRound />Ver cliente</Button>
                </div>
              </li>)}
            </ol>}
      {!loadError && total > PAGE_SIZE && <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Página {page + 1} de {Math.ceil(total / PAGE_SIZE)}</p>
        <div className="flex gap-2"><Button size="icon" variant="outline" aria-label="Página anterior" disabled={loading || page === 0} onClick={() => setPage(value => value - 1)}><ChevronLeft /></Button><Button size="icon" variant="outline" aria-label="Página siguiente" disabled={loading || (page + 1) * PAGE_SIZE >= total} onClick={() => setPage(value => value + 1)}><ChevronRight /></Button></div>
      </div>}
      <Dialog open={Boolean(action)} onOpenChange={open => { if (!open && !saving) setAction(null); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-h-[90dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>{action?.complete ? 'Completar seguimiento' : 'Reprogramar seguimiento'}</DialogTitle><DialogDescription>{action?.row.clients?.full_name}</DialogDescription></DialogHeader>
          <form className="space-y-4" onSubmit={save}>
            {action?.complete ? <p className="text-sm">¿Marcar este seguimiento como completado?</p> : <div className="space-y-2"><label htmlFor="reschedule-date" className="text-sm font-bold">Nueva fecha y hora</label><Input id="reschedule-date" type="datetime-local" required value={date} disabled={saving} onChange={event => setDate(event.target.value)} /></div>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={() => setAction(null)}>Cancelar</Button><Button type="submit" variant="secondary" disabled={saving}>{saving && <Loader2 className="animate-spin" />}{action?.complete ? 'Confirmar completado' : 'Guardar fecha'}</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}