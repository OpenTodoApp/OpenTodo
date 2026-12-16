import { describe, expect, it } from 'vitest'
import { parse } from './parse'
import vectors from './quickadd.vectors.json'

interface Case {
  name: string
  line: string
  ctx: { today: string; now: string; languages: string[]; projects: { id: string; name: string }[]; dayParts?: boolean; energy?: boolean; sectors?: boolean; weekStart?: number; dayMonthOrder?: 'DM' | 'MD'; links?: boolean; dayStart?: number; rollPastTime?: boolean; projectId?: string; members?: { projectId: string; id: string; name: string; email?: string }[] }
  expect: Record<string, unknown>
}

describe('shared quick-add vectors (quick-add-recurrence)', () => {
  for (const c of (vectors as { cases: Case[] }).cases) {
    it(c.name, () => {
      const r = parse(c.line, c.ctx)
      // The part of the day (day-parts) is compared when the case states it.
      const parts = 'dayPart' in c.expect ? { dayPart: r.dayPart, evening: r.evening } : {}
      // And the energy (task-energy), '' for none as the Go result has it.
      const energy = 'energy' in c.expect ? { energy: r.energy ?? '' } : {}
      // And the time sector (time-sectors), '' for none as the Go result has it.
      const sector = 'sector' in c.expect ? { sector: r.sector ?? '' } : {}
      // And the deadline (quick-add-by-deadline), '' for none as the Go result has it.
      const deadline = 'deadline' in c.expect ? { deadline: r.deadline ?? '' } : {}
      // And the start (quick-add-start), '' for none as the Go result has it.
      const start = 'startDate' in c.expect ? { startDate: r.startDate ?? '', startTime: r.startTime ?? '' } : {}
      // Someday is compared only when stated, matching the Go vector runner.
      const someday = 'someday' in c.expect ? { someday: r.start === 'someday' } : {}
      // And the links (quick-add-links).
      const links = 'links' in c.expect ? { links: r.links } : {}
      // And the assignee (quick-add-assignee), '' for none as the Go result has it.
      const assignee = 'assigneeId' in c.expect ? { assigneeId: r.assigneeId ?? '' } : {}
      expect({
        title: r.title, due: r.due, projectId: r.projectId, labels: r.labels, priority: r.priority,
        estimateMinutes: r.estimateMinutes, spentMinutes: r.spentMinutes, recurrence: r.recurrence, reminders: r.reminders, ...parts, ...energy, ...sector, ...deadline, ...start, ...links, ...assignee, ...someday,
      }).toEqual(c.expect)
    })
  }
})
