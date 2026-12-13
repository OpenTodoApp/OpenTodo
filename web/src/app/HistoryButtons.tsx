// Back and Forward in the installed app (OpenSpec change installed-app-history, D1, D2):
// the window has no browser bar, so the sidebar's header row offers the two steps through
// the window's history. Each is off where the Navigation API says there is no step; a
// browser without that API leaves both on (a step with nowhere to go does nothing).
import { useSyncExternalStore } from 'react'
import { IconButton } from '../ui'
import { t } from '../lib/i18n'

interface NavigationLike extends EventTarget {
  canGoBack: boolean
  canGoForward: boolean
}

const navigation = (): NavigationLike | undefined => (window as Window & { navigation?: NavigationLike }).navigation

function subscribe(fn: () => void): () => void {
  const n = navigation()
  n?.addEventListener('currententrychange', fn)
  return () => n?.removeEventListener('currententrychange', fn)
}

const canGoBack = () => navigation()?.canGoBack ?? true
const canGoForward = () => navigation()?.canGoForward ?? true

/** Right to left the arrows point the other way, like the reading direction. */
const MIRROR = 'rtl:-scale-x-100'

export function HistoryButtons() {
  const back = useSyncExternalStore(subscribe, canGoBack)
  const forward = useSyncExternalStore(subscribe, canGoForward)
  return (
    <>
      <IconButton icon="arrow-left" label={t('Back')} size="sm" className={MIRROR} disabled={!back} onClick={() => history.back()} data-history-back />
      <IconButton icon="arrow-right" label={t('Forward')} size="sm" className={MIRROR} disabled={!forward} onClick={() => history.forward()} data-history-forward />
    </>
  )
}
