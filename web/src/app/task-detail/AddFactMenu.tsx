// The one Add menu of a task page (OpenSpec change task-facts-set-only): the facts
// the task has no value for, grouped as the facts are, so the page lists only what is
// set (interface guide rule 3). A pick hands the fact's id back; the page shows its
// row and opens the row's editor there. Below 640 px the menu is a sheet. Both task
// pages add Attach (choose files, add a link), which has no other control there.
import type { ReactNode } from 'react'
import { t } from '../../lib/i18n'
import { keysOf } from '../../lib/shortcuts'
import { Icon, type IconName, Menu, MenuGroup, MenuItem, MenuSeparator } from '../../ui'
import { requestAttach } from './attachRequest'
import { CustomiseFieldsItem } from './CustomiseFields'

export interface FactOffer { id: string; label: string; icon: IconName }

/** The list key that opens a fact's editor, shown beside its item. */
const KEY: Record<string, string> = {
  deadline: 'list.deadline', when: 'list.defer', estimate: 'list.estimate', labels: 'list.labels', 'blocked-by': 'list.blocked-by',
}

export function AddFactMenu({ groups, onPick, attachTo, trigger, triggerClassName, label, customise = false }: {
  groups: { title: string; offers: FactOffer[] }[]
  onPick: (id: string) => void
  /** Offer Attach too, for this task. */
  attachTo?: string
  trigger?: ReactNode
  triggerClassName?: string
  /** The button's name, when the trigger shows other words than "Add": it must contain them. */
  label?: string
  /** End with Customise fields… (task-fields D6). */
  customise?: boolean
}) {
  const shown = groups.filter((g) => g.offers.length > 0)
  if (!shown.length && !attachTo && !customise) return null
  return (
    <div data-add-property>
      <Menu kind="menu" label={label ?? t('Add a property')} title={t('Add')} width="sm:w-64" align="start"
        trigger={trigger ?? <span className="inline-flex items-center gap-1.5"><Icon name="plus" size="sm" className="text-faint" />{t('Add')}</span>}
        triggerClassName={triggerClassName ?? 'inline-flex min-h-8 items-center rounded-control px-1.5 text-body text-muted pointer-coarse:min-h-11 hover:bg-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus'}>
        {shown.map((g) => (
          <MenuGroup key={g.title} label={g.title}>
            {g.offers.map((o) => <MenuItem key={o.id} label={o.label} icon={o.icon} shortcut={KEY[o.id] ? keysOf(KEY[o.id]) : undefined} onSelect={() => onPick(o.id)} />)}
          </MenuGroup>
        ))}
        {attachTo && <>
          {shown.length > 0 && <MenuSeparator />}
          <MenuItem label={t('Choose files…')} icon="upload" description={t('Or paste or drop files on the task')} onSelect={() => requestAttach(attachTo)} />
          <MenuItem label={t('Add a link…')} icon="link" onSelect={() => requestAttach(attachTo, 'link')} />
        </>}
        {customise && <>
          {(shown.length > 0 || attachTo) && <MenuSeparator />}
          <CustomiseFieldsItem />
        </>}
      </Menu>
    </div>
  )
}
