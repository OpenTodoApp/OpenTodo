import { describe, expect, it } from 'vitest'
import { firstLineOf, readCapture } from './noteCapture'

const projects = [{ id: 'p1', name: 'Home' }, { id: 'p2', name: 'Work' }]
const labels = [{ id: 'l1', name: 'idea' }, { id: 'l2', name: 'deep work' }]

describe('the Stream composer reads #project and @label (notes-stream D3)', () => {
  it('takes the known tokens out as chips and keeps the words', () => {
    const c = readCapture('Paint the hall #home @idea', projects, labels)
    expect(c.body).toBe('Paint the hall')
    expect(c.projectId).toBe('p1')
    expect(c.labelIds).toEqual(['l1'])
    expect(c.chips.map((x) => x.token)).toEqual(['#home', '@idea'])
  })

  it('an unknown name, a heading and a dismissed token stay text', () => {
    expect(readCapture('Ask @bob about #nowhere', projects, labels).body).toBe('Ask @bob about #nowhere')
    expect(readCapture('# Title\nbody', projects, labels).body).toBe('# Title\nbody')
    const c = readCapture('Tag #work here', projects, labels, new Set(['#work']))
    expect(c.projectId).toBeNull()
    expect(c.body).toBe('Tag #work here')
  })

  it('the first project wins; tokens in code stay', () => {
    const c = readCapture('a #home b #work `#work` c', projects, labels)
    expect(c.projectId).toBe('p1')
    expect(c.body).toBe('a b #work `#work` c')
    expect(readCapture('@deep-work focus', projects, labels).labelIds).toEqual(['l2'])
  })
})

describe('an untitled note goes by its first line (notes-stream D6)', () => {
  it('without the Markdown that starts a line or marks a word', () => {
    expect(firstLineOf('\n## **Ferry** plan\nmore')).toBe('Ferry plan')
    expect(firstLineOf('- [ ] buy [milk](https://x.y)')).toBe('buy milk')
    expect(firstLineOf('')).toBe('')
    expect(firstLineOf('x'.repeat(100), 10)).toBe('xxxxxxxxx…')
  })
})
