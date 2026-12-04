// Floating surfaces (OpenSpec change floating-surfaces): the elevations are drawn in the
// theme's shadow ink, declared in every mode block; floating lists share one row class and
// a thin themed scrollbar set with standard properties only, so overlay scrollbars stay.
import { describe, expect, it } from 'vitest'
import css from '../index.css?raw'
import { block, declarations, SELECTORS } from './tokens/css'

const files = import.meta.glob<string>(['../app/notes/NoteSearchField.tsx', '../app/calendar/DayColumn.tsx', '../app/TokenSuggest.tsx', '../app/quickadd/TickedSuggest.tsx'], { query: '?raw', import: 'default', eager: true })

describe('floating surfaces', () => {
  it('declares the shadow ink and the colour scheme in the light and both dark blocks', () => {
    for (const sel of [SELECTORS.light, SELECTORS.darkMedia, SELECTORS.darkAttr]) {
      const body = block(css, sel).body
      const tokens = declarations(body)
      expect(tokens['shadow-near'], sel).toBeTruthy()
      expect(tokens['shadow-far'], sel).toBeTruthy()
      expect(body).toMatch(sel === SELECTORS.light ? /color-scheme:\s*light/ : /color-scheme:\s*dark/)
    }
    expect(css).toMatch(/--shadow-3:[^;]*var\(--ot-shadow-near\)[^;]*var\(--ot-shadow-far\)/)
    expect(css).toMatch(/--shadow-2:[^;]*var\(--ot-shadow-near\)[^;]*var\(--ot-shadow-far\)/)
  })

  it('gives floating lists one compact row and a thin scrollbar without ::-webkit-scrollbar', () => {
    expect(css).toMatch(/\.pop-option \{ @apply [^}]*min-h-8[^}]*pointer-coarse:min-h-11/)
    const rule = css.slice(css.indexOf(':where(.surface-overlay, [data-overlay]'))
    expect(rule).toMatch(/^[^}]*scrollbar-width: thin;\s*scrollbar-color: var\(--ot-border-input\) transparent;/)
    expect(css).toMatch(/@media \(forced-colors: active\) \{\s*:where\(\.surface-overlay[^}]*scrollbar-color: auto;/)
    expect(css).not.toMatch(/(surface-overlay|data-overlay|slash-menu)[^{]*::-webkit-scrollbar/)
  })

  it('draws the hand-made floating lists on the overlay surface', () => {
    for (const [path, src] of Object.entries(files)) expect(src, path).toContain('surface-overlay')
  })
})
