// Settings → General → Tasks (OpenSpec changes keep-open-subtasks, design D1, and
// complete-parent-with-last-subtask): what completing a parent does to its open
// subtasks, and whether completing the last open subtask completes its parent. Each
// is one synced user_prefs field, written as one op.
import { useUserPrefsRow } from '../lib/localData'
import { cardCopy, rowCopy } from '../lib/settingsCopy'
import { completesParentWithLast, keepsOpenSubtasks } from '../lib/subtasks'
import { setCompleteParentWithLast, setKeepOpenSubtasks } from '../lib/userPrefs'
import { SettingRow, SettingsSection, Switch } from '../ui'
import { act } from './actionError'

export function TasksSection() {
  const prefs = useUserPrefsRow()
  return <TasksView complete={!keepsOpenSubtasks(prefs)} onChange={(on) => act(setKeepOpenSubtasks(!on))}
    completeParent={completesParentWithLast(prefs)} onCompleteParent={(on) => act(setCompleteParentWithLast(on))} />
}

/** Presentational part of the card, rendered without data for tests and stories. */
export function TasksView({ complete, onChange, completeParent = false, onCompleteParent = () => {} }: {
  complete: boolean
  onChange: (complete: boolean) => void
  completeParent?: boolean
  onCompleteParent?: (on: boolean) => void
}) {
  const row = rowCopy('tasks', 'completeSubtasks')
  const parent = rowCopy('tasks', 'completeParent')
  return (
    <SettingsSection {...cardCopy('tasks')} testId="tasks-settings">
      <SettingRow id="tasks-complete-subtasks" label={row.label} htmlFor="tasks-complete-subtasks-switch"
        control={<Switch id="tasks-complete-subtasks-switch" checked={complete} onChange={onChange} label={row.label} hideLabel />} />
      <SettingRow id="tasks-complete-parent" label={parent.label} htmlFor="tasks-complete-parent-switch"
        control={<Switch id="tasks-complete-parent-switch" checked={completeParent} onChange={onCompleteParent} label={parent.label} hideLabel />} />
    </SettingsSection>
  )
}
