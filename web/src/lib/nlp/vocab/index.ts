import { en } from './en'
import type { DayMonthOrder, Vocabulary } from './types'

export type { DayMonthOrder, Vocabulary } from './types'

// English is always active, so it is part of the first load. Every other vocabulary is a chunk
// of its own, loaded only for the people whose quick-add languages include it, like the Chinese
// segmenter (#3288); the service worker keeps them all for offline use.
const LOADERS: Record<string, () => Promise<Vocabulary>> = {
  de: () => import('./de').then((m) => m.de),
  fr: () => import('./fr').then((m) => m.fr),
  it: () => import('./it').then((m) => m.it),
  es: () => import('./es').then((m) => m.es),
  pt: () => import('./pt').then((m) => m.pt),
  nl: () => import('./nl').then((m) => m.nl),
  tr: () => import('./tr').then((m) => m.tr),
  pl: () => import('./pl').then((m) => m.pl),
  ru: () => import('./ru').then((m) => m.ru),
  lv: () => import('./lv').then((m) => m.lv),
  ca: () => import('./ca').then((m) => m.ca),
  sv: () => import('./sv').then((m) => m.sv),
  da: () => import('./da').then((m) => m.da),
  uk: () => import('./uk').then((m) => m.uk),
}

/** The vocabularies loaded so far, keyed by primary language subtag: English from the start. */
export const VOCABULARIES: Record<string, Vocabulary> = { en }

const loading = new Map<string, Promise<void>>()

/** Load the vocabularies of these languages once; quick add reads them from the next keystroke on. */
export function loadVocabularies(languages: readonly string[]): Promise<void> {
  const wanted = languages.filter((code) => code in LOADERS && !(code in VOCABULARIES))
  return Promise.all(wanted.map((code) => {
    let p = loading.get(code)
    if (!p) {
      p = LOADERS[code]().then((v) => { VOCABULARIES[code] = v }, () => { loading.delete(code) })
      loading.set(code, p)
    }
    return p
  })).then(() => undefined)
}

/** Languages read by a segmenter loaded on demand rather than a vocabulary: Simplified Chinese (#3288). */
export const SEGMENTED_LANGUAGES = ['zh']

/** Languages with a vocabulary of their own (voice capture's choices). */
export const VOCABULARY_LANGUAGES = ['en', ...Object.keys(LOADERS)]

/** Whether the language has a vocabulary, loaded or not. */
export function hasVocabulary(code: string): boolean {
  return VOCABULARY_LANGUAGES.includes(code)
}

/** Numeric date order of a language's vocabulary: month-day only for English, before it loads too. */
export function languageDayMonthOrder(code: string): DayMonthOrder {
  return VOCABULARIES[code]?.dayMonthOrder ?? (code === 'en' ? 'MD' : 'DM')
}

/** Every quick-add language. */
export const BUNDLED_LANGUAGES = [...VOCABULARY_LANGUAGES, ...SEGMENTED_LANGUAGES]

/**
 * Fold a word for matching: lower case, no diacritics, "ß" → "ss", typographic
 * apostrophes → "'". Trailing commas are dropped so "tomorrow," still matches.
 */
export function normalize(word: string): string {
  return word
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[,;]+$/, '')
}

/**
 * Reduce a browser language list ("de-CH", "en-US", "ja") to the bundled codes in
 * preference order, always ending with English. Unknown languages are dropped.
 */
export function activeLanguages(preferred: readonly string[]): string[] {
  const out: string[] = []
  for (const tag of preferred) {
    const code = tag.toLowerCase().split(/[-_]/)[0]
    if ((hasVocabulary(code) || SEGMENTED_LANGUAGES.includes(code)) && !out.includes(code)) out.push(code)
  }
  if (!out.includes('en')) out.push('en')
  return out
}

/**
 * The active languages whose vocabulary is loaded, in order: Chinese reads as English words (#3288).
 * One still loading is started and joins from the next call on.
 */
export function vocabularyLanguages(preferred: readonly string[]): string[] {
  const codes = activeLanguages(preferred).filter(hasVocabulary)
  const ready = codes.filter((code) => code in VOCABULARIES)
  if (ready.length < codes.length) void loadVocabularies(codes)
  return ready
}

export function vocabulariesFor(languages: readonly string[]): Vocabulary[] {
  // A segmented language reads its phrases as English words (zh.ts), so it adds no vocabulary.
  return vocabularyLanguages(languages).map((code) => VOCABULARIES[code])
}
