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

it('selects Dansk for Quick Add without changing the English interface', async () => {
  await applyLanguagePreference('en', ['en-US'])
  saveQuickAddSettings({ enabled: true, languages: null })
  const view = await render(<QuickAddSettingsSection />)
  try {
    const labels = () => [...view.container.querySelectorAll('label')]
    expect(labels().some((l) => l.textContent === 'Dansk')).toBe(false)
    const follow = labels().find((l) => l.textContent?.includes('Follow browser languages'))?.querySelector('input')
    expect(follow?.checked).toBe(true)
    await act(async () => follow!.click())
    const label = [...view.container.querySelectorAll('label')].find((l) => l.textContent === 'Dansk')
    const checkbox = label?.querySelector('input')
    expect(checkbox).toBeTruthy()
    expect(checkbox?.checked).toBe(false)

    await act(async () => checkbox!.click())
    expect(checkbox?.checked).toBe(true)
    expect(loadQuickAddSettings().languages).toEqual(['da'])
    expect(currentLanguage()).toBe('en')

    const context = () => ({
      today: '2026-10-09', now: '10:00', projects: [],
      languages: resolveLanguages(loadQuickAddSettings(), ['en-US'], currentLanguage()),
    })
    expect(context().languages).toEqual(['da', 'en'])
    const line = 'Ring i morgen kl. halv 4'
    expect(parse(line, context())).toMatchObject({ title: 'Ring', due: { date: '2026-10-10', time: '03:30' } })

    await act(async () => checkbox!.click())
    expect(context().languages).toEqual(['en'])
    expect(parse('Ring i morgen', context())).toMatchObject({ title: 'Ring i morgen', due: null })
  } finally {
    await view.unmount()
  }
})
