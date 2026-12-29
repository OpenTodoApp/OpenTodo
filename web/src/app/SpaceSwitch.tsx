// The sidebar's space switch (OpenSpec changes notes-space D1, D2, habits-space D1 to D3):
// the spaces that are on under the workspace control, as icons with the selected
// space's name beside its icon; nothing under two spaces. Choosing a space opens its
// home; the rail stacks one icon per space, named in its tooltip.
import { Icon, type IconName, SegmentedControl, Tooltip } from '../ui'
import { setSpace, type Space, useSpaces } from '../lib/sidebarSpace'
import { t } from '../lib/i18n'
import { keysOf } from '../lib/shortcuts'
import { navigate } from './router'
import { openStartView } from './startView'

/** Each space's icon (habits-space D2). */
export const SPACE_ICON: Record<Space, IconName> = { tasks: 'list-checks', notes: 'notebook-pen', habits: 'leaf', goals: 'flag', people: 'users' }

/** The keys that open each space's home (space-switch-keys D1): Tasks opens the start view. */
export const SPACE_KEYS: Record<Space, string> = { tasks: 'go.start', notes: 'go.notes', habits: 'go.habits', goals: 'go.goals', people: 'go.people' }

const spaceLabel = (s: Space) => s === 'notes' ? t('Notes') : s === 'habits' ? t('Habits') : s === 'goals' ? t('Goals') : s === 'people' ? t('People') : t('Tasks')

/** Shows `space` and opens its home: the start view for Tasks, the Notes page for Notes, the Habits screen for Habits, the Goals screen for Goals, All people for People. */
export function chooseSpace(space: Space, shown: Space): void {
  if (space === shown) return
  setSpace(space)
  if (space === 'notes') navigate({ view: 'notes' })
  else if (space === 'habits') navigate({ view: 'habits' })
  else if (space === 'goals') navigate({ view: 'goals' })
  else if (space === 'people') navigate({ view: 'people' })
  else void openStartView()
}

export function SpaceSwitch({ space, collapsed }: { space: Space; collapsed: boolean }) {
  const spaces = useSpaces()
  if (spaces.length < 2) return null
  const options = spaces.map((s) => ({ id: s, label: spaceLabel(s), icon: SPACE_ICON[s], shortcut: keysOf(SPACE_KEYS[s]) }))
  if (collapsed) {
    return (
      <div role="group" aria-label={t('Space')} className="mb-2 flex flex-col items-center gap-0.5" data-space-switch>
        {options.map((o) => (
          <Tooltip key={o.id} label={o.label} shortcut={o.shortcut} side="right">
            <button type="button" aria-label={o.label} aria-pressed={space === o.id} data-segment={o.id} onClick={() => chooseSpace(o.id, space)}
              className={`flex min-h-8 w-full items-center justify-center rounded-control ${space === o.id ? 'bg-selected text-strong' : 'text-faint hover:bg-hover hover:text-default'}`}>
              <Icon name={o.icon} />
            </button>
          </Tooltip>
        ))}
      </div>
    )
  }
  // The row's width in every space (sidebar-edge-toggle D1); the selected space's name beside its icon (habits-space D1).
  return <SegmentedControl options={options} value={space} onChange={(s) => chooseSpace(s, space)} label={t('Space')} labels="selected" className="mb-2 w-full" data-space-switch />
}
