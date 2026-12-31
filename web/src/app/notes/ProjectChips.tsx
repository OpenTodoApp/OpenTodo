// The projects over the Sheets (OpenSpec change notes-sheets, design D3): All, then each
// project that holds notes, the fullest first. One is chosen at a time; it is the search
// field's `in:` chip, so words, sorting and a new note follow it.
import { t } from '../../lib/i18n'
import type { Project } from '../../lib/types'
import { ProjectMark } from '../ProjectMark'

export function ProjectChips({ collections, chosen, all, onPick }: {
  collections: readonly { p: Project; n: number }[]
  chosen: string | null
  /** No project narrows the wall. */
  all: boolean
  onPick: (project: Project | null) => void
}) {
  if (collections.length === 0) return null
  return (
    <div className="project-chips" role="group" aria-label={t('Projects')} data-scroll-x data-notes-projects>
      <button type="button" className="project-chip" aria-pressed={all} onClick={() => onPick(null)}>{t('All')}</button>
      {collections.map(({ p }) => (
        <button key={p.id} type="button" className="project-chip" aria-pressed={chosen === p.id} onClick={() => onPick(chosen === p.id ? null : p)} data-notes-project={p.id}>
          <ProjectMark project={p} size="xs" /><span className="user-text truncate">{p.name}</span>
        </button>
      ))}
    </div>
  )
}
