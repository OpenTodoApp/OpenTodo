// Settings → Workspaces → Features (OpenSpec change workspace-feature-switches,
// design D5): one row per switchable feature with its name and a switch. The owner
// and admins switch them for everyone in the workspace, online only; everyone else
// sees them disabled. A switch writes one key through PATCH, merged on the server.
import { useState } from 'react'
import { Icon, type IconName } from '../ui'
import { FEATURE_DISCOVERY_ORDER, FEATURES, featureLine, featureName, featureOn, type FeatureId } from '../lib/features'
import { openHelp } from '../lib/helpRequest'
import { t } from '../lib/i18n'
import type { Workspace } from '../lib/types'
import { workspaceApi } from '../lib/workspaceApi'
import { act } from './actionError'
import { manages } from './workspaceRoles'

const FEATURE_ICON: Partial<Record<FeatureId, IconName>> = {
  habits: 'flame',
  calendar: 'calendar-sync',
  notes: 'notebook-pen',
  locations: 'map',
  focus: 'timer',
  reviews: 'list-checks',
  routines: 'rotate-ccw',
  'time-tracking': 'clock',
}

/**
 * `described`: each tile with its line, in discovery order (start-guide-discovery D1), for the setup and the footer sheet.
 * `chosen` and `onToggle`: the setup's switches (full-page-setup D4), which follow a local choice and write nothing;
 * the setup writes them in one go when the person moves on. `wide`: four columns from 1024 px.
 */
export default function WorkspaceFeatures({ ws, online, described = false, wide = false, chosen, onToggle }: {
  ws: Workspace; online: boolean; described?: boolean; wide?: boolean; chosen?: readonly FeatureId[]; onToggle?: (id: FeatureId) => void
}) {
  // The switch follows the press at once; the server's answer replaces it.
  const [pending, setPending] = useState<Partial<Record<FeatureId, boolean>>>({})
  const canManage = manages(ws.role)
  const flip = (id: FeatureId, on: boolean) => {
    if (onToggle) { onToggle(id); return }
    setPending((p) => ({ ...p, [id]: on }))
    act(workspaceApi.update(ws.id, { features: { [id]: on } })
      .finally(() => setPending((p) => { const next = { ...p }; delete next[id]; return next })))
  }
  return (
    // No heading of its own: the tab names it (workspace-feature-switches D5).
    <section id="workspace-features" aria-label={t('Features')} data-testid="workspace-features">
      {!canManage && <p className="pb-3 text-meta text-muted" data-features-read-only>{t('Only the owner and admins can change these.')}</p>}
      <div className={`grid grid-cols-2 gap-2.5 sm:grid-cols-3 ${wide ? 'lg:grid-cols-4 lg:gap-3' : ''}`}>
        {(described ? FEATURE_DISCOVERY_ORDER : FEATURES).map((id) => {
          const checked = chosen ? chosen.includes(id) : pending[id] ?? featureOn(ws, id)
          return (
            <button key={id} id={`feature-${id}`} type="button" role="switch" aria-checked={checked}
              disabled={!canManage || !online} data-feature-switch={id}
              onClick={() => flip(id, !checked)}
              className={`touch-target flex flex-col items-start ${described ? 'justify-start' : 'justify-between'} gap-2 rounded-card border p-3 text-start transition duration-(--duration-ui) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60 ${checked ? 'border-accent bg-accent-soft text-on-accent-soft' : 'border-default bg-surface text-default hover:bg-sunken'}`}>
              <div className="flex w-full items-center justify-between gap-2">
                <Icon name={FEATURE_ICON[id] ?? 'sliders-horizontal'} size="sm" className={checked ? 'text-accent' : 'text-muted'} />
                <span className={`text-hint font-medium ${checked ? 'text-accent' : 'text-faint'}`}>{checked ? t('On') : t('Off')}</span>
              </div>
              <span className="flex flex-col gap-0.5">
                <span className="text-body font-medium leading-snug">{featureName(id)}</span>
                {described && <span className={`text-meta leading-snug ${checked ? 'text-on-accent-soft' : 'text-muted'}`} data-feature-line>{featureLine(id)}</span>}
              </span>
            </button>
          )
        })}
      </div>
      {described && (
        <button type="button" className="mt-3 text-meta text-accent underline" data-features-what-else
          onClick={(e) => openHelp('first-run/more', e.currentTarget)}>{t('What each one does')}</button>
      )}
    </section>
  )
}
