// The command bar's entities (tasks, projects, labels, views, Settings) from local
// rows, shared by the bar and by PaletteWarmer, which prepares their search text
// before the bar first opens (list-rendering-at-scale D6).
import { useMemo } from 'react'
import { usePersonRows, useWorkspaceState } from '../../lib/localData'
import { usePeopleEnabled } from '../../lib/peoplePrefs'
import type { Label, Project, Task, User, View } from '../../lib/types'
import { Partition, type WorkspaceState } from '../../lib/workspaces'
import { prepareCached } from '../../ui'
import { workspaceLabel } from '../workspaceNav'
import { labelOf, secondaryOf, type Entry } from './entries'
import { buildEntries, type IndexSource } from './index'

/** The workspace a task or project lives in, named in All workspaces or when it is not the current one (workspaces); undefined with one workspace. */
export function elsewhereOf(state: WorkspaceState, everyProject: readonly Project[], everyTask: readonly Task[]): IndexSource['elsewhere'] {
  if (state.list.length <= 1) return undefined
  const p = new Partition(state.defaultId, state.list.map((w) => w.id), everyProject as Project[], everyTask as Task[])
  const here = p.own(state.current)
  const names = new Map(state.list.map((w) => [w.id, workspaceLabel(w.name, w.default)]))
  return (kind: 'task' | 'project', row: { id: string }) => {
    const ws = kind === 'task' ? p.taskRow(row as Task) : p.project(row.id)
    // In All workspaces every result names its workspace (all-workspaces D7).
    return ws === here && !state.all ? undefined : names.get(ws)
  }
}

export function usePaletteEntities(user: User | null, today: string, projects: Project[], labels: Label[], views: View[], tasks: Task[]): Entry[] {
  const workspaceState = useWorkspaceState()
  const people = usePersonRows(usePeopleEnabled())
  // The current workspace's tasks and projects only, every shown workspace's in All workspaces,
  // where each result names its workspace (workspace-search-scope, GitHub issue #3209).
  const elsewhere = useMemo(() => (workspaceState.all ? elsewhereOf(workspaceState, projects, tasks) : undefined), [workspaceState, projects, tasks])
  // The entities do not follow the text typed (ctx does): built once per data change,
  // so the combobox folds their text once (performance-10k).
  return useMemo(() => buildEntries({ tasks, projects, labels, views, people, user, today, elsewhere }),
    [tasks, projects, labels, views, people, user, today, elsewhere])
}

/** Folds an entry's text as the bar's combobox does (label; secondary text and keywords), into the shared cache. */
export function prepareEntry(e: Entry): void {
  prepareCached(labelOf(e), [secondaryOf(e, false), e.keywords].filter(Boolean).join(' '))
}
