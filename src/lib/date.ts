/**
 * Returns a local-date string in YYYY-MM-DD format,
 * avoiding the UTC shift from toISOString().split('T')[0].
 */
export function localDateStr(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Returns a local-date string for a date offset by `offsetDays` from today.
 */
export function offsetDateStr(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return localDateStr(d);
}

/**
 * Returns a local-time ISO string for "now".
 */
export function nowLocalISO(): string {
  const tzOffset = new Date().getTimezoneOffset() * 60000;
  return new Date(Date.now() - tzOffset).toISOString();
}
