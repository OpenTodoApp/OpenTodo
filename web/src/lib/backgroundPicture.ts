// A background picture of the person's own (OpenSpec change background-picture), on this
// device only: never synced, uploaded or requested from anywhere. "veil" lays it, blurred,
// behind the whole app under a fixed veil of the theme's colours; "header" shows it behind
// the title of a day page (Today, Upcoming). The strength is fixed, so text keeps its
// contrast and there is nothing to tune. The stylesheet draws it from the attribute and the
// variable written on <html>: by public/appearance.js before the first paint, then by
// applyBackgroundPicture after each change here. Reading a chosen file is in backgroundPictureFile.ts, which
// only Settings loads.
import { createStoredValue, readString, writeString } from './deviceStorage'

export const BACKGROUND_PICTURE_MODE_KEY = 'opentodo.backgroundPicture'
export const BACKGROUND_PICTURE_DATA_KEY = 'opentodo.backgroundPictureData'
export const BACKGROUND_PICTURE_MODES = ['off', 'veil', 'header'] as const
export type BackgroundPictureMode = (typeof BACKGROUND_PICTURE_MODES)[number]

export type PictureError = 'file' | 'storage'

const mode = createStoredValue<BackgroundPictureMode>(BACKGROUND_PICTURE_MODE_KEY, {
  parse: (raw) => BACKGROUND_PICTURE_MODES.find((m) => m === raw) ?? 'off',
  serialize: (v) => v,
}, { crossTab: true, server: 'off' })

/** Only a picture this file made is drawn: a JPEG data URL, never an address to load. */
const picture = createStoredValue<string | null>(BACKGROUND_PICTURE_DATA_KEY, {
  parse: (raw) => (raw && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(raw) ? raw : null),
  serialize: (v) => v,
}, { crossTab: true, server: null })

export const useBackgroundPictureMode = mode.use
export const useBackgroundPicture = picture.use

export function setBackgroundPictureMode(next: BackgroundPictureMode): void {
  mode.set(next)
  applyBackgroundPicture()
}

export function removeBackgroundPicture(): void {
  picture.set(null)
  mode.set('off')
  applyBackgroundPicture()
}

/** Keeps a redrawn picture; device storage may refuse a large one (quota), and then nothing changes. */
export function keepBackgroundPicture(url: string): PictureError | null {
  const before = readString(BACKGROUND_PICTURE_DATA_KEY)
  if (!writeString(BACKGROUND_PICTURE_DATA_KEY, url) || readString(BACKGROUND_PICTURE_DATA_KEY) !== url) {
    writeString(BACKGROUND_PICTURE_DATA_KEY, before)
    return 'storage'
  }
  picture.set(url)
  if (mode.get() === 'off') mode.set('header')
  applyBackgroundPicture()
  return null
}

/** Writes this device's picture on <html> (`data-bg-picture`, `--bg-picture-url`); public/appearance.js does the same before the first paint. */
export function applyBackgroundPicture(): void {
  const root = document.documentElement
  const m = mode.get()
  const url = picture.get()
  if (m === 'off' || !url) {
    root.removeAttribute('data-bg-picture')
    root.style.removeProperty('--bg-picture-url')
    return
  }
  root.setAttribute('data-bg-picture', m)
  root.style.setProperty('--bg-picture-url', `url("${url}")`)
}
