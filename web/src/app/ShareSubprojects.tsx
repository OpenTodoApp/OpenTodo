// Sharing a project with its sub-projects (OpenSpec change share-sub-projects):
// the "Include sub-projects (N)" checkbox of the share dialog's add rows and the
// line that says what the change reached. N is counted from this device's data
// by the server's rule (lib/sharing shareableSubprojects); the server decides.
import { formatList, t } from '../lib/i18n'
import { useMembershipMap, useProjectsOfEveryWorkspace } from '../lib/localData'
import { useOnline } from '../lib/online'
import { removableSubprojects, shareableSubprojects } from '../lib/sharing'
import type { ProjectRole, SubprojectsResult } from '../lib/types'
import { Checkbox } from '../ui'

/** The sub-projects an add with `role` would reach, and a remover for one person. */
export function useSubprojects(projectId: string) {
  const projects = useProjectsOfEveryWorkspace()
  const memberships = useMembershipMap()
  return {
    shareable: (role: ProjectRole) => shareableSubprojects(projectId, role, projects, memberships),
    removable: (userId: string) => removableSubprojects(projectId, userId, projects, memberships),
    name: (id: string) => projects.find((p) => p.id === id)?.name ?? '',
  }
}

/** "Include sub-projects (N)"; nothing when N is 0, so a project without sub-projects looks as before. */
export function IncludeSubprojects({ count, checked, onChange, disabled }: {
  count: number
  checked: boolean
  onChange: (on: boolean) => void
  disabled?: boolean
}) {
  const online = useOnline()
  if (count === 0) return null
  return (
    <Checkbox className="basis-full" checked={checked} disabled={disabled || !online} onChange={(e) => onChange(e.target.checked)}
      label={t('Include sub-projects ({n})', { n: count })} data-include-subprojects />
  )
}

/** What a change that included the sub-projects did. */
export interface TreeNote {
  kind: 'add' | 'remove'
  project: string
  result: SubprojectsResult
}

/** Under the form: how many sub-projects the change reached, which ones, and the ones it left. */
export function SubprojectsNote({ note, name }: { note: TreeNote; name: (id: string) => string }) {
  const n = note.result.changed.length
  const changed = note.result.changed.map((c) => name(c.projectId)).filter(Boolean)
  // Someone already holding an equal or higher role is not news.
  const left = note.result.skipped.filter((s) => s.reason !== 'already_member').map((s) => name(s.projectId)).filter(Boolean)
  return (
    <p role="status" className="mb-3 text-meta text-muted" data-subprojects-note>
      <span className="user-text">
        {note.kind === 'add'
          ? t('Shared with “{project}” and {n, plural, one {# sub-project} other {# sub-projects}}.', { project: note.project, n })
          : t('Removed from “{project}” and {n, plural, one {# sub-project} other {# sub-projects}}.', { project: note.project, n })}
      </span>
      {changed.length > 0 && <span className="user-text block">{t('Sub-projects: {names}', { names: formatList(changed) })}</span>}
      {left.length > 0 && <span className="user-text block">{t('Left unchanged: {names}', { names: left.join(', ') })}</span>}
    </p>
  )
}
