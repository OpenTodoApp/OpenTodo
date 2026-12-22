// The Completed view's display panel (OpenSpec changes completed-view-review D1,
// completed-view-options D1): Group by Day, Week, Month, Project or None, the order
// (newest or oldest first), Show on rows as on every list, then the projects it is
// narrowed to, chosen with the Combobox (the Inbox included); none chosen shows every
// completion. Loaded with the first open.
import { useMemo } from 'react'
import { COMPLETED_GROUPS, setCompletedDisplay, type CompletedDisplay, type CompletedGroupBy, type CompletedOrder, type CompletedReleaseFilter } from '../../lib/completedDisplay'
import { COMPLETION_METHODS } from '../../lib/completion'
import { msg, t, translatedMap } from '../../lib/i18n'
import { ROW_PROPERTIES, type RowProperty } from '../../lib/types'
import { useProjects } from '../../lib/localData'
import { INBOX_KEY, itemKeywords, projectSource, type PickerItem } from '../../lib/pickerSources'
import { Button, ComboboxPanel, Icon, Switch } from '../../ui'
import { ProjectMark } from '../ProjectMark'
import { PROPERTY_LABEL } from '../views/rowPropertyLabels'

const GROUP_LABEL = translatedMap<CompletedGroupBy>({ day: msg('Day'), week: msg('Week'), month: msg('Month'), project: msg('Project'), none: msg('None') })

export default function CompletedOptionsBody({ value }: { value: CompletedDisplay }) {
  const projects = useProjects()
  const items = useMemo(() => projectSource(projects.filter((p) => !p.deleted_at), { inbox: true }), [projects])
  // A project id, or '' for the Inbox, as the picker's keys.
  const keyOf = (i: PickerItem) => (i.key === INBOX_KEY ? '' : i.value ?? '')
  const selected = items.filter((i) => value.projects.includes(keyOf(i))).map((i) => i.key)
  const toggle = (i: PickerItem) => {
    const k = keyOf(i)
    setCompletedDisplay({ projects: value.projects.includes(k) ? value.projects.filter((p) => p !== k) : [...value.projects, k] })
  }
  const toggleProp = (p: RowProperty) => setCompletedDisplay({ hidden: value.hidden.includes(p) ? value.hidden.filter((x) => x !== p) : [...value.hidden, p] })
  return (
    <div data-display-panel data-completed-options className="text-meta">
      <div className="space-y-2 p-3">
        <div className="grid grid-cols-[1fr_10rem] items-center gap-3">
          <span className="text-muted" aria-hidden>{t('Group by')}</span>
          <select className="ui-input w-full py-1 text-meta" aria-label={t('Group by')} value={value.groupBy} data-completed-group
            onChange={(e) => setCompletedDisplay({ groupBy: e.target.value as CompletedGroupBy })}>
            {COMPLETED_GROUPS.map((g) => <option key={g} value={g}>{GROUP_LABEL[g]}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-[1fr_10rem] items-center gap-3">
          <span className="text-muted" aria-hidden>{t('Order')}</span>
          <select className="ui-input w-full py-1 text-meta" aria-label={t('Order')} value={value.order} data-completed-order
            onChange={(e) => setCompletedDisplay({ order: e.target.value as CompletedOrder })}>
            <option value="newest">{t('Newest')}</option>
            <option value="oldest">{t('Oldest')}</option>
          </select>
        </div>
      </div>
      <div className="border-t border-soft p-3">
        <p id="completed-props-label" className="mb-2 text-muted">{t('Show on rows')}</p>
        <div role="group" aria-labelledby="completed-props-label" className="flex flex-wrap gap-1.5" data-display-props>
          {ROW_PROPERTIES.filter((p) => p !== 'priority_details').map((p) => {
            const shown = !value.hidden.includes(p)
            return (
              <button key={p} type="button" aria-pressed={shown} data-prop={p} onClick={() => toggleProp(p)}
                className={`touch-target rounded-chip border px-2.5 py-1 ${shown ? 'border-strong bg-raised text-strong' : 'border-soft text-faint hover:text-muted'}`}>
                {PROPERTY_LABEL[p]}
              </button>
            )
          })}
        </div>
      </div>
      <div className="space-y-2 border-t border-soft p-3" data-completed-fields>
        <div className="grid grid-cols-[1fr_10rem] items-center gap-3">
          <span className="text-muted" aria-hidden>{t('Release')}</span>
          <select className="ui-input w-full py-1 text-meta" aria-label={t('Release')} value={value.release} data-completed-release
            onChange={(e) => setCompletedDisplay({ release: e.target.value as CompletedReleaseFilter })}>
            <option value="any">{t('All')}</option>
            <option value="yes">{t('Yes')}</option>
            <option value="no">{t('No')}</option>
          </select>
        </div>
        <div className="space-y-1.5" data-completed-methods>
          <span className="text-muted">{t('Completion method')}</span>
          <div role="group" aria-label={t('Completion method')} className="flex flex-wrap gap-1.5">
            {COMPLETION_METHODS.map((m) => {
              const on = value.methods.includes(m)
              return <button key={m} type="button" aria-pressed={on} data-completion-method-filter={m}
                className={`touch-target rounded-chip border px-2.5 py-1 ${on ? 'border-strong bg-raised text-strong' : 'border-soft text-faint hover:text-muted'}`}
                onClick={() => setCompletedDisplay({ methods: on ? value.methods.filter((x) => x !== m) : [...value.methods, m] })}>{m}</button>
            })}
          </div>
          {value.methods.length > 0 && <div className="flex justify-end"><Button variant="ghost" size="sm" onClick={() => setCompletedDisplay({ methods: [] })} data-completed-methods-all>{t('All methods')}</Button></div>}
        </div>
        <div data-completed-show-release>
          <Switch checked={value.showRelease} onChange={(on) => setCompletedDisplay({ showRelease: on })} label={t('Show release column')} />
        </div>
      </div>
      <div className="border-t border-default p-2" data-completed-projects>
        <ComboboxPanel<PickerItem>
          label={t('Projects')}
          placeholder={t('Find a project…')}
          emptyText={t('No project matches.')}
          source={items}
          getKey={(i) => i.key}
          getLabel={(i) => i.label}
          getPath={(i) => i.path}
          getKeywords={itemKeywords}
          multiple
          selected={selected}
          pinned={[INBOX_KEY]}
          renderLeading={(i) => <span className="flex h-6 w-6 items-center justify-center text-faint">
            {i.project ? <ProjectMark project={i.project} /> : <Icon name={i.key === INBOX_KEY ? 'inbox' : 'circle'} />}
          </span>}
          onPick={toggle}
        />
        {value.projects.length > 0 && (
          <div className="flex justify-end pt-2">
            <Button variant="ghost" size="sm" onClick={() => setCompletedDisplay({ projects: [] })} data-completed-all>{t('All projects')}</Button>
          </div>
        )}
      </div>
    </div>
  )
}
