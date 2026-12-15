import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { guidePage, guideSection } from './markdown'

// The Guide renders docs/ pages (design-guide D1): no front matter, links to the Guide's own
// pages stay in the workbench, other docs open on GitHub.
const doc = (name: string) => readFileSync(path.resolve(process.cwd(), '../docs', name), 'utf8')

describe('guide pages', () => {
  it('drops the front matter and points links', () => {
    const md = guidePage('---\ntitle: X\n---\n# X\n\n[a](design-patterns.md) [b](design-system.md#tokens) [c](views.md) [d](https://e.org)')
    expect(md).toBe('# X\n\n[a](./?path=/docs/guide-patterns--docs) [b](./?path=/docs/guide-design-system--docs#tokens) '
      + '[c](https://github.com/OpenTodoApp/opentodo/blob/main/docs/views.md) [d](https://e.org)')
  })
  it('points a contributing page\'s links up to the docs', () => {
    expect(guidePage('[a](../design-patterns.md) [b](../views.md#x)')).toBe('[a](./?path=/docs/guide-patterns--docs) [b](https://github.com/OpenTodoApp/opentodo/blob/main/docs/views.md#x)')
  })
  it('finds the proposing section of the design workbench', () => {
    const md = guideSection(doc('contributing/design-workbench.md'), 'Proposing a design')
    expect(md.startsWith('## Proposing a design\n')).toBe(true)
    expect(md).not.toContain('\n## Checks')
  })
  it.each(['design-system.md', 'interface-guide.md', 'design-patterns.md', 'design-decisions.md'])('renders %s', (name) => {
    expect(guidePage(doc(name))).toMatch(/^# /)
  })
})
