// What the first load knows of the drawer under the finger (drawer-follows-finger). The drag itself
// (drawerDrag.ts) is loaded after the first paint, and only in the Android app that lists it.
import { has } from '../lib/shell'
import { DESKTOP_HEADER_QUERY } from '../ui'
import type { DrawerPort } from './drawerDrag'

/** How far the drawer is in, 0 to 1: the scrim's opacity while a drag or its settling runs. */
export const DRAWER_SHOWN = '--drawer-shown'
/** The start strip where a drag is the drawer's, whatever lies under it (also the app's Frame.STRIP_DP). */
export const DRAWER_STRIP = 48

/** On the document: this page knows the app's drag. Its value is `ready` once the drag is loaded. */
const MARK = 'data-drawer-drag'

/** The Android app on a phone, once the drag is loaded: a sideways drag is the drawer's. Elsewhere, and with an app from before this, nothing changes. */
export const pullsDrawer = () => has('drawer-drag') && document.documentElement.getAttribute(MARK) === 'ready' && !window.matchMedia?.(DESKTOP_HEADER_QUERY).matches

/**
 * Lets the drawer follow the page's touches and the app's. The mark on the document tells the app that
 * this page knows the drag; it is there at once, because the app asks when the page starts. Until the
 * drag is loaded the page declines what the app reports, and a load that fails takes the mark away.
 */
export function followDrawer(port: DrawerPort, el: () => HTMLElement | null, strip: () => boolean): () => void {
  if (!has('drawer-drag')) return () => undefined
  const root = document.documentElement
  let stop: (() => void) | undefined, gone = false
  root.setAttribute(MARK, '')
  import('./drawerDrag').then(({ createDrawerDrag, onShellDrawerDrag, watchDrawerTouches }) => {
    if (gone) return
    root.setAttribute(MARK, 'ready')
    const drag = createDrawerDrag(port, el)
    const stops = [watchDrawerTouches(drag, port, { drags: pullsDrawer, strip }), onShellDrawerDrag(drag, pullsDrawer)]
    stop = () => { for (const s of stops) s(); drag.dispose() }
  }, () => { if (!gone) root.removeAttribute(MARK) })
  return () => { gone = true; root.removeAttribute(MARK); stop?.() }
}
