import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Trash2, UserPlus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type Member = { user_id: string; email: string; role: 'admin' | 'comercial'; pending: boolean; is_self: boolean };
const roleLabels = { admin: 'Administrador', comercial: 'Asesor comercial' };

async function callTeam(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('team', { body });
  if (error) {
    const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(detail?.error ?? 'No se pudo completar la acción');
  }
  return data;
}

export default function AdminTeam() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Member['role']>('comercial');

  const team = useQuery({
    queryKey: ['team'],
    queryFn: async () => (await callTeam({ action: 'list' })).members as Member[],
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['team'] });

  const invite = useMutation({
    mutationFn: () => callTeam({ action: 'invite', email, role }),
    onSuccess: (data) => {
      toast({ title: data.invited ? 'Invitación enviada' : 'Acceso actualizado', description: data.invited ? `Le llegará un correo a ${email} para crear su contraseña.` : undefined });
      setEmail('');
      refresh();
    },
    onError: (error: Error) => toast({ title: 'Error', description: error.message, variant: 'destructive' }),
  });

  const remove = useMutation({
    mutationFn: (userId: string) => callTeam({ action: 'remove', user_id: userId }),
    onSuccess: () => { toast({ title: 'Acceso retirado' }); refresh(); },
    onError: (error: Error) => toast({ title: 'Error', description: error.message, variant: 'destructive' }),
  });

  return (
    <div className="text-foreground">
      <h2 className="font-display text-2xl font-bold mb-2">Equipo</h2>
      <p className="mb-6 text-sm text-muted-foreground">
        El administrador ve y hace todo. El asesor comercial crea y edita clientes y ventas y registra gestiones, pero no elimina ni ve productos o formularios.
      </p>

      <form
        className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_14rem_auto]"
        onSubmit={(event) => { event.preventDefault(); if (!invite.isPending) invite.mutate(); }}
      >
        <Input type="email" required maxLength={255} placeholder="correo@ejemplo.com" aria-label="Correo de la persona" value={email} onChange={(event) => setEmail(event.target.value)} />
        <Select value={role} onValueChange={(value) => setRole(value as Member['role'])}>
          <SelectTrigger aria-label="Tipo de acceso"><SelectValue /></SelectTrigger>
          <SelectContent>
            {Object.entries(roleLabels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button type="submit" disabled={invite.isPending}>
          {invite.isPending ? <Loader2 className="animate-spin" /> : <UserPlus />} Dar acceso
        </Button>
      </form>

      {team.isLoading ? (
        <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Cargando equipo…</div>
      ) : team.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
          No se pudo cargar el equipo.
          <Button variant="outline" size="sm" onClick={() => team.refetch()}>Reintentar</Button>
        </div>
      ) : (
        <ul className="space-y-3">
          {team.data?.map((member) => (
            <li key={member.user_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-black p-4">
              <div className="min-w-0">
                <p className="break-all font-bold">{member.email}{member.is_self && ' (tú)'}</p>
                <p className="text-sm text-muted-foreground">
                  {roleLabels[member.role]}{member.pending && ' · Invitación pendiente'}
                </p>
              </div>
              {!member.is_self && (
                <Button
                  variant="outline" size="sm" disabled={remove.isPending}
                  onClick={() => { if (confirm(`¿Quitar el acceso de ${member.email}?`)) remove.mutate(member.user_id); }}
                >
                  <Trash2 /> Quitar acceso
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 text-xs text-muted-foreground">Para cambiar el tipo de acceso de alguien, vuelve a agregar su correo con el nuevo tipo.</p>
    </div>
  );
}
