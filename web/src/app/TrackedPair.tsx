// Tracked time beside the estimate, `22m / 5m` (time-tracking "Tracked time over the
// estimate"): the row chip and the task page's Estimate row draw the same pair, and
// only the tracked figure turns to the danger tone once it is over the estimate.
import { formatMinutes } from '../lib/duration'
import { trackedOver } from '../lib/time'

export function TrackedPair({ tracked, estimate }: { tracked: number; estimate: number }) {
  const over = trackedOver(tracked, estimate)
  return <><span className={over ? 'text-danger' : undefined} data-over={over ? '' : undefined}>{formatMinutes(tracked)}</span>{` / ${formatMinutes(estimate)}`}</>
}
