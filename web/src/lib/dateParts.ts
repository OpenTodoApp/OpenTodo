// The pure date conversions, with no imports, so the Obsidian plugin's nlp imports stay
// free of the web app's runtime. lib/dates re-exports them; import from there in the app.

export const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date as YYYY-MM-DD. */
export function todayISO(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** `iso` plus `days` calendar days (overflow normalises: `2026-01-31` + 1 is `2026-02-01`). */
export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d + days)
  return todayISO(dt)
}

/**
 * The number of days in month `m` (1–12) of year `y`. Counted in UTC: a local Date
 * gives 1 where a zone skipped a month's last day (Pacific/Kiritimati, December 1994).
 */
export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}
