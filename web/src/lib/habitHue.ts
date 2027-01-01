// A habit's colour (OpenSpec change habits-home D8, habits-polish D5): its own, else its
// project's, else one of the palette's hues picked by its id, never red. Shared by the app's
// habit screens and the widgets' publication (iphone-habits-widget D1).
import { HUES, hueFor, type HueName } from '../ui/tokens/palette'
import type { Task } from './types'

/** A stable small hash of an id, so every device picks the same hue. */
function hashOf(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return h
}

/** The habit's hue: its own colour, else its project's, else one of the 12 picked by its id. */
export function habitHue(task: Pick<Task, 'id' | 'split_from' | 'habit_color'>, projectColor?: string | null): HueName {
  if (task.habit_color) return hueFor(task.habit_color)
  if (projectColor) return hueFor(projectColor)
  // The pieces of a lineage keep the hue of the first; red is left out, so no habit reads as an alarm.
  const calm = HUES.filter((h) => h.name !== 'red')
  return calm[hashOf(task.split_from?.series ?? task.id) % calm.length].name
}

/** The hue's canonical `#RRGGBB`. */
export function habitHex(task: Pick<Task, 'id' | 'split_from' | 'habit_color'>, projectColor?: string | null): string {
  const name = habitHue(task, projectColor)
  return (HUES.find((h) => h.name === name)?.hex ?? '#64748b').toUpperCase()
}
