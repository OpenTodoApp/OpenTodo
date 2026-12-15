import type { Meta, StoryObj } from '@storybook/react-vite'
import { groupRuns } from '../../lib/activityRuns'
import type { ActivityEvent, ActivityKind } from '../../lib/types'
import type { ActivityRun } from '../../lib/activityRuns'
import { RunItem } from './ActivityTab'

// The task's activity runs, as the timeline draws them among the comments (OpenSpec change task-detail-redesign, D6; task-panel-timeline D1): a
// single event, a grouped run, a pending run and a compact comment line (a comment the timeline does not show as a thread).
const meta: Meta = { title: 'Screens/Task/Activity' }
export default meta

const NOW = Date.UTC(2025, 9, 14, 12)
const MIN = 60_000
let n = 0
const ev = (kind: ActivityKind, actor: string, ago: number, changes: { field: string; from?: unknown; to?: unknown }[] = [], entityId = 't1'): ActivityEvent =>
  ({ id: `s${++n}`, kind, actor, entity: kind.startsWith('comment') ? 'comment' : 'task', entityId, taskId: 't1', ts: NOW - ago, opIds: [`sop${n}`], changes: changes.map((c) => ({ from: null, to: null, ...c })) })

const pendingRun = ev('edited', 'u-ada', 2 * MIN, [{ field: 'labels', from: [], to: ['l1'] }])
const events = [
  pendingRun,
  ev('commented', 'u-bob', 40 * MIN, [], 'c1'),
  ev('edited', 'u-ada', 3 * 60 * MIN, [{ field: 'priority', from: 4, to: 1 }]),
  ev('rescheduled', 'u-ada', 3 * 60 * MIN + 2 * MIN, [{ field: 'due', from: null, to: { date: '2025-10-20' } }]),
  ev('edited', 'u-ada', 3 * 60 * MIN + 4 * MIN, [{ field: 'title', from: 'Kickoff', to: 'Kick-off meeting' }]),
  ev('assigned', 'u-bob', 26 * 60 * MIN, [{ field: 'assignee_id', from: null, to: 'u-ada' }]),
]
const names: Record<string, string> = { 'u-ada': 'You', 'u-bob': 'Bob Okafor' }

/** Runs as the timeline lists them, oldest first. */
function RunList({ runs }: { runs: ActivityRun[] }) {
  return (
    <ol className="max-w-md space-y-4" aria-label="Activity">
      {[...runs].reverse().map((r) => <li key={r.id}><RunItem run={r} name={(id) => names[id] ?? 'Someone'} project={(id) => (id ? 'Work' : 'Inbox')} onOpenComment={() => {}} now={NOW} /></li>)}
    </ol>
  )
}

export const Runs: StoryObj = {
  render: () => <RunList runs={groupRuns(events, { pending: new Set(pendingRun.opIds) })} />,
}
