// The `&name` assignee token (OpenSpec change quick-add-assignee). The shared vectors
// pin what a line sets in both parsers; these pin what only the web needs: why a token
// stays text, the suggestions and the task input.
import { describe, expect, it } from 'vitest'
import { parse, type ParseContext } from './parse'
import { matchMember, memberQuery, type MemberRef } from './attributes'
import { memberSuggestions, memberToken, tokenAtCaret } from './suggest'
import { toTaskInput } from './quickadd'

const members: MemberRef[] = [
  { projectId: 'p-flat', id: 'u-van', name: 'Vanessa Rossi', email: 'vanessa@example.com' },
  { projectId: 'p-flat', id: 'u-sam', name: 'Sam Lee', email: 'sl@example.com' },
  { projectId: 'p-flat', id: 'u-samira', name: 'Samira Haddad' },
  { projectId: 'p-office', id: 'u-vb', name: 'Vanessa Bianchi' },
]
const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  today: '2026-10-09', now: '10:00', languages: ['en'], projects: [{ id: 'p-flat', name: 'Flat' }, { id: 'p-home', name: 'Home' }], members, ...over,
})

describe('the & token', () => {
  it('reads only names: a lone & or one inside a word is text', () => {
    expect(memberQuery('&Vanessa,')).toBe('vanessa')
    expect(memberQuery('&')).toBeNull()
    expect(memberQuery('R&D')).toBeNull()
    expect(memberQuery('&&')).toBeNull()
  })

  it('resolves among the target project only', () => {
    expect(matchMember('bianchi', 'p-flat', members)).toEqual({ reason: 'none' })
    expect(matchMember('vanessab', 'p-office', members)).toMatchObject({ member: { id: 'u-vb' } })
    expect(matchMember('vanessa', 'p-home', members)).toBeNull()
    expect(matchMember('vanessa', null, members)).toBeNull()
  })

  it('shows a chip with the name and hands the id to the task', async () => {
    const r = parse('Take out the bins &van', ctx({ projectId: 'p-flat' }))
    expect(r.chips).toEqual([expect.objectContaining({ kind: 'assignee', value: members[0] })])
    expect(await toTaskInput(r, { labels: [], createLabel: async () => '' })).toEqual({ title: 'Take out the bins', assignee_id: 'u-van' })
  })

  it('explains a name no member of a shared project answers to, and says nothing elsewhere', () => {
    expect(parse('Bins &nobody', ctx({ projectId: 'p-flat' })).unmatched).toEqual([{ span: { start: 5, end: 12, text: '&nobody' }, reason: 'none', of: 'member' }])
    expect(parse('Bins &sa', ctx({ projectId: 'p-flat' })).unmatched).toEqual([{ span: { start: 5, end: 8, text: '&sa' }, reason: 'ambiguous', count: 2, of: 'member' }])
    // A personal project, no project at all, or no member list: the word is just text.
    expect(parse('Bins &nobody', ctx({ projectId: 'p-home' })).unmatched).toEqual([])
    expect(parse('Bins &nobody', ctx()).unmatched).toEqual([])
    expect(parse('Bins &nobody', ctx({ projectId: 'p-flat', members: [] })).unmatched).toEqual([])
  })

  it('a dismissed token stays text', () => {
    const r = parse('Bins &van', ctx({ projectId: 'p-flat', dismissed: [{ start: 5, end: 9, text: '&van' }] }))
    expect(r).toMatchObject({ title: 'Bins &van', assigneeId: null, chips: [] })
  })
})

describe('& suggestions', () => {
  const flat = members.filter((m) => m.projectId === 'p-flat')

  it('open only when someone can be assigned', () => {
    expect(tokenAtCaret('Bins &va', 8, { members: true })).toEqual({ kind: 'member', start: 5, end: 8, query: 'va' })
    expect(tokenAtCaret('Bins &va', 8)).toBeNull()
  })

  it('list the matching members, each with a token that names exactly them', () => {
    expect(memberSuggestions('sa', flat).map((s) => [s.member.id, s.token])).toEqual([['u-sam', '&Sam'], ['u-samira', '&Samira']])
    expect(memberSuggestions('', flat)).toHaveLength(3)
    // Two people with the same first name: the whole name tells them apart.
    const twins: MemberRef[] = [{ projectId: 'p', id: 'a', name: 'Ana Ruiz' }, { projectId: 'p', id: 'b', name: 'Ana Gil' }]
    expect(memberToken(twins[1], twins)).toBe('&AnaGil')
  })
})
