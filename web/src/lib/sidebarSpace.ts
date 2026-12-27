// The sidebar's space (OpenSpec changes notes-space D1 to D3, habits-space D3, D4):
// Tasks, Notes or Habits, kept on this device only (never synced, never an op). The
// route decides it where the screen clearly belongs to one; neutral screens keep the
// last one. A space that is switched off reads as Tasks, without writing.
import { readString, writeString } from './deviceStorage'
import { useFeatures } from './features'
import { useGoalsEnabled } from './goalPrefs'
import { useHabitsEnabled } from './habitPrefs'
import { useWorkspaceState } from './localData'
import { resettable } from './moduleState'
import { usePeopleEnabled } from './peoplePrefs'
import { useEffect, useMemo, useSyncExternalStore } from 'react'

export type Space = 'tasks' | 'notes' | 'habits' | 'goals' | 'people'

const SPACES: readonly string[] = ['tasks', 'notes', 'habits', 'goals', 'people']

export const SPACE_KEY = 'ot.sidebar.space'

/** Screens that keep the space as it was: they hold neither tasks nor notes, or both (the Trash). */
const NEUTRAL = new Set(['settings', 'help', 'import', 'theme-editor', 'ask', 'trash', 'invite', 'project-invite', 'workspace-invite', 'reset', 'confirm-email', 'forgot', 'verify', 'public', 'share', 'display'])

/** The space a screen belongs to, or null for a neutral one (D3); the Habits screen and a habit's page are Habits (habits-space D4). */
export function spaceOfView(view: string): Space | null {
  return view === 'notes' ? 'notes' : view === 'habits' ? 'habits' : view === 'goals' ? 'goals' : view === 'people' ? 'people' : NEUTRAL.has(view) ? null : 'tasks'
}

/** The stored space, or Tasks for anything else. */
const stored = (): Space => { const s = readString(SPACE_KEY); return s && SPACES.includes(s) ? s as Space : 'tasks' }

/** `space` if it is on, else Tasks (habits-space D3): a device that stored a space now off falls back without writing. */
export function readSpace(space: Space, on: readonly Space[]): Space {
  return on.includes(space) ? space : 'tasks'
}

const listeners = new Set<() => void>()
let space: Space = stored()
resettable('sidebarSpace', () => { space = stored() })

/** The space shown now. */
export const currentSpace = (): Space => space

/** Shows `next`, remembered on the device; storage refused, it holds for the visit. */
export function setSpace(next: Space): void {
  if (next === space) return
  space = next
  writeString(SPACE_KEY, next)
  listeners.forEach((fn) => fn())
}

/** Follows a route: its space when it has one, else unchanged. */
export function followView(view: string): void {
  const s = spaceOfView(view)
  if (s) setSpace(s)
}

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

export function useSpace(): Space {
  return useSyncExternalStore(subscribe, currentSpace, currentSpace)
}

/**
 * The spaces that are on (habits-space D3): Tasks, then Notes with the workspace's
 * Notes on, then Habits, Goals and People with each on; none in All workspaces.
 */
export function useSpaces(): Space[] {
  const on = useFeatures()
  const habits = useHabitsEnabled()
  const goals = useGoalsEnabled()
  const people = usePeopleEnabled()
  const all = !!useWorkspaceState().all
  const notes = on('notes')
  return useMemo(() => all ? [] : (['tasks', notes && 'notes', habits && 'habits', goals && 'goals', people && 'people'] as const).filter((s): s is Space => !!s), [all, notes, habits, goals, people])
}

/** The space shown with the screen `view`: its own, else the chosen one, read as Tasks when off; the choice follows the screen. */
export function useShownSpace(view: string): Space {
  const chosen = useSpace()
  const on = useSpaces()
  useEffect(() => followView(view), [view])
  return readSpace(spaceOfView(view) ?? chosen, on)
}
