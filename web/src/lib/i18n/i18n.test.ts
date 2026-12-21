// @vitest-environment happy-dom
// The message layer, locale resolution, server errors and dates in a chosen
// language (OpenSpec change app-localization, designs D2–D6).
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import messages from '../../locales/messages.json'
import { SHIPPED, type LanguageCode } from '../../locales'
import { formatDate, formatTime, setDateLocale, setDateTime } from '../dates'
import { DEFAULT_QUICK_ADD_SETTINGS, resolveLanguages } from '../nlp/settings'
import { recognitionLanguage, recognitionTag } from '../voice/settings'
import {
  applyLanguagePreference, currentLanguage, currentLocale, errorMessage, formatList,
  isSimplifiedChineseTag, preferredLanguages, resolveLanguage, t,
} from '.'
import { applyCatalog, fetchCatalog, formatNumber, mirroredPreference } from './catalog'
import { intlLocale, isTraditionalChineseTag } from './locale'
import { ERROR_MESSAGES } from './errors'
import { KEYWORD_NAME } from '../../app/filter/conditionText'
import serverCodes from './server-error-codes.json'

afterEach(async () => {
  await applyLanguagePreference('en', ['en-US'])
  setDateLocale(undefined)
  setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
  vi.restoreAllMocks()
})

describe('messages', () => {
  it('English needs no catalog: the source text is the message', () => {
    expect(currentLanguage()).toBe('en')
    expect(t('Inbox')).toBe('Inbox')
    expect(t('Delete {name}?', { name: 'Milk' })).toBe('Delete Milk?')
    expect(t('{n, plural, one {# task} other {# tasks}}', { n: 1 })).toBe('1 task')
  })

  it('a chosen language loads its catalog from a lazy chunk, without the network (offline)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'))
    await applyLanguagePreference('de', ['en-US'])
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(currentLanguage()).toBe('de')
    expect(document.documentElement.lang).toBe('de')
    expect(t('Inbox')).toBe('Eingang')
    expect(t('{n, plural, one {# task} other {# tasks}}', { n: 3 })).toBe('3 Aufgaben')
    expect(mirroredPreference()).toBe('de')
  })

  it('context keys, rich text, select and fallback to the English source', async () => {
    await applyLanguagePreference('fr', ['en-US'])
    expect(t('Open', { context: 'state' })).toBe('Ouvertes')
    expect(t('Open')).toBe('Ouvrir')
    const html = renderToStaticMarkup(createElement('p', null, t.rich('Signed in as <b>{name}</b>.', { name: 'Ana', b: (s) => createElement('b', null, s) })))
    expect(html).toBe('<p>Connecté en tant que <b>Ana</b>.</p>')
    expect(t('{entity, select, task {a task} project {a project} label {a label} section {a section} comment {a comment} view {a view} field {a field} reminder {a reminder} other {an item}}', { entity: 'label' })).toBe('une étiquette')
    expect(t('A message no catalog has')).toBe('A message no catalog has')
  })

  it('the state "Open" is its own message, apart from the verb (#2063)', async () => {
    await applyLanguagePreference('de', ['en-US'])
    expect(t('Open')).toBe('Öffnen')
    expect(t('Open', { context: 'state' })).toBe('Offen')
    expect(KEYWORD_NAME.open).toBe('Offen')
  })

  it('Dutch plural and grouping: 1 taak, 2 taken, 1.234 (more-languages 3.5)', async () => {
    await applyLanguagePreference('nl', ['en-US'])
    expect(document.documentElement.lang).toBe('nl')
    expect(t('{n, plural, one {# task} other {# tasks}}', { n: 1 })).toBe('1 taak')
    expect(t('{n, plural, one {# task} other {# tasks}}', { n: 2 })).toBe('2 taken')
    expect(t('{n, plural, one {# task} other {# tasks}}', { n: 1234 })).toBe('1.234 taken')
    expect(formatNumber(1234)).toBe('1.234')
  })

  it('lists use the language’s own pattern', async () => {
    expect(formatList(['a', 'b', 'c'])).toBe('a, b and c')
    await applyLanguagePreference('es', ['en-US'])
    expect(formatList(['a', 'b', 'c'])).toBe('a, b y c')
  })

  it('every shipped catalog has every source message', async () => {
    const ids = Object.keys(messages)
    for (const { code } of SHIPPED) {
      if (code === 'en') continue
      const catalog = await fetchCatalog(code)
      expect(ids.filter((id) => !(id in catalog)), code).toEqual([])
      expect(Object.keys(catalog).filter((id) => !(id in messages)), code).toEqual([])
    }
  })
})

describe('locale resolution (D4)', () => {
  it('system follows the first shipped browser language and keeps its region', () => {
    expect(resolveLanguage('system', ['de-CH', 'en'])).toBe('de')
    expect(intlLocale('system', ['de-CH', 'en'])).toBe('de-CH')
  })
  it('a chosen language takes the browser’s region only when it is the same language', () => {
    expect(intlLocale('de', ['en-US', 'de-AT'])).toBe('de-AT')
    expect(intlLocale('de', ['en-US'])).toBe('de')
    expect(resolveLanguage('de', ['en-US'])).toBe('de')
  })
  it('a browser language without a catalog falls back to English', () => {
    expect(resolveLanguage('system', ['qaa'])).toBe('en')
    expect(resolveLanguage('xx', ['qaa'])).toBe('en')
  })

  it('classifies Chinese scripts and resolves Simplified and Traditional Chinese', () => {
    for (const tag of ['zh', 'zh-Hans', 'zh-CN', 'zh-SG', 'zh-Hans-CN', 'zh-Hans-TW', 'zh-Hans-HK', 'zh-Hans-MO', 'zh-CN-x-tw']) expect(isSimplifiedChineseTag(tag), tag).toBe(true)
    for (const tag of ['zh-Hant', 'zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant-TW', 'zh-MY', 'ja']) expect(isSimplifiedChineseTag(tag), tag).toBe(false)
    for (const tag of ['zh-Hant', 'zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant-TW']) expect(isTraditionalChineseTag(tag), tag).toBe(true)
    for (const tag of ['zh', 'zh-Hans', 'zh-CN', 'zh-SG', 'zh-Hans-CN', 'zh-Hans-TW', 'zh-Hans-HK', 'zh-Hans-MO', 'zh-CN-x-tw', 'zh-MY', 'ja']) expect(isTraditionalChineseTag(tag), tag).toBe(false)
    expect(resolveLanguage('system', ['zh-CN'])).toBe('zh')
    expect(resolveLanguage('system', ['zh-TW'])).toBe('zh-TW')
    expect(resolveLanguage('system', ['zh-Hant'])).toBe('zh-TW')
    expect(resolveLanguage('system', ['zh-HK'])).toBe('zh-TW')
    expect(resolveLanguage('system', ['zh-MO'])).toBe('zh-TW')
    expect(resolveLanguage('system', ['zh-Hans-TW'])).toBe('zh')
    expect(resolveLanguage('system', ['zh-Hans-HK'])).toBe('zh')
    expect(resolveLanguage('system', ['zh-Hans-MO'])).toBe('zh')
    expect(resolveLanguage('system', ['zh-MY'])).toBe('en')
    expect(resolveLanguage('system', ['zh-TW', 'zh-CN'])).toBe('zh-TW')
    expect(resolveLanguage('xx', ['zh-CN'])).toBe('zh')
    expect(intlLocale('zh', ['zh-CN', 'en-US'])).toBe('zh-CN')
    expect(intlLocale('zh', ['en-US'])).toBe('zh')
    expect(intlLocale('zh-TW', ['zh-Hant-TW', 'en-US'])).toBe('zh-Hant-TW')
    expect(intlLocale('zh-TW', ['zh-CN', 'en-US'])).toBe('zh-TW')
    expect(intlLocale('zh-TW', ['en-US'])).toBe('zh-TW')
  })

  it('Traditional Chinese loads its catalog and keeps its region', async () => {
    await applyLanguagePreference('zh-TW', ['zh-Hant-TW'])
    expect(currentLanguage()).toBe('zh-TW')
    expect(currentLocale()).toBe('zh-Hant-TW')
    expect(document.documentElement.lang).toBe('zh-TW')
    expect(document.documentElement.dir).toBe('ltr')
    expect(t('Inbox')).toBe('收件匣')
    expect(t('{n, plural, one {# task} other {# tasks}}', { n: 2 })).toBe('2 個任務')
    expect(mirroredPreference()).toBe('zh-TW')
  })

  it('simplified Chinese sets lang to zh and keeps the direction left to right', () => {
    document.documentElement.removeAttribute('dir')
    applyCatalog('zh' as LanguageCode, 'zh', {})
    expect(document.documentElement.lang).toBe('zh')
    expect(document.documentElement.dir).toBe('ltr')
    document.documentElement.dir = 'ltr'
    applyCatalog('zh' as LanguageCode, 'zh-CN', {})
    expect(document.documentElement.lang).toBe('zh')
    expect(document.documentElement.dir).toBe('ltr')
  })

  it('resolves Japanese, sets lang to ja and keeps the direction (japanese)', async () => {
    expect(resolveLanguage('system', ['ja-JP', 'en'])).toBe('ja')
    expect(intlLocale('system', ['ja-JP'])).toBe('ja-JP')
    expect(intlLocale('ja', ['en-US'])).toBe('ja')
    document.documentElement.dir = 'ltr'
    await applyLanguagePreference('ja', ['en-US'])
    expect(currentLanguage()).toBe('ja')
    expect(document.documentElement.lang).toBe('ja')
    expect(document.documentElement.dir).toBe('ltr')
    expect(t('Inbox')).toBe('インボックス')
    expect(t('{n, plural, one {# task} other {# tasks}}', { n: 1 })).toBe('1件のタスク')
    expect(t('{n, plural, one {# task} other {# tasks}}', { n: 1234 })).toBe('1,234件のタスク')
  })

  it('resolves Arabic, sets lang to ar, turns the page right to left and keeps Western digits (arabic-rtl)', async () => {
    expect(resolveLanguage('system', ['ar-EG', 'en'])).toBe('ar')
    expect(intlLocale('system', ['ar-EG'])).toBe('ar-EG-u-nu-latn')
    expect(intlLocale('ar', ['en-US'])).toBe('ar-u-nu-latn')
    document.documentElement.dir = 'ltr'
    await applyLanguagePreference('ar', ['en-US'])
    expect(currentLanguage()).toBe('ar')
    expect(document.documentElement.lang).toBe('ar')
    expect(document.documentElement.dir).toBe('rtl')
    expect(t('Inbox')).toBe('الوارد')
    const days = '{n, plural, one {# day} other {# days}}'
    expect(t(days, { n: 1 })).toBe('يوم واحد')
    expect(t(days, { n: 2 })).toBe('يومان')
    expect(t(days, { n: 3 })).toBe('3 أيام')
    expect(t(days, { n: 11 })).toBe('11 يومًا')
    expect(t(days, { n: 100 })).toBe('100 يوم')
    expect(t(days, { n: 1234 })).toMatch(/^1.234 يومًا$/)
    await applyLanguagePreference('en', ['en-US'])
    expect(document.documentElement.dir).toBe('ltr')
  })

  it('resolves Turkish and loads its catalog offline', async () => {
    expect(resolveLanguage('system', ['tr-TR', 'en'])).toBe('tr')
    expect(intlLocale('tr', ['en-US', 'tr-TR'])).toBe('tr-TR')
    await applyLanguagePreference('tr', ['en-US'])
    expect(currentLanguage()).toBe('tr')
    expect(document.documentElement.lang).toBe('tr')
    expect(t('Inbox')).toBe('Gelen Kutusu')
    expect(t('{n, plural, one {# task} other {# tasks}}', { n: 2 })).toBe('2 görev')
  })

  it('resolves Danish from a da-DK browser and loads its catalog offline', async () => {
    expect(resolveLanguage('system', ['da-DK', 'en'])).toBe('da')
    expect(intlLocale('da', ['en-US', 'da-DK'])).toBe('da-DK')
    await applyLanguagePreference('da', ['en-US'])
    expect(currentLanguage()).toBe('da')
    expect(document.documentElement.lang).toBe('da')
    expect(t('Inbox')).toBe('Indbakke')
    expect(t('{n, plural, one {# task} other {# tasks}}', { n: 2 })).toBe('2 opgaver')
  })
})

describe('quick add and voice follow the interface language (D5)', () => {
  it('Spanish comes first for quick add even with an English browser', () => {
    const langs = resolveLanguages(DEFAULT_QUICK_ADD_SETTINGS, preferredLanguages('es', ['en-US']))
    expect(langs[0]).toBe('es')
    expect(langs).toContain('en')
  })
  it('a device’s own quick-add list still wins', () => {
    const langs = resolveLanguages({ ...DEFAULT_QUICK_ADD_SETTINGS, languages: ['it'] }, preferredLanguages('es', ['en-US']))
    expect(langs[0]).toBe('it')
  })
  it('dictation listens in Spanish', () => {
    const browser = preferredLanguages('es', ['en-US'])
    const langs = resolveLanguages(DEFAULT_QUICK_ADD_SETTINGS, browser)
    expect(recognitionTag(recognitionLanguage({ enabled: true, lang: null }, langs), browser)).toMatch(/^es/)
  })
  it('with system the browser order is unchanged', () => {
    expect(preferredLanguages('system', ['en-US', 'de'])).toEqual(['en-US', 'de'])
  })
})

describe('server errors by code (D6)', () => {
  it('every code the server sends has a message', () => {
    expect((serverCodes as string[]).filter((code) => !(code in ERROR_MESSAGES))).toEqual([])
  })
  it('English shows the server’s message as received', () => {
    expect(errorMessage('invalid_credentials', 'Wrong email or password.')).toBe('Wrong email or password.')
  })
  it('another language shows the translation, and the server’s text for an unknown code', async () => {
    await applyLanguagePreference('de', ['en-US'])
    expect(errorMessage('invalid_credentials', 'Wrong email or password.')).not.toBe('Wrong email or password.')
    expect(errorMessage('invalid_credentials', 'Wrong email or password.')).toMatch(/Passwort/)
    expect(errorMessage('a_code_from_a_newer_server', 'Something new.')).toBe('Something new.')
  })
})

describe('dates in the interface language (D4)', () => {
  it('German with an en-US browser: German order, 24-hour clock and German names', async () => {
    await applyLanguagePreference('de', ['en-US'])
    setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
    expect(currentLocale()).toBe('de')
    expect(formatDate('2026-10-14', 'numeric', undefined, '2026-01-01')).toBe('14.10.2026')
    expect(formatDate('2026-10-12', 'full', undefined, '2026-01-01')).toMatch(/^Montag/)
  })
  it('Dutch with an en-US browser: day-month order, Dutch day and month names', async () => {
    await applyLanguagePreference('nl', ['en-US'])
    setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
    expect(currentLocale()).toBe('nl')
    expect(formatDate('2026-10-14', 'numeric', undefined, '2026-01-01')).toBe('14-10-2026')
    expect(formatDate('2026-10-12', 'full', undefined, '2026-01-01')).toMatch(/^maandag/)
    expect(formatDate('2026-03-03', 'compact', undefined, '2026-01-01')).toMatch(/^3 mrt/)
    expect(formatTime('15:00')).toBe('15:00')
  })
  it('Japanese with an en-US browser: year first, 2027年11月4日 and the weekday (japanese)', async () => {
    await applyLanguagePreference('ja', ['en-US'])
    setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
    expect(currentLocale()).toBe('ja')
    expect(formatDate('2026-11-04', 'full', undefined, '2026-01-01')).toBe('11月4日水曜日')
    expect(formatDate('2027-11-04', 'numeric', undefined, '2026-01-01')).toBe('2027/11/04')
    expect(formatDate('2027-11-04', 'compact', undefined, '2026-01-01')).toBe('2027年11月4日')
    expect(formatTime('15:00')).toBe('15:00')
  })
  it('Swiss German keeps its region', async () => {
    await applyLanguagePreference('system', ['de-CH'])
    expect(currentLocale()).toBe('de-CH')
  })
  it('French writes its own short month, Spanish its own day period', async () => {
    await applyLanguagePreference('fr', ['en-US'])
    setDateTime({ date_format: 'day-month', time_format: 'system', week_start: 'system' })
    expect(formatDate('2026-11-03', 'compact', undefined, '2026-01-01')).toBe('3 nov.')
    expect(formatDate('2026-11-03', 'long', undefined, '2026-01-01')).toBe('mar. 3 nov.')
    await applyLanguagePreference('es', ['en-US'])
    setDateTime({ date_format: 'system', time_format: '12h', week_start: 'system' })
    expect(formatTime('15:00')).toMatch(/^3:00\sp\.\s?m\.$/)
  })
})

// Words for tasks that are late (OpenSpec change page-rhythm, task-list-presentation
// "Words for tasks that are late"): the interface says Earlier, never "overdue". The
// filter query keyword `overdue` is a language keyword, not a message.
describe('words for tasks that are late (page-rhythm D8)', () => {
  const OLD: Record<string, RegExp> = { de: /überfällig/i, fr: /en retard/i, es: /vencid/i, it: /scadut/i, pt: /atrasad/i, tr: /gecikmiş/i }

  it('no message of the web app uses "overdue", except the project health word', () => {
    expect(Object.keys(messages).filter((m) => /overdue/i.test(m))).toEqual(['Overdue'])
    expect((messages as Record<string, string[]>).Overdue).toEqual(['web/src/app/ProjectsTable.tsx'])
  })

  it('no translation of the Earlier words uses the old word for overdue', async () => {
    for (const lang of SHIPPED.map((l) => l.code).filter((c) => c !== 'en')) {
      const catalog = (await import(`../../locales/${lang}.json`)).default as Record<string, string>
      const late = Object.entries(catalog).filter(([k]) => /\bearlier\b/i.test(k)).filter(([, v]) => OLD[lang]?.test(v))
      expect(late, lang).toEqual([])
      expect(catalog.Earlier, `${lang} translates Earlier`).toBeTruthy()
    }
  })
})

describe('German words for shelved notes (#3000)', () => {
  it('a shelved note is archived, as a project is, never "abgelegt"', async () => {
    const de = (await import('../../locales/de.json')).default as Record<string, string>
    const shelf = Object.entries(de).filter(([k]) => /shelve/i.test(k))
    expect(shelf.length).toBeGreaterThan(0)
    expect(shelf.filter(([, v]) => /ableg|abgelegt/i.test(v))).toEqual([])
    expect([de.Shelve, de.Shelved, de['Shelved notes']]).toEqual(['Archivieren', 'Archiviert', 'Archivierte Notizen'])
  })
})

describe('Arabic numbers (arabic-rtl D6)', () => {
  it('keeps Western digits and the six plural categories', async () => {
    const { westernDigits } = await import('./locale')
    expect(westernDigits('ar')).toBe('ar-u-nu-latn')
    expect(westernDigits('ar-EG')).toBe('ar-EG-u-nu-latn')
    expect(westernDigits('ar-EG-u-nu-arab')).toBe('ar-EG-u-nu-arab')
    expect(westernDigits('de-CH')).toBe('de-CH')
    expect(new Intl.NumberFormat(westernDigits('ar-EG')).format(12345)).toMatch(/^12.345$/)
    expect(new Intl.PluralRules('ar').resolvedOptions().pluralCategories.sort()).toEqual(['few', 'many', 'one', 'other', 'two', 'zero'])
  })
})
