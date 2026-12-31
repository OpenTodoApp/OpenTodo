// Several people at once in Everyone (OpenSpec change people-in-bulk, design D1): the ticks and
// the bar of tasks and notes, with a circle, a rhythm and the archive as one step of Undo each.
import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { archivePeople, setAllInCircle, setAllRhythm } from '../../lib/personBulk'
import { t } from '../../lib/i18n'
import { isSmart } from '../../lib/smartCircles'
import { inCircle } from '../../lib/touch'
import type { Circle, Person } from '../../lib/types'
import type { UndoableResult } from '../../lib/undoActions'
import { Button, Icon, Menu, MenuGroup, MenuItem, MenuSeparator, useMediaQuery, DESKTOP_HEADER_QUERY } from '../../ui'
import { act } from '../actionError'
import { SelectionBar } from '../bulk/BulkActions'
import { showBulkToast } from '../bulk/toastStore'
import { useSelection } from '../selection'
import { everyWords, RHYTHMS } from './words'

/** The tick of a row: a click takes it, with Shift every row up to it. */
export interface RowTick { ticked: boolean; shown: boolean; onTick: (range: boolean) => void }

export interface PeopleTicks {
  showing: boolean
  tickOf: (person: Person) => RowTick | undefined
  /** A key on a person's row: true when the selection took it. */
  onKey: (e: KeyboardEvent, id: string) => boolean
}

const BAR_BUTTON = 'ui-btn ui-btn--ghost ui-btn--sm text-body'

export function usePeopleSelection({ people, circles, enabled, onNewCircle }: {
  /** Who is listed, in order. */
  people: readonly Person[]
  circles: readonly Circle[]
  enabled: boolean
  onNewCircle: (ids: readonly string[]) => void
}) {
  const order = people.map((p) => p.id).join()
  const ids = useMemo(() => people.map((p) => p.id), [order]) // eslint-disable-line react-hooks/exhaustive-deps -- the people in order
  const away = new Set(people.filter((p) => p.archived).map((p) => p.id))
  const selection = useSelection(ids, (id) => away.has(id))
  /** Select people was chosen: the ticks show with nobody ticked. */
  const [selecting, setSelecting] = useState(false)
  const [menu, setMenu] = useState<'circle' | 'rhythm' | 'more' | null>(null)
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const ticked = people.filter((p) => selection.ticked.has(p.id))
  const showing = enabled && (selecting || ticked.length > 0)
  const close = () => { selection.clear(); setSelecting(false); setMenu(null) }
  useEffect(() => { if (!enabled) close() }, [enabled]) // eslint-disable-line react-hooks/exhaustive-deps -- only when the list goes away

  const after = (p: Promise<UndoableResult>) => act(p.then((r) => { selection.clear(); if (r.entry) showBulkToast(r.label, r.entry.id) }))
  const archive = () => after(archivePeople(ticked))

  const onKey = (e: KeyboardEvent, id: string): boolean => {
    const mod = e.ctrlKey || e.metaKey
    if ((e.key === 'x' || e.key === ' ') && !mod && !e.altKey && !e.shiftKey) { selection.toggle(id); return true }
    if (e.shiftKey && !mod && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const next = ids[ids.indexOf(id) + (e.key === 'ArrowDown' ? 1 : -1)]
      if (!next) return true
      if (!ticked.length) selection.toggle(id)
      selection.extendTo(next)
      e.currentTarget.querySelector<HTMLElement>(`[data-person-row="${next}"]`)?.focus()
      return true
    }
    if (!showing) return false
    if (e.key === 'Escape') { close(); return true }
    if (mod && e.key.toLowerCase() === 'a') { selection.selectAll(); return true }
    if (!ticked.length || mod || e.altKey) return false
    if (e.key === '.') { setMenu('circle'); return true }
    if (e.key === 'e') { archive(); return true }
    return false
  }

  const tickOf = (person: Person): RowTick | undefined => (away.has(person.id) ? undefined : {
    ticked: selection.ticked.has(person.id), shown: showing,
    onTick: (range) => { if (range) selection.extendTo(person.id); else selection.toggle(person.id) },
  })

  const menuProps = (which: 'circle' | 'rhythm' | 'more') => ({ kind: 'menu' as const, open: menu === which, onOpenChange: (v: boolean) => setMenu(v ? which : null) })
  const rhythms = (
    <>
      <MenuItem label={t('Same as circles', { context: 'several people' })} onSelect={() => after(setAllRhythm(ticked, null))} />
      {[...RHYTHMS.slice(1), 0].map((n) => <MenuItem key={n} label={everyWords(n)} onSelect={() => after(setAllRhythm(ticked, n))} data-bulk-every={String(n)} />)}
    </>
  )
  const actions = (
    <>
      <Menu {...menuProps('circle')} label={t('Circle')} triggerClassName={BAR_BUTTON} triggerProps={{ 'data-bulk-circle': true }} trigger={<>{desktop && <Icon name="users" />}{t('Circle')}</>}>
        {circles.filter((c) => !isSmart(c)).map((c) => {
          const all = ticked.every((p) => inCircle(p, c))
          return <MenuItem key={c.id} checked={all} label={c.name} onSelect={() => after(setAllInCircle(ticked, c, !all))} />
        })}
        {circles.some((c) => !isSmart(c)) && <MenuSeparator />}
        <MenuItem icon="plus" label={t('New circle')} onSelect={() => onNewCircle(ticked.map((p) => p.id))} />
      </Menu>
      {desktop ? (
        <>
          <Menu {...menuProps('rhythm')} label={t('Hear from them')} triggerClassName={BAR_BUTTON} triggerProps={{ 'data-bulk-rhythm': true }} trigger={<><Icon name="repeat" />{t('Hear from them')}</>}>{rhythms}</Menu>
          <Button variant="ghost" size="sm" icon="archive" className="text-body" onClick={archive} data-bulk-archive>{t('Archive')}</Button>
        </>
      ) : (
        <Menu {...menuProps('more')} label={t('More')} triggerClassName={`${BAR_BUTTON} ui-btn--icon`} triggerProps={{ 'data-bulk-more': true }} trigger={<Icon name="ellipsis" />}>
          <MenuGroup label={t('Hear from them')}>{rhythms}</MenuGroup>
          <MenuSeparator />
          <MenuItem icon="archive" label={t('Archive')} onSelect={archive} data-bulk-archive />
        </Menu>
      )}
    </>
  )
  return {
    ticks: enabled ? { showing, tickOf, onKey } satisfies PeopleTicks : undefined,
    clear: selection.clear,
    close: showing ? close : undefined,
    bar: showing && <SelectionBar ids={ticked.map((p) => p.id)} menuOpen={menu !== null} onMenuOpenChange={(v) => { if (!v) setMenu(null) }} onDone={close} menu={() => actions} />,
    item: <MenuItem label={t('Select people')} icon="list-checks" onSelect={() => setSelecting(true)} data-people-select />,
  }
}
