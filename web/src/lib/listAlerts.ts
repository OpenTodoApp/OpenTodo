// "Notify me of changes" for a shared list (OpenSpec change shared-list-alerts, D1):
// a personal preference of the project, in the user's own project_prefs row, so it
// syncs to their devices, works offline and never reaches other members. The server
// reads it to tell the user when someone else changes the list.
import { mutate } from './ops'

export function setNotifyChanges(projectId: string, on: boolean): Promise<void> {
  return mutate('project_prefs', projectId, { notify_changes: on })
}
