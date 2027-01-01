// The columns layout of a project's list (OpenSpec custom-fields, "Columns layout
// in the list view" and "Total row under Number columns"): the same rows as the
// list with one read-only cell per live field definition, under a sticky header
// row, and a Total row under the Number columns. Editing stays in the task panel,
// so cells are not focusable and the list keys (j/k, Enter) are unchanged.
import type { ReactNode } from 'react'
import { formatValue, matchesType, taskFields } from '../lib/fields'
import type { FieldDef, Task } from '../lib/types'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { t } from '../lib/i18n'
import { TruncatedText } from '../ui'

/** The grid columns: the task, then one column per field. */
export function columnsTemplate(n: number): string {
  return `minmax(14rem, 1fr) repeat(${n}, minmax(6rem, 9rem))`
}

export function FieldColumnsTable({ defs, children }: { defs: readonly FieldDef[]; children: ReactNode }) {
  return (
    <div role="table" aria-label={t('Tasks and fields')} className="mb-4 overflow-x-auto" data-field-columns data-scroll-x>
      <div role="rowgroup" className="sticky top-0 z-raised bg-canvas">
        <div role="row" className="grid items-end gap-2 border-b border-default pb-1 text-meta font-semibold text-muted" style={{ gridTemplateColumns: columnsTemplate(defs.length) }}>
          <span role="columnheader" className="row-title-inset">{t('Task')}</span>
          {defs.map((d) => <span key={d.id} role="columnheader" className="user-text truncate" data-column={d.id}>{d.name}</span>)}
        </div>
      </div>
      {children}
    </div>
  )
}

/** How many decimals a number is written with: 2 for 10.25, 0 for 3. */
function decimalPlaces(v: number): number {
  const s = String(v)
  const e = s.match(/e-(\d+)$/)
  if (e) return Number(e[1]) + (s.split('e')[0].split('.')[1]?.length ?? 0)
  return s.split('.')[1]?.length ?? 0
}

/** The sums of the Number fields over the given tasks; a field with no matching value is left out. */
function numberTotals(defs: readonly FieldDef[], tasks: readonly Task[]): Map<string, number> {
  const totals = new Map<string, number>()
  for (const d of defs) {
    if (d.type !== 'number') continue
    let sum = 0
    let any = false
    let places = 0
    for (const task of tasks) {
      const v = taskFields(task)[d.id]
      if (typeof v === 'number' && matchesType(d, v)) { sum += v; any = true; places = Math.max(places, decimalPlaces(v)) }
    }
    // Rounded to the most decimals among the values, so 10.1 + 20.2 shows 30.3, not 30.299999999999997 (#4140).
    if (any) totals.set(d.id, Number(sum.toFixed(Math.min(places, 15))))
  }
  return totals
}

/**
 * The total row under the Number columns (spec "Total row under Number columns"): the open rows' sums, formatted like the cells; hidden when no task has a value.
 * `section`: a section's subtotal (#3498), a row inside the section's own row group, quieter than the total.
 */
export function FieldColumnsTotalRow({ defs, tasks, section = false }: { defs: readonly FieldDef[]; tasks: readonly Task[]; section?: boolean }) {
  const { resolved } = useDateTimeFormat()
  const totals = numberTotals(defs, tasks)
  if (!totals.size) return null
  const row = (
      <div role="row" className={`grid items-start gap-2 text-meta text-muted ${section ? 'border-t border-soft pt-1' : 'border-t border-default pt-2'}`} style={{ gridTemplateColumns: columnsTemplate(defs.length) }} {...(section ? { 'data-columns-subtotal': '' } : { 'data-columns-total': '' })}>
        <div role="cell" className="min-w-0 font-medium">{section ? t('Subtotal') : t('Total')}</div>
        {defs.map((d) => {
          const total = totals.get(d.id)
          return (
            <div key={d.id} role="cell" className={`min-w-0 ${d.type === 'number' ? 'tabular-nums' : ''}`} data-total={d.type === 'number' ? d.id : undefined}>
              {total === undefined ? null : <TruncatedText className="block" text={formatValue(d, total, resolved)} />}
            </div>
          )
        })}
      </div>
  )
  return section ? row : <div role="rowgroup" data-columns-totals>{row}</div>
}

/**
 * The same sums where the Columns layout can't show, on a phone (GitHub issue #3791):
 * one quiet line, "Total · Cost 1,240 · Hours 32"; hidden when no task has a value.
 * `section`: a section's subtotal, under its tasks.
 */
export function FieldTotalsLine({ defs, tasks, section = false }: { defs: readonly FieldDef[]; tasks: readonly Task[]; section?: boolean }) {
  const { resolved } = useDateTimeFormat()
  const totals = numberTotals(defs, tasks)
  if (!totals.size) return null
  return (
    <p className={`flex flex-wrap gap-x-1.5 px-2 text-meta text-muted ${section ? 'pt-1' : 'mt-2 border-t border-soft pt-2'}`} data-field-totals={section ? 'section' : 'list'}>
      <span className="font-medium">{section ? t('Subtotal') : t('Total')}</span>
      {defs.filter((d) => totals.has(d.id)).map((d) => (
        <span key={d.id} className="min-w-0" data-total={d.id}>
          <span aria-hidden="true">· </span><span className="user-text">{d.name}</span> <span className="tabular-nums text-default">{formatValue(d, totals.get(d.id)!, resolved)}</span>
        </span>
      ))}
    </p>
  )
}

/** One row of the table: the list row as the first cell, then the values. */
export function FieldColumnsRow({ task, defs, row }: { task: Task; defs: readonly FieldDef[]; row: ReactNode }) {
  const { resolved } = useDateTimeFormat()
  const values = taskFields(task)
  return (
    <div role="row" className="grid items-start gap-2" style={{ gridTemplateColumns: columnsTemplate(defs.length) }} data-columns-row={task.id}>
      <div role="cell" className="min-w-0"><ul>{row}</ul></div>
      {defs.map((d) => {
        const v = values[d.id]
        const ok = matchesType(d, v)
        const text = v === null || v === undefined ? '' : ok ? formatValue(d, v, resolved) : String(v)
        return (
          <div key={d.id} role="cell" className={`user-text min-w-0 pt-2 text-meta ${ok ? 'text-default' : 'text-faint italic'} ${d.type === 'number' ? 'tabular-nums' : ''}`}
            data-cell={d.id}>
            <TruncatedText className="block" text={text} />{!ok && <span className="sr-only">{' '}{t('(does not match the field type)')}</span>}
          </div>
        )
      })}
    </div>
  )
}
