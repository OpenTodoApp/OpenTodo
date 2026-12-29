// A person's photo and the picture on top of their page (OpenSpec change person-pictures,
// design D1, D2): the device redraws the chosen file small, so only pixels are kept (no
// EXIF, no place), and stores it as a data URL in the person's content fields.

export type PersonPictureKind = 'photo' | 'cover'

/** The largest size drawn: a square face, a 3:1 strip across the top of the page. */
export const PICTURE_SIZE: Record<PersonPictureKind, { width: number; height: number }> = {
  photo: { width: 320, height: 320 },
  cover: { width: 1080, height: 360 },
}

/**
 * The longest picture kept: its ciphertext (about 4/3 of it) still fits the server's
 * 64 KiB for one value (MaxPersonPicture in internal/sync/persons.go).
 */
export const MAX_PICTURE_CHARS = 44 * 1024

const QUALITIES = [0.82, 0.68, 0.54, 0.4]
/** Each round that does not fit draws smaller. */
const SHRINK = [1, 0.75, 0.5]

export class PersonPictureError extends Error {}

/** The part of the source drawn and the size it is drawn at: cropped from the centre to the kind's shape, never enlarged. */
export function pictureCrop(kind: PersonPictureKind, width: number, height: number) {
  const want = PICTURE_SIZE[kind]
  const ratio = want.width / want.height
  const sw = Math.min(width, height * ratio)
  const sh = sw / ratio
  const k = Math.min(1, want.width / sw)
  return {
    sx: Math.round((width - sw) / 2), sy: Math.round((height - sh) / 2), sw: Math.round(sw), sh: Math.round(sh),
    width: Math.max(1, Math.round(sw * k)), height: Math.max(1, Math.round(sh * k)),
  }
}

interface Decoded { width: number; height: number; close?: () => void }
type Crop = ReturnType<typeof pictureCrop>

/** What redrawing needs from the browser; replaceable in tests. */
export interface PictureCodec {
  /** Decode the file upright (EXIF orientation applied) or throw. */
  decode(file: Blob): Promise<Decoded>
  /** Draw the crop and encode it as a data URL of the type, or of another the browser can make. */
  encode(img: Decoded, crop: Crop, type: string, quality: number): string
}

const browserCodec: PictureCodec = {
  decode: (file) => createImageBitmap(file, { imageOrientation: 'from-image' }),
  encode(img, c, type, quality) {
    const canvas = document.createElement('canvas')
    canvas.width = c.width
    canvas.height = c.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new PersonPictureError('canvas')
    ctx.drawImage(img as ImageBitmap, c.sx, c.sy, c.sw, c.sh, 0, 0, c.width, c.height)
    return canvas.toDataURL(type, quality)
  },
}

/** True for a value the server takes as a picture (checkPersonPicture in internal/sync/persons.go). */
export const isPictureURL = (v: string | undefined): v is string => !!v && /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(v)

/**
 * Redraws an image file as a person's photo or cover: WebP where the browser makes it,
 * else JPEG, the quality lowered until it fits. Throws PersonPictureError for a file that
 * is not a picture or cannot be made small enough.
 */
export async function personPicture(file: Blob, kind: PersonPictureKind, codec: PictureCodec = browserCodec): Promise<string> {
  if (!file.type.startsWith('image/')) throw new PersonPictureError('type')
  let img: Decoded
  try {
    img = await codec.decode(file)
  } catch {
    throw new PersonPictureError('decode')
  }
  try {
    const full = pictureCrop(kind, img.width, img.height)
    for (const k of SHRINK) for (const quality of QUALITIES) {
      const crop = { ...full, width: Math.max(1, Math.round(full.width * k)), height: Math.max(1, Math.round(full.height * k)) }
      let url = codec.encode(img, crop, 'image/webp', quality)
      // A browser without a WebP encoder gives PNG back: JPEG then.
      if (!url.startsWith('data:image/webp')) url = codec.encode(img, crop, 'image/jpeg', quality)
      if (isPictureURL(url) && url.length <= MAX_PICTURE_CHARS) return url
    }
    throw new PersonPictureError('size')
  } finally {
    img.close?.()
  }
}
