// @vitest-environment happy-dom
// The drag's sideways step follows the rows as drawn (list-alignment D1): the task row
// steps 1.75 rem a level, the phone's own row 1.5 rem, and indentStep reads the step
// from the dragged row, so N steps to the right nest N levels on both renderers.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { PhoneRow } from '../../phone/components/PhoneRow'
import { render } from '../../ui/test-utils'
import { ROW_STEP_REM } from '../listDrop'
import { rowIndent } from '../TaskRow'
import { indentStep } from './dropDepth'

const css = readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8')
const stepOf = (selector: string) => Number(css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{ --row-step: ([0-9.]+)rem; \\}`))?.[1])

afterEach(() => { document.head.querySelectorAll('style[data-test-step]').forEach((s) => s.remove()) })

describe('the drag step (list-alignment D1)', () => {
  it('the stylesheet gives each renderer the step its rows are drawn with', async () => {
    expect(stepOf(':root')).toBe(ROW_STEP_REM)
    expect(rowIndent(1)).toBe(`${ROW_STEP_REM + 0.5}rem`)
    // The phone's row at depth 1: its indent is the phone step.
    const r = await render(<ul><PhoneRow row={{ id: 'a', title: 'A', priority: 4 }} depth={1} onToggle={() => {}} onOpen={() => {}} /></ul>)
    const li = r.container.querySelector<HTMLElement>('li[data-phone-row]')!
    expect(li.style.paddingInlineStart).toBe(`${stepOf('[data-phone-row]')}rem`)
    await r.unmount()
  })

  it('reads the step from the dragged row: 1.5 rem on the phone, 1.75 rem on a task row', () => {
    const style = document.createElement('style')
    style.dataset.testStep = ''
    style.textContent = `:root { --row-step: ${ROW_STEP_REM}rem; } [data-phone-row] { --row-step: ${stepOf('[data-phone-row]')}rem; }`
    document.head.append(style)
    const phone = document.createElement('li'); phone.setAttribute('data-phone-row', 'a')
    const task = document.createElement('li'); task.setAttribute('data-task-id', 'b')
    document.body.append(phone, task)
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    expect(indentStep(phone)).toBe(1.5 * rem)
    expect(indentStep(task)).toBe(ROW_STEP_REM * rem)
    // Without a row (or a stylesheet), the task row's step.
    expect(indentStep()).toBe(ROW_STEP_REM * rem)
    phone.remove(); task.remove()
  })
})
