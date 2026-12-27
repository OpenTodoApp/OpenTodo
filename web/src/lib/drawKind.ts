// Which code blocks are drawn (OpenSpec change note-math-diagrams, D1): a module of its
// own so rendered Markdown can ask without loading the drawing code (lib/drawCode).

export type DrawKind = 'math' | 'diagram'

const KINDS: Record<string, DrawKind> = { math: 'math', latex: 'math', tex: 'math', mermaid: 'diagram' }

/** What a code block's language draws, or null for ordinary code. */
export function drawKind(lang: string | null | undefined): DrawKind | null {
  return KINDS[(lang ?? '').trim().toLowerCase()] ?? null
}
