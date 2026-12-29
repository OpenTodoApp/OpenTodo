// @vitest-environment happy-dom
// Settings → Appearance → Background picture (background-picture, background-presets): a
// tile for one's own picture and the pictures that come with OpenTodo, the modes once a
// picture is kept, and a refused file or a failed download says why.
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { click, render, waitFor } from '../ui/test-utils'
import { BACKGROUND_PICTURE_DATA_KEY, BACKGROUND_PICTURE_MODE_KEY, BACKGROUND_PICTURE_PRESET_KEY } from '../lib/backgroundPicture'
import { BACKGROUND_PRESET_IDS } from '../lib/backgroundPresets'
import { AppearanceView } from './AppearanceSection'

const PICTURE = 'data:image/jpeg;base64,AAAA'
const row = (c: HTMLElement) => c.querySelector('#appearance-background-picture') as HTMLElement
const button = (c: HTMLElement, name: string) => [...row(c).querySelectorAll('button')].find((b) => b.textContent?.trim() === name)
const tile = (c: HTMLElement, id: string) => row(c).querySelector(`[data-background-tile="${id}"]`) as HTMLButtonElement
const view = () => <AppearanceView value={{ mode: 'system', accent: 'default' } as never} onMode={() => {}} onAccent={() => {}} />

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('Background picture row', () => {
  it('offers one tile for your own picture and one per picture that comes with OpenTodo, and no modes yet', async () => {
    const { container } = await render(view())
    expect(tile(container, 'own').getAttribute('aria-label')).toBe('Your own picture')
    for (const id of BACKGROUND_PRESET_IDS) {
      expect(tile(container, id).querySelector('img')?.getAttribute('src')).toBe(`/backgrounds/${id}-thumb.webp`)
    }
    expect(row(container).querySelectorAll('[aria-pressed="true"]')).toHaveLength(0)
    expect(row(container).querySelector('[role="radiogroup"]')).toBeNull()
  })

  it('marks the picture that comes with OpenTodo kept now', async () => {
    localStorage.setItem(BACKGROUND_PICTURE_DATA_KEY, PICTURE)
    localStorage.setItem(BACKGROUND_PICTURE_MODE_KEY, 'header')
    localStorage.setItem(BACKGROUND_PICTURE_PRESET_KEY, 'dunes')
    const { container } = await render(view())
    expect(tile(container, 'dunes').getAttribute('aria-pressed')).toBe('true')
    expect(tile(container, 'own').getAttribute('aria-pressed')).toBe('false')
  })

  it('shows your own picture in its tile', async () => {
    localStorage.setItem(BACKGROUND_PICTURE_DATA_KEY, PICTURE)
    localStorage.setItem(BACKGROUND_PICTURE_MODE_KEY, 'header')
    const { container } = await render(view())
    expect(tile(container, 'own').getAttribute('aria-pressed')).toBe('true')
    expect(tile(container, 'own').querySelector('img')?.getAttribute('src')).toBe(PICTURE)
  })

  it('switches the mode and removes the picture', async () => {
    localStorage.setItem(BACKGROUND_PICTURE_DATA_KEY, PICTURE)
    localStorage.setItem(BACKGROUND_PICTURE_MODE_KEY, 'header')
    localStorage.setItem(BACKGROUND_PICTURE_PRESET_KEY, 'dunes')
    const { container } = await render(view())
    const veil = [...row(container).querySelectorAll('[role="radio"]')].find((b) => b.textContent === 'Veil') as HTMLElement
    await click(veil)
    expect(localStorage.getItem(BACKGROUND_PICTURE_MODE_KEY)).toBe('veil')
    await click(button(container, 'Remove picture')!)
    expect(localStorage.getItem(BACKGROUND_PICTURE_DATA_KEY)).toBeNull()
    expect(localStorage.getItem(BACKGROUND_PICTURE_PRESET_KEY)).toBeNull()
    expect(button(container, 'Remove picture')).toBeUndefined()
  })

  it('says why a file was refused', async () => {
    const { container } = await render(view())
    const input = container.querySelector('[data-testid="background-picture-file"]') as HTMLInputElement
    Object.defineProperty(input, 'files', { value: [new File(['hello'], 'notes.txt', { type: 'text/plain' })], configurable: true })
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    await waitFor(() => !!row(container).querySelector('[role="alert"]'), 'the refusal message')
    expect(row(container).querySelector('[role="alert"]')?.textContent).toContain('JPEG, PNG or WebP')
  })

  it('says so when a picture that comes with OpenTodo cannot be loaded, and keeps nothing', async () => {
    const fetchMock = vi.fn(async () => { throw new TypeError('offline') })
    vi.stubGlobal('fetch', fetchMock)
    const { container } = await render(view())
    await click(tile(container, 'lavender'))
    await waitFor(() => !!row(container).querySelector('[role="alert"]'), 'the download message')
    expect(fetchMock).toHaveBeenCalledWith('/backgrounds/lavender.webp', { credentials: 'same-origin' })
    expect(row(container).querySelector('[role="alert"]')?.textContent).toContain('online')
    expect(localStorage.getItem(BACKGROUND_PICTURE_DATA_KEY)).toBeNull()
    expect(localStorage.getItem(BACKGROUND_PICTURE_PRESET_KEY)).toBeNull()
  })
})
