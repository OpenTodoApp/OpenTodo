import { createPersistedStore, jsonCodec } from '../lib/deviceStorage'
import { t } from '../lib/i18n'
import type { SwipeDir } from './rowSwipe'

export const swipeChoices = ['complete', 'schedule', 'today', 'tomorrow', 'next-week', 'edit-title', 'priority', 'move', 'labels', 'duplicate', 'delete'] as const
export type SwipeChoice = typeof swipeChoices[number]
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

export function setSlot(side: SwipeChoice[], index: number, action: SwipeChoice | ''): SwipeChoice[] {
  const next = [...side]
  if (!action) next.splice(index, 1)
  else {
    const other = side.indexOf(action)
    if (other >= 0) next[other] = side[index]
    next[index] = action
  }
  return next.filter(Boolean).slice(0, 3)
}

export function swipeName(action: SwipeChoice, done = false) {
  return {
    complete: done ? t('Reopen') : t('Complete'), schedule: t('Schedule'), today: t('Today'),
    tomorrow: t('Tomorrow'), 'next-week': t('Next week'), 'edit-title': t('Edit title'),
    priority: t('Priority'), move: t('Move to project'), labels: t('Labels'), duplicate: t('Duplicate'), delete: t('Delete'),
  }[action]
}

/** Never promote a destructive secondary action when the primary is unavailable. */
export function primaryChoice(side: SwipeChoice[], canEditTitle: boolean) {
  return side[0] === 'edit-title' && !canEditTitle ? undefined : side[0]
}
