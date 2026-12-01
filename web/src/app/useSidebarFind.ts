import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { composing } from '../lib/composeKey'
import type { ProjectTree } from '../lib/projects'
import { matchSidebar } from '../lib/sidebarFind'
import { flattenTree } from '../lib/tree'
import type { Label, View } from '../lib/types'
import { useResetOnChange } from '../lib/useResetOnChange'
import { navigateFromSidebar } from './router'
import { sidebarFind } from './signals'

export type SidebarFind = ReturnType<typeof useSidebarFind>

/**
 * Find in the sidebar (app-shell "Find in the sidebar"): a query narrows the three
 * groups without touching the stored collapse or group state. `rows` are the project
 * rows as the tree shows them, `shown*` what the query leaves.
 */
export function useSidebarFind({ tree, collapsed, labels, views, rail }: { tree: ProjectTree; collapsed: ReadonlySet<string>; labels: Label[]; views: View[]; rail: boolean }) {
  const [finding, setFinding] = useState(false)
  const [query, setQuery] = useState('')
  const [activeMatch, setActiveMatch] = useState(0)
  const findInput = useRef<HTMLInputElement>(null)
  const findOpener = useRef<HTMLButtonElement>(null)
  const searching = finding && query.trim() !== ''
  const rows = useMemo(() => flattenTree(tree.roots, (id) => !searching && collapsed.has(id)), [tree, collapsed, searching])
  const found = useMemo(() => (searching ? matchSidebar(query, {
    rows: rows.map((n) => ({ id: n.id, parent: n.parent, name: n.item.name })),
    labels: labels.map((l) => ({ id: l.id, name: l.name })),
    views: views.map((v) => ({ id: v.id, name: v.name })),
  }) : null), [searching, query, rows, labels, views])
  const shownRows = useMemo(() => (found ? rows.filter((n) => found.projects.has(n.id)) : rows), [found, rows])
  const shownLabels = useMemo(() => (found ? labels.filter((l) => found.labels.has(l.id)) : labels), [found, labels])
  const shownViews = useMemo(() => (found ? views.filter((v) => found.views.has(v.id)) : views), [found, views])
  const active = found?.order[Math.min(activeMatch, Math.max(0, (found?.order.length ?? 1) - 1))] ?? null
  const isActiveMatch = (kind: 'project' | 'label' | 'view', id: string) => active?.kind === kind && active.id === id
  useResetOnChange([query], () => setActiveMatch(0))
  const openMatch = (m: { kind: 'project' | 'label' | 'view'; id: string }) => {
    if (m.kind === 'project') navigateFromSidebar({ view: 'project', id: m.id })
    else if (m.kind === 'label') navigateFromSidebar({ view: 'label', id: m.id })
    else navigateFromSidebar({ view: 'view', id: m.id })
  }
  const refocusOpener = useRef(false)
  const closeFind = (refocus = true) => {
    refocusOpener.current = refocus
    setFinding(false)
    setQuery('')
  }
  const openFind = () => setFinding(true)
  // The field takes focus once it is rendered (also after the icon rail expands); closing it puts focus back on its opener.
  useEffect(() => {
    if (finding && !rail) findInput.current?.focus()
    else if (!finding && refocusOpener.current) { refocusOpener.current = false; findOpener.current?.focus() }
  }, [finding, rail])
  // `g /`, the palette command and the drawer open the field from outside.
  useEffect(() => {
    if (sidebarFind.take('open')) openFind()
    return sidebarFind.subscribe((id) => { if (id === 'open' && sidebarFind.take('open')) openFind() })
  }, [])
  const onFindKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (composing(e)) return
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeFind() }
    else if (e.key === 'Enter' && active) { e.preventDefault(); openMatch(active); closeFind(false) }
    else if (e.key === 'ArrowDown' && found) { e.preventDefault(); setActiveMatch((i) => Math.min(i + 1, found.order.length - 1)) }
    else if (e.key === 'ArrowUp' && found) { e.preventDefault(); setActiveMatch((i) => Math.max(i - 1, 0)) }
  }
  return { finding, query, setQuery, rows, found, shownRows, shownLabels, shownViews, isActiveMatch, openFind, closeFind, onFindKey, findInput, findOpener }
}
