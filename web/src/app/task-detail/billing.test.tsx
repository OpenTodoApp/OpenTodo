// @vitest-environment happy-dom
// The Billing group of the docked panel (OpenSpec change billable-tasks): shown only
// with the Billing switch on, the Billable switch, a billable project's tasks, the
// Billing text written on blur, Add snippets, suggestions while typing, and a viewer.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { setBilling, setBillingText, setProjectBillable, setSnippets, setTaskBillable } from '../../lib/billing'
import { db } from '../../lib/db'
import { createProject, createTask } from '../../lib/ops'
import type { Task } from '../../lib/types'
import { click, key, type } from '../../ui/test-utils'
import { open, setupTaskDetailTests, waitFor } from './taskDetail.testkit'

setupTaskDetailTests()

const taskOf = async (id: string) => (await db.tasks.get(id)) as Task
const group = () => document.querySelector('[data-billing-group]')
const billableSwitch = () => document.querySelector<HTMLInputElement>('[data-billable-switch] [role="switch"], [data-billable-switch] input')!
const field = () => document.querySelector<HTMLTextAreaElement>('[data-billing-text]')
const suggestions = () => [...document.querySelectorAll<HTMLElement>('[data-billing-suggestions] [role="option"]')].map((o) => o.textContent)
const focus = (el: HTMLElement) => act(async () => el.focus())
const blur = (el: HTMLElement) => act(async () => el.blur())
/** A billable task, with a billing text when given. */
async function billableTask(title: string, text?: string) {
  const id = await createTask({ title })
  await setTaskBillable(id, true)
  if (text) await setBillingText(id, text)
  return id
}

describe('billing on the docked panel', () => {
  it('off: no Billing group', async () => {
    const id = await createTask({ title: 'Scanner' })
    const view = await open(id)
    expect(group()).toBeNull()
    await view.unmount()
  })

  it('on: Billable shows the text field, written when focus leaves', async () => {
    await setBilling(true)
    const id = await createTask({ title: 'Scanner' })
    const view = await open(id)
    await waitFor(() => !!group(), 'the Billing group')
    expect(field()).toBeNull()
    await click(billableSwitch())
    await waitFor(async () => (await taskOf(id)).billable === true, 'billable written')
    await waitFor(() => !!field(), 'the Billing text')
    await focus(field()!)
    await type(field()!, 'Install updates\nMisc. tests')
    expect((await taskOf(id)).billing_text ?? '').toBe('')
    await blur(field()!)
    await waitFor(async () => (await taskOf(id)).billing_text === 'Install updates\nMisc. tests', 'the text written')
    await view.unmount()
  })

  it('a task of a billable project is billable without its own flag', async () => {
    await setBilling(true)
    const p = await createProject({ name: 'Client A' })
    await setProjectBillable(p, true)
    const id = await createTask({ title: 'Printer', project_id: p })
    const view = await open(id)
    await waitFor(() => !!field(), 'the Billing text')
    expect(billableSwitch().disabled).toBe(true)
    expect(group()!.textContent).toContain('Client A')
    expect((await taskOf(id)).billable).toBeFalsy()
    await view.unmount()
  })

  it('Add snippets appends the chosen ones in the snippet order', async () => {
    await setBilling(true)
    await setSnippets('Analyse scanner problem\nInstall updates\nMisc. tests')
    const id = await billableTask('Scanner')
    const view = await open(id)
    await waitFor(() => !!document.querySelector('[data-add-snippets]'), 'Add snippets')
    await click(document.querySelector('[data-add-snippets]')!)
    const option = (text: string) => [...document.querySelectorAll<HTMLElement>('[role="dialog"] [role="option"]')].find((o) => o.textContent?.includes(text))
    await waitFor(() => !!option('Misc. tests'), 'the snippets')
    await click(option('Misc. tests')!)
    await click(option('Analyse scanner problem')!)
    await click(document.querySelector('[data-add-snippets-confirm]')!)
    await waitFor(async () => (await taskOf(id)).billing_text === 'Analyse scanner problem\nMisc. tests', 'the snippets added')
    await view.unmount()
  })

  it('suggests snippets and other tasks’ lines while typing; Tab takes one', async () => {
    await setBilling(true)
    await setSnippets('Install updates')
    await billableTask('Other', 'Assign fixed IP address')
    const id = await billableTask('Scanner')
    const view = await open(id)
    await waitFor(() => !!field(), 'the Billing text')
    await focus(field()!)
    await type(field()!, 'fixed ip')
    await waitFor(() => suggestions().includes('Assign fixed IP address'), 'the colleague’s line')
    await type(field()!, 'upd')
    await waitFor(() => suggestions()[0] === 'Install updates', 'the snippet')
    expect(field()!.getAttribute('aria-expanded')).toBe('true')
    await key(field()!, 'Tab')
    await waitFor(() => field()!.value === 'Install updates', 'the line replaced')
    await blur(field()!)
    await waitFor(async () => (await taskOf(id)).billing_text === 'Install updates', 'written')
    await view.unmount()
  })

  it('a viewer sees the text read-only', async () => {
    await setBilling(true)
    await setSnippets('Install updates')
    const id = await billableTask('Shared', 'Misc. tests')
    const view = await open(id, { readOnly: true })
    await waitFor(() => !!field(), 'the Billing text')
    expect(field()!.readOnly).toBe(true)
    expect(billableSwitch().disabled).toBe(true)
    expect(document.querySelector('[data-add-snippets]')).toBeNull()
    await view.unmount()
  })
})
