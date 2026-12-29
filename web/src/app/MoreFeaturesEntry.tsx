// "n more features" (OpenSpec changes start-guide-discovery D6, new-features-come-back):
// a quiet button in the sidebar's footer, beside the bell, away from the work in the list
// above, in the sidebar, the rail and the phone drawer. It counts the features that are
// off: the current workspace's, when the person can turn them on, and the person's own
// switches that start off (People, Goals and the rest), so nobody has to look in Settings
// to learn that more exists. It leaves when every feature is on. "Hide this button" puts
// `features` into user_prefs.tips; after that it comes back only for a feature a release
// added (lib/featureDiscovery NEW_FEATURES), once, until its sheet has been opened.
import { Suspense, useMemo, useState } from 'react'
import { Button, Tooltip } from '../ui'
import { useDemo } from '../lib/demo'
import { moreFeatures, moreFeaturesCount, type AnyFeature } from '../lib/featureDiscovery'
import { useCurrentWorkspaceRow } from '../lib/features'
import { t } from '../lib/i18n'
import { lazy } from '../lib/lazy'
import { useUserPrefsRow } from '../lib/localData'
import { offeredTips } from '../lib/tips'
import { ALL_WORKSPACES } from '../lib/workspaces'
import { manages } from './workspaceRoles'

const MoreFeaturesSheet = lazy(() => import('./MoreFeaturesSheet'))

/** What the button offers now, and the number beside it (0: no button). */
function useMoreFeatures() {
  const ws = useCurrentWorkspaceRow()
  const row = useUserPrefsRow()
  const demo = useDemo()
  const manager = !!ws && ws.id !== ALL_WORKSPACES && manages(ws.role)
  return useMemo(() => {
    if (!ws || demo || row === undefined) return { ws, manager, n: 0, fresh: [] as AnyFeature[] }
    const tips = offeredTips(row)
    const m = moreFeatures(ws, manager, row, tips)
    return { ws, manager, n: moreFeaturesCount(m, tips.includes('features')), fresh: m.fresh }
  }, [ws, row, demo, manager])
}

/** The footer's button, beside the bell: the blocks icon with the number off, opening the sheet. */
export function MoreFeaturesButton({ compact }: { compact: boolean }) {
  const { ws, manager, n, fresh } = useMoreFeatures()
  // The new features as they were on opening: the sheet records them as offered, and they stay first until it closes.
  const [open, setOpen] = useState<readonly AnyFeature[] | null>(null)
  if (n === 0 && !open) return null
  const label = t('{n, plural, one {# more feature} other {# more features}}', { n })
  return (
    <>
      {n > 0 && (
        <Tooltip label={label} side={compact ? 'right' : 'top'}>
          <Button variant="ghost" icon="blocks" className={`touch-target relative text-body ${compact ? 'w-full justify-center px-0' : ''}`} aria-label={label} aria-haspopup="dialog"
            onClick={() => setOpen(fresh)} data-more-features-open data-more-features={n}>
            {/* A quiet number, never a filled badge (app-shell "Notification bell marker"). */}
            <span aria-hidden="true" className="absolute inset-e-0.5 top-0.5 text-hint font-medium tabular-nums text-faint">{n}</span>
          </Button>
        </Tooltip>
      )}
      {open && <Suspense fallback={null}><MoreFeaturesSheet ws={ws} manager={manager} fresh={open} onClose={() => setOpen(null)} /></Suspense>}
    </>
  )
}
