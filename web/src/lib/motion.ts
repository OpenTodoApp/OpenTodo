// The motion tokens, read from script (OpenSpec change design-system-consolidation D10;
// design-system "Animations in script follow the motion tokens"). An animation started
// with `element.animate()` takes its duration from here, never from a number of its
// own, so it obeys the 400 ms ceiling and is zero under the no-motion attribute.

export type MotionStep = 'ui' | 'emphasis' | 'moment'

/** The stylesheet's values, for a document without the stylesheet (tests, a worker). */
const FALLBACK: Record<MotionStep, number> = { ui: 120, emphasis: 250, moment: 400 }

/** The duration of a motion step in ms, as the root resolves `--duration-<step>` now. */
export function motionMs(step: MotionStep): number {
  if (typeof document === 'undefined') return FALLBACK[step]
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--duration-${step}`).trim()
  const m = /^(\d+(?:\.\d+)?)(ms|s)$/.exec(value)
  return m ? Number(m[1]) * (m[2] === 's' ? 1000 : 1) : FALLBACK[step]
}
