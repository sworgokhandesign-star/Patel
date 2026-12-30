export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function addDays(key: string, days: number): string {
  const dt = parseDateKey(key);
  dt.setDate(dt.getDate() + days);
  return toDateKey(dt);
}

export function diffDays(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / (1000 * 60 * 60 * 24));
}

export function formatShortDate(key: string): string {
  return parseDateKey(key).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatFullDate(key: string): string {
  return parseDateKey(key).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

export function formatMonthYear(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function isValidDateKey(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val);
}

export function getMonthGrid(year: number, monthIndex: number): Array<{ dateKey: string; inMonth: boolean }> {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startDayOfWeek = firstOfMonth.getDay(); // 0=Sun..6=Sat
  const start = new Date(year, monthIndex, 1 - startDayOfWeek);
  const cells: Array<{ dateKey: string; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    cells.push({
      dateKey: toDateKey(dt),
      inMonth: dt.getMonth() === monthIndex,
    });
  }
  // Trim final week row if completely outside current month
  const lastRow = cells.slice(35);
  if (lastRow.every((c) => !c.inMonth)) {
    return cells.slice(0, 35);
  }
  return cells;
}
