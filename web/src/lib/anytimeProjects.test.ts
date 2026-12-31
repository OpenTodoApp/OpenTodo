// Projects kept out of Anytime (keep-project-out-of-anytime), pinned by the vectors
// internal/inbox reads too.
import { describe, expect, it } from 'vitest'
import { anytimeDecidedBy, outOfAnytime } from './anytimeProjects'
import vectors from './anytimeProjects.vectors.json'
import type { Project } from './types'

interface Row { id: string; parent_id?: string; out_of_anytime?: boolean; deleted?: boolean }
interface Vector { name: string; projects: Row[]; out: string[] }

const rows = (projects: Row[]) => projects.map((p) => ({ name: p.id, ...p, parent_id: p.parent_id ?? null, deleted_at: p.deleted ? 1 : null })) as unknown as Project[]

describe('outOfAnytime (shared vectors with internal/inbox)', () => {
  for (const v of vectors as Vector[]) it(v.name, () => { expect([...outOfAnytime(rows(v.projects))].sort()).toEqual(v.out) })
})

describe('anytimeDecidedBy', () => {
  const all = rows([{ id: 'shopping', out_of_anytime: true }, { id: 'bakery', parent_id: 'shopping' }, { id: 'market', parent_id: 'shopping', out_of_anytime: true }, { id: 'home' }])
  const by = (id: string) => anytimeDecidedBy(all.find((p) => p.id === id)!, all)?.id
  it('names the project above that decides, and nothing for a project that decides itself or shows', () => {
    expect([by('bakery'), by('market'), by('shopping'), by('home')]).toEqual(['shopping', undefined, undefined, undefined])
  })
})
