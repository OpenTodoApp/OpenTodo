// The habit partners a screen shows (habit-partners): the list this device last read,
// read again when the screen opens, when it is looked at again, once a minute while it
// is, after a check-in here and when a partner's notification arrives.
import { useEffect, useMemo } from 'react'
import { avatarUrl } from '../../../lib/avatars'
import { useDemo } from '../../../lib/demo'
import { useEncryption } from '../../../lib/e2ee'
import { continuedIds, habitRowsOf, isGraduated, isOpenHabit } from '../../../lib/habits'
import { newestPiece, refreshHabitPartners, useHabitPartners, type HabitPartner } from '../../../lib/habitPartners'
import { t } from '../../../lib/i18n'
import { useLiveTasks } from '../../../lib/liveTasks'
import { useMemberships, useNotificationsRead } from '../../../lib/localData'
import type { Task } from '../../../lib/types'
import { hueFor, type HueName } from '../../../ui'
import { habitHue } from '../habitText'

const EVERY_MS = 60_000
/** A check-in reaches the server with the next exchange; the list is read after it. */
const AFTER_CHECK_IN_MS = 2_500

/** A partnership with my own habit's task beside it, when I do one. */
export interface PartnerView { p: HabitPartner; mine: Task | null }

export function usePartners(): PartnerView[] | undefined {
  const list = useHabitPartners()
  const tasks = useLiveTasks()
  const news = useNotificationsRead(1)?.[0]?.id
  const views = useMemo(() => tasks && list?.map((p) => ({ p, mine: p.habit_id ? newestPiece(tasks, p.habit_id) ?? null : null })), [list, tasks])
  // What my check-ins changed: the days kept of the habits I do with someone.
  const changed = useMemo(() => {
    const rowsOf = habitRowsOf(tasks ?? [])
    return (views ?? []).flatMap((v) => v.mine ? [rowsOf(v.mine).filter((x) => x.completed_at && !x.deleted_at).map((x) => x.completed_at).join()] : []).join(';')
  }, [views, tasks])
  useEffect(() => {
    void refreshHabitPartners()
    const look = () => { if (document.visibilityState !== 'hidden') void refreshHabitPartners() }
    const timer = setInterval(look, EVERY_MS)
    document.addEventListener('visibilitychange', look)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look) }
  }, [news])
  useEffect(() => {
    if (!/[1-9]/.test(changed)) return
    const timer = setTimeout(() => void refreshHabitPartners(), AFTER_CHECK_IN_MS)
    return () => clearTimeout(timer)
  }, [changed])
  return views
}

export function personName(p: HabitPartner): string {
  return p.person.name || p.person.email || t('Someone')
}

export function personPicture(p: HabitPartner): string | undefined {
  return p.person.id && p.person.avatar_version ? avatarUrl(p.person.id, p.person.avatar_version) : undefined
}

/** A partner's habit in its own colour, else one picked by the partnership. */
export function partnerHue(p: HabitPartner): HueName {
  const color = p.habit?.color || p.invited?.color
  return color ? hueFor(color) : habitHue({ id: p.id })
}

/** Whether a habit may get a partner: an open one, not in a shared project, on a plain account that is no demo. */
export function useCanInvite(): (task: Task) => boolean {
  const demo = !!useDemo()
  const encrypted = useEncryption().enabled
  const shared = useMemberships()
  return (task) => !demo && !encrypted && isOpenHabit(task) && !isGraduated(task) && !shared.some((m) => m.projectId === task.project_id && m.members.length > 1)
}

/** My habits an invitation to do one together can take instead of a new one. */
export function useOwnHabits(): Task[] {
  const tasks = useLiveTasks()
  const can = useCanInvite()
  const all = tasks ?? []
  const old = continuedIds(all)
  return all.filter((x) => can(x) && !old.has(x.id))
}
