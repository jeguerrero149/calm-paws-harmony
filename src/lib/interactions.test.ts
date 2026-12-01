import { describe, expect, it } from 'vitest';
import { interactionSchema, validateInteractionOrder } from './interactions';

const clientId = '10000000-0000-4000-8000-000000000001';
const orderId = '20000000-0000-4000-8000-000000000001';
const base = {
  client_id: clientId, channel: 'call' as const, outcome: 'interested' as const,
  occurred_at: '2026-11-30T10:00:00-05:00', notes: '', next_follow_up_at: null, order_id: orderId,
};

describe('gestiones comerciales', () => {
  it('permite llamada, correo, WhatsApp y visita', () => {
    for (const channel of ['call', 'email', 'whatsapp', 'visit']) {
      expect(interactionSchema.safeParse({ ...base, channel }).success).toBe(true);
    }
    expect(interactionSchema.safeParse({ ...base, channel: 'sms' }).success).toBe(false);
  });
  it('permite varias gestiones del cliente para una misma venta', () => {
    const orders = [{ id: orderId, client_id: clientId }];
    const actions = [base, { ...base, channel: 'whatsapp' as const, outcome: 'sale_closed' as const }];
    expect(actions.map(action => validateInteractionOrder(action, orders))).toEqual([true, true]);
  });
  it('rechaza una venta que pertenece a otro cliente', () => {
    expect(validateInteractionOrder(base, [{ id: orderId, client_id: 'otro-cliente' }])).toBe(false);
  });
  it('permite registrar una fecha pasada y seguimiento opcional', () => {
    expect(interactionSchema.safeParse(base).success).toBe(true);
    expect(interactionSchema.safeParse({ ...base, occurred_at: 'fecha inválida' }).success).toBe(false);
  });
  it('no exige venta para registrar una gestión', () => {
    expect(validateInteractionOrder({ ...base, order_id: null }, [])).toBe(true);
  });
});