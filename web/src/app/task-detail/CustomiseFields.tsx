// The last item of Add (OpenSpec change task-fields, design D6): opens Settings →
// Appearance → Layout at the Fields card, where the person lays out a task's fields.
import { t } from '../../lib/i18n'
import { MenuItem } from '../../ui'
import { navigate } from '../router'

export function openFieldsSettings(): void {
  navigate({ view: 'settings', section: 'appearance', page: 'layout', anchor: 'task-fields' })
}

export function CustomiseFieldsItem() {
  return <MenuItem label={t('Customise fields…')} icon="sliders-horizontal" onSelect={openFieldsSettings} />
}
