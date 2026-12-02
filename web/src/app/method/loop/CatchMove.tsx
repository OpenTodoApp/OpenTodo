// The Catch move in place (loop-guided-dashboard D4, D5): the capture field labelled
// with where its text goes, focus kept for the next entry, the latest captures and
// the Inbox as the card's footer row (loop-next-structure D4). Quick add still
// captures from everywhere.
import { t } from '../../../lib/i18n'
import { useAllLabels, useProjects } from '../../../lib/localData'
import { createTask } from '../../../lib/ops'
import { QuickAdd } from '../../QuickAdd'
import type { MoveProps } from '../LoopHome'
import { MoveFooter, MoveGroup, Rows } from './rows'

const LATEST = 5

export default function CatchMove({ data }: MoveProps) {
  const projects = useProjects()
  const labels = useAllLabels()
  const latest = data.latest.slice(0, LATEST)
  return (
    <div data-loop-part="catch">
      <div className="divide-y divide-soft">
        <div className="px-3 py-3 sm:px-4">
          <p id="loop-catch-label" className="mb-2 px-1 text-body font-medium text-strong">{t('Catch into the Inbox')}</p>
          <div data-loop-capture>
            <QuickAdd autoFocus placeholder={t('Whatever is on your mind…')} label={t('Catch into the Inbox')} projects={projects} labels={labels}
              onAdd={async (task) => { await createTask({ ...task, project_id: task.project_id ?? null, labels: task.labels ?? [] }) }} />
          </div>
        </div>
        {latest.length > 0 && (
          <MoveGroup id="loop-latest" title={t('Latest captures')} data-loop-latest>
            <Rows tasks={latest} />
          </MoveGroup>
        )}
      </div>
      <MoveFooter route={{ view: 'inbox' }}>{t('Open the Inbox')}</MoveFooter>
    </div>
  )
}
