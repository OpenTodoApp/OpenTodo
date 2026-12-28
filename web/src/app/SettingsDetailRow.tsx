// A row that opens a detail view (OpenSpec change settings-see-and-try, design D1): a
// list or a flow that would crowd its page opens on its own, from one line with its
// name, its state in a word and a chevron. It sits among the page's setting rows.
import { Icon } from '../ui'
import type { SettingsSectionId } from './router'
import { routePath } from './router'
import { followLink } from './settingsLinks'

export function SettingsDetailRow({ section, page, anchor, label, value }: { section: SettingsSectionId; page: string; anchor?: string; label: string; value?: string }) {
  const to = { view: 'settings' as const, section, page, ...(anchor ? { anchor } : {}) }
  return (
    <a href={routePath(to)} data-settings-detail={page}
      className="-mx-4 flex min-h-14 items-center gap-3 px-4 py-3 text-body hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
      onClick={(e) => followLink(e, to)}>
      <span className="min-w-0 flex-1 font-medium text-strong">{label}</span>
      {value && <span className="user-text max-w-[45%] truncate text-meta text-muted">{value}</span>}
      <span className="shrink-0 text-faint"><Icon name="chevron-right" size="sm" /></span>
    </a>
  )
}
