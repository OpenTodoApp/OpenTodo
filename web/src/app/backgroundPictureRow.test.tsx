// @vitest-environment happy-dom
// Settings → Appearance → Background picture (background-picture): a choose button first, the
// modes once a picture is kept, and a refused file says why.
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { click, render, waitFor } from '../ui/test-utils'
import { BACKGROUND_PICTURE_DATA_KEY, BACKGROUND_PICTURE_MODE_KEY } from '../lib/backgroundPicture'
import { AppearanceView } from './AppearanceSection'

const PICTURE = 'data:image/jpeg;base64,AAAA'
const row = (c: HTMLElement) => c.querySelector('#appearance-background-picture') as HTMLElement
const button = (c: HTMLElement, name: string) => [...row(c).querySelectorAll('button')].find((b) => b.textContent?.trim() === name)
const view = () => <AppearanceView value={{ mode: 'system', accent: 'default' } as never} onMode={() => {}} onAccent={() => {}} />

beforeEach(() => localStorage.clear())

describe('Background picture row', () => {
  it('offers only Choose picture until there is a picture', async () => {
    const { container } = await render(view())
    expect(button(container, 'Choose picture')).toBeTruthy()
    expect(row(container).querySelector('[role="radiogroup"]')).toBeNull()
  })

  it('switches the mode and removes the picture', async () => {
    localStorage.setItem(BACKGROUND_PICTURE_DATA_KEY, PICTURE)
    localStorage.setItem(BACKGROUND_PICTURE_MODE_KEY, 'header')
    const { container } = await render(view())
    const veil = [...row(container).querySelectorAll('[role="radio"]')].find((b) => b.textContent === 'Veil') as HTMLElement
    await click(veil)
    expect(localStorage.getItem(BACKGROUND_PICTURE_MODE_KEY)).toBe('veil')
    expect(button(container, 'Change picture')).toBeTruthy()
    await click(button(container, 'Remove picture')!)
    expect(localStorage.getItem(BACKGROUND_PICTURE_DATA_KEY)).toBeNull()
    expect(button(container, 'Choose picture')).toBeTruthy()
  })

  it('says why a file was refused', async () => {
    const { container } = await render(view())
    const input = container.querySelector('[data-testid="background-picture-file"]') as HTMLInputElement
    Object.defineProperty(input, 'files', { value: [new File(['hello'], 'notes.txt', { type: 'text/plain' })], configurable: true })
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    await waitFor(() => !!row(container).querySelector('[role="alert"]'), 'the refusal message')
    expect(row(container).querySelector('[role="alert"]')?.textContent).toContain('JPEG, PNG or WebP')
  })
})
