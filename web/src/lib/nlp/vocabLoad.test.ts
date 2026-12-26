// Quick add's vocabularies load with their language (lazy-quick-add-vocabularies): English is
// there from the start, every other one joins once loaded. The test setup loads them all, so
// these read a fresh copy of the module.
import { beforeEach, describe, expect, it, vi } from 'vitest'

type VocabModule = typeof import('./vocab')
let m: VocabModule

beforeEach(async () => {
  vi.resetModules()
  m = await import('./vocab')
})

describe('lazy vocabularies', () => {
  it('starts with English only, yet knows every language', () => {
    expect(Object.keys(m.VOCABULARIES)).toEqual(['en'])
    expect(m.hasVocabulary('de')).toBe(true)
    expect(m.hasVocabulary('ja')).toBe(false)
    expect(m.activeLanguages(['de-CH'])).toEqual(['de', 'en'])
    expect(m.languageDayMonthOrder('de')).toBe('DM')
    expect(m.languageDayMonthOrder('en')).toBe('MD')
  })

  it('reads a language from the call after its vocabulary loads', async () => {
    expect(m.vocabularyLanguages(['de'])).toEqual(['en'])
    await m.loadVocabularies(['de'])
    expect(m.vocabularyLanguages(['de'])).toEqual(['de', 'en'])
    expect(m.vocabulariesFor(['de']).map((v) => v.code)).toEqual(['de', 'en'])
  })

  it('loads each language once', async () => {
    await Promise.all([m.loadVocabularies(['fr']), m.loadVocabularies(['fr', 'xx'])])
    expect(Object.keys(m.VOCABULARIES).sort()).toEqual(['en', 'fr'])
  })
})
