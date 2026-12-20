// A line diff for note versions (OpenSpec change note-versions, design D2): the lines
// two texts share, and the ones only the old or only the new has, in reading order.
// Longest common subsequence over lines; the common head and tail are matched first,
// so an edit in the middle of a long note stays cheap. Past MAX_CELLS of table the
// middle is shown as removed then added.

export type DiffLine = { kind: 'same' | 'add' | 'del'; text: string }

const MAX_CELLS = 4_000_000

export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.split('\n')
  const b = after.split('\n')
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head++
  let tail = 0
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  const out: DiffLine[] = a.slice(0, head).map((text) => ({ kind: 'same', text }))
  const x = a.slice(head, a.length - tail)
  const y = b.slice(head, b.length - tail)
  if (x.length * y.length > MAX_CELLS) {
    out.push(...x.map((text) => ({ kind: 'del' as const, text })), ...y.map((text) => ({ kind: 'add' as const, text })))
  } else {
    // lcs[i][j]: the common length of x[i..] and y[j..].
    const w = y.length + 1
    const lcs = new Uint32Array((x.length + 1) * w)
    for (let i = x.length - 1; i >= 0; i--) {
      for (let j = y.length - 1; j >= 0; j--) {
        lcs[i * w + j] = x[i] === y[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1])
      }
    }
    let i = 0
    let j = 0
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { out.push({ kind: 'same', text: x[i] }); i++; j++ }
      // A removed line goes before the line that replaces it.
      else if (i < x.length && (j === y.length || lcs[(i + 1) * w + j] >= lcs[i * w + j + 1])) out.push({ kind: 'del', text: x[i++] })
      else out.push({ kind: 'add', text: y[j++] })
    }
  }
  out.push(...a.slice(a.length - tail).map((text) => ({ kind: 'same' as const, text })))
  return out
}
