// A section's overview (OpenSpec change settings-subpages, design D1–D2): one row
// per sub-page with its icon, its name and its state in a word ("Webhooks · 2",
// "Calendar feeds · Off"), each a link to /settings/<section>/<page>. Flat hairline
// rows like a settings card, no card surface (Precision). The states load once,
// together, under the page's pending gate; offline they are left out. A warning or
// danger state shows as a status dot in that tone, any other as plain text
// (settings-foundation D5).
import type { User } from '../lib/types'
import { Icon, StatusIndicator } from '../ui'
import { useOnline } from '../lib/online'
import { useLoaded } from '../lib/useLoaded'
import { routePath } from './router'
import { followLink } from './settingsLinks'
import { useSettingsPending } from './settingsPending'
import { pageStatus, type PageState } from './settingsStatus'
import { visiblePages, type SettingsSection } from './settingsSections'

export function SettingsOverview({ section, user }: { section: SettingsSection; user: User }) {
  const pages = visiblePages(user, section)
  const online = useOnline()
  const key = pages.map((p) => p.id).join(',')
  const { data: status, loading } = useLoaded<Record<string, PageState>>(async () => {
    const pairs = await Promise.all(pages.map(async (p) => [p.id, await pageStatus(user, section.id, p.id)] as const))
    return Object.fromEntries(pairs.filter((x): x is readonly [string, PageState] => !!x[1]))
    // The page list is keyed by its ids; the user only matters by identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section.id, key, user.id], { initial: {}, when: online })
  useSettingsPending(loading)
  return (
    <nav aria-label={section.label} data-settings-overview-list={section.id}>
      <ul className="divide-y divide-soft border-y border-soft">
        {pages.map((p) => {
          const href = routePath({ view: 'settings', section: section.id, page: p.id })
          return (
            <li key={p.id} className={p.apart ? 'mt-6 border-t border-soft' : undefined}>
              <a href={href} data-settings-subpage={p.id}
                className="flex min-h-11 items-center gap-3 rounded-control px-1 py-2 text-body hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
                onClick={(e) => followLink(e, { view: 'settings', section: section.id, page: p.id })}>
                <span className="shrink-0 text-muted"><Icon name={p.icon} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-default">{p.label}</span>
                  {p.line && <span className="block text-meta text-muted" data-settings-subpage-line>{p.line()}</span>}
                </span>
                {status[p.id] && (status[p.id].tone
                  ? <span className="flex max-w-[45%] min-w-0 justify-end" data-settings-status><StatusIndicator tone={status[p.id].tone!}>{status[p.id].text}</StatusIndicator></span>
                  : <span className="user-text max-w-[45%] truncate text-meta text-muted" data-settings-status>{status[p.id].text}</span>)}
                <span className="shrink-0 text-faint"><Icon name="chevron-right" size="sm" /></span>
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
