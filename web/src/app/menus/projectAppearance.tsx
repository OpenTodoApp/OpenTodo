import { HUES, IconPicker, TOUCH_GRID, hueFor, type ActionItem } from '../../ui'
import { hueName } from '../../lib/colourNames'
import { t } from '../../lib/i18n'
import { projectEditUndoable, projectRenameUndoable } from '../../lib/undoActions'
import type { Project } from '../../lib/types'
import { act } from '../actionError'
import { appearanceItem } from './objectMenu'

export async function renameProject(project: Project, value: string) {
  const name = value.trim()
  if (name && name !== project.name) await projectRenameUndoable(project.id, name)
}

export function ProjectIconPicker({ icon, color, onPick, onClose }: {
  icon: string | null | undefined
  color?: string
  onPick: (icon: string | null) => void
  onClose: () => void
}) {
  return <IconPicker value={icon} color={color} onClose={onClose} noneMark={<ProjectDot color={color} />} onPick={onPick} />
}

/** "No icon" in a project's icon picker: its colour dot. */
function ProjectDot({ color }: { color?: string }) {
  return <span data-hue={color ? hueFor(color) : undefined} className={`block size-2.5 rounded-full ${color ? 'bg-hue-solid' : 'bg-faint'}`} />
}

/** The project menu's Appearance… (menus-one-order): its colour, then its icon. A project always has a colour. */
export function projectAppearanceItem(project: Project): ActionItem {
  return appearanceItem({
    colour: { value: project.color, pick: (hex) => { if (hex) setProjectColour(project, hex) } },
    icon: { value: project.icon, noneMark: (colour) => <ProjectDot color={colour} />, pick: (icon) => act(projectEditUndoable(project.id, { icon }, t('Project updated'))) },
  })
}

/** The new project form's swatches (SidebarAppearance). */
export function ColourSwatches({ color, onPick, onDefault }: {
  color?: string
  onPick: (color: string) => void
  onDefault?: () => void
}) {
  const current = color ? hueFor(color) : undefined
  return (
    <div role="group" aria-label={t('Colour')} className={`flex flex-wrap gap-1 px-1.5 py-1.5 in-data-[overlay=sheet]:px-3 ${TOUCH_GRID}`}>
      {onDefault && <button type="button" aria-label={t('Automatic')} aria-pressed={!color} onClick={onDefault}
        className="touch-target inline-flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus">
        <span className={`block size-5 rounded-full border border-dashed border-strong${!color ? ' ring-2 ring-accent ring-offset-1 ring-offset-surface' : ''}`} />
      </button>}
      {HUES.map((h) => (
        <button key={h.name} type="button" aria-pressed={h.name === current} aria-label={t('Colour {name}', { name: hueName(h.name) })}
          className="touch-target inline-flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus"
          onClick={() => onPick(h.hex)}>
          <span data-hue={h.name} className={`block size-5 rounded-full bg-hue-solid ${h.name === current ? 'ring-2 ring-accent ring-offset-1 ring-offset-surface' : ''}`} />
        </button>
      ))}
    </div>
  )
}

export function setProjectColour(project: Project, color: string) {
  act(projectEditUndoable(project.id, { color }, t('Colour {name}', { name: hueName(hueFor(color)) })))
}
