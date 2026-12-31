// "Show in Anytime" in the project menus (OpenSpec change keep-project-out-of-anytime, D4):
// a check item, on by default, in every mode. The field is the project's own, so it is
// offered to those who may change the project; one op with Undo. A sub-project follows the
// project above it that is kept out, so there the item is off, disabled, and names it.
import { t } from '../../lib/i18n'
import type { Project } from '../../lib/types'
import { outOfAnytimeUndoable } from '../../lib/undoActions'
import type { ActionItem } from '../../ui'
import { showUndoToast } from '../bulk/toastStore'

async function setOutOfAnytime(project: Pick<Project, 'id' | 'name'>, out: boolean): Promise<void> {
  const r = await outOfAnytimeUndoable(project.id, out, out ? t('{name} is kept out of Anytime', { name: project.name }) : t('{name} is back in Anytime', { name: project.name }))
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** `decidedBy`: the project above that keeps this one out of Anytime (lib/anytimeProjects). */
export function anytimeItem(project: Pick<Project, 'id' | 'name' | 'out_of_anytime'>, decidedBy?: Pick<Project, 'name'>): ActionItem {
  const shown = !project.out_of_anytime && !decidedBy
  return { kind: 'check', id: 'show-in-anytime', label: t('Show in Anytime'), checked: shown, onSelect: () => setOutOfAnytime(project, shown),
    ...(decidedBy ? { disabled: true, reason: t('{name} is kept out of Anytime', { name: decidedBy.name }) } : {}) }
}
