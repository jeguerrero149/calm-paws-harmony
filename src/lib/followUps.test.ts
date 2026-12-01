import { describe, expect, it } from 'vitest';
import { followUpBounds, followUpView, rescheduleDate } from './followUps';

const now = new Date('2026-12-01T03:05:00Z');
describe('agenda de seguimientos', () => {
  it('usa el día colombiano incluso después de medianoche UTC', () => {
    expect(followUpBounds(now)).toEqual({ start: '2026-11-30T05:00:00.000Z', end: '2026-12-01T05:00:00.000Z' });
  });
  it('separa vencidos, hoy y próximos sin solapar los límites', () => {
    expect(followUpView('2026-11-30T04:59:59.000Z', null, now)).toBe('overdue');
    expect(followUpView('2026-11-30T05:00:00.000Z', null, now)).toBe('today');
    expect(followUpView('2026-12-01T04:59:59.000Z', null, now)).toBe('today');
    expect(followUpView('2026-12-01T05:00:00.000Z', null, now)).toBe('upcoming');
  });
  it('excluye seguimientos completados de pendientes', () => {
    expect(followUpView('2026-11-30T10:00:00.000Z', '2026-11-30T11:00:00.000Z', now)).toBeNull();
  });
  it('rechaza fechas inválidas al reprogramar', () => {
    expect(rescheduleDate('inválida')).toBeNull();
    expect(rescheduleDate('2026-12-02T15:00:00Z')).toBe('2026-12-02T15:00:00.000Z');
  });
});