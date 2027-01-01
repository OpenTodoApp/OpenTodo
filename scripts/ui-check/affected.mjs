#!/usr/bin/env node
// Which stories a pull request can change (OpenSpec ci-shorter-pr D1): the built workbench's
// module graph, walked from each changed file up to the story files that import it. The
// merge queue and the nightly compare all of them.
//
//   git diff --name-only … | node scripts/ui-check/affected.mjs <storybook-static>
//
// The folder holds index.json and preview-stats.json (`storybook build --stats-json`).
// Prints `stories` (`all`, `none` or ids for ONLY) and `shards` for $GITHUB_OUTPUT. When in
// doubt it says all: a story missed here is compared only after the pull request.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { visualStoryIds } from './serve.mjs'

const repo = join(dirname(fileURLToPath(import.meta.url)), '../..')

/** Every story depends on these, or how is not in the graph (a web worker's file). */
const EVERY = /^(web\/(\.storybook\/|public\/|index\.html$|package(-lock)?\.json$|vite\.config\.ts$)|scripts\/ui-check\/|scripts\/ci-changes\.sh$|\.github\/workflows\/ci\.yml$|\.playwright-version$)|^web\/.*\.worker\.ts$/
/** Tests, their data and the translators' source list never reach a story. */
const NEVER = /\.test\.tsx?$|\.vectors\.json$|^web\/src\/locales\/messages\.json$/
/** The in-app help is built from these into a file git ignores. */
const HELP = /^(docs\/.*\.md|web\/scripts\/docs\/.*)$/
const CATALOG = /^web\/src\/locales\/([\w-]+)\.json$/
const BASELINE = /^web\/src\/ui\/__screenshots__\/(.+)--(?:light|dark)-\d+\.png$/

/** The ids of the visual stories `files` can change, or null for all of them. */
export function affectedStories(files, { stats, entries, source }) {
  const visual = visualStoryIds(entries)
  // Module ids are relative to web/, some with a query (`?raw`).
  const importers = new Map()
  for (const m of stats.modules) {
    const id = m.id.replace(/\?.*$/, '')
    importers.set(id, [...(importers.get(id) ?? []), ...m.reasons.map((r) => r.moduleName.replace(/\?.*$/, ''))])
  }
  const byFile = Map.groupBy(visual, (id) => entries[id].importPath)
  const found = new Set()
  const seen = new Set()
  for (const file of files.some((f) => HELP.test(f)) ? [...files, 'web/src/generated/help.json'] : files) {
    if (EVERY.test(file)) return null
    if (NEVER.test(file)) continue
    const baseline = file.match(BASELINE)
    if (baseline) { found.add(baseline[1]); continue }
    // The preview can load every catalog, but a story is in English unless it names its language.
    const language = file.match(CATALOG)?.[1]
    if (language) {
      for (const [path, ids] of byFile) if (source(path).includes(`locale: '${language}'`)) ids.forEach((id) => found.add(id))
      continue
    }
    const start = file.startsWith('web/') ? `./${file.slice(4)}` : `./../${file}`
    if (!importers.has(start)) {
      // Code no story imports changes none; what else is under src (a deleted picture) might.
      if (file.startsWith('web/src/') && !file.endsWith('/help.json') && !/\.(tsx?|mdx)$/.test(file)) return null
      continue
    }
    const queue = [start]
    while (queue.length) {
      const id = queue.pop()
      if (seen.has(id)) continue
      seen.add(id)
      // The preview wraps every story.
      if (id.startsWith('./.storybook/')) return null
      byFile.get(id)?.forEach((s) => found.add(s))
      queue.push(...(importers.get(id) ?? []))
    }
  }
  return visual.filter((id) => found.has(id))
}

/** About 300 stories take a runner five and a half minutes. */
export const shardsFor = (count) => Array.from({ length: Math.min(3, Math.max(1, Math.ceil(count / 300))) }, (_, i) => i + 1)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2]
  const json = (name) => JSON.parse(readFileSync(join(root, name), 'utf8'))
  const { entries } = json('index.json')
  const ids = affectedStories(readFileSync(0, 'utf8').split('\n').filter(Boolean), {
    stats: json('preview-stats.json'), entries, source: (path) => readFileSync(join(repo, 'web', path), 'utf8'),
  })
  const all = visualStoryIds(entries).length
  console.error(`${ids?.length ?? all} of ${all} stories to compare`)
  console.log(`stories=${ids ? ids.join(',') || 'none' : 'all'}`)
  console.log(`shards=${JSON.stringify(shardsFor(ids?.length ?? all))}`)
}
