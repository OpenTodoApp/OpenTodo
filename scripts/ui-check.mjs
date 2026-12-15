// Design-system check (OpenSpec change ui-primitives, design D10), run by
// `make check`:
//   1. every component file in web/src/ui and web/src/phone has a sibling *.stories.tsx,
//      and every `UI/` story meta names its `component:` so the page has a props table
//      (design-system-consolidation D2),
//   2. no emoji or Unicode glyph is used as an icon in web/src/app and web/src/phone (use <Icon>),
//   3. no user-facing text in web/src/app, web/src/phone and web/src/ui bypasses the message layer
//      (OpenSpec change app-localization, design D8; scripts/i18n/untranslated.mjs,
//      exceptions in scripts/i18n/allow.txt),
//   4. "Learn more" is rendered only by the LearnMore element (settings-refresh D2),
//   5. no screen in web/src/app renders a raw radio input: use RadioGroup from web/src/ui
//      (OpenSpec change settings-foundation, design D7; files still being moved are in
//      RAW_RADIO_ALLOWED and leave it as they move),
//   6. a priority level is named only through web/src/lib/priority.ts (OpenSpec change
//      priority-names, design D3): no raw "Priority {n}" message elsewhere, so a renamed
//      level reads the same on every screen.
//   7. layout classes name the start and end of the line, not left and right (OpenSpec
//      change arabic-rtl, design D3): `ms-2`, `ps-4`, `inset-s-0`, `text-start`,
//      `border-e`, `rounded-s-control`. A box placed by screen coordinates keeps
//      `left-0` with a `// physical: <reason>` comment on the line or the line above;
//      a centring `left-1/2` is fine.
// A glyph counts as an icon when it stands alone in a string or JSX text, starts or
// ends a label ("✓ Complete", "Next ›"), or is a trigger=/icon= prop. Typography
// inside copy ("Settings → Integrations", "2 × 3") is fine.
//
//   node scripts/ui-check.mjs            (exit 1 with file:line for each problem)
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { untranslated } from './i18n/untranslated.mjs'

const repo = fileURLToPath(new URL('..', import.meta.url))
const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n)
  return statSync(p).isDirectory() ? walk(p) : [p]
})

export const GLYPHS = '⋯✕×▸▾›‹←→✓✔↻↳⏰☰○↶⌄▦≡↑↓⇧★☆✎✗'
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u
const G = `[${GLYPHS}]`
const ICON_PATTERNS = [
  new RegExp(`(['"\`])\\s*${G}+\\s*\\1`), // a string that is only glyphs: '✓', "⋯"
  new RegExp(`>\\s*${G}+\\s*<`), // JSX text that is only glyphs: >✕<
  new RegExp(`>\\s*${G}\\s+[\\p{L}{]`, 'u'), // a label starting with a glyph: >✓ Complete<
  new RegExp(`[\\p{L}}]\\s+${G}\\s*<`, 'u'), // a label ending with a glyph: Next ›<
  new RegExp(`(?:trigger|icon)=\\{?\\s*(['"\`])[^'"\`]*${G}`), // trigger="⋯"
  new RegExp(`(['"\`])${G}\\s+[\\p{L}]`, 'u'), // a string starting with a glyph: '✓ Done'
]

export function iconProblems(file, text) {
  const out = []
  text.split('\n').forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '').replace(/\/\*.*?\*\//g, '')
    // A separator joined into text ("Work › Q3 plan") is typography.
    const typography = /\.join\(\s*(['"`])\s*\S\s*\1\s*\)/.test(code)
    if (EMOJI.test(code) || (!typography && ICON_PATTERNS.some((re) => re.test(code)))) out.push(`${file}:${i + 1}: ${line.trim().slice(0, 120)}`)
  })
  return out
}

// A due's wall time joined into text ("`${due.time}`", "{task.due.time}") skips the
// user's time format and the viewer's zone (OpenSpec change ux-feedback-2, D3): go
// through formatDueLong/describeDue/formatTime in lib/dates.ts instead.
const RAW_DUE_TIME = [
  /\$\{[^}]*\bdue\??\.time\b[^}]*\}/, // a template literal: `${task.due.time}`
  />\s*\{\s*[\w.?]*\bdue\??\.time\s*\}/, // JSX text: >{task.due.time}<
  /\+\s*[\w.?]*\bdue\??\.time\b|\bdue\??\.time\s*\+/, // string concatenation
]

export function rawDueTimeProblems(file, text) {
  const out = []
  text.split('\n').forEach((line, i) => {
    // A due time given to formatTime, or only tested (`due.time ?`, `due.time &&`), is not raw text.
    const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '')
      .replace(/formatTime\(\s*[\w.?]*\bdue\??\.time\b/g, 'formatTime(t').replace(/\bdue\??\.time\s*(\?(?!\.)|&&)/g, 'cond $1')
    if (RAW_DUE_TIME.some((re) => re.test(code))) out.push(`${file}:${i + 1}: raw due time in text (use formatDueLong or formatTime): ${line.trim().slice(0, 100)}`)
  })
  return out
}

// "Learn more" (OpenSpec change settings-refresh, design D2; settings-navigation
// "Learn more links") comes only from the LearnMore element, which points like a link.
export function learnMoreProblems(file, text) {
  if (file.endsWith('web/src/ui/LearnMore.tsx')) return []
  const out = []
  text.split('\n').forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '')
    if (/t\(\s*['"]Learn more['"]\s*\)|>\s*Learn more\s*</.test(code)) out.push(`${file}:${i + 1}: "Learn more" outside the LearnMore element: ${line.trim().slice(0, 100)}`)
  })
  return out
}

// Raw radio inputs (OpenSpec change settings-foundation, design D7; design-system
// "Form controls"): a screen chooses one of several options with RadioGroup, whose
// mark takes the accent and whose group carries its label. The files below still
// render their own and are moved one by one; the list only shrinks.
export const RAW_RADIO_ALLOWED = new Set([
  'web/src/app/NewBoardDialog.tsx',
  'web/src/app/task-detail/TaskPageDialog.tsx',
])

export function rawRadioProblems(file, text) {
  if (RAW_RADIO_ALLOWED.has(file)) return []
  const out = []
  text.split('\n').forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '')
    if (/<input\b[^>]*\btype=(?:"radio"|'radio'|\{\s*['"]radio['"]\s*\})/.test(code)) out.push(`${file}:${i + 1}: a raw radio input (use RadioGroup from web/src/ui)`)
  })
  return out
}

// A level's name (OpenSpec change priority-names, design D3): the raw message
// "Priority {n}" (any one placeholder) is used only by lib/priority.ts, whose
// priorityName, priorityShort and priorityAccessibleName read the person's names.
export const PRIORITY_NAME_HELPER = 'web/src/lib/priority.ts'

export function rawPriorityNameProblems(file, text) {
  if (file === PRIORITY_NAME_HELPER) return []
  const out = []
  text.split('\n').forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '')
    if (/\b(?:t|msg)\(\s*(['"`])Priority \{\w+\}\1/.test(code)) out.push(`${file}:${i + 1}: a raw "Priority {n}" message (use priorityName from lib/priority.ts)`)
  })
  return out
}

// Illustrations (OpenSpec change inbox-means-unplaced, design D9; design-system
// "Illustrations") use the design tokens only: no hard-coded colour, no raster or
// external image, no text, no gradient or filter, and at most 4 KB per file.
export const ILLUSTRATION_MAX_BYTES = 4096
const ILLUSTRATION_RULES = [
  [/#[0-9a-fA-F]{3,8}\b/, 'a hard-coded hex colour (use a token: currentColor or var(--color-…))'],
  [/\brgba?\(|\bhsla?\(|\boklch\(/, 'a hard-coded colour function (use a token)'],
  [/<image\b|xlinkHref|xlink:href|\bhref=|\.png\b|\.jpe?g\b|\.webp\b|data:image/, 'a raster or external image'],
  [/<text\b|<tspan\b/, 'text inside the drawing (the message belongs beside it)'],
  [/Gradient\b|<filter\b|<feDropShadow\b/, 'a gradient, filter or shadow'],
]

// illustrations-v2: two stroke weights (the main line and the fine detail line), shape
// fills from three surface tokens only, and at most one accent shape per drawing.
export const ILLUSTRATION_STROKES = ['1.75', '1']
const ILLUSTRATION_FILLS = ['none', 'var(--color-surface)', 'var(--color-sunken)', 'var(--color-accent)']

export function illustrationProblems(file, text) {
  const out = []
  if (Buffer.byteLength(text, 'utf8') > ILLUSTRATION_MAX_BYTES) out.push(`${file}: over ${ILLUSTRATION_MAX_BYTES} bytes`)
  let accents = 0
  text.split('\n').forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '')
    for (const [re, what] of ILLUSTRATION_RULES) if (re.test(code)) out.push(`${file}:${i + 1}: ${what}`)
    for (const [, w] of code.matchAll(/strokeWidth="([^"]*)"/g)) {
      if (!ILLUSTRATION_STROKES.includes(w)) out.push(`${file}:${i + 1}: stroke width ${w} (use ${ILLUSTRATION_STROKES.join(' or ')})`)
    }
    for (const [, f] of code.matchAll(/\bfill="([^"]*)"/g)) {
      if (!ILLUSTRATION_FILLS.includes(f)) out.push(`${file}:${i + 1}: fill ${f} (use the surface, the sunken surface or the accent)`)
      if (f === 'var(--color-accent)') accents++
    }
  })
  if (accents > 1) out.push(`${file}: ${accents} accent shapes (at most one)`)
  return out
}

// Physical direction utilities (rule 7): the ones with a logical twin in Tailwind.
// A line is split into class tokens and each token's utility (the part after its
// variants) is tested whole, so no pattern has to skip variants by backtracking.
const PHYSICAL = new RegExp('^(?:' +
  String.raw`(?:ml|mr|pl|pr|scroll-ml|scroll-mr|scroll-pl|scroll-pr|left|right)-(?:\d+(?:\.\d+)?(?:\/\d+)?|px|auto|full|safe|\[[^\]\s]+\]|\([^)\s]+\))` +
  String.raw`|border-[lr](?:-[\w\[\]().%/-]+)?|rounded-(?:tl|tr|bl|br|l|r)(?:-[\w\[\]()-]+)?|text-(?:left|right)` +
  String.raw`|float-(?:left|right)|clear-(?:left|right)|origin-(?:left|right|top-left|top-right|bottom-left|bottom-right)` +
  String.raw`|bg-(?:linear|gradient)-to-(?:l|r|tl|tr|bl|br)|object-(?:left|right)(?:-top|-bottom)?|bg-(?:left|right)(?:-top|-bottom)?` +
  ')$')
// A horizontal translate moves the same way in both directions: it needs an `rtl:` twin
// on the line, or it is a centring `-translate-x-1/2` with `left-1/2`.
const TRANSLATE_X = /^translate-x-[\w.[\]/()-]+$/
// Inline styles with a physical side.
const STYLE_SIDE = /\b(left|right|marginLeft|marginRight|paddingLeft|paddingRight)\s*:\s*[^,}\s]|\btextAlign\s*:\s*['"](?:left|right)['"]/
// `// physical: <reason>` on a line, or on the line above, keeps it physical; the reason is required.
const PHYSICAL_NOTE = /(?:\/\/|\/\*)\s*physical:\s*[^\s*/]/
// Files drawn from coordinates and kept left to right as a whole (arabic-rtl D8). Only these
// may say `// physical-file: <reason>` near the top; a shared component never may.
export const PHYSICAL_FILES = new Set([
  'web/src/app/TimelineView.tsx',
  'web/src/app/review/charts.tsx',
  'web/src/app/assistant/blocks/FreeTimeBlock.tsx',
  'web/src/app/assistant/blocks/TimelineBlock.tsx',
])

/** A class token's variants and utility (after its last colon outside brackets, without `!` or a leading `-`). */
function utilityOf(token) {
  const variants = []
  let depth = 0
  let from = 0
  for (let i = 0; i < token.length; i++) {
    const c = token[i]
    if (c === '[' || c === '(') depth++
    else if ((c === ']' || c === ')') && depth > 0) depth--
    else if (c === ':' && depth === 0) { variants.push(token.slice(from, i)); from = i + 1 }
  }
  let u = token.slice(from)
  if (u.startsWith('!')) u = u.slice(1)
  if (u.endsWith('!')) u = u.slice(0, -1)
  const negative = u.startsWith('-')
  return { utility: negative ? u.slice(1) : u, negative, variants }
}

export function physicalDirectionProblems(file, text) {
  const out = []
  const lines = text.split('\n')
  const head = lines.slice(0, 40).find((l) => /^\/\/ physical-file:/.test(l))
  if (head) {
    const reason = head.replace(/^\/\/ physical-file:/, '').trim()
    if (file.startsWith('web/src/ui/')) out.push(`${file}: \`// physical-file:\` is not allowed in a shared component; mark each line with \`// physical: <reason>\``)
    else if (!PHYSICAL_FILES.has(file)) out.push(`${file}: \`// physical-file:\` is only for the files listed in PHYSICAL_FILES (scripts/ui-check.mjs); mark each line with \`// physical: <reason>\``)
    else if (!reason) out.push(`${file}: \`// physical-file:\` needs a reason`)
    else return out
  }
  const hint = 'use its start/end twin (ms, me, ps, pe, inset-s, inset-e, text-start, border-s, rounded-s, ps-safe) so right to left mirrors'
  lines.forEach((line, i) => {
    if (PHYSICAL_NOTE.test(line) || PHYSICAL_NOTE.test(lines[i - 1] ?? '')) return
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return
    const moving = []
    const twins = []
    for (const token of line.split(/[\s"'`{};$]/)) {
      if (!token) continue
      const { utility, negative, variants } = utilityOf(token)
      if (PHYSICAL.test(utility)) {
        if (/^(left|right)-1\/2$/.test(utility)) continue
        out.push(`${file}:${i + 1}: \`${utility}\` is a physical direction; ${hint}`)
      } else if (TRANSLATE_X.test(utility) && utility !== 'translate-x-0' && !(negative && utility === 'translate-x-1/2')) {
        // A translate's twin is an `rtl:` translate with the same variants, or narrower ones
        // (`-translate-x-full max-md:rtl:translate-x-full` where `md:` already resets it).
        const rest = variants.filter((v) => v !== 'rtl' && v !== 'ltr')
        if (variants.length !== rest.length) twins.push(rest)
        else moving.push({ token, rest })
      }
    }
    const alone = moving.find((m) => !twins.some((t) => m.rest.every((v) => t.includes(v))))
    if (alone) {
      out.push(`${file}:${i + 1}: \`${alone.token}\` moves the same way right to left; add its \`rtl:\` translate twin, or say \`// physical: <reason>\``)
    }
    if (/style=\{\{|style:\s*\{/.test(line)) {
      const m = line.match(STYLE_SIDE)
      if (m) out.push(`${file}:${i + 1}: inline style \`${m[0].trim()}\` is a physical side; use insetInlineStart/End, marginInline*, paddingInline*, textAlign 'start'/'end', or say \`// physical: <reason>\``)
    }
  })
  return out
}

/**
 * The component files under `dir` that no sibling stories file imports. The shared
 * primitives (web/src/ui) and the phone UI (web/src/phone, phone-ui-trial D7) are
 * built in the workbench, so each of their components has a story.
 */
export function storyProblemsIn(dir) {
  return walk(dir)
    .filter((f) => f.endsWith('.tsx') && !/\.(stories|test)\.tsx$/.test(f) && !/test-utils|\/tokens\/|\/stories\//.test(f))
    .filter((f) => /export (default )?(function|const) [A-Z]/.test(readFileSync(f, 'utf8')))
    .filter((f) => {
      const dir = dirname(f)
      const stem = basename(f, '.tsx')
      const siblings = readdirSync(dir).filter((n) => n.endsWith('.stories.tsx'))
      const covers = (s) => readFileSync(join(dir, s), 'utf8').includes(`from './${stem}'`)
      return !siblings.some(covers)
    })
    .map((f) => `${relative(repo, f)}: no stories file imports this component`)
}

/**
 * The `UI/` story metas under `dir` that do not name their component: without
 * `component:` Storybook draws no props table (design-system-consolidation D2).
 * Foundations, the Guide and the Introduction document tokens and words, not a component.
 */
export function metaProblemsIn(dir) {
  return walk(dir)
    .filter((f) => f.endsWith('.stories.tsx'))
    .filter((f) => {
      const meta = readFileSync(f, 'utf8').match(/const meta\b[^=]*=\s*\{([\s\S]*?)\n\}|const meta\b[^=]*=\s*\{(.*)\}/)
      const body = meta ? (meta[1] ?? meta[2]) : ''
      return /title:\s*'UI\//.test(body) && !/\bcomponent:/.test(body)
    })
    .map((f) => `${relative(repo, f)}: a UI story meta names no component (add component: for the props table)`)
}

function storyProblems() {
  return [...storyProblemsIn(join(repo, 'web/src/ui')), ...storyProblemsIn(join(repo, 'web/src/phone')), ...metaProblemsIn(join(repo, 'web/src/ui'))]
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  // The screens: the desktop ones and the phone UI's (phone-ui-trial D7).
  const app = join(repo, 'web/src/app')
  const screens = () => [...walk(app), ...walk(join(repo, 'web/src/phone'))]
  const problems = [
    ...storyProblems(),
    ...screens().filter((f) => f.endsWith('.tsx') && !/\.test\.tsx$/.test(f))
      .flatMap((f) => iconProblems(relative(repo, f), readFileSync(f, 'utf8'))),
    ...[...screens(), ...walk(join(repo, 'web/src/ui'))].filter((f) => /\.tsx?$/.test(f) && !/\.(test|stories)\.tsx?$/.test(f))
      .flatMap((f) => rawDueTimeProblems(relative(repo, f), readFileSync(f, 'utf8'))),
    ...[...screens(), ...walk(join(repo, 'web/src/ui'))].filter((f) => /\.tsx?$/.test(f) && !/\.(test|stories)\.tsx?$/.test(f))
      .flatMap((f) => learnMoreProblems(relative(repo, f), readFileSync(f, 'utf8'))),
    ...screens().filter((f) => f.endsWith('.tsx') && !/\.(test|stories)\.tsx$/.test(f))
      .flatMap((f) => rawRadioProblems(relative(repo, f), readFileSync(f, 'utf8'))),
    ...[...screens(), ...walk(join(repo, 'web/src/lib')), ...walk(join(repo, 'web/src/ui'))].filter((f) => /\.tsx?$/.test(f) && !/\.(test|stories)\.tsx?$/.test(f))
      .flatMap((f) => rawPriorityNameProblems(relative(repo, f), readFileSync(f, 'utf8'))),
    ...[...screens(), ...walk(join(repo, 'web/src/lib')), ...walk(join(repo, 'web/src/ui'))].filter((f) => /\.tsx?$/.test(f) && !/\.(test|stories)\.tsx?$/.test(f) && !/\/icons\//.test(f))
      .flatMap((f) => physicalDirectionProblems(relative(repo, f), readFileSync(f, 'utf8'))),
    ...walk(join(repo, 'web/src/ui/illustrations')).filter((f) => f.endsWith('.tsx') && !/\.(test|stories)\.tsx$/.test(f))
      .flatMap((f) => illustrationProblems(relative(repo, f), readFileSync(f, 'utf8'))),
    ...untranslated().map((p) => `${p} (untranslated: wrap it in t() or add it to scripts/i18n/allow.txt)`),
  ]
  if (problems.length) {
    console.error(`ui-check: ${problems.length} problem(s)\n${problems.map((p) => `  - ${p}`).join('\n')}`)
    process.exit(1)
  }
  console.log('ui-check: ok')
}
