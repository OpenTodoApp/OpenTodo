// A workspace's picture: the switcher, the icon rail, and in All workspaces the
// project chip of each task (all-workspaces D8).
import { CatalogueIcon, hueFor, Icon, isCatalogueIcon } from '../ui'
import { t } from '../lib/i18n'
import type { Workspace } from '../lib/types'
import { workspaceLabel } from '../lib/workspaces'

const SIZES = { 16: 'size-4', 20: 'size-5', 24: 'size-6' } as const

/**
 * A workspace's picture (sidebar-brand-and-row-grid D1, app-shell "Workspace picture"):
 * its catalogue icon on its colour, else the first character of its name on its colour,
 * else on the neutral surface. Never the app's mark: the brand line carries that.
 */
export function WorkspaceMark({ workspace, size = 20, all = false }: { workspace: Pick<Workspace, 'icon' | 'color' | 'default' | 'name'> | undefined; size?: 16 | 20 | 24; all?: boolean }) {
  // All workspaces (all-workspaces D1): a neutral stack, never one workspace's colour.
  if (all) {
    return (
      <span aria-hidden="true" data-workspace-mark="all"
        className={`inline-flex shrink-0 items-center justify-center rounded-control border border-default bg-sunken text-muted dark:bg-raised ${SIZES[size]}`}>
        <Icon name="layers" size="xs" />
      </span>
    )
  }
  // Stored colours render through the palette's hues (design-system).
  const hue = workspace?.color ? hueFor(workspace.color) : undefined
  const name = workspace ? workspaceLabel(workspace.name, workspace.default) : t('Personal')
  const initial = (Array.from(name.trim())[0] ?? '').toLocaleUpperCase()
  const icon = workspace?.icon && isCatalogueIcon(workspace.icon) ? workspace.icon : null
  return (
    <span aria-hidden="true" data-hue={hue} data-workspace-mark={icon ? 'icon' : 'initial'}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-control font-semibold leading-none ${SIZES[size]} ${size === 24 ? 'text-meta' : 'text-hint'} ${hue ? 'bg-hue-soft text-hue' : 'border border-default bg-sunken text-muted dark:bg-raised'}`}>
      {/* The initial is drawn by CSS, not a text node: it is a picture, never part of the control's visible name (label-content-name-mismatch). */}
      {icon ? <CatalogueIcon name={icon} size="xs" fallback={<Initial c={initial} />} /> : <Initial c={initial} />}
    </span>
  )
}

function Initial({ c }: { c: string }) {
  return <span data-initial={c} className="before:content-[attr(data-initial)]" />
}
