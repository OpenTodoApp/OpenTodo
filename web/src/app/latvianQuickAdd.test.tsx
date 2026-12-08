// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, expect, it } from 'vitest'
import { applyLanguagePreference, currentLanguage } from '../lib/i18n'
import { parse } from '../lib/nlp'
import { DEFAULT_QUICK_ADD_SETTINGS, loadQuickAddSettings, resolveLanguages, saveQuickAddSettings } from '../lib/nlp/settings'
import { render } from '../ui/test-utils'
import { QuickAddSettingsSection } from './QuickAddSettings'

afterEach(async () => {
  saveQuickAddSettings(DEFAULT_QUICK_ADD_SETTINGS)
  await applyLanguagePreference('en', ['en-US'])
})

it('selects Latvian in Capture settings without changing the English interface', async () => {
  await applyLanguagePreference('en', ['en-US'])
  saveQuickAddSettings({ enabled: true, languages: [] })
  const view = await render(<QuickAddSettingsSection />)
  try {
    const label = [...view.container.querySelectorAll('label')].find((l) => l.textContent?.includes('Latviešu'))
    const checkbox = label?.querySelector('input')
    expect(checkbox).toBeTruthy()
    expect(checkbox?.checked).toBe(false)
    await act(async () => checkbox!.click())
    expect(checkbox?.checked).toBe(true)
    expect(loadQuickAddSettings().languages).toEqual(['lv'])
    expect(currentLanguage()).toBe('en')
    const languages = resolveLanguages(loadQuickAddSettings(), ['en-US'], currentLanguage())
    expect(parse('Zvanīt rīt plkst. 15:30', {
      today: '2026-10-09', now: '10:00', languages, projects: [],
    })).toMatchObject({ title: 'Zvanīt', due: { date: '2026-10-10', time: '15:30' } })
    await act(async () => checkbox!.click())
    expect(parse('Zvanīt rīt', {
      today: '2026-10-09', languages: resolveLanguages(loadQuickAddSettings(), ['en-US'], 'en'), projects: [],
    })).toMatchObject({ title: 'Zvanīt rīt', due: null })
  } finally {
    await view.unmount()
  }
})
