import { createPersistedStore, jsonCodec } from '../lib/deviceStorage'
import { msg, t, translatedMap } from '../lib/i18n'
import type { SwipeDir } from './rowSwipe'

// A native list asks for a label on each row. Look up only the action it draws.
const names = translatedMap({
  complete: msg('Complete'), schedule: msg('Schedule'), today: msg('Today'),
  tomorrow: msg('Tomorrow'), 'next-week': msg('Next week'), 'edit-title': msg('Edit'),
  priority: msg('Priority'), move: msg('Move to project'), labels: msg('Labels'), duplicate: msg('Duplicate'), delete: msg('Delete'),
})
export type SwipeChoice = keyof typeof names
export const swipeChoices = Object.keys(names) as SwipeChoice[]
export type Swipes = Record<SwipeDir, SwipeChoice[]>
export const defaults: Swipes = { left: ['schedule'], right: ['complete'] }

function parse(value: unknown): Swipes | null {
  const valid = (side: unknown): side is SwipeChoice[] => Array.isArray(side) && side.length <= 3 &&
    new Set(side).size === side.length && side.every((s) => swipeChoices.includes(s))
  if (!value || typeof value !== 'object' || !('left' in value && 'right' in value)) return null
  return valid(value.left) && valid(value.right) ? { left: value.left, right: value.right } : null
}

export const swipeSettings = createPersistedStore<Swipes>('rowSwipes', 'opentodo.row-swipes', jsonCodec(defaults, parse))
export const customSwipes = (s: Swipes) => s.left.join() !== 'schedule' || s.right.join() !== 'complete'

export function swipeName(action: SwipeChoice, done = false) {
  return done && action === 'complete' ? t('Reopen') : names[action]
}

/** Delete needs a tap. An unavailable first choice never promotes the next. */
export function primaryChoice(side: SwipeChoice[], canEditTitle: boolean) {
  return side[0] === 'delete' || (side[0] === 'edit-title' && !canEditTitle) ? undefined : side[0]
}
