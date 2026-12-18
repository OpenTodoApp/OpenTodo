// @vitest-environment happy-dom
// Settings → Appearance → Background picture (background-picture): the choose button first, the
// modes and the opacity once a picture is kept, and a refused file says why.
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { click, render, waitFor } from '../ui/test-utils'
import { BACKGROUND_PICTURE_DATA_KEY, BACKGROUND_PICTURE_KEY } from '../lib/backgroundPicture'
import { BackgroundPictureRow } from './BackgroundPictureRow'

const PICTURE = 'data:image/jpeg;base64,AAAA'
const stored = () => JSON.parse(localStorage.getItem(BACKGROUND_PICTURE_KEY) ?? '{}') as { mode?: string; opacity?: number }
const button = (c: HTMLElement, name: string) => [...c.querySelectorAll('button')].find((b) => b.textContent?.trim() === name)
const radio = (c: HTMLElement, name: string) => [...c.querySelectorAll('[role="radio"]')].find((b) => b.textContent?.trim() === name) as HTMLElement | undefined

beforeEach(() => localStorage.clear())

describe('Background picture row', () => {
  it('offers only a choose button until there is a picture', async () => {
    const { container } = await render(<BackgroundPictureRow />)
    expect(button(container, 'Choose picture')).toBeTruthy()
    expect(radio(container, 'Whole screen')).toBeUndefined()
    expect(container.querySelector('input[type="range"]')).toBeNull()
  })

  it('switches the layout and the opacity, and removes the picture', async () => {
    localStorage.setItem(BACKGROUND_PICTURE_DATA_KEY, PICTURE)
    localStorage.setItem(BACKGROUND_PICTURE_KEY, JSON.stringify({ mode: 'screen', opacity: 20 }))
    const { container } = await render(<BackgroundPictureRow />)
    await click(radio(container, 'Sidebar and page')!)
    expect(stored().mode).toBe('panes')
    const slider = container.querySelector('input[type="range"]') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(slider, '35')
      slider.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(stored().opacity).toBe(35)
    await click(radio(container, 'Off')!)
    expect(container.querySelector('input[type="range"]')).toBeNull()
    await click(button(container, 'Remove picture')!)
    expect(localStorage.getItem(BACKGROUND_PICTURE_DATA_KEY)).toBeNull()
    expect(button(container, 'Choose picture')).toBeTruthy()
  })

  it('says why a file was refused and keeps what was there', async () => {
    const { container } = await render(<BackgroundPictureRow />)
    const input = container.querySelector('[data-testid="background-picture-file"]') as HTMLInputElement
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    await waitFor(() => !!container.querySelector('[role="alert"]'), 'the refusal message')
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Choose a picture file')
    expect(localStorage.getItem(BACKGROUND_PICTURE_DATA_KEY)).toBeNull()
  })
})
