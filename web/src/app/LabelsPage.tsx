// The Labels page (`g l`, labels-and-menus 5.3), its own chunk: the sidebar rows, the menus and
// the label data it shares stay in LabelsView, which the shell loads.
import { useMemo, useState } from 'react'
import { keysOf } from '../lib/shortcuts'
import { Button, DESKTOP_HEADER_QUERY, EmptyState, IconButton, Kbd, PageBody, PageHeader, useConfirm, useMediaQuery } from '../ui'
import { t } from '../lib/i18n'
import type { Route } from './router'
import { LabelRow, NewLabelForm, duplicatePair, mergeConfirm, useLabelData, useLabelDrag } from './LabelsView'

/** The `g l` overview (labels-and-menus 5.3): a list you manage. */
export function LabelsView({ route }: { route: Route }) {
  const { labels, counts, duplicates } = useLabelData()
  const [adding, setAdding] = useState(false)
  const [swapped, setSwapped] = useState(false)
  const confirm = useConfirm()
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const { drop, start } = useLabelDrag()
  const pair = useMemo(() => duplicatePair(labels), [labels])
  const [source, target] = pair ? (swapped ? [pair[1], pair[0]] : pair) : [null, null]
  return (
    <PageBody width="list">
      {/* A phone has one add in its bar, never a button row under the title (header-diet). */}
      <PageHeader title={t('Labels')} meta={labels.length} help="labels" barActions={!desktop}
        actions={desktop ? <Button variant="primary" size="sm" icon="plus" onClick={() => setAdding(true)}>{t('New label')}</Button>
          : <IconButton icon="plus" size="sm" label={t('New label')} className="touch-target" onClick={() => setAdding(true)} />} />
      {adding && <NewLabelForm onDone={() => setAdding(false)} className="mb-3 max-w-xs" />}
      {source && target && (
        <div role="note" className="mb-3 flex flex-wrap items-center gap-2 rounded-control bg-warning-soft px-3 py-2 text-meta text-on-warning-soft" data-testid="duplicate-banner">
          <span className="flex-1">
            {t('{size} labels share a name. Merge “{name}” into “{name2}”?', { size: duplicates.size, name: source.name, name2: target.name })}
          </span>
          <Button variant="ghost" size="sm" className="text-meta" onClick={() => setSwapped((v) => !v)} aria-label={t('Swap which label is kept')}>{t('Swap')}</Button>
          <Button size="sm" icon="merge" className="text-meta" onClick={() => confirm.ask(mergeConfirm(source, target))}> {t('Merge…')}</Button>
        </div>
      )}
      <div className="space-y-0.5">
        {labels.map((l) => <LabelRow key={l.id} label={l} labels={labels} count={counts.get(l.id)} duplicate={duplicates.has(l.id)} route={route} drop={drop} onDragStart={start} />)}
      </div>
      {labels.length === 0 && !adding && (
        <EmptyState icon="tag" title={t('No labels yet')} body={<>{t.rich('Labels group tasks across projects. Add one to a selected task with {kbd}, or create one here.', { kbd: <Kbd hint k={keysOf('list.labels')} /> })}</>}
          control={<Button variant="primary" size="sm" icon="plus" className="text-meta" onClick={() => setAdding(true)}> {t('New label')}</Button>} />
      )}
      {confirm.element}
    </PageBody>
  )
}
