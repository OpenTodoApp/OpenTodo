// Theme links at start and after sign-in (OpenSpec change theme-library, design D3):
// a visit to /theme keeps the link on the device and replaces the address with
// Settings › Appearance through the router, so the fragment leaves the address bar
// and the history entry; a link kept through sign-in takes the signed-in visitor
// there. lib/theme/pendingLink.ts loads only when one of them applies.
import { readString } from '../lib/deviceStorage'
import { PENDING_THEME_LINK } from '../lib/theme/pendingKey'
import { navigate } from './router'

const APPEARANCE = { view: 'settings', section: 'appearance', page: 'theme' } as const

/** Before the first render: on /theme, keep the link and move to Appearance. */
export async function openThemeLinkAtStart(loc: Pick<Location, 'pathname' | 'hash'> = location): Promise<void> {
  if (!/^\/theme\/?$/.test(loc.pathname)) return
  const m = await import('../lib/theme/pendingLink')
  if (m.captureThemeLink(loc)) navigate(APPEARANCE, { replace: true })
}

/** Once signed in: a link that waits (less than an hour old) opens Appearance, unless it is open. */
export async function followPendingThemeLink(loc: Pick<Location, 'pathname'> = location): Promise<void> {
  if (!readString(PENDING_THEME_LINK) || /^\/settings\/appearance\/theme\/?$/.test(loc.pathname)) return
  const m = await import('../lib/theme/pendingLink')
  if (m.hasPendingThemeLink()) navigate(APPEARANCE, { replace: true })
}
