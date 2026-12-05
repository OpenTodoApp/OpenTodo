import { describe, expect, it } from 'vitest'
import { appendSnippets, billingOn, currentLine, historyLines, isBillable, MAX_SNIPPETS, parseSnippets, replaceLine, suggest } from './billing'

// OpenSpec change billable-tasks.
describe('billing', () => {
  it('the switch reads as off unless "on" (D3)', () => {
    expect([billingOn(null), billingOn({ billing: '' }), billingOn({ billing: 'off' }), billingOn({ billing: 'yes' }), billingOn({ billing: 'on' })])
      .toEqual([false, false, false, false, true])
  })

  it('a task is billable by its own flag or its project’s (D2)', () => {
    expect(isBillable({}, null)).toBe(false)
    expect(isBillable({ billable: true }, null)).toBe(true)
    expect(isBillable({ billable: false }, { billable: true })).toBe(true)
    expect(isBillable({ billable: false }, { billable: false })).toBe(false)
  })

  it('snippets drop blanks and duplicates, ignoring case and accents (D6)', () => {
    expect(parseSnippets(' Install updates \n\nMisc. tests\ninstall UPDATES\nCafé\ncafe')).toEqual(['Install updates', 'Misc. tests', 'Café'])
    expect(parseSnippets(Array.from({ length: 150 }, (_, i) => `s${i}`).join('\n'))).toHaveLength(MAX_SNIPPETS)
    expect(parseSnippets('x'.repeat(300))[0]).toHaveLength(200)
  })

  it('appends chosen snippets in list order, skipping lines already there (D4)', () => {
    const order = ['Analyse scanner problem', 'Install updates', 'Misc. tests']
    expect(appendSnippets('', ['Misc. tests', 'Install updates'], order)).toBe('Install updates\nMisc. tests')
    expect(appendSnippets('install updates\n', ['Install updates', 'Misc. tests'], order)).toBe('install updates\nMisc. tests')
    expect(appendSnippets('Done', [], order)).toBe('Done')
  })

  it('history lines: most used first, without the task itself or deleted tasks', () => {
    const tasks = [
      { id: 'a', billing_text: 'Install updates\nDiv. tests' },
      { id: 'b', billing_text: 'Div. tests\nAssign fixed IP address' },
      { id: 'c', billing_text: 'Secret', deleted_at: 1 },
      { id: 'me', billing_text: 'Mine' },
    ]
    expect(historyLines(tasks, 'me')).toEqual(['Div. tests', 'Install updates', 'Assign fixed IP address'])
  })

  it('suggests up to five matches, snippets first, not the line itself (D5)', () => {
    expect(suggest('u', ['Install updates'], [])).toEqual([])
    expect(suggest('upd', ['Install updates'], ['Updated drivers', 'install updates'])).toEqual(['Install updates', 'Updated drivers'])
    expect(suggest('fixed ip', [], ['Assign fixed IP address'])).toEqual(['Assign fixed IP address'])
    expect(suggest('Install updates', ['Install updates'], [])).toEqual([])
    expect(suggest('te', [], ['te1', 'te2', 'te3', 'te4', 'te5', 'te6'])).toHaveLength(5)
  })

  it('replaces the line at the caret', () => {
    const text = 'Install updates\nupd\nMisc. tests'
    expect(currentLine(text, 19)).toEqual({ start: 16, end: 19, text: 'upd' })
    expect(replaceLine(text, 19, 'Assign fixed IP address')).toEqual({ text: 'Install updates\nAssign fixed IP address\nMisc. tests', caret: 39 })
  })
})
