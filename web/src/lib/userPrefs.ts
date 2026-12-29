// The user's date and time preferences (OpenSpec `date-time-preferences`, design D1):
// one synced `user_prefs` row with the id "me" in the personal scope. Written
// through ops like any other data, so a change works offline, reaches the user's
// other devices and converges per field by last-writer-wins.
import { db } from './db'
import { mutate } from './ops'
import { formatDefaultReminder, MAX_DEFAULT_OFFSET } from './defaultReminder'
import { SHIPPED } from '../locales'
import type { DateFormatPref, LanguagePref, TimeFormatPref, UserPrefs, WeekStartPref } from './types'

export const USER_PREFS_ID = 'me'

export const DATE_FORMATS: readonly DateFormatPref[] = ['system', 'day-month', 'day-month-dots', 'month-day', 'iso']
export const TIME_FORMATS: readonly TimeFormatPref[] = ['system', '12h', '24h']
export const WEEK_STARTS: readonly WeekStartPref[] = ['system', 'mon', 'sun', 'sat']

export type DateTimePrefs = Pick<UserPrefs, 'date_format' | 'time_format' | 'week_start'>

const pick = <T extends string>(allowed: readonly T[], v: unknown): T => (allowed.includes(v as T) ? (v as T) : ('system' as T))

/** Reads a stored row; a missing row or an unknown value (from a newer client) means 'system'. The row itself is not changed. */
export function readUserPrefs(row: Partial<UserPrefs> | null | undefined): DateTimePrefs {
  return {
    date_format: pick(DATE_FORMATS, row?.date_format),
    time_format: pick(TIME_FORMATS, row?.time_format),
    week_start: pick(WEEK_STARTS, row?.week_start),
  }
}

/** The day starts the Settings panel offers (day-boundary D7): whole hours from midnight to 06:00. */
export const DAY_STARTS = ['00:00', '01:00', '02:00', '03:00', '04:00', '05:00', '06:00'] as const
export type DayStartPref = (typeof DAY_STARTS)[number]

/**
 * The stored day start as minutes after midnight (day-boundary D1): `HH:MM` from
 * 00:00 to 06:00, minutes allowed (a newer client may write `03:30`); an empty,
 * malformed or out-of-range value (`09:00`, `4am`) reads as 0, midnight. The row
 * itself is not changed.
 */
export function readDayStart(row: Partial<UserPrefs> | null | undefined): number {
  const m = /^(\d{2}):([0-5]\d)$/.exec(typeof row?.day_start === 'string' ? row.day_start : '')
  if (!m) return 0
  const minutes = Number(m[1]) * 60 + Number(m[2])
  return minutes <= 360 ? minutes : 0
}

/**
 * Interface language values (app-localization D1): 'system' and the shipped
 * language codes. Derived from the shipped list, so a language added to
 * `web/src/locales/index.ts` can always be chosen and kept in Settings.
 */
export const LANGUAGES: readonly LanguagePref[] = ['system', ...SHIPPED.map((l) => l.code)]

/** The stored interface language; a missing row or a code this build does not ship reads as 'system', without rewriting the row. */
export function readLanguage(row: Partial<UserPrefs> | null | undefined): LanguagePref {
  return pick(LANGUAGES, row?.language)
}

type SettablePrefs = DateTimePrefs & { language: LanguagePref; day_start: DayStartPref }

/** Changes one preference through the op log (offline-safe). */
export function setUserPref<K extends keyof SettablePrefs>(field: K, value: SettablePrefs[K]): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { [field]: value })
}

/** The first-run card (OpenSpec change ux-overhaul, first-run): shown until the account marks it done on any device. */
export function firstRunDone(row: Partial<UserPrefs> | null | undefined): boolean {
  return row?.first_run === 'done'
}

/** Marks the first run finished or skipped; an ordinary op, so it syncs to the account's other devices. */
export function setFirstRunDone(): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { first_run: 'done' })
}

/** Marks the welcome note seen (welcome-note); the first-run setup writes it on finishing (full-page-setup D5). */
export function setWelcomeSeen(): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { welcome: 'seen' })
}

/** The first-day checklist (OpenSpec change moments-and-onboarding, D5): its sidebar entry was hidden on any device. */
export function startChecklistHidden(row: Partial<UserPrefs> | null | undefined): boolean {
  return row?.start_checklist === 'hidden'
}

/** Hides the first-day checklist's sidebar entry; an ordinary op, so no device of the account shows it again. */
export function hideStartChecklist(): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { start_checklist: 'hidden' })
}

/** The day pages' briefing (OpenSpec change briefing-links, D4): hidden on any device of the account. */
export function briefingHidden(row: Partial<UserPrefs> | null | undefined): boolean {
  return row?.briefing === 'hidden'
}

/** Shows or hides the briefing on Today and Upcoming; an ordinary op, so it syncs to the account's other devices. */
export function setBriefingShown(shown: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { briefing: shown ? 'shown' : 'hidden' })
}

/** Today's agenda of calendar events (OpenSpec change today-agenda, D1): off unless the account chose "shown". */
export function todayEventsShown(row: Partial<UserPrefs> | null | undefined): boolean {
  return row?.today_events === 'shown'
}

/** Shows or hides the calendar events on Today; an ordinary op, so it works offline and syncs to the account's other devices. */
export function setTodayEventsShown(shown: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { today_events: shown ? 'shown' : 'hidden' })
}

/** The personal lists show tasks assigned to others (others-tasks-toggle D1): only while the account chose "all". */
export function othersTasksShown(row: Partial<UserPrefs> | null | undefined): boolean {
  return row?.today_assignees === 'all'
}

/** Shows or hides tasks assigned to others in the personal lists; an ordinary op, so it works offline and syncs. */
export function setOthersTasksShown(shown: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { today_assignees: shown ? 'all' : 'mine' })
}

/** Keeps or completes a parent's open subtasks when it is completed (keep-open-subtasks D1); an ordinary op, so it works offline and syncs. */
export function setKeepOpenSubtasks(keep: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { complete_subtasks: keep ? 'keep' : '' })
}

/** Completes a parent with its last open subtask, or offers it (#3731); an ordinary op, so it works offline and syncs. */
export function setCompleteParentWithLast(on: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { complete_parent: on ? 'auto' : '' })
}

/** Upcoming's calendar events (today-agenda): off unless the account chose "shown". */
export function upcomingEventsShown(row: Partial<UserPrefs> | null | undefined): boolean {
  return row?.upcoming_events === 'shown'
}

/** Shows or hides the calendar events on Upcoming; an ordinary op, so it works offline and syncs. */
export function setUpcomingEventsShown(shown: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { upcoming_events: shown ? 'shown' : 'hidden' })
}

/** Upcoming starts with Today's groups (OpenSpec change upcoming-start-with-today, D1): off unless the account chose "on". */
export function upcomingStartsWithToday(row: Partial<UserPrefs> | null | undefined): boolean {
  return row?.upcoming_today === 'on'
}

/** Turns Start with Today on or off for the account: one synced op, offline included. */
export function setUpcomingStartsWithToday(on: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { upcoming_today: on ? 'on' : 'off' })
}

/** How a task opens from a list (OpenSpec change task-side-panel, D1): its page, or a side panel beside the list. */
export type TaskOpenPref = 'page' | 'panel' | 'dialog'

/**
 * The stored choice. Empty reads as 'panel', the default (calm-precise-desktop D6); an unknown
 * value (a newer client) reads as 'page'. Neither rewrites the row.
 */
export function readTaskOpen(row: Partial<UserPrefs> | null | undefined): TaskOpenPref {
  const v = row?.task_open
  return !v ? 'panel' : v === 'panel' || v === 'dialog' ? v : 'page'
}

/** Chooses how tasks open; an ordinary op, so it works offline and reaches the account's other devices. */
export function setTaskOpen(value: TaskOpenPref): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { task_open: value })
}

/** Where new tasks are added from a list's quick add (OpenSpec change add-position, D1). */
export type AddPositionPref = 'bottom' | 'top'

/** The stored choice; empty or unknown (a newer client) reads as 'bottom' without rewriting the row. */
export function readAddPosition(row: Partial<UserPrefs> | null | undefined): AddPositionPref {
  return row?.add_position === 'top' ? 'top' : 'bottom'
}

/** Chooses where new tasks go; an ordinary op, so it works offline and reaches the account's other devices. */
export function setAddPosition(value: AddPositionPref): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { add_position: value })
}

/** The account's choice read at the moment of an add (one keyed read), for the list entry points (add-position D3). */
export async function preferredPlacement(): Promise<AddPositionPref> {
  return readAddPosition(await db.userPrefs.get(USER_PREFS_ID))
}

/** The two default reminders (OpenSpec change default-reminders, D1); empty, malformed or out of range reads as none. */
export { readDefaultReminders, type DefaultReminders } from './defaultReminder'

/** Sets one default reminder (minutes from the due time, null for none); an ordinary op, so it works offline and syncs. */
export function setDefaultReminder(kind: 'timed' | 'dated', minutes: number | null): Promise<void> {
  if (minutes !== null && (!Number.isInteger(minutes) || Math.abs(minutes) > MAX_DEFAULT_OFFSET)) return Promise.reject(new Error('reminder offset out of range'))
  return mutate('user_prefs', USER_PREFS_ID, { [kind === 'timed' ? 'reminder_default_timed' : 'reminder_default_dated']: formatDefaultReminder(minutes) })
}

/**
 * The Formatting button (OpenSpec change notes-toolbar-desktop, design D4): whether
 * notes and the comment composer offer the Formatting toggle on a computer. Only
 * "off" hides it; an empty or unknown value reads as on and is kept.
 */
export function formattingButtonOn(prefs: Partial<UserPrefs> | null | undefined): boolean {
  return prefs?.formatting_toggle !== 'off'
}

/** Whether Unlinked mentions show below Linked references (GitHub issue #2246); on unless "off". */
export function unlinkedMentionsOn(prefs: Partial<UserPrefs> | null | undefined): boolean {
  return prefs?.unlinked_mentions !== 'off'
}

/** Shows or hides Unlinked mentions for the account: one synced op, offline included. */
export function setUnlinkedMentions(on: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { unlinked_mentions: on ? 'on' : 'off' })
}

/** Turns the Formatting button on or off for the account: one synced op, offline included. */
export function setFormattingButton(on: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { formatting_toggle: on ? 'on' : 'off' })
}
