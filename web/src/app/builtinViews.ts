// The built-in views (OpenSpec change fewer-destinations, design D2): Waiting, Someday
// and Assigned to me are lists of their own that are no longer sidebar destinations;
// the Views page lists them and they are pinned to the Favourites group like a view.
import type { BuiltinViewId } from '../lib/favourites'
import { t } from '../lib/i18n'
import type { IconName } from '../ui'

export const BUILTIN_VIEW_ICON: Readonly<Record<BuiltinViewId, IconName>> = { waiting: 'hourglass', someday: 'archive', assigned: 'user-check' }

/** A built-in view's name, in the current language. */
export function builtinViewName(id: BuiltinViewId): string {
  return id === 'waiting' ? t('Waiting', { context: 'method' }) : id === 'someday' ? t('Someday') : t('Assigned to me')
}
