import { type RefObject, useEffect } from 'react'
import { onPageVisibility } from './platform'

/**
 * Runs `refresh` on mount, every `ms` while the page is visible, and again when the
 * page becomes visible or the browser comes back online. Interval ticks are skipped
 * while `busy.current` is above zero (a request of the caller's own is in flight).
 * `refresh` should be stable (useCallback): a new one starts over.
 */
export function useRefreshWhileVisible(refresh: () => unknown, ms: number, busy?: RefObject<number>): void {
  useEffect(() => {
    const visible = () => document.visibilityState === 'visible'
    const again = () => { if (visible()) void refresh() }
    void refresh()
    const tick = window.setInterval(() => { if (visible() && !busy?.current) void refresh() }, ms)
    window.addEventListener('online', again)
    const offVisible = onPageVisibility(again)
    return () => {
      window.clearInterval(tick)
      window.removeEventListener('online', again)
      offVisible()
    }
  }, [refresh, ms, busy])
}
