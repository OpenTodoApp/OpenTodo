// The date-only tasks on a touch screen or a narrow window (GitHub issue 775,
// time-blocking "Unscheduled lane on a touch screen", calm-calendar D2): one line of
// the chips that fit and "+N", folded by default; activating it shows the rows, the
// choice remembered on this device, never synced. One choice for every day's line,
// so the columns of a Week stay aligned.
import { createStoredValue } from '../../lib/deviceStorage'
import { useMediaQuery } from '../../ui'

export const LANE_FOLD_KEY = 'calendar.laneFold'
/** Where the lane folds: a touch screen, or a window narrower than the desktop header (48rem). */
export const COMPACT_LANE_QUERY = '(pointer: coarse), (max-width: 47.99rem)'

export type LaneFold = 'open' | 'closed' | null

const fold = createStoredValue<LaneFold>(LANE_FOLD_KEY, {
  parse: (raw) => (raw === 'open' || raw === 'closed' ? raw : null),
  serialize: (v) => v,
})

export const useLaneFold = fold.use
export const setLaneFold = (v: LaneFold) => fold.set(v)
export const useCompactLane = () => useMediaQuery(COMPACT_LANE_QUERY)

/**
 * How a compact lane of `count` items shows: `toggle` whether it can fold, `open`
 * whether its rows show. A non-empty lane is folded into its line until this device
 * chooses "open"; an empty one draws nothing.
 */
export function laneShape(count: number, choice: LaneFold): { toggle: boolean; open: boolean } {
  if (count === 0) return { toggle: false, open: true }
  return { toggle: true, open: choice === 'open' }
}

/** The tallest the all-day strips and lanes grow before they scroll: three and a half rows, at most a quarter of the screen. */
export const LANE_REGION_MAX = 'min(calc(var(--size-row) * 3.5), 25dvh)'
