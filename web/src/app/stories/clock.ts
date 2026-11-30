// The workbench's clock. `.storybook/preview.tsx` freezes it before every story, so no
// story depends on the day it is rendered; `withClock` and a seed freeze it again.

/** The frozen instant: a Wednesday at noon, local time. */
export const FROZEN_ISO = '2026-10-14T12:00:00'

let RealDate: DateConstructor | null = null
let storyInstant = FROZEN_ISO

/**
 * Replace the global `Date` with a subclass whose no-argument constructor and
 * `Date.now()` return the story's instant; `new Date(value)` keeps working. Timers
 * are left alone. Idempotent: a second call re-freezes from the real constructor.
 */
export function freezeDate(iso = storyInstant): void {
  const Real = RealDate ?? Date
  RealDate = Real
  const at = new Real(iso).getTime()
  class Frozen extends Real {
    constructor(...args: unknown[]) {
      if (args.length) super(...(args as [number]))
      else super(at)
    }
    static now() { return at }
  }
  globalThis.Date = Frozen as DateConstructor
}

/**
 * Pin the clock for the story about to render: `parameters.clock` is an ISO instant
 * (local time when it has no offset), `'real'` for the real clock, or absent for
 * `FROZEN_ISO`. `withClock` and a seed freeze again at the same instant.
 */
export function pinStoryClock(clock: unknown): void {
  storyInstant = typeof clock === 'string' && clock !== 'real' ? clock : FROZEN_ISO
  if (clock === 'real') { if (RealDate) globalThis.Date = RealDate }
  else freezeDate()
}
