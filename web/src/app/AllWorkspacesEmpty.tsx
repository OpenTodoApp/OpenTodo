// All workspaces with every workspace left out (OpenSpec change all-workspaces,
// "Choosing the workspaces in All workspaces"): one line and the way back to the switches.
import { EmptyState } from '../ui'
import { t } from '../lib/i18n'
import { navigate, type Route } from './router'
import { useWorkspaceState } from '../lib/localData'
import { COMBINED_VIEWS } from './combinedViews'

/** All workspaces is on with every workspace left out, on a screen that combines them: the shell shows AllWorkspacesEmpty instead. */
export function useAllWorkspacesNone(view: Route['view']): boolean {
  const ws = useWorkspaceState()
  return !!ws.all && (ws.shown?.length ?? 0) === 0 && COMBINED_VIEWS.has(view)
}

export function AllWorkspacesEmpty() {
  return (
    <div className="px-4 py-6" data-all-workspaces-empty>
      <EmptyState title={t('No workspace is shown here.')}
        action={{ label: t('Manage workspaces'), onClick: () => navigate({ view: 'settings', section: 'workspaces' }) }} />
    </div>
  )
}
