// A task's energy (OpenSpec change task-energy): Deep, Medium, Low, or the level below
// it that is offered once the person names it (own-energy-level), stored as
// task.energy ("" for none). The value is chosen from a menu, never typed, so it
// is not content (design D2). A value this client does not know reads as none
// and is never rewritten (D1). The Energy levels switch (`user_prefs.energy`)
// only decides whether the interface offers it (D3); a value already set is
// always shown, with a way to clear it.
import { db } from './db'
import { t } from './i18n'
import { resettable } from './moduleState'
import { mutate } from './ops'
import type { Task, UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'

export type Energy = 'deep' | 'medium' | 'low' | 'minimal'
/** The levels in menu order. */
const ENERGY_LEVELS: readonly Energy[] = ['deep', 'medium', 'low', 'minimal']

/** The longest name of the own level, in characters: a chip and a menu row at 360 px, like a priority's. */
export const OWN_ENERGY_MAX = 24
let own = ''
resettable('ownEnergyName', () => { own = '' })

type Row = Partial<UserPrefs> & { _e2ee?: { raw?: Record<string, unknown> } }

/** Whether the stored name is hidden from this device: locked, or a value it cannot decrypt. */
export const ownEnergyHidden = (row: Row | null | undefined, locked: boolean): boolean => locked || !!row?._e2ee?.raw?.energy_own

/** The person's name for the level below Low, one line; '' when it has none or it is hidden. */
export function readOwnEnergy(row: Row | null | undefined, locked = false): string {
  const v = row?.energy_own
  if (typeof v !== 'string' || ownEnergyHidden(row, locked)) return ''
  return [...v.replace(/\s+/g, ' ').trim()].slice(0, OWN_ENERGY_MAX).join('')
}

/** Replaces the snapshot (DateTimePrefsProvider, as for the priority names; tests). */
export function setOwnEnergy(name: string): void {
  own = name
}

/** The snapshot: the own level's name, '' while it is not offered. */
export const ownEnergy = () => own

/** The levels a menu offers: the own one only once named, or while `current` is it. */
export function offeredEnergies(current?: Energy | null): readonly Energy[] {
  return own || current === 'minimal' ? ENERGY_LEVELS : ENERGY_LEVELS.slice(0, 3)
}

/** Whether `v` is one of the stored levels. */
export function isEnergy(v: unknown): v is Energy {
  return (ENERGY_LEVELS as readonly unknown[]).includes(v)
}

/** The task's energy; '', a missing field and an unknown value read as none. */
export function energyOf(task: Pick<Task, 'energy'> | null | undefined): Energy | null {
  const v = task?.energy
  return isEnergy(v) ? v : null
}

/** The level's name ("Deep", "Medium", "Low"). */
export function energyName(e: Energy): string {
  switch (e) {
    case 'deep': return t('Deep')
    case 'medium': return t('Medium')
    case 'low': return t('Low')
    case 'minimal': return own || t('Minimal')
  }
}

/** The quick-add chip's label ("Deep energy"). */
export function energyChipLabel(e: Energy): string {
  switch (e) {
    case 'deep': return t('Deep energy')
    case 'medium': return t('Medium energy')
    case 'low': return t('Low energy')
    case 'minimal': return own || t('Minimal energy')
  }
}

/** Whether the account offers energy; '' and unknown values read as off. */
export function energyLevelsOn(row: Partial<UserPrefs> | null | undefined): boolean {
  return row?.energy === 'on'
}

/** The account's choice read now (one keyed read), for code outside React (the bar's add). */
export async function energyLevelsPreferred(): Promise<boolean> {
  return energyLevelsOn(await db.userPrefs.get(USER_PREFS_ID))
}

/** Turns Energy levels on or off for the account: one synced op, offline included. */
export function setEnergyLevels(on: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { energy: on ? 'on' : 'off' })
}

/** Sets (or with null clears) a task's energy: one op, undoable like any edit. */
export function setTaskEnergy(taskId: string, e: Energy | null): Promise<void> {
  return mutate('task', taskId, { energy: e ?? '' })
}
