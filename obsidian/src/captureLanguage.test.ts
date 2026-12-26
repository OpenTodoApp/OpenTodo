// A line in the plugin's language reads with that language's quick-add words, which load
// on demand (lazy-quick-add-vocabularies): the send command loads them before reading.
import { describe, expect, it } from 'vitest'
import { loadVocabularies } from '../../web/src/lib/nlp/vocab'
import { readLine, type ReadContext } from './capture'

const ctx: ReadContext = { today: '2026-10-29', now: '08:00', language: 'it', projects: [] }

describe('a line in Italian', () => {
  it('reads “domani” as tomorrow once the vocabulary has loaded', async () => {
    await loadVocabularies(['it'])
    const r = readLine(0, '- Comprare il latte domani', ctx)
    expect(r.kind).toBe('draft')
    if (r.kind !== 'draft') return
    expect(r.draft.fields.due?.date).toBe('2026-10-30')
    expect(r.draft.title).toBe('Comprare il latte')
  })
})
