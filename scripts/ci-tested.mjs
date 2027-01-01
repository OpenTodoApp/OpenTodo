#!/usr/bin/env node
// Tells whether another CI run already tested exactly these files, so the tests need not run
// again (OpenSpec ci-tested-files). Used by the "Changed paths" job of ci.yml; any doubt,
// error or missing answer means "no", and every test runs.
//
//   node scripts/ci-tested.mjs            writes `tested=true|false` to $GITHUB_OUTPUT
//   node scripts/ci-tested.mjs --latest   for people: main's newest green full run, and what
//                                         main changed since (RELEASING.md section 1)
//
// What counts, for the commit of this run:
//   - a full CI run (nightly, or by hand without a base) of this repository, on a commit with
//     the same Git tree: every file the same, the workflow and the tests included;
//   - on a push to main, also the run of the pull request that brought the commit, when the
//     pull request's branch already held all of main, so that run tested the merged files.
// The run must have ended green and recently, with every job named in TESTS successful. What a
// release ships is never taken from it: the tag builds, scans and signs everything itself.
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const WORKFLOW = '.github/workflows/ci.yml'

/** The jobs of ci.yml that `tested` skips, and how their names start in a run. */
export const TESTS = {
  web: 'Web (',
  'web-scale': 'Web scale tests',
  server: 'Server (',
  layout: 'Layout check (',
  'a11y-screens': 'Accessibility (',
  'docs-site': 'Docs website (',
  'ui-storybook': 'UI check (workbench build',
  'ui-a11y': 'UI check (workbench a11y',
  'ui-visual': 'UI check (visual',
  android: 'Android app (test',
  ios: 'iOS (build',
}
/** A job only a full run has: a run by hand with a base skips it. */
const FULL = 'Linux packages ('

/** How old the run may be, in hours. The nightly tests the same files again after a day. */
export const MAX_AGE = { tag: 72, main: 24, schedule: 20 }

const hoursOld = (run, now) => (now - Date.parse(run.created_at)) / 36e5

/** A green run of this workflow, started in this repository, with the same files. */
export function sameFiles(run, { repo, tree, now, hours }) {
  return run.status === 'completed' && run.conclusion === 'success' && run.path?.split('@')[0] === WORKFLOW
    && run.head_repository?.full_name === repo && run.head_commit?.tree_id === tree
    && hoursOld(run, now) >= 0 && hoursOld(run, now) <= hours
}

/** True when every test ran in full and passed. */
export function testedEverything(jobs) {
  const passed = (prefix) => {
    const legs = jobs.filter((j) => j.name.startsWith(prefix))
    return legs.length > 0 && legs.every((j) => j.conclusion === 'success')
  }
  return [...Object.values(TESTS), FULL, 'CI result'].every(passed)
}

/** True when a pull request's run passed: what it skipped, its path filter skips on main too. */
export function pullRequestPassed(jobs) {
  const result = jobs.filter((j) => j.name === 'CI result')
  return result.length === 1 && result[0].conclusion === 'success'
    && jobs.every((j) => j.conclusion === 'success' || j.conclusion === 'skipped')
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const api = (path) => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 256 << 20, stdio: ['ignore', 'pipe', 'inherit'] }))
const jobsOfRun = (repo, run) => {
  const answer = api(`repos/${repo}/actions/runs/${run.id}/jobs?filter=latest&per_page=100`)
  if (answer.total_count > answer.jobs.length) throw new Error(`run ${run.id} has more jobs than one page`)
  return answer.jobs
}

/** The full runs of the last days, newest first. */
function fullRuns(repo, query = '') {
  return ['schedule', 'workflow_dispatch']
    .flatMap((event) => api(`repos/${repo}/actions/workflows/ci.yml/runs?event=${event}&status=success&per_page=50${query}`).workflow_runs)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
}

export function findRun({ repo, event, ref, before, now = Date.now() }) {
  const kind = event === 'schedule' ? 'schedule' : event !== 'push' ? null : ref.startsWith('refs/tags/v') ? 'tag' : ref === 'refs/heads/main' ? 'main' : null
  if (!kind) return null
  const same = { repo, tree: git('rev-parse', 'HEAD^{tree}'), now, hours: MAX_AGE[kind] }
  const full = fullRuns(repo).find((run) => sameFiles(run, same) && testedEverything(jobsOfRun(repo, run)))
  if (full || kind !== 'main') return full ?? null

  const pr = api(`repos/${repo}/commits/${git('rev-parse', 'HEAD')}/pulls`).find((p) => p.merged_at && p.base.ref === 'main' && p.head.repo?.full_name === repo)
  if (!pr) return null
  git('fetch', '--quiet', '--no-tags', 'origin', `refs/pull/${pr.number}/head`)
  // The run tested the branch merged onto main as it was then. Only a branch that already held
  // the commit main was on gives that merge the files of the branch itself.
  git('merge-base', '--is-ancestor', before, pr.head.sha)
  return api(`repos/${repo}/actions/workflows/ci.yml/runs?event=pull_request&head_sha=${pr.head.sha}&per_page=10`).workflow_runs
    .find((run) => sameFiles(run, same) && pullRequestPassed(jobsOfRun(repo, run))) ?? null
}

function latest(repo) {
  const run = fullRuns(repo, '&branch=main').find((r) => testedEverything(jobsOfRun(repo, r)))
  if (!run) return 'main has no green full run among the last ones: do not start a release from it.'
  git('fetch', '--quiet', '--no-tags', 'origin', 'main')
  const since = git('log', '--oneline', '--first-parent', `${run.head_sha}..origin/main`)
  return `Newest green full run of main: ${run.head_sha.slice(0, 10)}, ${run.created_at}\n${run.html_url}\n`
    + (since ? `Merged since, not tested in full:\n${since}` : 'main has not moved since.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repo = process.env.GITHUB_REPOSITORY ?? 'OpenTodoApp/OpenTodo'
  if (process.argv[2] === '--latest') console.log(latest(repo))
  else {
    let run = null
    try {
      run = findRun({ repo, event: process.env.EVENT, ref: process.env.REF, before: process.env.BEFORE })
    } catch (err) {
      console.log(`No answer, so every test runs: ${err.message.split('\n')[0]}`)
    }
    console.log(run ? `These exact files passed in ${run.html_url}: the tests do not run again.` : 'No recent green run tested these exact files: every test runs.')
    if (run && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `These exact files passed in ${run.html_url} (${run.created_at}): the tests did not run again.\n`)
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `tested=${Boolean(run)}\n`)
  }
}
