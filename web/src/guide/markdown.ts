// The Guide in the workbench (OpenSpec change design-guide D1): each page renders its
// Markdown from docs/, so the text has one source. This drops the front matter and points
// links at the Guide page that shows the file, or at the file on GitHub.

const REPO = 'https://github.com/OpenTodoApp/opentodo/blob/main/docs/'

/** docs/ file → the Guide page that renders it (its docs entry id). */
const PAGES: Record<string, string> = {
  'design-system.md': 'guide-design-system--docs',
  'interface-guide.md': 'guide-interface-guide--docs',
  'design-patterns.md': 'guide-patterns--docs',
  'design-decisions.md': 'guide-decisions--docs',
}

function target(href: string): string {
  if (/^[a-z]+:/i.test(href) || href.startsWith('#')) return href
  const [path, anchor] = href.split('#')
  // A page under docs/contributing/ links up with ../; the Guide's pages are named from docs/.
  const file = path.replace(/^\.\.\//, '')
  const page = PAGES[file]
  if (page) return `./?path=/docs/${page}${anchor ? `#${anchor}` : ''}`
  return REPO + href.replace(/^\.\.\//, '')
}

/** The Markdown of a docs/ page as the Guide shows it. */
export function guidePage(raw: string): string {
  return raw
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .replace(/\]\(([^)\s]+)\)/g, (_, href: string) => `](${target(href)})`)
}

/** One `## ` section of a docs/ page, heading included. */
export function guideSection(raw: string, heading: string): string {
  const page = guidePage(raw)
  const start = page.indexOf(`\n## ${heading}\n`)
  if (start < 0) throw new Error(`no section "${heading}"`)
  const end = page.indexOf('\n## ', start + 1)
  return page.slice(start + 1, end < 0 ? undefined : end)
}

/** Links leave the docs frame: the Guide's own pages and GitHub open in the whole window. */
export const guideOptions = {
  overrides: {
    a: { props: { target: '_top' } },
  },
}
