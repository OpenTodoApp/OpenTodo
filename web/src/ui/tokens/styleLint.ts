// Style lint over screens (OpenSpec change ux-overhaul, design-system "Token lint
// covers the screens", "Three surfaces", "Secondary text is one size", "Tooltip
// primitive"): raw text sizes, pixel font sizes, raw radii, raw shadows, the
// legacy component classes and the native `title` attribute each fail it. Pure
// functions, shared by the test and the seed script.

const VARIANT = '(?:[\\w-]+:)*'
/** Raw type sizes: the token scale is text-hint, text-meta, text-body, text-h3, text-h2, text-h1, text-display. */
const RAW_SIZE = new RegExp(`(?<![\\w-])${VARIANT}text-(?:xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|\\[\\d+(?:\\.\\d+)?(?:px|rem|em)\\])(?![\\w-])`, 'g')
/** Raw radii: the tokens are rounded-chip, rounded-control and rounded-card (plus full and none). */
const RAW_RADIUS = new RegExp(`(?<![\\w-])${VARIANT}rounded(?:-(?:t|b|l|r|tl|tr|bl|br|s|e|ss|se|es|ee))?(?:-(?:xs|sm|md|lg|xl|2xl|3xl))?(?!-(?:full|none|chip|control|card))(?![\\w-])`, 'g')
/** Raw shadows: the tokens are shadow-2 (popovers) and shadow-3 (dialogs), plus none; lists and cards are flat, so `shadow-1` is gone (design-system-consolidation D9). */
const RAW_SHADOW = new RegExp(`(?<![\\w-])${VARIANT}shadow(?:-(?:2xs|xs|sm|md|lg|xl|2xl|inner|1))?(?!-(?:[23]|none|\\(|\\[))(?![\\w-])`, 'g')
/**
 * Arbitrary lengths with a token instead (design-system-consolidation D9): a reading width
 * (`max-w-narrow`, `-reading`, `-wide`, `-text` or the named scale), a radius, a line height.
 * Percentages, `calc()` and `min()` widths are layout, not a measure, and pass.
 */
const ARBITRARY = new RegExp(`(?<![\\w-])${VARIANT}(?:max-w-\\[\\d[\\d.]*(?:rem|px|em|ch)\\]|rounded(?:-[a-z]{1,2})?-\\[[^\\]]+\\]|leading-\\[[^\\]]+\\])(?![\\w-])`, 'g')
/** The legacy classes, as tokens of a className value. */
const LEGACY = /(?<![\w-])(?:btn|btn-primary|btn-secondary|btn-ghost|btn-danger|input|kbd)(?![\w-])/g
/** `className="…"`, `className='…'` or `className={…}` (one level of braces). */
const CLASS_ATTR = /className=(?:(["'])((?:\\.|(?!\1).)*)\1|\{((?:[^{}]|\{[^{}]*\})*)\})/g
const STRING = /(["'`])((?:\\.|(?!\1).)*)\1/g

/** The class tokens a line's className values hold (string literals only; expressions are skipped). */
function classTokens(line: string): string[] {
  const out: string[] = []
  for (const m of line.matchAll(CLASS_ATTR)) {
    if (m[2] !== undefined) out.push(m[2])
    else for (const s of m[3].matchAll(STRING)) out.push(s[2].replace(/\$\{[^}]*\}/g, ' '))
  }
  return out
}

export interface Finding {
  path: string
  line: number
  text: string
}

/** Lines marked `style-lint-allow` keep a raw class on purpose (a size inside a QR code, a hairline). */
export function rawStyles(path: string, source: string): Finding[] {
  const out: Finding[] = []
  source.split('\n').forEach((line, i) => {
    if (line.includes('style-lint-allow')) return
    for (const m of line.matchAll(RAW_SIZE)) out.push({ path, line: i + 1, text: m[0] })
    for (const m of line.matchAll(RAW_RADIUS)) out.push({ path, line: i + 1, text: m[0] })
    for (const m of line.matchAll(RAW_SHADOW)) out.push({ path, line: i + 1, text: m[0] })
    for (const m of line.matchAll(ARBITRARY)) out.push({ path, line: i + 1, text: m[0] })
    for (const value of classTokens(line)) for (const m of value.matchAll(LEGACY)) out.push({ path, line: i + 1, text: m[0] })
  })
  return out
}

/**
 * `title=` on an HTML element (a lowercase tag). A `title` prop of a component
 * (Dialog, PageHeader, SettingsSection) is content, not a native tooltip, and is
 * not reported. Lines marked `tooltip-lint-allow` are skipped.
 */
export function nativeTitles(path: string, source: string): Finding[] {
  const out: Finding[] = []
  const lines = source.split('\n')
  const offsets: number[] = []
  let acc = 0
  for (const l of lines) { offsets.push(acc); acc += l.length + 1 }
  const lineOf = (index: number) => { let lo = 0, hi = offsets.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (offsets[mid] <= index) lo = mid; else hi = mid - 1 } return lo }
  for (const m of source.matchAll(/\btitle=/g)) {
    const at = m.index ?? 0
    const line = lineOf(at)
    if (lines[line].includes('tooltip-lint-allow')) continue
    // The tag this attribute belongs to: the nearest `<name` before it that is not closed yet.
    const before = source.slice(0, at)
    const open = before.lastIndexOf('<')
    if (open < 0) continue
    const tag = /^<([A-Za-z][\w.]*)/.exec(before.slice(open))
    if (!tag) continue
    // Still inside the tag? Arrow functions and `{…}` expressions are not the tag's end.
    const tagText = before.slice(open).replace(/=>/g, '').replace(/\{[^{}]*\}/g, '').replace(/\{[^{}]*\}/g, '')
    if (tagText.includes('>')) continue
    // HTML tags, and Button and IconButton, which pass `title` through to their <button> (ux-audit-three-widths F1).
    if (/^[a-z]/.test(tag[1]) || tag[1] === 'Button' || tag[1] === 'IconButton') out.push({ path, line: line + 1, text: `<${tag[1]} title=` })
  }
  return out
}

/**
 * Hand-made card surfaces in a settings panel (OpenSpec change surfaces-v2, settings
 * "Card tiers"): a file that renders `SettingsSection` gets its card or flat section
 * from that component's `tier`, so a className holding `rounded-card` with a card fill
 * (`bg-surface`, `bg-raised`) or a shadow there is a card the tiers cannot see. Lines marked
 * `surface-lint-allow` are a deliberate standalone card (a gate shown instead of the page).
 */
export function handMadeSurfaces(path: string, source: string): Finding[] {
  if (!/\bSettingsSection\b/.test(source)) return []
  const out: Finding[] = []
  source.split('\n').forEach((line, i) => {
    if (line.includes('surface-lint-allow')) return
    for (const value of classTokens(line)) {
      const tokens = value.split(/\s+/)
      if (tokens.includes('rounded-card') && tokens.some((tk) => /^(?:[\w-]+:)*(?:shadow-[23]|bg-surface|bg-raised)$/.test(tk))) out.push({ path, line: i + 1, text: value.trim() })
    }
  })
  return out
}

/**
 * The moment duration on a hover, focus or menu transition (OpenSpec change tokens-v2,
 * design-system "Reduced motion", "Moment used for a hover"): the 400 ms moment is
 * kept for the completion sequence, list reflow and overlay entrances. A className
 * holding `duration-(--duration-moment)` with a `hover:` or `focus` variant fails, and
 * so does any use of the moment in a menu or tooltip file.
 */
export function momentOnHover(path: string, source: string): Finding[] {
  const menuFile = /(?:^|\/)(?:Menu|Tooltip|ActionMenu)\.tsx$|\/menus\//.test(path)
  const out: Finding[] = []
  source.split('\n').forEach((line, i) => {
    for (const value of classTokens(line)) {
      const tokens = value.split(/\s+/)
      if (!tokens.some((tk) => /^(?:[\w-]+:)*duration-\(--duration-moment\)$/.test(tk))) continue
      if (menuFile || tokens.some((tk) => /^(?:[\w-]+:)*(?:hover|focus|focus-visible|focus-within|group-hover):/.test(tk))) out.push({ path, line: i + 1, text: value.trim() })
    }
  })
  return out
}

/**
 * A focus ring cancelled by `outline-none` (ux-fixes-phone): in Tailwind 4 `outline-none`
 * sets `--tw-outline-style: none`, which `focus-visible:outline-2` then reads, so the
 * ring never shows. The class list needs `focus-visible:outline-solid` (or no
 * `outline-none`).
 */
export function cancelledRings(path: string, source: string): Finding[] {
  const out: Finding[] = []
  source.split('\n').forEach((line, i) => {
    for (const value of classTokens(line)) {
      const tokens = value.split(/\s+/)
      if (!tokens.some((tk) => /^(?:[\w-]+:)*outline-none$/.test(tk))) continue
      const ring = tokens.some((tk) => /^(?:[\w-]+:)*focus(?:-visible|-within)?:outline-\d/.test(tk))
      const style = tokens.some((tk) => /^(?:[\w-]+:)*focus(?:-visible|-within)?:outline-(?:solid|dashed|dotted|double)$/.test(tk))
      if (ring && !style) out.push({ path, line: i + 1, text: value.trim() })
    }
  })
  return out
}

/**
 * The arrow on something clickable (row-and-cursor D2, design-system "Pointer on clickable
 * elements"): the base layer gives every clickable element the hand, so `cursor-default`
 * or `cursor-auto` takes it away again. Allowed with `cursor-lint-allow` and a reason on
 * the same line or the line above (a JSX attribute list has no room for a comment).
 */
export function cursorDefault(path: string, source: string): Finding[] {
  const out: Finding[] = []
  const lines = source.split('\n')
  lines.forEach((line, i) => {
    if (line.includes('cursor-lint-allow') || (i > 0 && lines[i - 1].includes('cursor-lint-allow'))) return
    for (const value of classTokens(line)) {
      if (value.split(/\s+/).some((tk) => /^(?:[\w-]+:)*cursor-(?:default|auto)$/.test(tk))) out.push({ path, line: i + 1, text: value.trim() })
    }
  })
  return out
}

/**
 * A token written into an inline style (design-system-consolidation D9): `style={{ color:
 * 'var(--ot-…)' }}` is a class (`text-…`, `border-…`, `data-hue` with `border-hue-solid`).
 * A stored colour passed in a variable is data and passes; so does a line marked
 * `style-lint-allow`.
 */
export function inlineTokenColours(path: string, source: string): Finding[] {
  const out: Finding[] = []
  source.split('\n').forEach((line, i) => {
    if (line.includes('style-lint-allow')) return
    for (const m of line.matchAll(/style=\{\{[^}]*?([A-Za-z]+):\s*(['"`])var\(--ot-[\w-]+\)\2/g)) out.push({ path, line: i + 1, text: m[0] })
  })
  return out
}

/** The end of the JSX opening tag that starts at `start` (a `<`): past its `>`, skipping braces, strings and line comments. */
function tagEnd(source: string, start: number): number {
  let depth = 0
  let quote = ''
  for (let j = start + 1; j < source.length; j++) {
    const c = source[j]
    if (quote) {
      if (c === '\\') j++
      else if (c === quote) quote = ''
    } else if (depth > 0) {
      if (c === '"' || c === "'" || c === '`') quote = c
      else if (c === '{') depth++
      else if (c === '}') depth--
    } else if (source.startsWith('//', j)) {
      j = source.indexOf('\n', j)
      if (j < 0) return source.length
    } else if (c === '"' || c === "'") quote = c
    else if (c === '{') depth++
    else if (c === '>') return j + 1
  }
  return source.length
}

/**
 * A raw field with the field class (design-system-consolidation D6): `<input>`, `<select>`
 * or `<textarea>` styled `ui-input` is the shared `Input`, `Select` or `Textarea`, which
 * also takes its label, description and error from `Field`. A button or a box styled as a
 * field (a picker's trigger, a rich editor) keeps the class. `style-lint-allow` opts out.
 */
export function rawFields(path: string, source: string): Finding[] {
  const out: Finding[] = []
  for (const m of source.matchAll(/<(input|select|textarea)\b/g)) {
    const start = m.index ?? 0
    const tag = source.slice(start, tagEnd(source, start))
    if (!/(?<![\w-])ui-input(?![\w-])/.test(tag) || tag.includes('style-lint-allow')) continue
    out.push({ path, line: source.slice(0, start).split('\n').length, text: `<${m[1]} className="ui-input">` })
  }
  return out
}

/**
 * A hand-made notice (design-system-consolidation D6): a box with a status tone's soft fill
 * and its text colour on a radius is `Notice` (a tone, an icon, an optional action). A chip
 * or a pill of one word is not a box. `notice-lint-allow` and a reason opt out (a panel
 * holding a form, not a message).
 */
export function handMadeNotices(path: string, source: string): Finding[] {
  const out: Finding[] = []
  const lines = source.split('\n')
  lines.forEach((line, i) => {
    if (line.includes('notice-lint-allow') || (i > 0 && lines[i - 1].includes('notice-lint-allow'))) return
    if (!/<(?:div|p|section)\b/.test(line)) return
    for (const value of classTokens(line)) {
      const tokens = value.split(/\s+/)
      const fill = tokens.find((tk) => /^bg-(?:warning|danger|success|info)-soft$/.test(tk))
      if (fill && tokens.includes('rounded-control') && tokens.some((tk) => /^p[xy]?-[2-4]$/.test(tk))) out.push({ path, line: i + 1, text: value.trim() })
    }
  })
  return out
}

/**
 * A text action drawn by hand (design-system-consolidation D7): a `<button>` underlined is
 * `Button variant="link"`. A reference to a person or a source keeps its dotted underline
 * (`decoration-dotted`); `link-lint-allow` and a reason opt out.
 */
export function handMadeLinks(path: string, source: string): Finding[] {
  const out: Finding[] = []
  for (const m of source.matchAll(/<button\b/g)) {
    const start = m.index ?? 0
    const tag = source.slice(start, tagEnd(source, start))
    if (tag.includes('link-lint-allow')) continue
    const line = source.slice(0, start).split('\n').length
    if (source.split('\n')[line - 1].includes('link-lint-allow')) continue
    for (const value of classTokens(tag.replace(/\n/g, ' '))) {
      const tokens = value.split(/\s+/)
      if (tokens.includes('underline') && !tokens.some((tk) => /^decoration-(?:dotted|\()/.test(tk))) out.push({ path, line, text: value.trim() })
    }
  }
  return out
}

export const format = (f: Finding) => `${f.path}:${f.line}: ${f.text}`
