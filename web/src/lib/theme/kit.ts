// The theme kit (OpenSpec change theme-library, design D8; site-bundle "Theme kit
// in the bundle"): the app's own theme code that the theme library needs, as one
// entry point built into the site bundle's theme-kit/theme-kit.mjs. The themes
// repository's CI and the website use it to read, check, colour and link themes
// exactly as the app of that version does. Pure: no request, no clock, no DOM, no
// message text (errors are codes), so it runs in browsers and in Node 22 alike.
import { stripJsonc } from './jsonc'
import { MAX_THEME_BYTES, validateTheme, type ThemeResult } from './format'

// parseTheme reads a document as written, as the server stores and measures it (the shared examples);
// readTheme below reads a file as the app's importer does (comments allowed, measured compact).
export { GAMUT_TOLERANCE, MAX_THEME_BYTES, migrate, parseTheme, THEME_FORMAT, validateTheme } from './format'
export type { FontFamily, ThemeDocument, ThemeError, ThemeKind, ThemeResult, ThemeSeeds } from './format'
export { DERIVE_VERSION, deriveTheme } from './derive'
export type { ResolvedTheme } from './derive'
export { checkTheme } from './check'
export type { ContrastFailure } from './check'
export { decodeThemeLink, decodeThemePayload, encodeThemeLink, encodeThemePayload, linkableKinds, MAX_LINK_JSON, MAX_LINK_PAYLOAD, THEME_LINK_VERSION, themePayloadOf } from './link'
export type { ThemeLinkError, ThemeLinkResult } from './link'
export { CSS_TOKENS, cssName, THEME_TOKENS } from './tokens'

/** The largest theme file read, in bytes (as the app's importer). */
export const MAX_THEME_FILE_BYTES = 64 * 1024

/**
 * Reads a theme file's text as the app's importer does: at most 64 KB, `//` and
 * `/* *\/` comments and trailing commas allowed, the document at most 16 KB, then
 * the format's rules and the migration. Codes only (`size`, `json`, then the
 * validator's codes with the path of the key).
 */
export function readTheme(text: string): ThemeResult {
  if (new TextEncoder().encode(text).length > MAX_THEME_FILE_BYTES) return { ok: false, error: 'size', path: '' }
  let value: unknown
  try {
    value = JSON.parse(stripJsonc(text.replace(/^﻿/, '')))
  } catch {
    return { ok: false, error: 'json', path: '' }
  }
  if (new TextEncoder().encode(JSON.stringify(value)).length > MAX_THEME_BYTES) return { ok: false, error: 'size', path: '' }
  return validateTheme(value)
}
