// The touch tablet (OpenSpec change calm-mobile, phone-ui "Tablet bar and panel"):
// from 768 px up to a laptop's 1280 px on a touch screen the shell shows a floating
// icon rail instead of the sidebar column, and a task opens in a panel that floats
// over the trailing side. A mouse or trackpad keeps the sidebar at every width, and so
// does a phone held sideways (under 40 rem tall), where the rail would reach the safe areas.
import { useMediaQuery } from '../ui'

/** Whether the shell is the touch tablet's: from 48 rem, below 80 rem, 40 rem tall, on a coarse pointer (plain queries). */
export function useTabletUi(): boolean {
  const wide = useMediaQuery('(min-width: 48rem)')
  const laptop = useMediaQuery('(min-width: 80rem)')
  const tall = useMediaQuery('(min-height: 40rem)')
  const touch = useMediaQuery('(pointer: coarse)')
  return wide && !laptop && tall && touch
}
