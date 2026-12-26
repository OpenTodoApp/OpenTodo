// Nearby (`/nearby`, OpenSpec change nearby-tasks, design D1, D4): the open tasks
// with a location within a radius of this device, grouped by where they happen and
// nearest first, as ordinary task rows with the list keys. The position is asked for
// only on a tap (or read without one when already allowed), used on the device and
// kept in memory only (D2). No notifications: arrive reminders already do that.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { blockedMap } from '../../lib/dependencies'
import { archivedIds } from '../../lib/dayLists'
import { t } from '../../lib/i18n'
import { resolveLabels } from '../../lib/labels'
import { useLiveTasks } from '../../lib/liveTasks'
import { useAllLabels, useAllProjects } from '../../lib/localData'
import { usePlaceRows } from '../../lib/locations'
import { NEARBY_RADII, formatDistance, nearbyGroups, positionAllowed, readPosition, readRadius, storeRadius, type HereState, type NearbyRadius } from '../../lib/nearby'
import { hasTimeColumn } from '../../lib/rowTime'
import { listSlotsOff } from '../../lib/rowSlots'
import { useCurrentUserId } from '../../lib/sharing'
import { Button, EmptyState, ListGroupHeader, PageBody, PageHeader, SegmentedControl, Skeleton } from '../../ui'
import { act } from '../actionError'
import { useBulkList } from '../bulk/useBulkList'
import { LabelPickerDialog } from '../LabelPicker'
import { navigate } from '../router'
import { openFromRow } from '../sidePanel'
import { openTaskPage } from '../taskTrail'
import { TaskRow } from '../TaskRow'
import { completeWithUndo } from '../undoable'
import { useListKeys, useListState } from '../useListKeys'

/** The device's position, asked for on a tap or read at once when already allowed. */
function useHere(): { here: HereState; ask: () => void } {
  const [here, setHere] = useState<HereState>({ kind: 'idle' })
  const ask = useCallback(() => {
    setHere((h) => (h.kind === 'here' ? h : { kind: 'asking' }))
    void readPosition().then(setHere)
  }, [])
  useEffect(() => {
    let live = true
    void positionAllowed().then((ok) => { if (ok && live) ask() })
    // Back on the screen after a while: read it again, as the person may have moved.
    const back = () => { if (document.visibilityState === 'visible') void positionAllowed().then((ok) => { if (ok && live) ask() }) }
    document.addEventListener('visibilitychange', back)
    return () => { live = false; document.removeEventListener('visibilitychange', back) }
  }, [ask])
  return { here, ask }
}

export function NearbyView() {
  const tasks = useLiveTasks()
  const places = usePlaceRows()
  const projects = useAllProjects()
  const labels = useAllLabels()
  const me = useCurrentUserId()
  const { here, ask } = useHere()
  const [radius, setRadius] = useState<NearbyRadius>(readRadius)
  const pick = (r: NearbyRadius) => { setRadius(r); storeRadius(r) }

  const archived = useMemo(() => archivedIds(projects), [projects])
  const groups = useMemo(() => (tasks && here.kind === 'here' ? nearbyGroups(tasks, places, archived, me, here.geo, radius) : null), [tasks, places, archived, me, here, radius])
  const labelMap = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const blocked = useMemo(() => blockedMap(tasks ?? []), [tasks])
  const rows = useMemo(() => (groups ?? []).flatMap((g) => g.tasks.map((task) => ({ key: `${g.key}:${task.id}`, task }))), [groups])
  const timeColumn = useMemo(() => hasTimeColumn(rows.map((r) => r.task)), [rows])
  const slotsOff = useMemo(() => listSlotsOff(rows.map((r) => r.task)), [rows])
  const list = useListState()
  const { selected, setSelected, pickerFor, setPickerFor } = list
  const bulk = useBulkList(useMemo(() => rows.map((r) => r.task), [rows]))
  useListKeys({ ...list, rows, bulk, onIdleEscape: () => setSelected(null), sidePanel: true })
  useEffect(() => { if (selected && !rows.some((r) => r.key === selected)) setSelected(null) }, [rows, selected, setSelected])

  const radiusPicker = (
    <SegmentedControl label={t('Distance')} value={String(radius) as `${NearbyRadius}`} onChange={(v) => pick(Number(v) as NearbyRadius)}
      options={NEARBY_RADII.map((r) => ({ id: String(r) as `${NearbyRadius}`, label: formatDistance(r) }))} data-nearby-radius />
  )
  const wider = NEARBY_RADII.find((r) => r > radius)

  let body
  if (here.kind === 'idle' || here.kind === 'denied' || here.kind === 'unavailable') {
    body = (
      <div data-empty-state="nearby-ask">
        <EmptyState title={here.kind === 'denied' ? t('The position was not shared.') : here.kind === 'unavailable' ? t('The position is not available right now.') : t('See what you can do around you.')}
          action={{ label: here.kind === 'idle' ? t('Use my position') : t('Try again'), onClick: ask }}
          secondary={{ label: t('Open Locations'), onClick: () => navigate({ view: 'places' }) }} />
      </div>
    )
  } else if (here.kind === 'asking' || !groups) {
    body = <Skeleton shape="row" count={4} />
  } else if (groups.length === 0) {
    body = (
      <div data-empty-state="nearby">
        <EmptyState title={t('Nothing within {distance}.', { distance: formatDistance(radius) })}
          action={wider ? { label: t('Widen to {distance}', { distance: formatDistance(wider) }), onClick: () => pick(wider) } : { label: t('Open Locations'), onClick: () => navigate({ view: 'places' }) }} />
      </div>
    )
  } else {
    body = (
      <>
        {bulk.render(rows.find((r) => r.key === selected)?.task.id ?? null)}
        <div role="region" aria-label={t('Nearby', { context: 'tasks' })}>
          {groups.map((g) => (
            <section key={g.key} data-group={g.key} className="mb-4" aria-labelledby={`nearby-${g.key}`}>
              <div id={`nearby-${g.key}`}>
                <ListGroupHeader title={g.label} kind="named" note={<span className="tabular-nums" data-nearby-distance>{formatDistance(g.distance)}</span>} />
              </div>
              <ul>
                {g.tasks.map((task) => {
                  const key = `${g.key}:${task.id}`
                  return (
                    <TaskRow key={key} task={task} project={task.project_id ? projectMap.get(task.project_id) : undefined}
                      labels={resolveLabels(task.labels, labelMap)} showProject selected={key === selected} timeColumn={timeColumn} slotsOff={slotsOff}
                      onMore={(from) => { setSelected(key); bulk.openActions(null, from) }}
                      blockedBy={blocked.get(task.id)}
                      onToggle={() => act(completeWithUndo(task.id, !task.completed_at))}
                      selectOnClick onOpen={(e, intent) => { setSelected(key); openFromRow(task.id, e, intent) }}
                      onOpenPage={() => openTaskPage(task.id)}
                      {...bulk.rowProps(task)} />
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      </>
    )
  }

  return (
    <PageBody width="list">
      <PageHeader title={t('Nearby', { context: 'tasks' })} help="nearby" />
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        {radiusPicker}
        {here.kind === 'here' && <Button size="sm" variant="ghost" icon="locate-fixed" onClick={ask} data-nearby-refresh>{t('Update position')}</Button>}
      </div>
      {body}
      <p className="mt-4 px-2 text-meta text-muted" data-nearby-private>{t('Your position stays on this device.')}</p>
      <LabelPickerDialog taskId={pickerFor} onClose={() => setPickerFor(null)} />
    </PageBody>
  )
}

