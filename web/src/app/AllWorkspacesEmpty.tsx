// All workspaces with every workspace left out (OpenSpec change all-workspaces,
// "Choosing the workspaces in All workspaces"): one line and the way back to the switches.
import { EmptyState } from '../ui'
import { t } from '../lib/i18n'
import { navigate } from './router'

export function AllWorkspacesEmpty() {
  return (
    <div className="px-4 py-6" data-all-workspaces-empty>
      <EmptyState title={t('No workspace is shown here.')}
        action={{ label: t('Manage workspaces'), onClick: () => navigate({ view: 'settings', section: 'workspaces' }) }} />
    </div>
  )
}
