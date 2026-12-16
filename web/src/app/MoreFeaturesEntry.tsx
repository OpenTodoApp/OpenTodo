// "n more features" (OpenSpec change start-guide-discovery, design D6): a quiet button
// in the sidebar's footer, beside the bell, away from the work in the list above, in
// the sidebar, the rail and the phone drawer, while the current workspace has features
// off and the person can turn them on. It opens a sheet with the same tiles as the
// setup's Turn on what you need, each with its line, so nobody has to look in Settings to
// learn that more exists. It leaves when every feature is on, and "Hide this button"
// in the sheet puts `features` into user_prefs.tips so no device shows it again.
import { Suspense, useState } from 'react'
import { Button, Dialog, Tooltip } from '../ui'
import { useDemo } from '../lib/demo'
import { FEATURES, featureOn, useCurrentWorkspaceRow } from '../lib/features'
import { t } from '../lib/i18n'
import { lazy } from '../lib/lazy'
import { useUserPrefsRow } from '../lib/localData'
import { useOnline } from '../lib/online'
import { markTipOffered, offeredTips } from '../lib/tips'
import { act } from './actionError'
import { manages } from './workspaceRoles'

const WorkspaceFeatures = lazy(() => import('./WorkspaceFeatures'))

/** How many features the current workspace has off, when this person can turn them on and has not hidden the row; else 0. */
export function useMoreFeatures(): number {
  const ws = useCurrentWorkspaceRow()
  const row = useUserPrefsRow()
  const demo = useDemo()
  if (!ws || demo || !manages(ws.role) || row === undefined || offeredTips(row).includes('features')) return 0
  return FEATURES.filter((id) => !featureOn(ws, id)).length
}

/** The footer's button, beside the bell: the blocks icon with the number off, opening the sheet. */
export function MoreFeaturesButton({ compact }: { compact: boolean }) {
  const n = useMoreFeatures()
  const [open, setOpen] = useState(false)
  if (n === 0) return null
  const label = t('{n, plural, one {# more feature} other {# more features}}', { n })
  return (
    <>
      <Tooltip label={label} side={compact ? 'right' : 'top'}>
        <Button variant="ghost" icon="blocks" className={`touch-target relative text-body ${compact ? 'w-full justify-center px-0' : ''}`} aria-label={label} aria-haspopup="dialog"
          onClick={() => setOpen(true)} data-more-features-open data-more-features={n}>
          {/* A quiet number, never a filled badge (app-shell "Notification bell marker"). */}
          <span aria-hidden="true" className="absolute inset-e-0.5 top-0.5 text-hint font-medium tabular-nums text-faint">{n}</span>
        </Button>
      </Tooltip>
      {open && <MoreFeaturesSheet onClose={() => setOpen(false)} />}
    </>
  )
}

/** The sheet: the workspace's tiles with their lines and What each one does; each switch writes at once. */
function MoreFeaturesSheet({ onClose }: { onClose: () => void }) {
  const ws = useCurrentWorkspaceRow()
  const online = useOnline()
  return (
    <Dialog title={t('More features')} onClose={onClose} placement="sheet" size="md" testId="more-features">
      {!online && <p className="pb-3 text-meta text-muted" data-more-features-offline>{t('Turning these on needs a connection to your server.')}</p>}
      {ws && <Suspense fallback={null}><WorkspaceFeatures ws={ws} online={online} described /></Suspense>}
      <div className="mt-4 flex justify-end">
        <Button size="sm" variant="ghost" icon="eye-off" data-more-features-hide onClick={() => { onClose(); act(markTipOffered('features')) }}>{t('Hide this button')}</Button>
      </div>
    </Dialog>
  )
}
