// The display panel's content (OpenSpec change views-and-display, design D2; see
// DisplayPanel): loaded lazily with the first display button, also rendered on its own
// in stories and tests.
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, Switch, type IconName } from '../../ui'
import { GROUP_BY_OPTIONS, ROW_PROPERTIES, SORT_BY_OPTIONS, VIEW_LAYOUTS, VIEW_ROW_PROPERTIES, type RowProperty, type SortDir, type SortBy, type ViewLayout } from '../../lib/types'
import { t } from '../../lib/i18n'
import type { ListGroupBy } from '../../lib/listDisplay'
import { ROW_LAYOUTS, type RowLayout } from '../../lib/rowLayout'
import { COLOR_BY_MODES, type ColorByMode } from '../../lib/colorBy'
import { COLOR_BY_LABEL } from '../calendar/colorByControls'
import { fieldSortOptions } from '../../lib/fieldSortOptions'
import { GROUP_LABEL, LAYOUT_LABEL, orderPatch, ROW_LAYOUT_LABEL, SORT_LABEL, type DisplayPanelProps, type PanelValue, type ViewDisplay } from './DisplayPanel'
import { DisplayChoice } from './DisplayChoice'
import { PROPERTY_LABEL } from './rowPropertyLabels'
import { TaskRowDrawContext } from '../task-list/rowDraw'

const LAYOUT_ICON: Record<ViewLayout, IconName> = { list: 'list', board: 'kanban' }
const ROW_LAYOUT_ICON: Record<RowLayout, IconName> = { line: 'rows-3', detailed: 'rows-2' }

/** The panel's content; also rendered on its own in stories and tests. */
export function DisplayOptionsBody<V extends PanelValue = ViewDisplay>({ value, onChange: change, groupOptions = GROUP_BY_OPTIONS as readonly V['groupBy'][], sortOptions = SORT_BY_OPTIONS, rowProps = ROW_PROPERTIES, sortFields = [], colorBy, tiles, alsoShow, startHold, onReset }: DisplayPanelProps<V>) {
  const [more, setMore] = useState(false)
  // After Reset its button goes: focus moves to the panel's first control (D7).
  const body = useRef<HTMLDivElement>(null)
  const resetting = useRef(false)
  useEffect(() => {
    if (!resetting.current || onReset) return
    resetting.current = false
    body.current?.querySelector<HTMLElement>('[tabindex="0"], select, [role="switch"], button')?.focus()
  })
  const onChange = (patch: Partial<PanelValue>) => change(patch as Partial<V>)
  const hiddenNow = value.hidden
  // A view with a fixed order offers no Order by, direction or No date (nest-subtasks-more-views).
  const fieldOptions = sortOptions.length > 0 ? fieldSortOptions(sortFields, value.sortBy, t('Unavailable custom field')) : []
  const toggle = (p: RowProperty) => {
    if (!hiddenNow) return
    const hidden = hiddenNow.includes(p) ? hiddenNow.filter((x) => x !== p) : [...hiddenNow, p]
    onChange({ hidden: VIEW_ROW_PROPERTIES.filter((x) => hidden.includes(x)) })
  }
  const layout = value.layout
  const phoneRow = useContext(TaskRowDrawContext)
  const properties = layout === 'board' || phoneRow ? rowProps.filter((p) => p !== 'priority_details') : rowProps
  return (
    <div ref={body} data-display-panel className="text-meta">
      <div className="space-y-2 p-3">
        {layout !== undefined && (
          <DisplayChoice label={t('Layout')} items={VIEW_LAYOUTS} value={layout} labels={LAYOUT_LABEL} icons={LAYOUT_ICON} attr="layout" onChange={(l) => onChange({ layout: l })} />
        )}
        {value.rowLayout !== undefined && (
          <DisplayChoice label={t('Rows')} items={ROW_LAYOUTS} value={value.rowLayout} labels={ROW_LAYOUT_LABEL} icons={ROW_LAYOUT_ICON} attr="row-layout" onChange={(r) => onChange({ rowLayout: r })} />
        )}
        {value.laterInFull !== undefined && <OptionRow label={t('Later days')}>
          <select className="ui-input w-full py-1 text-meta" aria-label={t('Later days')} value={value.laterInFull ? 'full' : 'summary'} data-display-later
            onChange={(e) => onChange({ laterInFull: e.target.value === 'full' })}>
            <option value="summary">{t('Summarised')}</option>
            <option value="full">{t('In full')}</option>
          </select>
        </OptionRow>}
        {groupOptions.length > 0 && <OptionRow label={t('Group by')}>
          <select className="ui-input w-full py-1 text-meta" aria-label={t('Group by')} value={value.groupBy}
            onChange={(e) => onChange({ groupBy: e.target.value as ListGroupBy })}>
            {groupOptions.map((g) => <option key={g} value={g}>{GROUP_LABEL[g]}</option>)}
          </select>
        </OptionRow>}
        {sortOptions.length > 0 && <OptionRow label={t('Order by')}>
          <select className="ui-input w-full py-1 text-meta" aria-label={t('Order by')} value={value.sortBy}
            // Urgency starts most urgent first, its ascending (urgency-sort D1); the direction stays under More options.
            onChange={(e) => onChange(orderPatch(e.target.value as SortBy))}>
            {sortOptions.map((s) => <option key={s} value={s}>{SORT_LABEL[s]}</option>)}
            {fieldOptions.length > 0 && <optgroup label={t('Custom fields')}>
              {fieldOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </optgroup>}
          </select>
        </OptionRow>}
        {colorBy && (
          <OptionRow label={t('Colour by')}>
            <select className="ui-input w-full py-1 text-meta" aria-label={t('Colour by')} value={colorBy.mode} data-display-color-by
              onChange={(e) => colorBy.onChange(e.target.value as ColorByMode)}>
              {COLOR_BY_MODES.map((m) => <option key={m} value={m}>{COLOR_BY_LABEL[m]}</option>)}
            </select>
          </OptionRow>
        )}
        {value.showCompleted !== undefined && <OptionRow label={t('Completed tasks')}>
          <select className="ui-input w-full py-1 text-meta" aria-label={t('Completed tasks')} value={value.showCompleted ? 'show' : 'hide'}
            onChange={(e) => onChange({ showCompleted: e.target.value === 'show' })}>
            <option value="hide">{t('Hide')}</option>
            <option value="show">{t('Show')}</option>
          </select>
        </OptionRow>}
        {value.showCompleted && value.completedInPlace !== undefined && (
          <div className="py-1" data-display-completed-in-place>
            <Switch checked={value.completedInPlace} onChange={(on) => onChange({ completedInPlace: on })} label={t('Keep completed tasks in place')} />
          </div>
        )}
        {value.hideEmptySections !== undefined && <OptionRow label={t('Empty sections')}>
          <select className="ui-input w-full py-1 text-meta" aria-label={t('Empty sections')} value={value.hideEmptySections ? 'hide' : 'show'} data-display-empty-sections
            onChange={(e) => onChange({ hideEmptySections: e.target.value === 'hide' })}>
            <option value="show">{t('Show')}</option>
            <option value="hide">{t('Hide')}</option>
          </select>
        </OptionRow>}
        {alsoShow && <OptionRow label={t('Also show')}>
          <select className="ui-input w-full py-1 text-meta" aria-label={t('Also show')} value={alsoShow.value} data-display-also-show
            onChange={(e) => alsoShow.onChange(e.target.value)}>
            <option value="">{t('Nothing')}</option>
            {alsoShow.views.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </OptionRow>}
        {tiles && <OptionRow label={t('Cards')}>
          <select className="ui-input w-full py-1 text-meta" aria-label={t('Cards')} value={tiles.shown ? 'show' : 'hide'} data-display-tiles
            onChange={(e) => tiles.onChange(e.target.value === 'show')}>
            <option value="show">{t('Show')}</option>
            <option value="hide">{t('Hide')}</option>
          </select>
        </OptionRow>}
        {value.subProjects !== undefined && (
          <div className="pt-1" data-display-sub-projects>
            <Switch checked={value.subProjects} onChange={(on) => onChange({ subProjects: on })} label={t('Include sub-projects')} />
          </div>
        )}
        {startHold && (
          <div className="pt-1" data-display-start-hold>
            <Switch checked={startHold.on} onChange={startHold.onChange} label={t('Hide until start time')}
              description={t('Tasks due today appear at their start time.')} />
          </div>
        )}
        {value.subtasks !== undefined && (
          <div className="pt-1" data-display-subtasks>
            <Switch checked={value.subtasks} onChange={(on) => onChange({ subtasks: on })} label={t('Nest subtasks')} />
          </div>
        )}
      </div>
      {hiddenNow && <div className="border-t border-soft p-3">
        <p id="display-props-label" className="mb-2 text-muted">{t('Show on rows')}</p>
        <div role="group" aria-labelledby="display-props-label" className="flex flex-wrap gap-1.5" data-display-props>
          {properties.map((p) => {
            const shown = !hiddenNow.includes(p)
            return (
              <button key={p} type="button" aria-pressed={shown} data-prop={p} onClick={() => toggle(p)}
                className={`touch-target rounded-chip border px-2.5 py-1 ${shown ? 'border-strong bg-raised text-strong' : 'border-soft text-faint hover:text-muted'}`}>
                {PROPERTY_LABEL[p]}
              </button>
            )
          })}
        </div>
        {layout === 'board' && value.cardNotes !== undefined && (
          <div className="mt-3" data-display-card-notes>
            <Switch checked={value.cardNotes} onChange={(on) => onChange({ cardNotes: on })} label={t('Notes on cards')} />
          </div>
        )}
      </div>}
      {sortOptions.length > 0 && <div className="border-t border-soft">
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)} data-display-more
          className="flex w-full items-center gap-1.5 px-3 py-2.5 text-start text-default hover:bg-sunken">
          <Icon name="chevron-right" size="xs" className={`text-faint transition-transform duration-(--duration-ui) ${more ? 'rotate-90' : ''}`} />
          {t('More options')}
          <span className="ms-auto truncate text-faint">{t('Sort direction')}</span>
        </button>
        {more && (
          <div className="px-3 pb-3">
            <OptionRow label={t('Direction')}>
              <select className="ui-input w-full py-1 text-meta" aria-label={t('Sort direction')} value={value.sortDir}
                onChange={(e) => onChange({ sortDir: e.target.value as SortDir })}>
                <option value="asc">{value.sortBy === 'priority' ? t('Ascending (p4 first)') : value.sortBy === 'urgency' ? t('Most urgent first') : t('Ascending')}</option>
                <option value="desc">{value.sortBy === 'priority' ? t('Descending (p1 first)') : value.sortBy === 'urgency' ? t('Least urgent first') : t('Descending')}</option>
              </select>
            </OptionRow>
            {/* Where tasks without a date go under a date order or grouping (GitHub issue #3264). */}
            {value.undatedFirst !== undefined && <OptionRow label={t('No date')}>
              <select className="ui-input w-full py-1 text-meta" aria-label={t('No date')} value={value.undatedFirst ? 'first' : 'last'} data-display-undated
                onChange={(e) => onChange({ undatedFirst: e.target.value === 'first' })}>
                <option value="last">{t('At the bottom')}</option>
                <option value="first">{t('At the top')}</option>
              </select>
            </OptionRow>}
          </div>
        )}
      </div>}
      {onReset && (
        <div className="border-t border-soft p-1.5">
          <button type="button" data-display-reset onClick={() => { resetting.current = true; onReset() }}
            className="touch-target w-full rounded-control px-1.5 py-1 text-start text-default hover:bg-sunken">
            {t('Reset')}
          </button>
        </div>
      )}
    </div>
  )
}

function OptionRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[1fr_10rem] items-center gap-3">
      <span className="text-muted" aria-hidden>{label}</span>
      {children}
    </div>
  )
}
