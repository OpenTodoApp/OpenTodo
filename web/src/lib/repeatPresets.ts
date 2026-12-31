// The Repeat presets (task-panel-polish D4), built from the task's day (today without one): the
// task panel's Repeat segment and the native task page's Repeat menu (native-repeat D1) offer the
// same five. A preset is the rule the rule editor would write for it; rules are English, the
// labels are not.
import { formatDate, localDueOf, logicalToday, weekday, type ResolvedDateTime } from './dates'
import { t } from './i18n'
import { parseRule } from './recurrence'
import type { Task } from './types'

export interface RepeatPreset {
  id: 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly'
  label: string
  /** The rule to write. */
  rule: string
  /** The rule as stored, to tell which preset a task's rule is. */
  canonical: string
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`

/** The five presets for `task` in `zone`; `dateTime` writes the yearly one's date (the app's when absent). */
export function repeatPresets(task: Pick<Task, 'due'>, zone?: string, dateTime?: ResolvedDateTime, today = logicalToday()): RepeatPreset[] {
  const base = localDueOf(task.due, zone)?.date ?? today
  const day = Number(base.slice(8))
  const wd = new Date(Number(base.slice(0, 4)), Number(base.slice(5, 7)) - 1, day).getDay()
  const presets: Omit<RepeatPreset, 'canonical'>[] = [
    { id: 'daily', label: t('Every day'), rule: 'every day' },
    { id: 'weekdays', label: t('Every weekday'), rule: 'every weekday' },
    { id: 'weekly', label: t('Every week on {weekday}', { weekday: weekday(base) }), rule: `every ${WEEKDAYS[wd]}` },
    { id: 'monthly', label: t('Every month on day {day}', { day }), rule: `every ${ordinal(day)}` },
    { id: 'yearly', label: t('Every year on {date}', { date: dateTime ? formatDate(base, 'compact', dateTime) : formatDate(base, 'compact') }), rule: 'every year' },
  ]
  return presets.map((p) => ({ ...p, canonical: (() => { const r = parseRule(p.rule); return r.ok ? r.canonical : p.rule })() }))
}

/** The preset `task`'s rule is, if any. */
export const currentPreset = (task: Pick<Task, 'recurrence'>, presets: readonly RepeatPreset[]): RepeatPreset['id'] | null =>
  presets.find((p) => p.canonical === task.recurrence)?.id ?? null
