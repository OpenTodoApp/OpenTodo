// The colour to draw on a map canvas that a CSS filter recolours (locations-map D6): in
// dark mode the canvas is shown through invert, hue-rotate, saturate, brightness and
// contrast, so a reminder circle drawn in the accent would come out another colour. Each
// of those filter functions is an affine map of the sRGB channels (Filter Effects 1,
// "Filter Functions"); their composition is inverted, so the circle reads as the accent
// pin beside it. The filter is read from the canvas, so index.css stays its only source.

type Vec = [number, number, number]
type Mat = [Vec, Vec, Vec]
interface Affine { m: Mat; b: Vec }

const ID: Mat = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]

function mul(a: Mat, b: Mat): Mat {
  return a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j])) as Mat
}
const apply = (m: Mat, v: Vec): Vec => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) as Vec
const diag = (k: number): Mat => [[k, 0, 0], [0, k, 0], [0, 0, k]]

function hueRotate(deg: number): Mat {
  const r = (deg * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return [
    [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928],
    [0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283],
    [0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072],
  ]
}

function saturate(k: number): Mat {
  return [
    [0.213 + 0.787 * k, 0.715 - 0.715 * k, 0.072 - 0.072 * k],
    [0.213 - 0.213 * k, 0.715 + 0.285 * k, 0.072 - 0.072 * k],
    [0.213 - 0.213 * k, 0.715 - 0.715 * k, 0.072 + 0.928 * k],
  ]
}

/** One filter function as an affine map; null for one this does not model (then nothing is compensated). */
function step(fn: string, arg: string): Affine | null {
  const n = parseFloat(arg)
  const v = arg.trim().endsWith('%') ? n / 100 : n
  const zero: Vec = [0, 0, 0]
  switch (fn) {
    case 'invert': return { m: diag(1 - 2 * v), b: [v, v, v] }
    case 'hue-rotate': return { m: hueRotate(arg.includes('turn') ? n * 360 : arg.includes('rad') ? (n * 180) / Math.PI : n), b: zero }
    case 'saturate': return { m: saturate(v), b: zero }
    case 'brightness': return { m: diag(v), b: zero }
    case 'contrast': return { m: diag(v), b: [0.5 - 0.5 * v, 0.5 - 0.5 * v, 0.5 - 0.5 * v] }
    default: return null
  }
}

/** A computed `filter` value as one affine map, or null for none or an unknown function. */
export function filterAffine(filter: string): Affine | null {
  if (!filter || filter === 'none') return null
  let out: Affine = { m: ID, b: [0, 0, 0] }
  for (const [, fn, arg] of filter.matchAll(/([a-z-]+)\(([^)]*)\)/g)) {
    const f = step(fn, arg)
    if (!f) return null
    // Later functions apply to the result of earlier ones: x -> f.m (out.m x + out.b) + f.b.
    const b = apply(f.m, out.b)
    out = { m: mul(f.m, out.m), b: [b[0] + f.b[0], b[1] + f.b[1], b[2] + f.b[2]] }
  }
  return out
}

function invert(m: Mat): Mat | null {
  const [[a, b, c], [d, e, f], [g, h, i]] = m
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  if (Math.abs(det) < 1e-9) return null
  const k = 1 / det
  return [
    [(e * i - f * h) * k, (c * h - b * i) * k, (b * f - c * e) * k],
    [(f * g - d * i) * k, (a * i - c * g) * k, (c * d - a * f) * k],
    [(d * h - e * g) * k, (b * g - a * h) * k, (a * e - b * d) * k],
  ]
}

const hex = (v: Vec) => '#' + v.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join('')

/** The colour that `filter` turns into `target` (both sRGB hex); `target` itself without a filter. */
export function throughFilter(target: string, filter: string): string {
  const f = filterAffine(filter)
  const inv = f && invert(f.m)
  if (!inv) return target
  const t: Vec = [1, 3, 5].map((i) => parseInt(target.slice(i, i + 2), 16) / 255) as Vec
  return hex(apply(inv, [t[0] - f.b[0], t[1] - f.b[1], t[2] - f.b[2]]))
}

/** Applies `filter` to a colour, as the browser does (for tests and checks). */
export function applyFilter(colour: string, filter: string): string {
  const f = filterAffine(filter)
  if (!f) return colour
  const c: Vec = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255) as Vec
  const r = apply(f.m, c)
  return hex([r[0] + f.b[0], r[1] + f.b[1], r[2] + f.b[2]])
}
