// Suggestions over the add bar (OpenSpec change bottom-bar, "Suggestions over the add bar").
import { describe, expect, it } from 'vitest'
import { barSuggestions, lineWords, type BarContext } from './barSuggest'

const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const ctx = (over: Partial<BarContext> = {}): BarContext => ({
  tasks: [
    { title: 'Book the workshop venue', project_id: 'work', labels: ['errand'], due: { date: '2027-01-08' } },
    { title: 'Send the workshop agenda', project_id: 'work', labels: ['errand'], due: { date: '2027-01-15' } },
    { title: 'Water the plants', project_id: 'home', labels: [] },
  ],
  projects: [{ id: 'work', name: 'Work', parent_id: null }, { id: 'home', name: 'Home', parent_id: null }],
  labels: [{ id: 'errand', name: 'errand' }],
  persons: [{ id: 'mara', name: 'Mara Rossi', nickname: 'Mara' }, { id: 'marco', name: 'Marco Bianchi' }],
  language: 'en',
  has: { project: false, labels: [], due: false },
  weekdays: WEEK,
  ...over,
} as BarContext)

describe('barSuggestions', () => {
  it('offers the project, label and weekday that similar open tasks share', () => {
    const got = barSuggestions('Print the workshop handouts', ctx())
    expect(got.map((s) => [s.kind, s.label])).toEqual([['project', 'Work'], ['label', 'errand'], ['day', 'Friday']])
    expect(got.map((s) => 'token' in s && s.token)).toEqual(['#Work', '@errand', 'friday'])
  })

  it('offers today by its word when the day is today', () => {
    const got = barSuggestions('Print the workshop handouts', ctx({ today: { weekday: 4, word: 'today' } }))
    expect(got.at(-1)).toMatchObject({ kind: 'day', label: 'Today', token: 'today' })
  })

  it('offers nothing the line already sets, and nothing from one task alone', () => {
    expect(barSuggestions('Print the workshop handouts', ctx({ has: { project: true, labels: ['errand'], due: true } }))).toEqual([])
    expect(barSuggestions('Buy new plants', ctx())).toEqual([])
  })

  it('offers a person after "with", by first name or the start of it', () => {
    expect(barSuggestions('Lunch with Ma', ctx())[0]).toMatchObject({ kind: 'with', person: { id: 'mara' } })
    expect(barSuggestions('Lunch with Marco', ctx())[0]).toMatchObject({ kind: 'with', person: { id: 'marco' } })
  })

  it('offers waiting on someone in the app language, in Italian and German too', () => {
    expect(barSuggestions('Preventivo, aspetto Marco', ctx({ language: 'it' }))[0]).toMatchObject({ kind: 'waiting', person: { id: 'marco' } })
    expect(barSuggestions('Angebot, warte auf Mara', ctx({ language: 'de' }))[0]).toMatchObject({ kind: 'waiting', person: { id: 'mara' } })
  })

  it('waits on someone outside the app only by a capitalised name', () => {
    expect(barSuggestions('Quote, waiting for Giulia', ctx())[0]).toMatchObject({ kind: 'waiting', person: null, name: 'Giulia' })
    expect(barSuggestions('Quote, waiting for the bank', ctx())).toEqual([])
  })

  it('does not offer a person already taken', () => {
    expect(barSuggestions('Lunch with Mara', ctx({ taken: ['mara'] }))).toEqual([])
  })

  it('reads words without tokens or short words', () => {
    expect(lineWords('Call #Work @errand the bank today')).toEqual(['call', 'bank', 'today'])
  })
})
