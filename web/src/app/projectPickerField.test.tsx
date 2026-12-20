// @vitest-environment happy-dom
// Project fields outside the task panel (task-detail-redesign 3.5, entity-pickers):
// the share capture screen picks its project by typing, the sidebar's new-project
// parent offers "Top level" first and no Inbox.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { createProject, resetDeviceId } from '../lib/ops'
import { parseShare } from '../lib/share'
import type { Project } from '../lib/types'
import { click, key, render, type, waitFor } from '../ui/test-utils'
import { ProjectPickerField } from './ProjectPickerField'
import { ShareCapture, setPendingShare } from './ShareCapture'

const field = () => document.querySelector<HTMLInputElement>('[data-overlay] input[role="combobox"]') ?? document.querySelectorAll<HTMLInputElement>('input[role="combobox"]:not([aria-label="Task title"])')[0]!
const project = (id: string, name: string, parent_id: string | null = null): Project =>
  ({ id, name, color: '#16a34a', position: 1, archived: false, parent_id, created_at: 0, deleted_at: null, _clock: {} })

let n = 0
beforeEach(() => {
  useDatabase(`picker-${Date.now()}-${n++}`)
  resetDeviceId()
  document.body.innerHTML = ''
})

describe('ShareCapture project picker', () => {
  it('picks a project by typing and saves the task there', async () => {
    const reading = await createProject({ name: 'Reading' })
    await createProject({ name: 'Work' })
    setPendingShare(parseShare('?title=Interesting%20article&url=https://example.org/post'))
    const view = await render(<ShareCapture />)
    await waitFor(() => !!document.querySelector('button[aria-label="Project: No project"]'), 'the project button')
    const button = document.querySelector<HTMLButtonElement>('button[aria-label="Project: No project"]')!
    await click(button)
    await type(field(), 'read')
    await key(field(), 'Enter')
    await waitFor(() => !!document.querySelector('button[aria-label="Project: Reading"]'), 'Reading chosen')
    await act(async () => { (document.getElementById('share-capture') as HTMLFormElement).requestSubmit() })
    await waitFor(async () => (await db.tasks.count()) > 0, 'the saved task')
    const tasks = await db.tasks.toArray()
    expect(tasks.map((t) => [t.title, t.project_id])).toEqual([['Interesting article', reading]])
    await view.unmount()
  })
})

describe('ProjectPickerField', () => {
  it('shows project icons, keeps the dot fallback and keeps the No project symbol', async () => {
    const projects = [
      { ...project('work', 'Work'), icon: 'briefcase' },
      project('home', 'Home'),
      { ...project('new', 'New'), icon: 'from-a-newer-release' },
    ]
    const view = await render(<ProjectPickerField label="Project" projects={projects} value="work" onChange={() => {}}
      rankContext="task.project" />)
    const button = document.querySelector('button[aria-label="Project: Work"]')!
    expect(button.querySelector('[data-icon="briefcase"][aria-hidden="true"]')).not.toBeNull()
    await click(button)
    const option = (name: string) => [...document.querySelectorAll('[role="option"]')].find((el) => el.textContent?.trim() === name)!
    expect(option('Work').querySelector('[data-icon="briefcase"][aria-hidden="true"]')).not.toBeNull()
    expect(option('No project').querySelector('[data-icon="inbox"]')).not.toBeNull()
    for (const name of ['Home', 'New']) {
      expect(option(name).querySelector('.rounded-full.bg-hue-solid[data-hue][aria-hidden="true"]')).not.toBeNull()
      expect(option(name).querySelector('svg')).toBeNull()
    }
    await view.unmount()
  })

  // move-to-new-project (#2994): the triage Move picker creates a project from the typed name.
  it('with onCreate, offers Create for a typed name and reports it', async () => {
    const made: string[] = []
    const view = await render(<ProjectPickerField label="Project" projects={[project('work', 'Work')]} value={null} onChange={() => {}}
      rankContext="triage.move" onCreate={(name) => { made.push(name) }} />)
    await click(document.querySelector('button[aria-label="Project: No project"]')!)
    await type(field(), 'Moving house')
    const create = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((el) => el.textContent?.trim() === 'Create “Moving house”')
    await waitFor(() => !!create(), 'the Create option')
    await click(create()!)
    await waitFor(() => made.length > 0, 'onCreate called')
    expect(made).toEqual(['Moving house'])
    await view.unmount()
  })

  it('reports No project picked again only with repickNone (inbox-drop-unplaces)', async () => {
    const picks: (string | null)[] = []
    for (const repickNone of [false, true]) {
      const view = await render(<ProjectPickerField label="Project" projects={[project('work', 'Work')]} value={null} onChange={(id) => { picks.push(id) }}
        rankContext="task.project" repickNone={repickNone} />)
      await click(document.querySelector('button[aria-label="Project: No project"]')!)
      await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((el) => el.textContent?.trim() === 'No project')!)
      await view.unmount()
    }
    expect(picks).toEqual([null])
  })

  it('as the new-project parent: Top level first, no Inbox, archived projects left out, paths shown', async () => {
    let value: string | null = 'p1'
    const projects = [project('p1', 'Work'), project('p2', 'Acme', 'p1'), { ...project('p3', 'Old'), archived: true }]
    const view = await render(<ProjectPickerField label="Parent project" projects={projects} value={value} onChange={(id) => { value = id }}
      rankContext="project.parent" inbox={false} noneLabel="Top level" />)
    await click(document.querySelector('button[aria-label="Parent project: Work"]')!)
    const options = [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent?.trim())
    expect(options[0]).toContain('Top level')
    expect(options.join('|')).not.toContain('Inbox')
    expect(options.join('|')).not.toContain('No project')
    expect(options.join('|')).not.toContain('Old')
    await type(field(), 'acme')
    expect(document.querySelector('[role="option"]')?.textContent).toContain('Work')
    await key(field(), 'Enter')
    expect(value).toBe('p2')
    await view.unmount()
  })
})
