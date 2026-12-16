// The theme editor's worst pair per token (theme-editor D8) with pairs limited to a
// mode (today-habits-cards D1, `pairsFor`): each result is matched with a pair of the
// theme's own kind, so a light theme reads exactly as before the dark-only pairs.
import { describe, expect, it } from 'vitest'
import { GLYPH_PAIRS, PAIRS, pairsFor } from '../../ui/tokens/pairs'
import { resolveDraft } from './compute'
import type { ThemeDocument } from './format'

const docs = Object.values(import.meta.glob<ThemeDocument>('./builtin/*.json', { eager: true, import: 'default' }))
const byId = (id: string) => docs.find((d) => d.id === id)!

describe('resolveDraft: each token\'s worst pair', () => {
  it('tokyo-night-light reads as before the dark-only pairs: the same other token, minimum and ratio', () => {
    // Values measured before the dark-only `hue-solid` on `raised` pairs were added.
    const before: Record<string, { ratio: number; min: number; other: string }> = {
      canvas: { ratio: 1.1323110099817826, min: 1.1, other: 'border-soft' },
      surface: { ratio: 1.3066996003058537, min: 1.1, other: 'border-soft' },
      'hue-orange-solid': { ratio: 4.244975566044394, min: 3, other: 'canvas' },
      'hue-orange-text': { ratio: 7.935442703847065, min: 4.5, other: 'hue-orange-soft' },
      'hue-lime-soft': { ratio: 7.202200437975076, min: 4.5, other: 'text-strong' },
      'hue-green-solid': { ratio: 4.277668050266137, min: 3, other: 'canvas' },
      'hue-lime-tint': { ratio: 4.958800046763643, min: 4.5, other: 'faint' },
      'hue-slate-solid': { ratio: 3.3453471833517585, min: 3, other: 'canvas' },
    }
    const { worst } = resolveDraft(byId('tokyo-night-light'))
    for (const [token, w] of Object.entries(before)) {
      expect({ token, other: worst[token].other, min: worst[token].min }).toEqual({ token, other: w.other, min: w.min })
      expect(worst[token].ratio).toBeCloseTo(w.ratio, 9)
    }
  })

  it('matches every worst pair with a pair of the theme\'s kind, in every built-in theme', () => {
    const all = [...PAIRS, ...GLYPH_PAIRS]
    for (const doc of docs) {
      const r = resolveDraft(doc)
      const own = pairsFor(all, r.resolved.kind)
      for (const [token, w] of Object.entries(r.worst)) {
        const pair = own.find((p) => ((p.fg === token && p.bg === w.other) || (p.bg === token && p.fg === w.other)) && p.min === w.min)
        expect(pair, `${doc.id}: ${token} against ${w.other} at ${w.min}:1`).toBeDefined()
      }
      // A habit's ring on the raised card is measured in dark only.
      const onRaised = Object.entries(r.worst).filter(([t, w]) => /^hue-[a-z]+-solid$/.test(t) && w.other === 'raised')
      if (r.resolved.kind === 'light') expect(onRaised, doc.id).toEqual([])
    }
  })
})
