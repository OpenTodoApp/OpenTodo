// Reading a chosen background picture (background-picture D4), or one that comes with OpenTodo (background-presets D1): a raster file up to 15 MB is
// decoded and redrawn as a JPEG of at most 1600 px, so nothing of the original file is kept.
// Loaded only by Settings; the rest of the app needs lib/backgroundPicture.ts alone.
import { useSyncExternalStore } from 'react'
import { applyBackgroundPicture, BACKGROUND_PICTURE_PRESET_KEY, keepBackgroundPicture, workspacePicture, workspacePictureMode, WS_ID, wsDataKey, wsModeKey, wsPresetKey, type BackgroundPictureMode, type PictureError } from './backgroundPicture'
import { backgroundPresetUrl, isBackgroundPreset, type BackgroundPresetId } from './backgroundPresets'
import { readString, removeItem, writeString } from './deviceStorage'
import { resettable } from './moduleState'

/** The longest side of the kept picture, in pixels: sharp on a large screen, small enough for device storage. */
export const MAX_SIDE = 1600
/** The largest file read, in bytes; a bigger one is refused before it is decoded. */
export const MAX_FILE_BYTES = 15 * 1024 * 1024

/** The size that fits `w` by `h` inside MAX_SIDE, keeping the proportions; never larger than the original. */
export function fitSize(w: number, h: number): { w: number; h: number } {
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) }
}

/** Whether a chosen file may be read: a raster picture (not SVG) up to MAX_FILE_BYTES. */
export function acceptsFile(file: { type: string; size: number }): boolean {
  return file.type.startsWith('image/') && file.type !== 'image/svg+xml' && file.size <= MAX_FILE_BYTES
}

/**
 * Redraws a chosen file as a JPEG of at most MAX_SIDE and keeps it; the first picture turns
 * Header on. With `workspaceId`, the picture is that workspace's own (workspace-look D3).
 * Returns null when it worked, else what went wrong.
 */
export function chooseBackgroundPicture(file: Blob, workspaceId?: string): Promise<PictureError | null> {
  return keepRedrawn(file, workspaceId, null)
}

/**
 * Keeps a picture that comes with OpenTodo (background-presets D1): fetched from this
 * server, then redrawn and kept as a chosen file is. Returns null when it worked.
 */
export async function chooseBackgroundPreset(id: BackgroundPresetId, workspaceId?: string): Promise<PictureError | null> {
  if (!isBackgroundPreset(id)) return 'file'
  let blob: Blob
  try {
    const res = await fetch(backgroundPresetUrl(id), { credentials: 'same-origin' })
    if (!res.ok) return 'download'
    blob = await res.blob()
  } catch {
    return 'download'
  }
  return keepRedrawn(blob, workspaceId, id)
}

/** The picture that comes with OpenTodo kept now, for Appearance or a workspace's own; null for one's own or none. */
export function backgroundPreset(workspaceId?: string): BackgroundPresetId | null {
  if (workspaceId !== undefined && !WS_ID.test(workspaceId)) return null
  const raw = readString(workspaceId ? wsPresetKey(workspaceId) : BACKGROUND_PICTURE_PRESET_KEY)
  return isBackgroundPreset(raw) ? raw : null
}

async function keepRedrawn(file: Blob, workspaceId: string | undefined, preset: BackgroundPresetId | null): Promise<PictureError | null> {
  if (!acceptsFile(file)) return 'file'
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return 'file'
  }
  const { w, h } = fitSize(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    return 'file'
  }
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  const url = canvas.toDataURL('image/jpeg', 0.82)
  // The preset is written first, so the redraw that follows the kept picture shows it; a refusal puts it back.
  const presetKey = workspaceId ? (WS_ID.test(workspaceId) ? wsPresetKey(workspaceId) : null) : BACKGROUND_PICTURE_PRESET_KEY
  const before = presetKey ? readString(presetKey) : null
  if (presetKey) writeString(presetKey, preset)
  const error = workspaceId ? keepWorkspacePicture(workspaceId, url) : keepBackgroundPicture(url)
  if (error && presetKey) writeString(presetKey, before)
  return error
}

// A workspace's own picture on this device (workspace-look D3).
let wsVersion = 0
resettable('workspacePictureVersion', () => { wsVersion = 0 })
const wsListeners = new Set<() => void>()
function wsChanged() {
  wsVersion++
  for (const fn of wsListeners) fn()
}

/** A workspace's own mode and picture, following changes made on this device. */
export function useWorkspacePicture(id: string): { mode: BackgroundPictureMode | null; picture: string | null; preset: BackgroundPresetId | null } {
  useSyncExternalStore((fn) => { wsListeners.add(fn); return () => void wsListeners.delete(fn) }, () => wsVersion, () => 0)
  const picture = workspacePicture(id)
  return { mode: workspacePictureMode(id), picture, preset: picture ? backgroundPreset(id) : null }
}

/** Sets a workspace's own mode; null follows Appearance again and drops its picture. */
export function setWorkspacePictureMode(id: string, next: BackgroundPictureMode | null): void {
  if (!WS_ID.test(id)) return
  if (next === null) {
    removeItem(wsModeKey(id))
    removeItem(wsDataKey(id))
    removeItem(wsPresetKey(id))
  } else writeString(wsModeKey(id), next)
  wsChanged()
  applyBackgroundPicture()
}

/** Keeps a redrawn picture for a workspace; device storage may refuse it, and then nothing changes. */
export function keepWorkspacePicture(id: string, url: string): PictureError | null {
  if (!WS_ID.test(id)) return 'storage'
  const key = wsDataKey(id)
  const before = readString(key)
  if (!writeString(key, url) || readString(key) !== url) {
    writeString(key, before)
    return 'storage'
  }
  const m = workspacePictureMode(id)
  if (m === null || m === 'off') writeString(wsModeKey(id), 'header')
  wsChanged()
  applyBackgroundPicture()
  return null
}

/** Removes a workspace's picture: the workspace then shows none (Off), not Appearance's. */
export function removeWorkspacePicture(id: string): void {
  if (!WS_ID.test(id)) return
  removeItem(wsDataKey(id))
  removeItem(wsPresetKey(id))
  writeString(wsModeKey(id), 'off')
  wsChanged()
  applyBackgroundPicture()
}
