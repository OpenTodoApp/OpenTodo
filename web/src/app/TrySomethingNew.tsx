// "Try something new" (OpenSpec change settings-see-and-try, design D7): the features that
// are off, each a card with its line and Turn on, on the Settings home and at the end of
// the phone's settings list, so a feature is found where people look for what the app can
// do. The same list as the sidebar's features button (featureDiscovery, new-features-come-back):
// a feature a release added first, then the workspace's features for its owner and admins
// (online), then the person's own switches. Showing a new feature records it as offered, as
// the sheet does. A card stays after Turn on, saying On, until the page is left; Habits also
// turns on the person's own switch, as the Features page does (features-one-list D3).
import { useEffect, useMemo, useState } from 'react'
import { Button, Icon } from '../ui'
import { useDemo } from '../lib/demo'
import { moreFeatures, seenTip, type AnyFeature } from '../lib/featureDiscovery'
import { FEATURE_DISCOVERY_ORDER, featureLine, featureName, useCurrentWorkspaceRow } from '../lib/features'
import { setHabitsOn } from '../lib/habitPrefs'
import { t } from '../lib/i18n'
import { useUserPrefsRow } from '../lib/localData'
import { useOnline } from '../lib/online'
import { rowCopy } from '../lib/settingsCopy'
import { markTipsOffered, offeredTips } from '../lib/tips'
import { ALL_WORKSPACES } from '../lib/workspaces'
import { workspaceApi } from '../lib/workspaceApi'
import { act } from './actionError'
import { isPersonal, PERSONAL } from './personalFeatures'
import { routePath } from './router'
import { followLink } from './settingsLinks'
import { FEATURE_ICON } from './WorkspaceFeatures'
import { manages } from './workspaceRoles'

/** At most this many cards; the rest are one link away. */
const MAX_CARDS = 3

export function TrySomethingNew() {
  const ws = useCurrentWorkspaceRow()
  const prefs = useUserPrefsRow()
  const online = useOnline()
  const demo = useDemo()
  const manager = !!ws && ws.id !== ALL_WORKSPACES && manages(ws.role) && online
  const { off, fresh } = useMemo(() => {
    if (!ws || demo || prefs === undefined) return { off: [] as AnyFeature[], fresh: [] as AnyFeature[] }
    const m = moreFeatures(ws, manager, prefs, offeredTips(prefs))
    const workspace = FEATURE_DISCOVERY_ORDER.filter((id) => m.workspace.includes(id))
    return { off: [...new Set<AnyFeature>([...m.fresh, ...workspace, ...m.personal])], fresh: m.fresh }
  }, [ws, manager, prefs, demo])
  // The cards first shown stay while the page is open: one turned on says On instead of leaving.
  const [pinned, setPinned] = useState<{ shown: AnyFeature[]; more: number } | null>(null)
  const [turned, setTurned] = useState<readonly AnyFeature[]>([])
  useEffect(() => {
    if (pinned || off.length === 0) return
    const shown = off.slice(0, MAX_CARDS)
    setPinned({ shown, more: off.length - shown.length })
    const offered = shown.filter((id) => fresh.includes(id))
    if (offered.length) act(markTipsOffered(offered.map(seenTip)))
  }, [off, fresh, pinned])
  if (!pinned) return null
  const turnOn = (id: AnyFeature) => {
    setTurned((list) => [...list, id])
    if (isPersonal(id)) act(PERSONAL[id].set(true))
    else if (ws) act(workspaceApi.update(ws.id, { features: { [id]: true } }).then(() => (id === 'habits' ? setHabitsOn(true) : undefined)))
  }
  const name = (id: AnyFeature) => (isPersonal(id) ? rowCopy('features', id).label : featureName(id))
  const all = { view: 'settings' as const, section: 'features' as const, page: 'all' }
  return (
    <section aria-labelledby="settings-try-new" className="space-y-3" data-settings-try-new>
      <h2 id="settings-try-new" className="text-h3 font-semibold text-strong">{t('Try something new')}</h2>
      {/* At most three across; fewer when the text is large, so a card never gets narrower than 11rem
          (with large text on an iPad the three cards broke their words one per line). */}
      <ul className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(max(11rem,calc((100%-1.5rem)/3)),1fr))]">
        {pinned.shown.map((id) => {
          const on = turned.includes(id)
          return (
            <li key={id} className="flex items-center gap-3 rounded-card border border-dashed border-default bg-surface p-3.5 sm:flex-col sm:items-stretch sm:p-4" data-try-feature={id}>
              <span className="flex min-w-0 flex-1 flex-col gap-1 sm:gap-3">
                <span className="flex items-center gap-2.5 font-medium text-strong">
                  <span className="text-muted"><Icon name={isPersonal(id) ? PERSONAL[id].icon : FEATURE_ICON[id] ?? 'sliders-horizontal'} /></span>{name(id)}
                </span>
                <span className="text-meta text-muted">{isPersonal(id) ? t(PERSONAL[id].line) : featureLine(id)}</span>
              </span>
              {on
                ? <span className="flex min-h-8 shrink-0 items-center gap-1.5 text-meta font-medium text-accent" role="status"><Icon name="check" size="sm" />{t('On')}</span>
                : <Button size="sm" variant="secondary" className="shrink-0 sm:self-start" onClick={() => turnOn(id)} aria-label={`${t('Turn on')}: ${name(id)}`}>{t('Turn on')}</Button>}
            </li>
          )
        })}
      </ul>
      <a href={routePath(all)} className="inline-block text-meta text-accent underline" onClick={(e) => followLink(e, all)} data-try-new-all>
        {pinned.more > 0 ? t('{n, plural, one {# more feature} other {# more features}}', { n: pinned.more }) : t('All features')}
      </a>
    </section>
  )
}
