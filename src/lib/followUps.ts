export type FollowUpView = 'overdue' | 'today' | 'upcoming';

// CRM deadlines use Colombia's business day, independent of the browser timezone.
export function followUpBounds(now = new Date()) {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  const start = new Date(`${day}T00:00:00-05:00`);
  return { start: start.toISOString(), end: new Date(start.getTime() + 86400000).toISOString() };
}

export function followUpView(dueAt: string, completedAt: string | null, now = new Date()): FollowUpView | null {
  if (completedAt) return null;
  const { start, end } = followUpBounds(now);
  if (dueAt < start) return 'overdue';
  return dueAt < end ? 'today' : 'upcoming';
}

export function rescheduleDate(value: string): string | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}