// A background picture of the person's own (OpenSpec change background-picture), on this
// device only: never synced, uploaded or requested from anywhere. "veil" lays it, blurred,
// behind the whole app under a fixed veil of the theme's colours; "header" shows it behind
// the title of a day page (Today, Upcoming). The strength is fixed, so text keeps its
// contrast and there is nothing to tune. The stylesheet draws it from the attribute and the
// variable written on <html>: by public/appearance.js before the first paint, then by
// applyBackgroundPicture after each change here. Reading a chosen file is in backgroundPictureFile.ts, which
// only Settings loads.
// A workspace may have its own picture and mode on this device (workspace-look D3):
// keys ending in `.ws.<id>`; no mode key there means Appearance's. The workspace
// shown last is remembered so public/appearance.js paints its picture first.
// Changing a workspace's picture is in backgroundPictureFile.ts, which only Settings loads.
import { createStoredValue, readString, writeString } from './deviceStorage'
import { resettable } from './moduleState'

export const BACKGROUND_PICTURE_MODE_KEY = 'opentodo.backgroundPicture'
export const BACKGROUND_PICTURE_DATA_KEY = 'opentodo.backgroundPictureData'
/** Which picture that comes with OpenTodo the kept one is (background-presets D2); none for a picture of one's own. */
export const BACKGROUND_PICTURE_PRESET_KEY = 'opentodo.backgroundPicturePreset'
export const BACKGROUND_PICTURE_MODES = ['off', 'veil', 'header'] as const
export type BackgroundPictureMode = (typeof BACKGROUND_PICTURE_MODES)[number]

export type PictureError = 'file' | 'storage' | 'download'

const mode = createStoredValue<BackgroundPictureMode>(BACKGROUND_PICTURE_MODE_KEY, {
  parse: (raw) => BACKGROUND_PICTURE_MODES.find((m) => m === raw) ?? 'off',
  serialize: (v) => v,
}, { crossTab: true, server: 'off' })

/** Only a picture this file made is drawn: a JPEG data URL, never an address to load. */
const picture = createStoredValue<string | null>(BACKGROUND_PICTURE_DATA_KEY, {
  parse: (raw) => (raw && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(raw) ? raw : null),
  serialize: (v) => v,
}, { crossTab: true, server: null })

/** How much of the picture the Veil lets through, in percent (background-picture-opacity D1). Header is not affected. */
export const BACKGROUND_PICTURE_OPACITY_KEY = 'opentodo.backgroundPictureOpacity'
export const BACKGROUND_PICTURE_OPACITY_DEFAULT = 30
export const BACKGROUND_PICTURE_OPACITY_STEP = 5
/** A whole percent from 0 to 100; anything else stored reads as the default. */
export function clampOpacity(v: number): number {
  return Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : BACKGROUND_PICTURE_OPACITY_DEFAULT
}

const opacity = createStoredValue<number>(BACKGROUND_PICTURE_OPACITY_KEY, {
  parse: (raw) => (raw == null || raw === '' ? BACKGROUND_PICTURE_OPACITY_DEFAULT : clampOpacity(Number(raw))),
  serialize: (v) => String(v),
}, { crossTab: true, server: BACKGROUND_PICTURE_OPACITY_DEFAULT })

export const useBackgroundPictureMode = mode.use
export const useBackgroundPicture = picture.use
export const useBackgroundPictureOpacity = opacity.use

/** The workspace whose picture this device showed last (workspace-look D3), read by public/appearance.js. */
export const BACKGROUND_PICTURE_WORKSPACE_KEY = 'opentodo.backgroundPictureWorkspace'
export const WS_ID = /^[A-Za-z0-9_-]{1,64}$/
export const wsModeKey = (id: string) => `${BACKGROUND_PICTURE_MODE_KEY}.ws.${id}`
export const wsDataKey = (id: string) => `${BACKGROUND_PICTURE_DATA_KEY}.ws.${id}`
export const wsPresetKey = (id: string) => `${BACKGROUND_PICTURE_PRESET_KEY}.ws.${id}`
const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/

const storedPictureWorkspace = () => ((v) => (v && WS_ID.test(v) ? v : ''))(readString(BACKGROUND_PICTURE_WORKSPACE_KEY))
let pictureWorkspace = storedPictureWorkspace()
resettable('pictureWorkspace', () => { pictureWorkspace = storedPictureWorkspace() })
/** A workspace's own mode on this device, or null when it follows Appearance. */
export function workspacePictureMode(id: string): BackgroundPictureMode | null {
  if (!WS_ID.test(id)) return null
  const raw = readString(wsModeKey(id))
  return BACKGROUND_PICTURE_MODES.find((m) => m === raw) ?? null
}

/** A workspace's own picture on this device, if any. */
export function workspacePicture(id: string): string | null {
  if (!WS_ID.test(id)) return null
  const raw = readString(wsDataKey(id))
  return raw && JPEG.test(raw) ? raw : null
}

/** The workspace shown now ('' for Appearance's picture, as in All workspaces). */
export function setPictureWorkspace(id: string): void {
  const next = WS_ID.test(id) ? id : ''
  if (next === pictureWorkspace && readString(BACKGROUND_PICTURE_WORKSPACE_KEY) === (next || null)) return
  pictureWorkspace = next
  writeString(BACKGROUND_PICTURE_WORKSPACE_KEY, next || null)
  applyBackgroundPicture()
}

export function setBackgroundPictureMode(next: BackgroundPictureMode): void {
  mode.set(next)
  applyBackgroundPicture()
}

export function setBackgroundPictureOpacity(next: number): void {
  opacity.set(clampOpacity(next))
  applyBackgroundPicture()
}

export function removeBackgroundPicture(): void {
  writeString(BACKGROUND_PICTURE_PRESET_KEY, null)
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

/** Writes this device's picture on <html>, the current workspace's when it has its own (`data-bg-picture`, `--bg-picture-url`); public/appearance.js does the same before the first paint. */
export function applyBackgroundPicture(): void {
  const root = document.documentElement
  root.style.setProperty('--bg-picture-opacity', String(opacity.get()))
  const own = pictureWorkspace ? workspacePictureMode(pictureWorkspace) : null
  const m = own ?? mode.get()
  const url = own ? workspacePicture(pictureWorkspace) : picture.get()
  if (m === 'off' || !url) {
    root.removeAttribute('data-bg-picture')
    root.style.removeProperty('--bg-picture-url')
    return
  }
  root.setAttribute('data-bg-picture', m)
  root.style.setProperty('--bg-picture-url', `url("${url}")`)
}
