// @vitest-environment happy-dom
// Change tasks offers a section before a project is chosen (#2627).
import { describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import type { Project, RuleActions, Section } from '../../lib/types'
import { render } from '../../ui/test-utils'
import { ActionFields } from './RuleFields'

const project = (id: string, name: string) => ({ id, name, color: '#3b82f6', archived: false, deleted_at: null, parent_id: null, position: 1 }) as unknown as Project
const section = (id: string, project_id: string, name: string, position: number) => ({ id, project_id, name, position, deleted_at: null }) as unknown as Section

describe('ActionFields section', () => {
  it('picks a section of any project when no project is chosen', async () => {
    const onChange = vi.fn<(v: RuleActions) => void>()
    const names = { labels: [], projects: [project('p1', 'Errands'), project('p2', 'Shared')], sections: [section('s1', 'p1', 'Waiting', 1), section('s2', 'p2', 'Other', 1)] }
    const { container } = await render(<ActionFields value={{}} onChange={onChange} names={names} encrypted={false} webhooks={[]} sharedProjects={new Set(['p2'])} />)
    const select = container.querySelector<HTMLSelectElement>('[data-rule-any-section]')!
    expect([...select.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Keep', 'Waiting'])
    await act(async () => { select.value = 's1'; select.dispatchEvent(new Event('change', { bubbles: true })) })
    expect(onChange).toHaveBeenCalledWith({ section: { project_id: 'p1', section_id: 's1' } })
  })
})
