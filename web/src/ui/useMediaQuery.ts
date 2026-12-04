// A media query as React state (OpenSpec change ux-overhaul, app-shell "No desktop
// top bar"): the page header and the shell's phone bar mount a page's actions in
// one place at a time, so a menu or a dialog never exists twice.
import { useMemo, useSyncExternalStore } from 'react'

export function useMediaQuery(query: string): boolean {
  const { subscribe, getSnapshot } = useMemo(() => {
    const media = globalThis.matchMedia?.(query)
    const print = globalThis.matchMedia?.('print')
    let screenMatches = media?.matches ?? true
    return {
      subscribe(onChange: () => void) {
        media?.addEventListener?.('change', onChange)
        print?.addEventListener?.('change', onChange)
        return () => {
          media?.removeEventListener?.('change', onChange)
          print?.removeEventListener?.('change', onChange)
        }
      },
      getSnapshot() {
        // Printing measures width queries against the paper. Keep the screen mounted
        // while print CSS lays out its contents, even if the paper crosses a breakpoint.
        if (media && !print?.matches) screenMatches = media.matches
        return screenMatches
      },
    }
  }, [query])
  return useSyncExternalStore(subscribe, getSnapshot, () => true)
}

/** The breakpoint above which the page header shows its own title row (below it, the shell's phone bar does). */
export const DESKTOP_HEADER_QUERY = '(min-width: 48rem)'
