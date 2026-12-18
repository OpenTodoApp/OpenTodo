// @vitest-environment happy-dom
// Background picture (background-picture): the choice and the picture stay on the device, the
// opacity is clamped, and the root carries the attribute and variables the stylesheet draws from.
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { render } from '../ui/test-utils'
import {
  BACKGROUND_PICTURE_DATA_KEY, BACKGROUND_PICTURE_KEY, backgroundPictureStyle, clampOpacity, fitSize, MAX_SIDE, removeBackgroundPicture,
  setBackgroundPictureMode, setBackgroundPictureOpacity, setBackgroundPictureFile, useBackgroundPicture,
} from './backgroundPicture'

const root = () => document.documentElement
const PICTURE = 'data:image/jpeg;base64,AAAA'

beforeEach(() => {
  localStorage.clear()
  root().removeAttribute('data-bg-picture')
  root().removeAttribute('style')
})

function Harness() {
  useBackgroundPicture()
  return null
}

describe('the numbers', () => {
  it('clamps the opacity to 5-50 % and reads garbage as the default', () => {
    expect(clampOpacity(1)).toBe(5)
    expect(clampOpacity(80)).toBe(50)
    expect(clampOpacity(22.6)).toBe(23)
    expect(clampOpacity('30')).toBe(20)
    expect(clampOpacity(Number.NaN)).toBe(20)
  })

  it('fits a picture inside the longest side and never enlarges one', () => {
    expect(fitSize(3200, 1600)).toEqual({ w: MAX_SIDE, h: 800 })
    expect(fitSize(800, 3200)).toEqual({ w: 400, h: MAX_SIDE })
    expect(fitSize(640, 480)).toEqual({ w: 640, h: 480 })
  })

  it('draws nothing while it is off or has no picture', () => {
    expect(backgroundPictureStyle({ mode: 'off', opacity: 20 }, PICTURE)).toBeNull()
    expect(backgroundPictureStyle({ mode: 'screen', opacity: 20 }, null)).toBeNull()
    expect(backgroundPictureStyle({ mode: 'panes', opacity: 99 }, PICTURE)).toEqual({ mode: 'panes', url: `url("${PICTURE}")`, alpha: '50' })
  })
})

describe('on the root', () => {
  it('sets the attribute and variables, follows each change and clears them when off', async () => {
    localStorage.setItem(BACKGROUND_PICTURE_DATA_KEY, PICTURE)
    await render(<Harness />)
    expect(root().hasAttribute('data-bg-picture')).toBe(false)
    act(() => setBackgroundPictureMode('screen'))
    expect(root().getAttribute('data-bg-picture')).toBe('screen')
    expect(root().style.getPropertyValue('--bg-picture-alpha')).toBe('20')
    expect(root().style.getPropertyValue('--bg-picture-url')).toBe(`url("${PICTURE}")`)
    act(() => setBackgroundPictureOpacity(35))
    expect(root().style.getPropertyValue('--bg-picture-alpha')).toBe('35')
    act(() => setBackgroundPictureMode('panes'))
    expect(root().getAttribute('data-bg-picture')).toBe('panes')
    act(() => setBackgroundPictureMode('off'))
    expect(root().hasAttribute('data-bg-picture')).toBe(false)
    expect(root().style.getPropertyValue('--bg-picture-url')).toBe('')
  })

  it('removing the picture deletes it and turns the mode off', async () => {
    localStorage.setItem(BACKGROUND_PICTURE_DATA_KEY, PICTURE)
    localStorage.setItem(BACKGROUND_PICTURE_KEY, JSON.stringify({ mode: 'screen', opacity: 30 }))
    await render(<Harness />)
    expect(root().getAttribute('data-bg-picture')).toBe('screen')
    act(() => removeBackgroundPicture())
    expect(localStorage.getItem(BACKGROUND_PICTURE_DATA_KEY)).toBeNull()
    expect(root().hasAttribute('data-bg-picture')).toBe(false)
  })

  it('ignores a stored value it does not understand', async () => {
    localStorage.setItem(BACKGROUND_PICTURE_KEY, '{"mode":"galaxy"}')
    localStorage.setItem(BACKGROUND_PICTURE_DATA_KEY, 'https://example.com/x.png')
    await render(<Harness />)
    expect(root().hasAttribute('data-bg-picture')).toBe(false)
  })
})

describe('choosing a file', () => {
  it('refuses a file that is not a picture, an SVG, and one that is too large', async () => {
    expect(await setBackgroundPictureFile(new File(['x'], 'a.txt', { type: 'text/plain' }))).toBe('type')
    expect(await setBackgroundPictureFile(new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' }))).toBe('type')
    const big = new File(['x'], 'big.png', { type: 'image/png' })
    Object.defineProperty(big, 'size', { value: 16 * 1024 * 1024 })
    expect(await setBackgroundPictureFile(big)).toBe('size')
    expect(localStorage.getItem(BACKGROUND_PICTURE_DATA_KEY)).toBeNull()
  })
})
