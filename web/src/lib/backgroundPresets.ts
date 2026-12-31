// The pictures that come with OpenTodo (OpenSpec change background-presets): sixteen
// landscapes and textures in web/public/backgrounds/, served by the person's own server
// like the rest of the app and never precached. Choosing one goes through the same
// redraw as a picture of one's own (backgroundPictureFile.ts), so the rest of the app
// sees only a JPEG kept on the device.
import { msg, translatedMap } from './i18n'

export const BACKGROUND_PRESET_IDS = [
  'northern-lights', 'dolomites', 'sea-sunset', 'dunes', 'misty-forest', 'glass-waves', 'alpine-lake', 'lavender',
  'snowy-dawn', 'arches', 'cherry-blossom', 'above-the-clouds', 'amber-waves', 'zen-stone', 'wheat-field', 'under-water',
] as const
export type BackgroundPresetId = (typeof BACKGROUND_PRESET_IDS)[number]

export const BACKGROUND_PRESET_NAME = translatedMap<BackgroundPresetId>({
  'northern-lights': msg('Northern lights'),
  dolomites: msg('Dolomites at dawn'),
  'sea-sunset': msg('Sunset at sea'),
  dunes: msg('Dunes'),
  'misty-forest': msg('Misty forest'),
  'glass-waves': msg('Glass waves'),
  'alpine-lake': msg('Alpine lake'),
  lavender: msg('Lavender'),
  'snowy-dawn': msg('Snowy dawn'),
  arches: msg('Arches'),
  'cherry-blossom': msg('Cherry blossom'),
  'above-the-clouds': msg('Above the clouds'),
  'amber-waves': msg('Amber waves'),
  'zen-stone': msg('Stone in water'),
  'wheat-field': msg('Wheat field'),
  'under-water': msg('Under water'),
})

export function isBackgroundPreset(id: string | null | undefined): id is BackgroundPresetId {
  return !!id && (BACKGROUND_PRESET_IDS as readonly string[]).includes(id)
}

/** Where a preset is served: the picture (1600 × 900) or its small tile (320 × 180), both WebP. */
export function backgroundPresetUrl(id: BackgroundPresetId, size: 'full' | 'tile' = 'full'): string {
  return `/backgrounds/${id}${size === 'tile' ? '-thumb' : ''}.webp`
}
