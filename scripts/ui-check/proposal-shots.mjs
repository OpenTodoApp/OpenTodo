// Shots of a design proposal (OpenSpec design-system "Design proposals before code";
// docs/contributing/design-workbench.md "Proposing a design"): every story under Proposals/<NAME> from the
// static workbench build, at 1280 and 390 px, light and dark, for the maintainer to choose from.
//
//   make proposal-shots NAME=<change>     (builds the workbench first)
//   cd web && npm run build-storybook && NAME=<change> node ../scripts/ui-check/proposal-shots.mjs
//
// Env: NAME (the proposal, as in its title: Proposals/<NAME>), STORYBOOK_DIR (default
// web/storybook-static), OUT (default shots/proposals/<NAME>), CHROMIUM_PATH.
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { indexEntries, loadPlaywright, serveStatic, storyPath, waitForStory, watchStory } from './serve.mjs'

const repo = fileURLToPath(new URL('../../', import.meta.url))
const name = process.env.NAME
if (!name) throw new Error('NAME=<change> names the proposal (Proposals/<change> in the workbench)')
const root = process.env.STORYBOOK_DIR ?? `${repo}web/storybook-static`
const out = process.env.OUT ?? `${repo}shots/proposals/${name}`
const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const entries = Object.values(await indexEntries(root))
const stories = entries.filter((e) => e.type === 'story' && e.id.startsWith(`proposals-${slug}--`))
if (stories.length === 0) {
  const known = [...new Set(entries.filter((e) => e.id.startsWith('proposals-')).map((e) => e.title))]
  throw new Error(`no stories under Proposals/${name}; the workbench has: ${known.join(', ') || 'none'}`)
}

mkdirSync(out, { recursive: true })
const { chromium } = await loadPlaywright()
const server = await serveStatic(root)
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
try {
  for (const story of stories) {
    const id = story.id.split('--')[1]
    for (const width of [1280, 390]) {
      for (const theme of ['light', 'dark']) {
        const page = await browser.newPage({ viewport: { width, height: 800 }, deviceScaleFactor: 2 })
        await watchStory(page)
        await page.goto(server.url + storyPath(story.id, `theme:${theme};viewport:${width === 390 ? 'phone' : 'desktop'}`))
        await waitForStory(page)
        const file = `${out}/${id}-${width}-${theme}.png`
        // The story's own frame, not the empty canvas under it; an open overlay is fixed to the viewport.
        const overlay = await page.locator('[data-overlay]').count()
        await (overlay ? page.screenshot({ path: file }) : page.locator('#storybook-root').screenshot({ path: file }))
        console.log(file.replace(repo, ''))
        await page.close()
      }
    }
  }
} finally {
  await browser.close()
  server.close()
}
