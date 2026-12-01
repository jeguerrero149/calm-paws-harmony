import { z } from 'zod';

export const interactionChannels = {
  call: 'Llamada',
  email: 'Correo',
  whatsapp: 'WhatsApp',
  visit: 'Visita',
} as const;

export const interactionOutcomes = {
  interested: 'Interesado',
  no_answer: 'No contestó',
  follow_up: 'En seguimiento',
  not_interested: 'No interesado',
  sale_closed: 'Venta cerrada',
} as const;

export const interactionSchema = z.object({
  client_id: z.string().uuid(),
  channel: z.enum(['call', 'email', 'whatsapp', 'visit']),
  outcome: z.enum(['interested', 'no_answer', 'follow_up', 'not_interested', 'sale_closed']),
  occurred_at: z.string().datetime({ offset: true }),
  notes: z.string().trim().max(2000, 'Las notas pueden tener hasta 2000 caracteres.'),
  next_follow_up_at: z.string().datetime({ offset: true }).nullable(),
  order_id: z.string().uuid().nullable(),
});

export type InteractionInput = z.infer<typeof interactionSchema>;

export function validateInteractionOrder(
  input: InteractionInput,
  orders: { id: string; client_id: string | null }[],
) {
  return input.order_id === null || orders.some(order => order.id === input.order_id && order.client_id === input.client_id);
}

export function localDateTime(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}