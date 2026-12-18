// Reading a chosen background picture (background-picture D4): a raster file up to 15 MB is
// decoded and redrawn as a JPEG of at most 1600 px, so nothing of the original file is kept.
// Loaded only by Settings; the rest of the app needs lib/backgroundPicture.ts alone.
import { keepBackgroundPicture, type PictureError } from './backgroundPicture'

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
 * Header on. Returns null when it worked, else what went wrong.
 */
export async function chooseBackgroundPicture(file: File): Promise<PictureError | null> {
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
  return keepBackgroundPicture(canvas.toDataURL('image/jpeg', 0.82))
}
