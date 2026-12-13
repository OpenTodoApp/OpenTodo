// Nearby (OpenSpec change notes-assistant, D4): the notes that share the most
// distinctive words with a note, on the device, without the assistant. A word is a
// run of letters or digits of four or more characters after normalising; a shared
// word weighs log(N / df), and only words found in at most a fifth of the notes count.
import { normalizeText, stripMarkdown } from './noteSearch'

export interface NearbyInput {
  id: string
  title: string
  description: string
  deleted_at: number | null
  template?: boolean
  shelved_at?: number | null
}

export interface NearbyHit { id: string; words: string[]; score: number }

const WORD = /[\p{L}\p{N}]{4,}/gu

/** The distinct words of a note. */
export function wordsOf(n: Pick<NearbyInput, 'title' | 'description'>): Set<string> {
  return new Set(normalizeText(`${n.title} ${stripMarkdown(n.description)}`).match(WORD) ?? [])
}

export interface NearbyIndex { words: Map<string, Set<string>>; df: Map<string, number>; n: number }

/** The live notes' words and how many notes hold each: built once per snapshot of the notes. */
export function nearbyIndex(notes: readonly NearbyInput[]): NearbyIndex {
  const words = new Map<string, Set<string>>()
  const df = new Map<string, number>()
  for (const note of notes) {
    if (note.deleted_at || note.template || note.shelved_at) continue
    const w = wordsOf(note)
    words.set(note.id, w)
    for (const x of w) df.set(x, (df.get(x) ?? 0) + 1)
  }
  return { words, df, n: words.size }
}

/** Up to `max` notes nearest to `id`, best first; each shares at least two distinctive words. */
export function nearbyNotes(index: NearbyIndex, id: string, max = 3): NearbyHit[] {
  const own = index.words.get(id)
  if (!own || index.n < 3) return []
  const common = Math.max(2, Math.floor(index.n / 5))
  const distinctive = [...own].filter((w) => { const d = index.df.get(w) ?? 0; return d >= 2 && d <= common })
  if (distinctive.length < 2) return []
  const hits: NearbyHit[] = []
  for (const [other, words] of index.words) {
    if (other === id) continue
    const shared = distinctive.filter((w) => words.has(w))
    if (shared.length < 2) continue
    const score = shared.reduce((s, w) => s + Math.log(index.n / index.df.get(w)!), 0)
    hits.push({ id: other, words: shared.sort((a, b) => index.df.get(a)! - index.df.get(b)! || (a < b ? -1 : 1)), score })
  }
  return hits.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1)).slice(0, max)
}
