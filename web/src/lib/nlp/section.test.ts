import { describe, expect, it } from 'vitest'
import { parse, type ParseContext } from './parse'
import { toTaskInput } from './quickadd'

// GitHub issue #3784: `#Project/Section` adds to that section (mirrors internal/quickadd/section_test.go).
const ctx: ParseContext = {
  today: '2026-10-09', now: '10:00', languages: ['en'],
  projects: [{ id: 'p-home', name: 'Home' }, { id: 'p-kit', name: 'Kitchen', parent_id: 'p-home' }],
  sections: [{ id: 's-buy', name: 'To buy', project_id: 'p-home' }, { id: 's-x', name: 'Later', project_id: 'p-kit' }],
}

describe('#Project/Section', () => {
  it.each([
    ['milk #Home/To_buy', 'p-home', 's-buy', 'milk'],
    ['milk #home/to-buy', 'p-home', 's-buy', 'milk'],
    ['pans #Home/Kitchen', 'p-kit', null, 'pans'],
    ['pans #Home/Kitchen/Later', 'p-kit', 's-x', 'pans'],
    ['milk #Home/Nowhere', null, null, 'milk #Home/Nowhere'],
  ])('%s', (line, project, section, title) => {
    const r = parse(line, ctx)
    expect([r.projectId, r.sectionId ?? null, r.title]).toEqual([project, section, title])
  })

  it('carries the section into the new task', async () => {
    const input = await toTaskInput(parse('milk #Home/To_buy', ctx), { labels: [], createLabel: async () => { throw new Error('no') } })
    expect(input).toMatchObject({ project_id: 'p-home', section_id: 's-buy' })
  })
})
