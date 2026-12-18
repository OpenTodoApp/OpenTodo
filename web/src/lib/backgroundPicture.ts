// Background picture (OpenSpec change background-picture): a picture of the person's own behind
// the sidebar and the page, on this device only, never synced and never sent anywhere. It is
// scaled down in the browser, kept in device storage and shown at a low opacity so text stays
// readable. "screen" is one picture behind the sidebar and the page together; "panes" puts the
// picture in the sidebar and in the page, each filled on its own. The stylesheet does the
// drawing from the attribute and two variables this file writes on <html>.
import { useEffect } from 'react'
import { createStoredValue, jsonCodec } from './deviceStorage'

export const BACKGROUND_PICTURE_KEY = 'opentodo.backgroundPicture'
export const BACKGROUND_PICTURE_DATA_KEY = 'opentodo.backgroundPictureData'
export const BACKGROUND_PICTURE_MODES = ['off', 'screen', 'panes'] as const
export type BackgroundPictureMode = (typeof BACKGROUND_PICTURE_MODES)[number]

export const MIN_OPACITY = 5
export const MAX_OPACITY = 50
export const DEFAULT_OPACITY = 20
/** The longest side of the stored picture, in pixels: sharp on a large screen, small enough for device storage. */
export const MAX_SIDE = 1600
/** The largest file read, in bytes; a bigger one is refused before it is decoded. */
export const MAX_FILE_BYTES = 15 * 1024 * 1024

export interface BackgroundPictureChoice { mode: BackgroundPictureMode; opacity: number }

const FALLBACK: BackgroundPictureChoice = { mode: 'off', opacity: DEFAULT_OPACITY }

export function clampOpacity(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(MAX_OPACITY, Math.max(MIN_OPACITY, Math.round(n))) : DEFAULT_OPACITY
}

const choice = createStoredValue<BackgroundPictureChoice>(BACKGROUND_PICTURE_KEY, jsonCodec(FALLBACK, (v) => {
  const o = v as Partial<BackgroundPictureChoice> | null
  if (!o || typeof o !== 'object') return null
  const mode = BACKGROUND_PICTURE_MODES.find((m) => m === o.mode)
  return mode ? { mode, opacity: clampOpacity(o.opacity) } : null
}), { crossTab: true, server: FALLBACK })

const data = createStoredValue<string | null>(BACKGROUND_PICTURE_DATA_KEY, {
  parse: (raw) => (raw && raw.startsWith('data:image/') ? raw : null),
  serialize: (v) => v,
}, { crossTab: true, server: null })

export const useBackgroundPictureChoice = choice.use
export const useBackgroundPictureData = data.use

export function setBackgroundPictureMode(mode: BackgroundPictureMode): void {
  choice.set({ ...choice.get(), mode })
}

export function setBackgroundPictureOpacity(opacity: number): void {
  choice.set({ ...choice.get(), opacity: clampOpacity(opacity) })
}

export function removeBackgroundPicture(): void {
  data.set(null)
  choice.set({ ...choice.get(), mode: 'off' })
}

/** The size that fits `w` by `h` inside MAX_SIDE, keeping the proportions; never larger than the original. */
export function fitSize(w: number, h: number): { w: number; h: number } {
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) }
}

export type PictureError = 'type' | 'size' | 'read' | 'storage'

/**
 * Scales a picked file to a JPEG data URL and keeps it. A picture is turned on in "screen"
 * when none was on. Returns null when it worked, else what went wrong.
 */
export async function setBackgroundPictureFile(file: File): Promise<PictureError | null> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') return 'type'
  if (file.size > MAX_FILE_BYTES) return 'size'
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return 'read'
  }
  const { w, h } = fitSize(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    return 'read'
  }
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  const url = canvas.toDataURL('image/jpeg', 0.82)
  // The storage may refuse a large value (quota); the value stays as it was then.
  const before = data.get()
  data.set(url)
  if (data.get() !== url) {
    data.set(before)
    return 'storage'
  }
  const now = choice.get()
  if (now.mode === 'off') choice.set({ ...now, mode: 'screen' })
  return null
}

/** What the stylesheet needs: the attribute value and the two variables, or null with no picture on. */
export function backgroundPictureStyle(c: BackgroundPictureChoice, url: string | null): { mode: BackgroundPictureMode; url: string; alpha: string } | null {
  if (c.mode === 'off' || !url) return null
  return { mode: c.mode, url: `url("${url}")`, alpha: String(clampOpacity(c.opacity)) }
}

/** Keeps <html> in step with this device's background picture. */
export function useBackgroundPicture(): void {
  const c = useBackgroundPictureChoice()
  const url = useBackgroundPictureData()
  const style = backgroundPictureStyle(c, url)
  const mode = style?.mode
  const image = style?.url
  const alpha = style?.alpha
  useEffect(() => {
    const root = document.documentElement
    if (!mode || !image || !alpha) {
      root.removeAttribute('data-bg-picture')
      root.style.removeProperty('--bg-picture-url')
      root.style.removeProperty('--bg-picture-alpha')
      return
    }
    root.setAttribute('data-bg-picture', mode)
    root.style.setProperty('--bg-picture-url', image)
    root.style.setProperty('--bg-picture-alpha', alpha)
    return () => {
      root.removeAttribute('data-bg-picture')
      root.style.removeProperty('--bg-picture-url')
      root.style.removeProperty('--bg-picture-alpha')
    }
  }, [mode, image, alpha])
}
