// What a note's preview leaves out (OpenSpec change notes-atlas, design D5): formulas and
// diagrams only read drawn, so their source (`\text{total} = 4 \times`) is not shown in a
// list row or a card. Search keeps them (stripMarkdown).
const DRAWN_FENCE = /^ {0,3}(`{3,}|~{3,})\s*(math|mermaid)\b[^\n]*\n[\s\S]*?(?:^ {0,3}\1[ \t]*$|(?![\s\S]))/gm
const DISPLAY_MATH = /\$\$[\s\S]*?\$\$/g

export function withoutDrawn(md: string): string {
  return md.includes('```') || md.includes('~~~') || md.includes('$$') ? md.replace(DRAWN_FENCE, '').replace(DISPLAY_MATH, '') : md
}
