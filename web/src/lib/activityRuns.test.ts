// groupRuns and summarizeRun (task-detail-redesign D6, activity-log "Grouped activity runs").
import { afterEach, describe, expect, it } from 'vitest'
import fixture from '../../../internal/activity/testdata/activity_fixture.json'
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { activityLine, activitySentence, deriveActivity, describeCommentOn, describeEvent, newestFirst } from './activity'
import { applyCatalog } from './i18n/catalog'
import de from '../locales/de.json'
import { groupRuns, RUN_WINDOW_MS, summarizeRun } from './activityRuns'
import type { ActivityEvent, ActivityKind } from './types'

const MIN = 60_000
let n = 0
const ev = (kind: ActivityKind, actor: string, ts: number, changes: { field: string; from?: unknown; to?: unknown }[] = [], taskId = 't1'): ActivityEvent =>
  ({ id: `e${++n}`, kind, actor, entity: kind.startsWith('comment') ? 'comment' : 'task', entityId: taskId, taskId, ts, opIds: [`op${n}`], changes: changes.map((c) => ({ from: null, to: null, ...c })) })

describe('groupRuns', () => {
  it('a same-actor burst inside 10 minutes forms one run (newest first)', () => {
    const list = [ev('edited', 'me', 3 * MIN, [{ field: 'priority' }]), ev('rescheduled', 'me', 2 * MIN), ev('edited', 'me', 1 * MIN, [{ field: 'title' }])]
    const runs = groupRuns(list)
    expect(runs).toHaveLength(1)
    expect(runs[0].events).toHaveLength(3)
    expect(runs[0].id).toBe(list[0].id)
    expect(summarizeRun(runs[0], 'You')).toBe('You renamed the task and changed the due date and priority')
  })
  it('another actor in between splits the run', () => {
    const runs = groupRuns([ev('rescheduled', 'me', 3 * MIN), ev('edited', 'bob', 2 * MIN, [{ field: 'priority' }]), ev('edited', 'me', 1 * MIN, [{ field: 'title' }])])
    expect(runs.map((r) => r.actor)).toEqual(['me', 'bob', 'me'])
  })
  it('the window edge: exactly 10 minutes joins, one millisecond more splits', () => {
    expect(groupRuns([ev('rescheduled', 'me', RUN_WINDOW_MS), ev('edited', 'me', 0, [{ field: 'title' }])])).toHaveLength(1)
    expect(groupRuns([ev('rescheduled', 'me', RUN_WINDOW_MS + 1), ev('edited', 'me', 0, [{ field: 'title' }])])).toHaveLength(2)
  })
  it('chains events each within the window of the previous one', () => {
    expect(groupRuns([ev('edited', 'me', 18 * MIN, [{ field: 'priority' }]), ev('edited', 'me', 9 * MIN, [{ field: 'labels' }]), ev('edited', 'me', 0, [{ field: 'title' }])])).toHaveLength(1)
  })
  it('keeps comment kinds as single entries and never merges different tasks', () => {
    const runs = groupRuns([ev('commented', 'me', 3 * MIN), ev('commented', 'me', 2 * MIN), ev('edited', 'me', 1 * MIN, [{ field: 'title' }], 't2'), ev('edited', 'me', 0, [{ field: 'title' }])])
    expect(runs.map((r) => r.type)).toEqual(['comment', 'comment', 'changes', 'changes'])
    expect(summarizeRun(runs[0], 'Bob')).toBe('Bob commented')
  })
  it('a run is pending when any of its events is', () => {
    const a = ev('edited', 'me', 2 * MIN, [{ field: 'title' }])
    const b = ev('rescheduled', 'me', 1 * MIN)
    expect(groupRuns([a, b], { pending: new Set(b.opIds) })[0].pending).toBe(true)
    expect(groupRuns([a, b], { pending: new Set() })[0].pending).toBe(false)
  })
})

describe('summarizeRun', () => {
  it('names at most three changes and counts the rest', () => {
    const run = groupRuns([ev('edited', 'me', 4, [{ field: 'priority' }, { field: 'labels' }, { field: 'estimate_minutes' }]), ev('rescheduled', 'me', 3), ev('edited', 'me', 2, [{ field: 'recurrence' }])])[0]
    expect(summarizeRun(run, 'Ana')).toBe('Ana changed the due date, priority and labels and 2 more')
  })
  it('lists verbs before the changed fields', () => {
    const run = groupRuns([ev('completed', 'me', 2), ev('created', 'me', 1)])[0]
    expect(summarizeRun(run, 'You')).toBe('You created the task and completed the task')
  })
})

describe('activity lines in a language that conjugates (German)', () => {
  afterEach(() => applyCatalog('en', 'en', {}))
  const german = () => applyCatalog('de', 'de', de as Record<string, string>)

  it('reads the same in English for you and for others', () => {
    const run = groupRuns([ev('completed', 'me', 2), ev('created', 'me', 1)])[0]
    expect(summarizeRun(run, 'You', true)).toBe('You created the task and completed the task')
    expect(summarizeRun(run, 'Ana', false)).toBe('Ana created the task and completed the task')
    const assigned = ev('assigned', 'me', 1, [{ field: 'assignee_id', to: 'me' }])
    expect(describeEvent(assigned, () => 'You', () => '', undefined, undefined, () => true)).toBe('assigned to You')
  })
  it('conjugates for you and for others', () => {
    german()
    const run = groupRuns([ev('completed', 'me', 2), ev('created', 'me', 1)])[0]
    expect(summarizeRun(run, 'Du', true)).toBe('Du hast die Aufgabe erstellt und die Aufgabe erledigt')
    expect(summarizeRun(run, 'Anna', false)).toBe('Anna hat die Aufgabe erstellt und die Aufgabe erledigt')
    const renamed = groupRuns([ev('edited', 'me', 2, [{ field: 'title' }, { field: 'section_id' }]), ev('rescheduled', 'me', 1)])[0]
    expect(summarizeRun(renamed, 'Du', true)).toBe('Du hast die Aufgabe umbenannt und das Fälligkeitsdatum und den Abschnitt geändert')
  })
  it('says "eine weitere" for one more change', () => {
    german()
    const run = groupRuns([ev('edited', 'me', 3, [{ field: 'priority' }, { field: 'labels' }, { field: 'section_id' }]), ev('rescheduled', 'me', 2)])[0]
    expect(summarizeRun(run, 'Anna')).toBe('Anna hat das Fälligkeitsdatum, die Priorität und die Labels geändert (und eine weitere)')
  })
  it('keeps changed fields and the count after the verbs', () => {
    german()
    const run = groupRuns([ev('edited', 'me', 4, [{ field: 'priority' }, { field: 'labels' }, { field: 'estimate_minutes' }]), ev('rescheduled', 'me', 3), ev('edited', 'me', 2, [{ field: 'recurrence' }])])[0]
    expect(summarizeRun(run, 'Anna')).toBe('Anna hat das Fälligkeitsdatum, die Priorität und die Labels geändert (und 2 weitere)')
  })
  it('reads a single event as a sentence, and a comment run too', () => {
    german()
    const name = (id: string) => ({ bob: 'Bob' })[id] ?? 'jemand'
    const project = (id: string | null) => (id ? 'Haushalt' : 'Eingang')
    const line = (e: ActivityEvent, self = false) => activitySentence(self, self ? 'Du' : 'Anna', describeEvent(e, name, project))
    expect(line(ev('completed', 'me', 1), true)).toBe('Du hast die Aufgabe erledigt')
    expect(line(ev('reopened', 'me', 1))).toBe('Anna hat die Aufgabe wieder geöffnet')
    expect(line(ev('rescheduled', 'me', 1, [{ field: 'due', to: { date: '2026-10-12' } }]), true)).toBe('Du hast das Fälligkeitsdatum auf 2026-10-12 verschoben')
    expect(line(ev('assigned', 'me', 1, [{ field: 'assignee_id', to: 'bob' }]))).toBe('Anna hat Bob die Aufgabe zugewiesen')
    const toMe = (self: boolean) => activitySentence(self, self ? 'Du' : 'Anna', describeEvent(ev('assigned', 'me', 1, [{ field: 'assignee_id', to: 'me' }]), () => 'Du', project, undefined, undefined, (id) => id === 'me'))
    expect(toMe(false)).toBe('Anna hat dir die Aufgabe zugewiesen')
    expect(toMe(true)).toBe('Du hast dir die Aufgabe zugewiesen')
    expect(line(ev('time_tracked', 'me', 1), true)).toBe('Du hast Zeit erfasst')
    expect(line(ev('edited', 'me', 1, [{ field: 'start', from: null, to: '2026-10-12' }]))).toBe('Anna hat den Beginn geändert')
    expect(line(ev('edited', 'me', 1))).toBe('Anna hat Änderungen vorgenommen')
    expect(line(ev('edited', 'me', 1, [{ field: 'title', from: 'a', to: 'b' }, { field: 'description', from: 'a', to: 'b' }]))).toBe('Anna hat den Titel und die Notizen geändert')
    expect(line(ev('edited', 'me', 1, [{ field: 'evening', from: false, to: true }]))).toBe('Anna hat „Heute Abend“ geändert')
    const waits = ev('dependencies', 'me', 1, [{ field: 'blocked_by', to: ['a', 'b'] }])
    expect(activitySentence(false, 'Anna', describeEvent(waits, name, project, (id) => ({ a: 'Einkaufen', b: 'Kochen' })[id]))).toBe('Anna hat festgelegt, dass die Aufgabe auf „Einkaufen“ und „Kochen“ wartet')
    expect(summarizeRun(groupRuns([ev('commented', 'me', 1)])[0], 'Du', true)).toBe('Du hast einen Kommentar geschrieben')
  })
  it('puts the task inside a comment line ("einen Kommentar zu … geschrieben")', () => {
    const html = (self: boolean, actor: string, kind: ActivityKind) => renderToStaticMarkup(activityLine(self, actor,
      describeCommentOn({ kind }, createElement('a', null, 'Gartenzaun')), (c) => createElement('b', null, c)) as ReactElement)
    expect(html(false, 'Anna', 'commented')).toBe('<b>Anna</b> commented on <a>Gartenzaun</a>')
    german()
    expect(html(false, 'Anna', 'commented')).toBe('<b>Anna</b> hat einen Kommentar zu <a>Gartenzaun</a> geschrieben')
    expect(html(true, 'Du', 'comment_edited')).toBe('<b>Du</b> hast einen Kommentar zu <a>Gartenzaun</a> bearbeitet')
    expect(html(false, 'Anna', 'comment_deleted')).toBe('<b>Anna</b> hat einen Kommentar zu <a>Gartenzaun</a> gelöscht')
  })
  it('leaves the shared words of badges as they were', () => {
    german()
    expect(describeEvent(ev('completed', 'me', 1), () => '', () => '')).toBe('die Aufgabe erledigt')
    expect(de.completed).toBe('erledigt')
    expect(de.edited).toBe('bearbeitet')
  })
})

describe('shared activity fixture', () => {
  it('runs keep every event exactly once and never mix actors or comment events', () => {
    for (const c of fixture.cases) {
      const events = newestFirst(deriveActivity(c.ops as never))
      const runs = groupRuns(events)
      expect(runs.flatMap((r) => r.events).map((e) => e.id)).toEqual(events.map((e) => e.id))
      for (const r of runs) {
        expect(new Set(r.events.map((e) => e.actor)).size).toBe(1)
        if (r.type === 'comment') expect(r.events).toHaveLength(1)
      }
    }
  })
})

describe('public link ticks (public-links D6)', () => {
  it('never join the link creator’s own run and read as the link', async () => {
    const { isPublicEvent, PUBLIC_ACTOR_LABEL } = await import('./activity')
    const own = ev('completed', 'u1', 2000)
    const tick: ActivityEvent = { ...ev('completed', 'u1', 1000), id: 'p1', device: 'public:link1' }
    const runs = groupRuns([own, tick])
    expect(runs).toHaveLength(2)
    expect(isPublicEvent(runs[1].events[0])).toBe(true)
    expect(isPublicEvent(runs[0].events[0])).toBe(false)
    expect(PUBLIC_ACTOR_LABEL).toBe('Public link')
  })
})
