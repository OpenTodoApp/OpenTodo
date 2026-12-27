// @vitest-environment happy-dom
// Move to the Trash in a routine's Change tasks step (#3562): offered only where asked.
import { describe, expect, it, vi } from 'vitest'
import { click, render } from '../../ui/test-utils'
import { ActionFields } from './RuleFields'

const names = { projects: [], sections: [], labels: [], members: [] } as never

describe('Change tasks: Move to the Trash', () => {
  it('a routine step offers it and writes trash: true', async () => {
    const onChange = vi.fn()
    await render(<ActionFields value={{}} onChange={onChange} names={names} encrypted={false} webhooks={[]} sharedProjects={new Set()} trash />)
    const sw = [...document.querySelectorAll<HTMLElement>('[role="switch"]')].find((x) => (x.closest('label')?.textContent ?? x.getAttribute('aria-label') ?? '').includes('Move to the Trash'))
    expect(sw).toBeTruthy()
    await click(sw!)
    expect(onChange).toHaveBeenCalledWith({ trash: true })
  })

  it('an automation rule does not', async () => {
    await render(<ActionFields value={{}} onChange={() => {}} names={names} encrypted={false} webhooks={[]} sharedProjects={new Set()} />)
    expect(document.body.textContent).not.toContain('Move to the Trash')
  })
})
