// The words for a task that waits on someone outside the app (OpenSpec change
// people-outside-the-app, design D3): the name and how long, as rows, the task
// panel and Waiting say it. "3d" is the deadline countdown's unit.
import { t } from './i18n'
import { waitingDays, waitingOn } from './people'
import type { Task } from './types'

type Waiting = Pick<Task, 'waiting_on' | 'waiting_since' | '_e2ee'>

/** How long, short: "today" on the first day, then "3d". */
export function waitingFor(task: Waiting, today: string): string {
  const days = waitingDays(task, today)
  return days > 0 ? t('{days}d', { days }) : t('today')
}

/** "Marco · 3d"; null when the task waits on nobody outside the app. */
export function waitingWords(task: Waiting, today: string): string | null {
  const name = waitingOn(task)
  return name ? `${name} · ${waitingFor(task, today)}` : null
}

/** The task panel's Who part: "waiting on Marco · 3d", beside "waits for …" of a blocked task. */
export function waitingPart(task: Waiting, today: string): string | null {
  const name = waitingOn(task)
  return name ? t('Waiting on {name} · {time}', { name, time: waitingFor(task, today) }) : null
}

/** What a screen reader says: "Waiting on Marco for 3 days" or "Waiting on Marco since today". */
export function waitingLabel(task: Waiting, today: string): string | null {
  const name = waitingOn(task)
  if (!name) return null
  const days = waitingDays(task, today)
  return days > 0 ? t('{n, plural, one {Waiting on {name} for # day} other {Waiting on {name} for # days}}', { n: days, name }) : t('Waiting on {name} since today', { name })
}
