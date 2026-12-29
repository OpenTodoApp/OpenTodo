// A task as a phone row (OpenSpec change phone-ui-trial, "Phone task rows"): the one
// line of facts, in a fixed order, at most four, in the words the app uses elsewhere.
import { afterEach, describe, expect, it } from 'vitest'
import { applyCatalog } from '../lib/i18n/catalog'
import { setDateLocale } from '../lib/dates'
import de from '../locales/de.json'
import type { Label, Project, Task, Workspace } from '../lib/types'
import { MAX_ROW_FACTS } from './components/PhoneRow'
import { factsOf, rowOf, shownTitle } from './rowModel'

const TODAY = '2026-10-14'
const work = { id: 'p1', name: 'Work', color: '#3b82c4' } as Project
const of = { today: TODAY, zone: 'UTC' }
const full = { ...of, project: work, progress: { done: 1, total: 3 } }
const task = (patch: Partial<Task>) => ({ id: 't', title: 'Send the invoice', priority: 4, ...patch }) as Task

describe('a phone row', () => {
  it('shows the workspace only when a view turns it on (row-workspace-chip)', () => {
    const studio = { id: 'w2', name: 'Studio', icon: '', color: '', default: false, role: 'owner', ownerId: 'u' } as Workspace
    expect(factsOf(task({ project_id: work.id }), undefined, { ...of, project: work }).map((f) => f.id)).toEqual(['project'])
    expect(factsOf(task({ project_id: work.id }), undefined, { ...of, project: work, workspace: studio }).map((f) => [f.id, f.text])).toEqual([['project', 'Work'], ['workspace', 'Studio']])
  })

  it('a web address in the title reads short, the full title as its description (inbox-row-polish D3)', () => {
    const long = 'Read https://example.com/a/very/long/path/that/does/not/fit/segmentsegmentsegmentsegment?ref=x'
    const row = rowOf(task({ title: long }), undefined, { today: '2026-12-07' })
    expect(row.title).toBe('Read example.com/…/segmentsegmentsegmentseg…')
    expect(row.fullTitle).toBe(long)
    const plain = rowOf(task({ title: 'Water the plants' }), undefined, { today: '2026-12-07' })
    expect(plain.title).toBe('Water the plants')
    expect(plain.fullTitle).toBeUndefined()
  })

  it('orders its facts: when, deadline, subtasks, repeat, project', () => {
    const facts = factsOf(task({ due: { date: '2026-10-12' }, recurrence: 'every month', project_id: work.id }), undefined, full)
    expect(facts.map((f) => f.id)).toEqual(['due', 'subtasks', 'repeat', 'project'])
    expect(facts[0].tone).toBe('danger')
    expect(facts[1].text).toBe('1/3')
    expect(facts[2].text).toBe('every month')
    expect(facts[3].text).toBe('Work')
    expect(facts.length).toBeLessThanOrEqual(MAX_ROW_FACTS)
  })

  it('says who it waits on outside the app and how long, after the deadline (people-outside-the-app D3)', () => {
    const facts = factsOf(task({ due: { date: TODAY }, waiting_on: 'Marco', waiting_since: '2026-10-11', project_id: work.id }), undefined, full)
    expect(facts.map((f) => f.id)).toEqual(['due', 'waiting', 'subtasks', 'project'])
    expect(facts[1]).toMatchObject({ text: 'Marco · 3d', icon: 'user-round', label: 'Waiting on Marco for 3 days' })
    expect(factsOf(task({ waiting_on: 'Marco', waiting_since: TODAY }), undefined, of)[0].text).toBe('Marco · today')
    expect(factsOf(task({ waiting_on: 'Marco' }), undefined, { ...of, hidden: ['assignee'] })).toEqual([])
    expect(factsOf(task({ waiting_on: 'Marco', completed_at: 1 }), undefined, of)).toEqual([])
  })

  describe('in German', () => {
    afterEach(() => { applyCatalog('en', 'en', {}); setDateLocale(undefined) })

    it('writes the repeat rule in the interface language, as the task details do', () => {
      applyCatalog('de', 'de', de as Record<string, string>)
      setDateLocale('de')
      const repeat = (rule: string) => factsOf(task({ recurrence: rule }), undefined, of).find((f) => f.id === 'repeat')?.text
      expect(repeat('every tue')).toBe('jede Woche am Dienstag')
      expect(repeat('every day')).toBe('jeden Tag')
    })
  })

  it('shows the deadline after the date, as the desktop row says it (phone-row-deadline)', () => {
    const facts = factsOf(task({ due: { date: '2026-10-15' }, deadline: '2026-10-17', project_id: work.id }), undefined, { ...of, project: work })
    expect(facts.map((f) => f.id)).toEqual(['due', 'deadline', 'project'])
    expect(facts[1]).toMatchObject({ text: '3d', icon: 'hourglass' })
    expect(facts[1].tone).toBeUndefined()
    expect(facts[1].label).toMatch(/^Deadline .*, 3d$/)
    // Passed, or planned after it: danger, as on the desktop row.
    expect(factsOf(task({ deadline: '2026-10-12' }), undefined, of)[0]).toMatchObject({ text: '2d over', tone: 'danger' })
    expect(factsOf(task({ due: { date: '2026-10-20' }, deadline: '2026-10-18' }), undefined, of)[1].tone).toBe('danger')
    // As a date with deadlines as dates; never on a done task; Show on rows can turn it off.
    expect(factsOf(task({ deadline: '2026-10-17' }), undefined, { ...of, deadlineDates: true })[0].text).not.toBe('3d')
    expect(factsOf(task({ deadline: '2026-10-17', completed_at: 1_760_432_400_000 }), undefined, of)).toEqual([])
    expect(factsOf(task({ deadline: '2026-10-17' }), undefined, { ...of, hidden: ['deadline'] })).toEqual([])
  })

  it('under a heading that names the day shows the time alone, and nothing for a task without a time', () => {
    const timed = factsOf(task({ id: 'x', due: { date: TODAY, time: '09:30' } }), { date: TODAY }, of)
    expect(timed.map((f) => f.id)).toEqual(['due'])
    expect(timed[0].text).not.toMatch(/today/i)
    expect(timed[0].tone).toBe('accent')
    expect(factsOf(task({ id: 'x', due: { date: TODAY } }), { date: TODAY }, of)).toEqual([])
  })

  it('leaves the project out where the heading already names it', () => {
    const facts = factsOf(task({ id: 'x', project_id: work.id }), { project: true }, { ...of, project: work })
    expect(facts).toEqual([])
  })

  it('reads Untitled for a task without a title, and keeps priority within 1 to 4', () => {
    expect(shownTitle(task({ title: '' }))).toBe('Untitled')
    expect(rowOf(task({ priority: 2 }), undefined, of).priority).toBe(2)
    expect(rowOf(task({ priority: 9 as never, completed_at: 5 }), undefined, of)).toMatchObject({ priority: 4, done: true })
  })

  it('says Yesterday for the day before today, with its time, and the date further back (phone-calm D7)', () => {
    expect(factsOf(task({ due: { date: '2026-10-13', time: '09:30' } }), undefined, of)[0]).toMatchObject({ id: 'due', text: 'Yesterday 09:30', tone: 'danger' })
    expect(factsOf(task({ due: { date: '2026-10-13' } }), undefined, of)[0]).toMatchObject({ text: 'Yesterday' })
    expect(factsOf(task({ due: { date: '2026-10-12' } }), undefined, of)[0].text).not.toBe('Yesterday')
  })

  describe('labels and Show on rows (phone-row-labels)', () => {
    const lbl = (id: string, name: string, deleted_at: number | null = null) => ({ id, name, deleted_at }) as Label
    const labels = [lbl('l1', 'store'), lbl('l2', 'gone', 5), lbl('l3', 'errand')]

    it('end the facts with the labels as one fact, without deleted ones', () => {
      const facts = factsOf(task({ due: { date: '2026-10-20' }, project_id: work.id }), undefined, { ...of, project: work, labels })
      expect(facts.map((f) => f.id)).toEqual(['due', 'project', 'labels'])
      expect(facts[2]).toMatchObject({ text: 'store, errand', icon: 'tag' })
    })

    it('leave out the label whose page is open', () => {
      expect(factsOf(task({}), undefined, { ...of, labels, omitLabel: 'l1' }).map((f) => f.text)).toEqual(['errand'])
      expect(factsOf(task({}), undefined, { ...of, labels: [labels[0]], omitLabel: 'l1' })).toEqual([])
    })

    it('follow the list\'s Show on rows for the date, the project and the labels', () => {
      const t = task({ due: { date: '2026-10-20' }, project_id: work.id })
      expect(factsOf(t, undefined, { ...of, project: work, labels, hidden: ['labels'] }).map((f) => f.id)).toEqual(['due', 'project'])
      expect(factsOf(t, undefined, { ...of, project: work, labels, hidden: ['date', 'project'] }).map((f) => f.id)).toEqual(['labels'])
    })

    it('drop the labels first when the row already has four facts', () => {
      const facts = factsOf(task({ due: { date: '2026-10-12' }, recurrence: 'every month', project_id: work.id }), undefined, { ...full, labels })
      expect(facts.map((f) => f.id)).toEqual(['due', 'subtasks', 'repeat', 'project'])
    })
  })
})
