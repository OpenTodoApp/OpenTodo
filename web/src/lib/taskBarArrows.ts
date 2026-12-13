// The previous and next task in a phone task page's bar (OpenSpec change phone-task-bar-arrows, D1):
// off by default, so the bar holds Back and the menu alone (phone-calm D2); a choice of this device.
import { setMeta } from './db'
import { useMeta } from './localData'

/** Device meta key: true while this device puts the arrows in the bar. */
export const TASK_BAR_ARROWS_KEY = 'task.barArrows'

/** Whether the arrows are in the bar on this device, and turning them on or off. */
export function useTaskBarArrows(): [boolean, (on: boolean) => void] {
  return [useMeta<unknown>(TASK_BAR_ARROWS_KEY, false) === true, setTaskBarArrows]
}

function setTaskBarArrows(on: boolean): void {
  void setMeta(TASK_BAR_ARROWS_KEY, on)
}
