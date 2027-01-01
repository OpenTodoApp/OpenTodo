// The sidebar's space switch (OpenSpec changes notes-space D1, D2, habits-space D1 to D3):
// the spaces that are on under the workspace control, as icons with the selected
// space's name beside its icon; nothing under two spaces. Choosing a space opens its
// home; the rail stacks one icon per space, named in its tooltip.
import { Icon, type IconName, Kbd, SegmentedControl, Tooltip } from '../ui'
import { currentSpace, setSpace, type Space, useSpaces } from '../lib/sidebarSpace'
import { useShortcutScope } from './shortcuts'
import { t } from '../lib/i18n'
import { keysOf } from '../lib/shortcuts'
import { navigate } from './router'
import { openStartView } from './startView'

/** Each space's icon (habits-space D2). */
export const SPACE_ICON: Record<Space, IconName> = { tasks: 'list-checks', notes: 'notebook-pen', habits: 'leaf', goals: 'flag', people: 'users' }

/** The key of the space at `index` among those that are on (space-switch-digits D1): `go.space1` for the first. */
const positionKey = (index: number) => `go.space${index + 1}`

/**
 * `g 1` to `g 5` (space-switch-digits D1), mounted once by the shell: the space at that
 * position among those that are on opens its home; no space there, or no switch (fewer
 * than two spaces), does nothing.
 */
export function useSpacePositionKeys(): void {
  const spaces = useSpaces()
  const at = (i: number) => () => (spaces.length >= 2 && spaces[i] ? chooseSpace(spaces[i], currentSpace()) : false)
  useShortcutScope('global', Object.fromEntries([0, 1, 2, 3, 4].map((i) => [positionKey(i), at(i)])))
}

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

/** The position digit at an option's bottom end corner, over its edge, so the switch keeps its size. */
export const CORNER_DIGIT = 'pointer-events-none absolute -bottom-2 end-0 px-1! py-0! leading-3.5'

export function SpaceSwitch({ space, collapsed }: { space: Space; collapsed: boolean }) {
  const spaces = useSpaces()
  if (spaces.length < 2) return null
  // Each option is named with its position key, and shows its digit while hints are on (space-switch-digits D2).
  const options = spaces.map((s, i) => ({ id: s, label: spaceLabel(s), icon: SPACE_ICON[s], shortcut: keysOf(positionKey(i)), hint: String(i + 1) }))
  if (collapsed) {
    return (
      <div role="group" aria-label={t('Space')} className="mb-2 flex flex-col items-center gap-0.5" data-space-switch>
        {options.map((o) => (
          <Tooltip key={o.id} label={o.label} shortcut={o.shortcut} side="right">
            <button type="button" aria-label={o.label} aria-pressed={space === o.id} data-segment={o.id} onClick={() => chooseSpace(o.id, space)}
              className={`relative flex min-h-8 w-full items-center justify-center rounded-control ${space === o.id ? 'bg-selected text-strong' : 'text-faint hover:bg-hover hover:text-default'}`}>
              <Icon name={o.icon} />
              <Kbd k={o.hint} only hint className={CORNER_DIGIT} data-space-digit />
            </button>
          </Tooltip>
        ))}
      </div>
    )
  }
  // The row's width in every space (sidebar-edge-toggle D1); the selected space's name beside its icon (habits-space D1).
  // With two spaces a click anywhere on the switch flips it, so the pointer can stay put (#4087).
  const other = spaces.length === 2 ? spaces.find((s) => s !== space) : undefined
  return <SegmentedControl options={options} value={space} onChange={(s) => chooseSpace(s, space)} onReselect={other ? () => chooseSpace(other, space) : undefined} label={t('Space')} labels="selected" className="mb-2 w-full" data-space-switch />
}
