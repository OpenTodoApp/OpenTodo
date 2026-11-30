// The workbench's clock. `.storybook/preview.tsx` freezes it before every story, so no
// story depends on the day it is rendered; `withClock` and a seed freeze it again.
import { resettable } from '../../lib/moduleState'

/** The frozen instant: a Wednesday at noon, local time. */
export const FROZEN_ISO = '2026-10-14T12:00:00'

const RealDate = Date
const at = new RealDate(FROZEN_ISO).getTime()

// `new Date()` and `Date.now()` give the frozen instant, `Date()` its string; `new
// Date(value)`, the statics and `instanceof Date` (dates made before a freeze, or read
// back from IndexedDB) work as the real ones. Date.now does not advance.
const Frozen: DateConstructor = new Proxy(RealDate, {
  construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [at], newTarget),
  apply: () => new RealDate(at).toString(),
  get: (target, key, receiver) =>
    key === 'now' ? () => at
      : key === Symbol.hasInstance ? (x: unknown) => x instanceof RealDate
        : Reflect.get(target, key, receiver),
})

/** Replace the global `Date` with the frozen one. Idempotent. */
export function freezeDate(): void {
  globalThis.Date = Frozen
}

// Tests that import the fixtures get the real Date back before each case.
resettable('storyClock', () => { globalThis.Date = RealDate })
