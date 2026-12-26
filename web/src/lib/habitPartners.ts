// Habit partners on the device (OpenSpec change habit-partners): who sees one of my
// habits, whose habits I see, and the cheers between us. Server state, never ops: the
// last answer is kept in the device's meta table and read offline; every change needs
// a connection and answers with the whole list.
import { useLiveQuery } from 'dexie-react-hooks'
import { api } from './api'
import { db, localEpoch, setMeta } from './db'
import { getDemo } from './demoState'
import { resettable } from './moduleState'
import type { DayState } from './habits'
import type { Task } from './types'

export type HabitPartnerMode = 'watch' | 'together'

/** A cheer, a wave, or a note that opens after `after_days` more kept days. */
export interface HabitMessage { kind: 'cheer' | 'wave' | 'sealed'; text?: string; after_days?: number }

/** What a tap sends: the message itself, never an icon. A wave is a kind of its own, shown by its hand. */
export const QUICK_CHEERS = ['👏', '🔥', '💪', '❤️', '🎉']
export const WAVE = '👋'

export interface HabitCheer {
  id: string
  kind: HabitMessage['kind']
  mine: boolean
  /** Empty while a sealed note its reader may not open yet is closed. */
  text: string
  open: boolean
  /** Kept days until a closed note opens; 0 when they cannot be counted. */
  opens_in: number
  thanked: boolean
  created_at: number
}

/** The other person's habit, as the server computes it for a partner. */
export interface SharedHabit {
  title: string
  color: string
  rule: string
  target?: number
  period?: 'week' | 'month'
  streak: number
  kept_days: number
  today: string
  today_state: DayState
  days: { date: string; state: DayState }[]
}

export interface HabitPartner {
  id: string
  mode: HabitPartnerMode
  /** sent: they have not answered; received: I may answer. */
  status: 'sent' | 'received' | 'active'
  person: { id?: string; name?: string; email?: string; avatar_version?: number }
  /** My own habit, null when I only watch. */
  habit_id: string | null
  invited: { title: string; rule: string; target?: number; period?: 'week' | 'month'; color: string } | null
  /** Their habit, null when they do none here or there is nothing to show. */
  habit: SharedHabit | null
  days_together: number
  waved_today: boolean
  cheers: HabitCheer[]
}

export interface HabitPartners { partners: HabitPartner[] }

const KEY = 'habitPartners'

/** Runs a request and keeps its list, unless the account changed meanwhile. */
async function keep(request: () => Promise<HabitPartners>): Promise<void> {
  const epoch = localEpoch()
  const { partners } = await request()
  if (Array.isArray(partners) && localEpoch() === epoch) await setMeta(KEY, partners)
}

/** Reads the list again; offline, on a demo or an older server the last one stays. */
export async function refreshHabitPartners(): Promise<void> {
  if (getDemo()) return
  // Two parts of one screen that ask at once share the answer.
  running ??= read().catch(() => undefined).finally(() => { running = null })
  await running
}
const read = () => keep(() => api.listHabitPartners())
let running: Promise<void> | null = null
resettable('habit partners', () => { running = null })

/** The list as this device last read it, live; undefined while loading. */
export function useHabitPartners(): HabitPartner[] | undefined {
  return useLiveQuery(async () => {
    const row = await db.meta.get(KEY)
    return Array.isArray(row?.value) ? (row.value as HabitPartner[]) : []
  }, [])
}

export async function inviteHabitPartner(habitId: string, email: string, mode: HabitPartnerMode): Promise<void> {
  await api.inviteHabitPartner(habitId, email, mode)
  await read().catch(() => undefined)
}
export const acceptHabitPartner = (id: string, habitId?: string) => keep(() => api.acceptHabitPartner(id, habitId))
export const endHabitPartner = (id: string) => keep(() => api.endHabitPartner(id))
export const sendHabitCheer = (id: string, message: HabitMessage) => keep(() => api.sendHabitCheer(id, message))
export const thankHabitCheer = (id: string, cheerId: string) => keep(() => api.thankHabitCheer(id, cheerId))

/** The newest piece of a habit: a schedule changed from a date on continues it under another id. */
export function newestPiece(tasks: readonly Task[], id: string): Task | undefined {
  const next = new Map(tasks.filter((x) => x.split_from && !x.deleted_at).map((x) => [x.split_from!.series, x.id]))
  for (let i = next.size; i > 0 && next.has(id); i--) id = next.get(id)!
  return tasks.find((x) => x.id === id && !x.deleted_at)
}
