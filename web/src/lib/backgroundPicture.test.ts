// @vitest-environment happy-dom
// Background picture (background-picture): the mode and the picture stay on the device, only
// a JPEG data URL is drawn, and the root carries the attribute and the variable the stylesheet uses.
import { beforeEach, describe, expect, it } from 'vitest'
import {
  BACKGROUND_PICTURE_DATA_KEY, BACKGROUND_PICTURE_MODE_KEY, keepBackgroundPicture, removeBackgroundPicture, setBackgroundPictureMode, applyBackgroundPicture,
} from './backgroundPicture'
import { acceptsFile, chooseBackgroundPicture, fitSize, MAX_SIDE } from './backgroundPictureFile'

const root = () => document.documentElement
const PICTURE = 'data:image/jpeg;base64,AAAA'

beforeEach(() => {
  localStorage.clear()
  root().removeAttribute('data-bg-picture')
  root().style.removeProperty('--bg-picture-url')
})

describe('the numbers', () => {
  it('fits a picture inside the longest side and never enlarges one', () => {
    expect(fitSize(3200, 1600)).toEqual({ w: MAX_SIDE, h: 800 })
    expect(fitSize(800, 3200)).toEqual({ w: 400, h: MAX_SIDE })
    expect(fitSize(640, 480)).toEqual({ w: 640, h: 480 })
  })

  it('takes raster pictures up to 15 MB, never SVG', () => {
    expect(acceptsFile({ type: 'image/png', size: 1000 })).toBe(true)
    expect(acceptsFile({ type: 'image/svg+xml', size: 10 })).toBe(false)
    expect(acceptsFile({ type: 'text/plain', size: 10 })).toBe(false)
    expect(acceptsFile({ type: 'image/jpeg', size: 16 * 1024 * 1024 })).toBe(false)
  })
})

describe('on the root', () => {
  it('draws nothing until there is a picture and a mode, then follows each change', () => {
    setBackgroundPictureMode('veil')
    expect(root().hasAttribute('data-bg-picture')).toBe(false)
    keepBackgroundPicture(PICTURE)
    expect(root().getAttribute('data-bg-picture')).toBe('veil')
    expect(root().style.getPropertyValue('--bg-picture-url')).toBe(`url("${PICTURE}")`)
    setBackgroundPictureMode('header')
    expect(root().getAttribute('data-bg-picture')).toBe('header')
    removeBackgroundPicture()
    expect(root().hasAttribute('data-bg-picture')).toBe(false)
    expect(localStorage.getItem(BACKGROUND_PICTURE_DATA_KEY)).toBeNull()
    expect(localStorage.getItem(BACKGROUND_PICTURE_MODE_KEY)).toBe('off')
  })

  it('turns Header on with the first picture', () => {
    keepBackgroundPicture(PICTURE)
    expect(root().getAttribute('data-bg-picture')).toBe('header')
  })

  it('never draws a stored address or an unknown mode', () => {
    localStorage.setItem(BACKGROUND_PICTURE_MODE_KEY, 'veil')
    localStorage.setItem(BACKGROUND_PICTURE_DATA_KEY, 'https://example.com/x.jpg')
    applyBackgroundPicture()
    expect(root().hasAttribute('data-bg-picture')).toBe(false)
    localStorage.setItem(BACKGROUND_PICTURE_MODE_KEY, 'galaxy')
    localStorage.setItem(BACKGROUND_PICTURE_DATA_KEY, PICTURE)
    applyBackgroundPicture()
    expect(root().hasAttribute('data-bg-picture')).toBe(false)
  })
})

describe('choosing a file', () => {
  it('refuses a file that is not a raster picture or is too large, and keeps nothing', async () => {
    expect(await chooseBackgroundPicture(new File(['x'], 'a.txt', { type: 'text/plain' }))).toBe('file')
    expect(await chooseBackgroundPicture(new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' }))).toBe('file')
    const big = new File(['x'], 'big.png', { type: 'image/png' })
    Object.defineProperty(big, 'size', { value: 16 * 1024 * 1024 })
    expect(await chooseBackgroundPicture(big)).toBe('file')
    expect(localStorage.getItem(BACKGROUND_PICTURE_DATA_KEY)).toBeNull()
  })
})

describe('a workspace of its own (workspace-look D3)', () => {
  it('replaces the picture while the workspace is shown and follows Appearance otherwise', async () => {
    const { setPictureWorkspace, workspacePictureMode, BACKGROUND_PICTURE_WORKSPACE_KEY } = await import('./backgroundPicture')
    const { keepWorkspacePicture, setWorkspacePictureMode, removeWorkspacePicture } = await import('./backgroundPictureFile')
    const OWN = 'data:image/jpeg;base64,BBBB'
    keepBackgroundPicture(PICTURE)
    setBackgroundPictureMode('veil')
    setPictureWorkspace('w1')
    expect(localStorage.getItem(BACKGROUND_PICTURE_WORKSPACE_KEY)).toBe('w1')
    expect(root().style.getPropertyValue('--bg-picture-url')).toBe(`url("${PICTURE}")`)
    expect(keepWorkspacePicture('w1', OWN)).toBeNull()
    expect(workspacePictureMode('w1')).toBe('header')
    expect(root().getAttribute('data-bg-picture')).toBe('header')
    expect(root().style.getPropertyValue('--bg-picture-url')).toBe(`url("${OWN}")`)
    setPictureWorkspace('')
    expect(root().getAttribute('data-bg-picture')).toBe('veil')
    expect(root().style.getPropertyValue('--bg-picture-url')).toBe(`url("${PICTURE}")`)
    setPictureWorkspace('w1')
    removeWorkspacePicture('w1')
    expect(root().hasAttribute('data-bg-picture')).toBe(false)
    setWorkspacePictureMode('w1', null)
    expect(workspacePictureMode('w1')).toBeNull()
    expect(root().getAttribute('data-bg-picture')).toBe('veil')
    setPictureWorkspace('')
  })
})

describe('the opacity of the veil', () => {
  it('is 30 percent until it is changed, and is written on the root as a whole number', async () => {
    const { setBackgroundPictureOpacity, BACKGROUND_PICTURE_OPACITY_KEY, BACKGROUND_PICTURE_OPACITY_DEFAULT } = await import('./backgroundPicture')
    expect(BACKGROUND_PICTURE_OPACITY_DEFAULT).toBe(30)
    setBackgroundPictureOpacity(55.4)
    expect(localStorage.getItem(BACKGROUND_PICTURE_OPACITY_KEY)).toBe('55')
    expect(root().style.getPropertyValue('--bg-picture-opacity')).toBe('55')
    setBackgroundPictureOpacity(0)
    expect(root().style.getPropertyValue('--bg-picture-opacity')).toBe('0')
    setBackgroundPictureOpacity(100)
    expect(root().style.getPropertyValue('--bg-picture-opacity')).toBe('100')
  })

  it('clamps to 0 through 100 and reads a stored value it cannot use as the default', async () => {
    const { setBackgroundPictureOpacity, clampOpacity, BACKGROUND_PICTURE_OPACITY_KEY } = await import('./backgroundPicture')
    setBackgroundPictureOpacity(250)
    expect(root().style.getPropertyValue('--bg-picture-opacity')).toBe('100')
    setBackgroundPictureOpacity(-5)
    expect(root().style.getPropertyValue('--bg-picture-opacity')).toBe('0')
    expect(clampOpacity(Number.NaN)).toBe(30)
    localStorage.setItem(BACKGROUND_PICTURE_OPACITY_KEY, 'lots')
    applyBackgroundPicture()
    expect(root().style.getPropertyValue('--bg-picture-opacity')).toBe('30')
  })
})
