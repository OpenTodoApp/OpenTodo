// The `list` view of the version 2 channel (OpenSpec change native-lists-android, design D1,
// D2): Inbox, Upcoming, a project in its List layout and a label as the native list draws
// them, worked out from what the phone list draws (PhoneList over useListModel) with the
// parts Today uses (listParts.ts). Nothing here decides what a list holds.
import type { ShellListButton, ShellListCard, ShellListSection, ShellListStripDay, ShellListView, ShellRowAction } from '../../generated/bridge'
import { addDaysISO, formatDateParts } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { flatRow, type ListColumn, type ListGroup } from '../../lib/listGroups'
import { columnName } from '../boardColumnName'
import type { Task } from '../../lib/types'
import { eventsItem, hueHex, intent, listWords, moreItem, SECTIONS_MAX, sectionOf, selectOf, type SectionInput, headingA11y } from './listParts'

/** The lists the `list` view draws (design D5). */
export type NativeList = 'inbox' | 'upcoming' | 'project' | 'label'

/** The id of the list's completed tasks as a section (design D2). */
export const COMPLETED_SECTION = 'completed'

export interface ListInput extends SectionInput {
  list: NativeList
  route: string
  title: string
  subtitle?: string
  groups: readonly ListGroup[]
  /** The list's colour (a project's or a label's). */
  color?: string | null
  /** The list's completed tasks while it shows them: folded unless open. */
  completed?: { tasks: readonly Task[]; open: boolean }
  /** A project's note, as its first line, opening the project's page (absent: no note). */
  note?: { title: string; route: string }
  /** A project's standalone notes under its tasks (project-notes-native D1): each opens its note; `all` opens Notes on the project. */
  notes?: { rows: readonly { title: string; summary: string; route: string }[]; all?: { title: string; route: string } }
  /** The Inbox's routines since the last visit (RoutinesInboxSlot), when it shows some. */
  routines?: { title: string; summary?: string; route: string }
  /** The header's button before the menu: the Inbox's Process (native-lists-polish D1). */
  primary?: ShellListButton
  /** A project's colour, for the dot before its title (D3). */
  mark?: string | null
  /** The menu offers the web list's display options (D5). */
  displayOptions?: boolean
  /** A project's menu offers its other layouts (D5). */
  layouts?: boolean
  /** A project in its Board layout, for a shell that draws it (native-board D1): each group is a column. */
  board?: boolean
  /** The project a new section goes in, while the person can add one (native-list-menus D2). */
  addSection?: string
  /** Upcoming: whether the option shows the events, while the menu offers it (absent: not offered). */
  eventsShown?: boolean
  /** The shell selects on the native screen (native-list-select): the view carries the selection's words. */
  select?: boolean
  /** The words of the empty list, when the phone shows them. */
  empty?: string
  locked: boolean
}

/** Upcoming's week (phone-ui "Upcoming's week"): seven days from tomorrow, a day's count from its group. */
export function stripOf(today: string, groups: readonly ListGroup[]): ShellListStripDay[] {
  const counts = new Map(groups.map((g) => [g.key, g.count ?? g.rows.length]))
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDaysISO(today, i + 1)
    const count = counts.get(day) ?? 0
    const weekday = formatDateParts(day, { weekday: 'short' })
    const date = formatDateParts(day, { day: 'numeric' })
    const name = `${weekday} ${date}`
    return { id: day, label: weekday, day: date, count, a11y: count ? `${name}, ${t('{n, plural, one {# task} other {# tasks}}', { n: count })}` : name }
  })
}

function completedSection(c: NonNullable<ListInput['completed']>, input: ListInput): ShellListSection | null {
  if (c.tasks.length === 0) return null
  const s = sectionOf({ key: COMPLETED_SECTION, heading: t('Completed'), rows: c.open ? c.tasks.map((task) => flatRow(task)) : [], count: c.tasks.length }, input)
  const a11y = headingA11y(t('Completed'), c.tasks.length, t('{n, plural, one {# completed task} other {# completed tasks}}', { n: c.tasks.length }))
  return { ...s, a11y, reorderable: false, ...(c.open ? {} : { folded: true }) }
}

/** A project's layouts, with the web menu's words and icons (ListChrome's LAYOUT_LABEL). */
const LAYOUTS = [
  { id: 'list', label: () => t('List'), icon: 'list' },
  { id: 'board', label: () => t('Board'), icon: 'kanban' },
  { id: 'timeline', label: () => t('Timeline'), icon: 'calendar-range' },
  { id: 'calendar', label: () => t('Calendar'), icon: 'calendar-days' },
] as const

/** A route the native list does not draw: its title alone, and the page shows (design D5). */
export function notNative(title: string): ShellListView {
  return { view: 'list', title, menu: [], tiles: [], cards: [], sections: [], words: listWords(), locked: false, native: false }
}

/** A board's columns as the list's groups (native-board D1): a column's name heads its cards; Completed folds as on the board. */
export function boardGroups(columns: readonly ListColumn[] | null | undefined): ListGroup[] {
  return (columns ?? []).map((c) => {
    // Keyed as the list keys its sections, so a column's add and menu work as the list's.
    const bySection = !c.completed && c.status === undefined && !c.assignee
    return {
      key: bySection ? `section:${c.key}` : `column:${c.key}`, heading: columnName(c), rows: c.cards.map((task) => flatRow(task)),
      ...(bySection ? { section: c.section } : {}),
      ...(c.completed ? { count: c.cards.length } : {}),
    }
  })
}

/** The `list` view (design D1). Locked: the title alone. */
export function listView(input: ListInput): ShellListView {
  const hue = hueHex(input.color)
  const mark = hueHex(input.mark)
  const base = { view: 'list', title: input.title, ...(input.subtitle ? { subtitle: input.subtitle } : {}), words: listWords(), ...(hue ? { hue } : {}), ...(mark ? { mark } : {}), native: true }
  if (input.locked) return { ...base, menu: [], tiles: [], cards: [], sections: [], locked: true }
  const sections = input.groups.filter((g) => !g.hiddenEmpty).slice(0, SECTIONS_MAX).map((g) => sectionOf(g, input))
  const done = input.completed && completedSection(input.completed, input)
  if (done && sections.length < SECTIONS_MAX) sections.push(done)
  const cards: ShellListCard[] = []
  if (input.note) cards.push({ kind: 'note', title: input.note.title, route: input.note.route })
  // The project's notes after its tasks, as the web page's Notes group (project-notes-native D1): plain cards, drawn by every app version.
  for (const n of input.notes?.rows ?? []) cards.push({ kind: 'project-note', title: n.title, summary: n.summary, end: true, route: n.route })
  if (input.notes?.all) cards.push({ kind: 'project-notes-all', title: input.notes.all.title, end: true, route: input.notes.all.route })
  if (input.routines) cards.push({ kind: 'routines', title: input.routines.title, ...(input.routines.summary ? { summary: input.routines.summary } : {}), end: true, route: input.routines.route })
  // Select: on the native screen in a shell that lists `list-select` (native-list-select), else the web list in
  // selection mode, over which the frame shows the page (native-today-android D5).
  const menu: ShellRowAction[] = input.readOnly ? [] : [{ id: 'select', label: t('Select'), icon: 'check-square', task: intent('sheet', [], { sheet: 'select', view: input.list }) }]
  if (input.displayOptions) menu.push({ id: 'display', label: t('Display options'), icon: 'sliders-horizontal', task: intent('sheet', [], { sheet: 'display', view: input.list }) })
  if (input.list === 'upcoming') menu.push(...eventsItem('upcoming', input.eventsShown))
  // The layouts the native list does not draw: choosing one shows the page in it (D5).
  if (input.layouts) for (const layout of LAYOUTS.filter((l) => l.id !== (input.board ? 'board' : 'list'))) menu.push({ id: `layout:${layout.id}`, label: layout.label(), icon: layout.icon, task: intent('layout', [], { layout: layout.id, route: input.route }) })
  if (input.addSection && !input.readOnly) menu.push({ id: 'add-section', label: t('Add a section'), icon: 'plus', task: intent('add-section', [], { section: input.addSection }) })
  menu.push(moreItem())
  return {
    ...base,
    ...(input.primary ? { primary: input.primary } : {}),
    menu,
    tiles: [],
    cards,
    sections,
    ...(input.list === 'upcoming' ? { strip: stripOf(input.today, input.groups) } : {}),
    ...(input.board ? { board: true } : {}),
    ...(input.select && !input.readOnly ? { select: selectOf(input.list) } : {}),
    ...(input.empty ? { empty: { title: input.empty } } : {}),
    locked: false,
  }
}
