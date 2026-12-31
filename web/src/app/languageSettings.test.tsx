// @vitest-environment happy-dom
// Settings → General → Language (OpenSpec change app-localization, design D3):
// choosing a language writes the synced preference, the provider loads its
// catalog and the interface re-renders in it; a change synced from another device
// does the same; a catalog that cannot load leaves the current language and says so.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { applyLanguagePreference, currentLanguage, useLanguageVersion } from '../lib/i18n'
import { applyOps, resetDeviceId } from '../lib/ops'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { render, waitFor } from '../ui/test-utils'
import { LanguageProvider } from './LanguageProvider'
import { LanguageSection, LanguageView } from './PreferencesPanels'
import { resolveLanguage, t } from '../lib/i18n'
import { SHIPPED, nativeName, type ShippedLanguage } from '../locales'

function Tree() {
  useLanguageVersion()
  return <><h1>{t('Inbox')}</h1><LanguageSection /></>
}

/** The language panel has rendered. */
const panelShown = (view: { container: HTMLElement }) => waitFor(() => !!view.container.querySelector('#language-select'), 'the language panel')
/** A catalog chunk has loaded and the tree re-rendered. */
const translated = (view: { container: HTMLElement }) => waitFor(() => view.container.querySelector('h1')?.textContent !== 'Inbox', 'the catalog loaded')

async function choose(select: HTMLSelectElement, value: string) {
  await act(async () => {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

let n = 0
beforeEach(() => {
  useDatabase(`lang-${Date.now()}-${n++}`)
  resetDeviceId()
})
afterEach(async () => { await applyLanguagePreference('en', ['en-US']) })

describe('Language panel', () => {
  it('picking Deutsch writes the synced preference and the app re-renders in German', async () => {
    const view = await render(<LanguageProvider><Tree /></LanguageProvider>)
    await panelShown(view)
    expect(view.container.querySelector('h1')?.textContent).toBe('Inbox')
    await choose(view.container.querySelector('#language-select') as HTMLSelectElement, 'de')
    await waitFor(async () => (await db.userPrefs.get(USER_PREFS_ID))?.language === 'de', 'the preference stored')
    await translated(view)
    expect(currentLanguage()).toBe('de')
    expect(view.container.querySelector('h1')?.textContent).toBe('Eingang')
    expect(view.container.querySelector('#language-heading')?.textContent).toBe('Sprache')
    await view.unmount()
  })

  it('a language chosen on another device arrives by sync and applies', async () => {
    const view = await render(<LanguageProvider><Tree /></LanguageProvider>)
    await panelShown(view)
    await act(async () => {
      await applyOps([{ id: 'l1', entity: 'user_prefs', entityId: 'me', field: 'language', value: 'fr', ts: Date.now() + 10_000, device: 'phone' }])
    })
    await translated(view)
    expect(view.container.querySelector('h1')?.textContent).toBe('Boîte de réception')
    await view.unmount()
  })

  it('without a synced row the language applied at first paint stays', async () => {
    await applyLanguagePreference('it', ['en-US'])
    const view = await render(<LanguageProvider><Tree /></LanguageProvider>)
    await panelShown(view)
    expect(currentLanguage()).toBe('it')
    expect(view.container.querySelector('h1')?.textContent).toBe('In arrivo')
    await view.unmount()
  })

  it('System names the language it resolves to, and every language in its own name', async () => {
    const view = await render(<LanguageView value="system" system="English" onChange={vi.fn()} />)
    const options = [...view.container.querySelectorAll('#language-select option')].map((o) => o.textContent)
    expect(options).toEqual(['System (English)', 'English', 'Deutsch', 'Français', 'Español', 'Italiano', 'Português', '简体中文', 'Nederlands', 'Türkçe', 'Polski', 'Català', 'Русский', '日本語', 'العربية', 'Čeština', 'Svenska', '繁體中文（台灣）', 'Dansk', 'Українська', '한국어'])
    await view.unmount()
  })

  it('System names 简体中文 when the browser prefers zh-CN', async () => {
    const system = nativeName(resolveLanguage('system', ['zh-CN']))
    expect(system).toBe('简体中文')
    const view = await render(<LanguageView value="system" system={system} onChange={vi.fn()} />)
    const options = [...view.container.querySelectorAll('#language-select option')].map((o) => o.textContent)
    expect(options[0]).toBe('System (简体中文)')
    expect(options).toHaveLength(21)
    await view.unmount()
  })

  it('System names 繁體中文（台灣） when the browser prefers Traditional Chinese', async () => {
    for (const tag of ['zh-TW', 'zh-Hant', 'zh-HK', 'zh-MO']) expect(nativeName(resolveLanguage('system', [tag])), tag).toBe('繁體中文（台灣）')
    const system = nativeName(resolveLanguage('system', ['zh-TW']))
    const view = await render(<LanguageView value="system" system={system} onChange={vi.fn()} />)
    expect(view.container.querySelector('#language-select option')?.textContent).toBe('System (繁體中文（台灣）)')
    await view.unmount()
  })

  // more-languages D4: a community language follows the maintained ones and, once picked, says so.
  const WITH_RUSSIAN: readonly ShippedLanguage[] = SHIPPED

  it('a community language is listed after the maintained ones', async () => {
    const view = await render(<LanguageView value="system" system="English" languages={WITH_RUSSIAN} onChange={vi.fn()} />)
    const options = [...view.container.querySelectorAll('#language-select option')].map((o) => o.textContent)
    expect(options).toEqual(['System (English)', 'English', 'Deutsch', 'Français', 'Español', 'Italiano', 'Português', '简体中文', 'Nederlands', 'Türkçe', 'Polski', 'Català', 'Русский', '日本語', 'العربية', 'Čeština', 'Svenska', '繁體中文（台灣）', 'Dansk', 'Українська', '한국어'])
    expect(view.container.querySelector('[data-language-community]')).toBeNull()
    await view.unmount()
  })

  it('picking a community language shows the community caption', async () => {
    const view = await render(<LanguageView value="ru" system="English" languages={WITH_RUSSIAN} onChange={vi.fn()} />)
    expect(view.container.querySelector('[data-language-community]')?.textContent).toBe('Community translation, some text in English')
    await view.unmount()
    const maintained = await render(<LanguageView value="de" system="English" languages={WITH_RUSSIAN} onChange={vi.fn()} />)
    expect(maintained.container.querySelector('[data-language-community]')).toBeNull()
    await maintained.unmount()
  })

  it('a catalog that could not be loaded is reported, and loading is announced', async () => {
    const failed = await render(<LanguageView value="de" system="English" status="failed" onChange={vi.fn()} />)
    expect(failed.container.querySelector('[data-language-status="failed"]')?.textContent).toContain('could not be loaded')
    await failed.unmount()
    const loading = await render(<LanguageView value="de" system="English" status="loading" onChange={vi.fn()} />)
    expect(loading.container.querySelector('[role="status"]')?.textContent).toBe('Loading the language…')
    await loading.unmount()
  })
})
