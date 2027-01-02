#!/usr/bin/env node
// Asks the maintainer for a release's tag, on the pull request that brought the release to
// main (.github/workflows/tag-reminder.yml, RELEASING.md section 2). Says nothing when the
// push did not bring a new version in CHANGELOG.md. Needs the commit before the push.
// Environment: GH_TOKEN (pull-requests: write), GITHUB_REPOSITORY, GITHUB_SHA, MAINTAINER.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { ROOT } from '../deploy/common.mjs'

/** The newest version in CHANGELOG.md, a release candidate included. */
export function newestVersion(changelog) {
  return /^## \[(\d+\.\d+\.\d+(?:-rc\.\d+)?)\]/m.exec(changelog)?.[1] ?? null
}

/** The version a push brought: the newest one, when the changelog before the push did not have it. */
export function newVersion(before, after) {
  const version = newestVersion(after)
  return version && !before.includes(`\n## [${version}]`) ? version : null
}

/** The commit to tag: the pull request's head when a merge commit brought it to main as it was tested, else the push. */
export function commitToTag(pushed, parents, head) {
  return parents.includes(head) ? head : pushed
}

export function reminder({ version, commit, maintainer, repo }) {
  return `@${maintainer} ${version} is on main and waits for its tag:

\`\`\`bash
git fetch origin main
git tag -a v${version} -m "OpenTodo ${version}" ${commit}
git push origin v${version}
\`\`\`

Then approve the signatures in [the tag's run](https://github.com/${repo}/actions/workflows/ci.yml?query=branch%3Av${version}).
`
}

function main({ GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, MAINTAINER: maintainer }) {
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).trim()
  const api = (...args) => JSON.parse(execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }))
  const version = newVersion(git('show', `${sha}^:CHANGELOG.md`), git('show', `${sha}:CHANGELOG.md`))
  if (!version) return 'no new version in CHANGELOG.md'
  const pr = api(`repos/${repo}/commits/${sha}/pulls`).find((p) => p.merged_at && p.base.ref === 'main')
  if (!pr) return `${sha} came with no pull request`
  const parents = git('show', '--no-patch', '--format=%P', sha).split(' ')
  const body = reminder({ version, commit: commitToTag(sha, parents, pr.head.sha), maintainer, repo })
  return `asked on ${api('-X', 'POST', `repos/${repo}/issues/${pr.number}/comments`, '-f', `body=${body}`).html_url}`
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(main(process.env))
