// Formulas and diagrams in notes (OpenSpec change note-math-diagrams, design D1, D3):
// a fenced block whose language is math, latex or tex is drawn with KaTeX, one whose
// language is mermaid with Mermaid. Both libraries are dynamic imports, loaded the
// first time a block needs them, so the first load does not grow. Neither makes a
// network request: KaTeX's fonts are bundled and served by the app, and Mermaid
// runs with its strict security level (its own DOMPurify pass, no click handlers,
// no HTML labels).
import { effectiveSide } from './appearance'
import type { DrawKind } from './drawKind'

export { drawKind, type DrawKind } from './drawKind'

/** The result of drawing: the drawing's markup, or the failure. */
export type Drawn = { ok: true; html: string } | { ok: false }

/** The side the app shows now, for the diagram's colours. */
function side(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light'
  const mode = document.documentElement.getAttribute('data-theme')
  return effectiveSide(mode === 'light' || mode === 'dark' ? mode : 'system')
}

let katexStyles: Promise<unknown> | null = null

type Purify = (typeof import('dompurify'))['default']
let purifyReady: Promise<Purify> | null = null

/** Drawn CSS that can fetch nothing: only url(#…), a reference inside the drawing, stays. */
export function inertCss(css: string): string {
  // Escapes go first (\75rl( is url( to a browser). A function left open ends with the text,
  // as a browser reads it, and what is taken out leaves a space, so its two sides never join.
  return css
    .replaceAll('\\', '')
    .replace(/@import[^;]*;?/gi, ' ')
    .replace(/(?:-webkit-)?image-set\([^)]*\)?/gi, 'none')
    .replace(/url\(\s*(?!['"]?#)[^)]*\)?/gi, 'none')
}

/**
 * The drawing's markup with nothing active left: no script, event handler, frame,
 * form, link or outside resource. SVG, MathML and plain HTML stay, since KaTeX
 * writes HTML and some diagrams draw their labels as HTML inside the SVG.
 * Loaded with the drawing libraries, never on first load.
 */
async function clean(html: string, kind: DrawKind): Promise<string> {
  purifyReady ??= import('dompurify').then(({ default: purify }) => {
    // CSS can still fetch: an url() that is not a reference inside the drawing
    // (Mermaid's url(#arrowhead)), @import and image-set() become nothing.
    // Any attribute: SVG's fill, stroke, filter or mask take url() too.
    purify.addHook('uponSanitizeAttribute', (_node, data) => {
      data.attrValue = inertCss(data.attrValue)
    })
    purify.addHook('uponSanitizeElement', (node, data) => {
      if (data.tagName === 'style' && node.textContent) node.textContent = inertCss(node.textContent)
    })
    return purify
  })
  const purify = await purifyReady
  return purify.sanitize(html, {
    USE_PROFILES: { html: true, mathMl: true, svg: true, svgFilters: true },
    FORBID_TAGS: ['a', 'img', 'image', 'use', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'link', 'meta', 'base', 'script', 'audio', 'video'],
    FORBID_ATTR: ['href', 'xlink:href', 'action', 'formaction', 'srcset', 'src', 'poster'],
    ADD_TAGS: kind === 'diagram' ? ['semantics', 'annotation', 'style', 'foreignObject'] : ['semantics', 'annotation'],
    ADD_ATTR: ['role'],
    // HTML inside an SVG only within foreignObject, where Mermaid puts it.
    HTML_INTEGRATION_POINTS: { foreignobject: true },
  })
}

/** A display formula, drawn by KaTeX. Untrusted commands (\href, \url, \includegraphics…) stay off. */
export async function drawMath(source: string): Promise<Drawn> {
  katexStyles ??= import('katex/dist/katex.min.css')
  const [{ default: katex }] = await Promise.all([import('katex'), katexStyles])
  try {
    const html = katex.renderToString(source, { displayMode: true, throwOnError: true, trust: false, strict: 'ignore', output: 'htmlAndMathml', maxSize: 50, maxExpand: 500 })
    return { ok: true, html: await clean(html, 'math') }
  } catch {
    return { ok: false }
  }
}

type Mermaid = (typeof import('mermaid'))['default']
let mermaidReady: Promise<Mermaid> | null = null
let mermaidSide: 'light' | 'dark' | null = null
let diagramSeq = 0

/**
 * A design token of the app as #rrggbb: Mermaid computes its shades from hex or rgb
 * colours and cannot read the oklch() the app's tokens are written in, so the browser
 * paints the token on a 1-pixel canvas and the pixel is read back.
 */
function tokenHex(name: string, fallback: string): string {
  try {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    if (!value || !ctx) return fallback
    ctx.fillStyle = fallback
    ctx.fillStyle = value
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
  } catch {
    return fallback
  }
}

/** Mermaid's colours from the app's tokens, so a diagram looks like the rest of the note. */
function diagramColours(dark: boolean): Record<string, string> {
  const text = tokenHex('--ot-text', dark ? '#eef1f7' : '#16181d')
  const box = tokenHex('--ot-surface', dark ? '#111830' : '#ffffff')
  const soft = tokenHex('--ot-sunken', dark ? '#0e1428' : '#f1f2f5')
  const line = tokenHex('--ot-line-strong', dark ? '#2b3656' : '#d7dae0')
  const muted = tokenHex('--ot-muted', dark ? '#a3abc2' : '#5b6270')
  return {
    darkMode: String(dark), background: soft, fontFamily: 'inherit', fontSize: '14px',
    primaryColor: box, primaryTextColor: text, primaryBorderColor: line, lineColor: muted,
    secondaryColor: soft, tertiaryColor: soft, textColor: text, mainBkg: box, nodeBorder: line,
    clusterBkg: soft, clusterBorder: line, edgeLabelBackground: soft, titleColor: text,
    actorBkg: box, actorBorder: line, actorTextColor: text, signalColor: muted, signalTextColor: text,
    noteBkgColor: soft, noteBorderColor: line, noteTextColor: text,
  }
}

async function loadMermaid(): Promise<Mermaid> {
  mermaidReady ??= import('mermaid').then((m) => m.default)
  const mermaid = await mermaidReady
  const now = side()
  if (mermaidSide !== now) {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      // A diagram's own %%{init}%% line cannot change these, so its look and
      // its CSS come from here only.
      secure: ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize', 'suppressErrorRendering', 'maxEdges', 'theme', 'themeCSS', 'themeVariables', 'fontFamily', 'altFontFamily', 'htmlLabels', 'flowchart', 'look', 'darkMode', 'handDrawnSeed'],
      theme: 'base',
      fontFamily: 'inherit',
      htmlLabels: false,
      flowchart: { htmlLabels: false },
      themeVariables: diagramColours(now === 'dark'),
    })
    mermaidSide = now
  }
  return mermaid
}

/** A diagram, drawn by Mermaid as SVG markup. */
export async function drawDiagram(source: string): Promise<Drawn> {
  const mermaid = await loadMermaid()
  const id = `ot-diagram-${++diagramSeq}`
  try {
    if (!(await mermaid.parse(source, { suppressErrors: true }))) return { ok: false }
    const { svg } = await mermaid.render(id, source)
    return { ok: true, html: await clean(svg, 'diagram') }
  } catch {
    return { ok: false }
  } finally {
    // Mermaid leaves its scratch element behind when a render fails.
    document.getElementById(`d${id}`)?.remove()
  }
}

/** Draws a block of the given kind. */
export function drawCode(kind: DrawKind, source: string): Promise<Drawn> {
  return kind === 'math' ? drawMath(source) : drawDiagram(source)
}
