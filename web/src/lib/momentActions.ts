// What a person writes in their diary (OpenSpec change people-diary, design D1): each
// action is one step of undo history, written locally first, so it works offline.
import { t } from './i18n'
import { uuid } from './ids'
import type { MomentKind } from './moments'
import type { Moment } from './types'
import { apply, type UndoableResult } from './undoActions'

/** Under the size of one stored value, also in other alphabets and encrypted. */
export const MAX_MOMENT_TEXT = 10_000
export const MAX_MOMENT_PLACE = 200
/** The server's limit of one list of ids (internal/sync/limits.go, MaxBlockedBy). */
export const MAX_MOMENT_PEOPLE = 50

export interface MomentInput {
  date: string
  kind: MomentKind
  text: string
  place: string
  person_ids: string[]
}

const fields = (input: MomentInput) => ({ ...input, text: input.text.trim(), place: input.place.trim() })

export const createMoment = (input: MomentInput): Promise<UndoableResult> =>
  apply([{ entity: 'moment', entityId: uuid(), patch: { ...fields(input), created_at: Date.now() } }], t('Moment kept'))

/** Saves what changed; nothing changed records nothing. */
export async function updateMoment(moment: Moment, input: MomentInput): Promise<UndoableResult> {
  const row: Record<string, unknown> = { ...moment }
  const patch = Object.fromEntries(Object.entries(fields(input)).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(row[k])))
  if (!Object.keys(patch).length) return { entry: null, label: '' }
  return apply([{ entity: 'moment', entityId: moment.id, patch }], t('Moment updated'))
}

export const deleteMoment = (moment: Moment): Promise<UndoableResult> =>
  apply([{ entity: 'moment', entityId: moment.id, patch: { deleted_at: Date.now() } }], t('Moment deleted'))
