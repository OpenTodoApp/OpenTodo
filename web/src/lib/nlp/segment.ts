// Segmenters for languages written without spaces (GitHub issue #3288): loaded on demand,
// only for people whose quick-add languages include one, so nobody else downloads them.
import { resettable } from '../moduleState'
import type { Token } from './tokenize'
import type { SegmentContext } from './zh'

type Segmenter = (tokens: readonly Token[], ctx: SegmentContext) => Token[]

let chinese: Segmenter | null = null
let loading: Promise<void> | null = null
resettable('chineseSegmenter', () => { chinese = null; loading = null })

/** Load the Chinese segmenter once; quick add reads Chinese from the next keystroke on. */
export function loadChinese(): Promise<void> {
  loading ??= import('./zh').then((m) => { chinese = m.segmentChinese })
  return loading
}

/** The segmenter for the languages, or null while none applies or it is still loading. */
export function segmenterFor(languages: readonly string[]): Segmenter | null {
  if (!languages.includes('zh')) return null
  if (!chinese) void loadChinese()
  return chinese
}
