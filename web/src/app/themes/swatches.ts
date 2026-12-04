// A theme document's swatches on a card (theme-editor D3): its seeds, and its label
// hues where it sets them or they are resolved. Shared by Your themes and the Add
// theme sheet (theme-library D4).
import type { ThemeDocument } from '../../lib/theme/format'

/** The swatches of a theme document: its seeds, and its label hues where it sets them or they are resolved. */
export function docSwatches(doc: ThemeDocument, resolved?: Record<string, string>) {
  const hue = (h: string) => doc.tokens?.[`hue-${h}`] ?? resolved?.[`hue-${h}-solid`] ?? doc.seeds.accent
  return { canvas: doc.seeds.canvas, surface: doc.seeds.surface, text: doc.seeds.text, accent: doc.seeds.accent, hues: ['green', 'blue', 'violet', 'orange'].map(hue) }
}
