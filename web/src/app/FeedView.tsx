import { useCallback, useEffect, useMemo, useState } from 'react'
import { activityLine, describeCommentOn, describeEvent, guestActorLabel, isOwnEvent, isPending, mergeOlder, usePendingOpIds } from '../lib/activity'
import { isNetworkError } from '../lib/api'
import { useAllProjects, useProjectsLoaded, useTasksByIdRead, useMembershipMap } from '../lib/localData'
import { countsAsUnread, dayOf, FEED_KINDS, fetchFeed, filterFeed, groupByDay, markEventsSeen, seenTimes, type FeedKind, useSharedProjectIds, useFeedEvents } from '../lib/feed'
import { useOnline } from '../lib/online'
import { memberName, useCurrentUserId } from '../lib/sharing'
import type { ActivityEvent } from '../lib/types'
import { navigate, routePath } from './router'
import { openTaskInList } from './signals'
import { isActivationTarget, useShortcutScope } from './shortcuts'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { Button, DESKTOP_HEADER_QUERY, ErrorText, hueFor, Icon, ListGroupHeader, Menu, MenuGroup, MenuItem, PageBody, PageHeader, Skeleton, Tooltip, useMediaQuery } from '../ui'
import { t } from '../lib/i18n'
import { ProjectMark } from './ProjectMark'
import { useTitlesThen } from '../lib/activityTitles'

/**
 * The activity feed (OpenSpec `activity-feed`): every shared project's recent
 * activity, newest first, grouped by day, from local storage (works offline) and
 * extended from the server on demand. Opening it marks the listed projects seen
 * up to their newest event; entries that were unread when it opened carry a dot.
 * Keys: j / k select, Enter opens the task in its project; Tab reaches the filters.
 * It refreshes by itself: the live queries re-run whenever a sync writes ops,
 * including syncs started by the server's wake-up channel.
 */
export function FeedView() {
  const dt = useDateTimeFormat()
  const online = useOnline()
  const meRead = useCurrentUserId()
  const me = meRead ?? null
  const memberships = useMembershipMap()
  const shared = useSharedProjectIds()
  const local = useFeedEvents()
  const pending = usePendingOpIds()
  const projects = useAllProjects()
  const taskIds = useMemo(() => [...new Set((local ?? []).map((e) => e.taskId).filter((id): id is string => !!id))], [local])
  const { tasks, read: tasksRead } = useTasksByIdRead(taskIds)
  const projectsRead = useProjectsLoaded() !== undefined
  // Seen times as they were when the feed opened: those entries keep their dot.
  const [seenAtOpen, setSeenAtOpen] = useState<Map<string, number> | null>(null)
  useEffect(() => {
    void seenTimes().then(setSeenAtOpen)
  }, [])

  const [project, setProject] = useState('')
  const [actor, setActor] = useState('')
  const [kinds, setKinds] = useState<FeedKind[]>([])
  const [older, setOlder] = useState<ActivityEvent[]>([])
  const [cursor, setCursor] = useState<string | undefined>()
  const [more, setMore] = useState(true)
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [selected, setSelected] = useState<string | null>(null)

  // Server pages are fetched with the filters, so a filter change starts over.
  useEffect(() => {
    setOlder([])
    setCursor(undefined)
    setMore(true)
  }, [project, actor, kinds])

  // Opening the feed (and anything arriving while it is open) marks each listed
  // project seen up to its newest event; markSeen debounces and never goes back.
  useEffect(() => {
    if (local && seenAtOpen) markEventsSeen(local)
  }, [local, seenAtOpen])

  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  // Each entry names its task as it was then (activity-title-then).
  const all = useTitlesThen(useMemo(() => mergeOlder(local ?? [], older), [local, older]))
  const filter = useMemo(() => ({ project, actor, kinds }), [project, actor, kinds])
  const shown = useMemo(() => filterFeed(all, filter), [all, filter])
  const groups = useMemo(() => groupByDay(shown), [shown])

  const names = useMemo(() => {
    const m = new Map<string, string>()
    for (const e of older) if (e.actorName) m.set(e.actor, e.actorName)
    return m
  }, [older])
  const name = useCallback((id: string) => (id && id === me ? t('You') : memberName(id, memberships) ?? names.get(id) ?? t('Someone')), [me, memberships, names])
  const projectName = useCallback(
    (id: string | null | undefined, fallback?: string) => (id ? projectById.get(id)?.name ?? fallback ?? t('a shared project') : t('Inbox')),
    [projectById],
  )
  const titles = useMemo(() => {
    const m = new Map(tasks.map((tk) => [tk.id, tk.title]))
    for (const e of older) if (e.taskId && e.taskTitle && !m.has(e.taskId)) m.set(e.taskId, e.taskTitle)
    return m
  }, [tasks, older])
  const actors = useMemo(() => [...new Set(all.map((e) => e.actor))].sort((a, b) => name(a).localeCompare(name(b))), [all, name])

  const open = useCallback((e: ActivityEvent) => {
    if (e.taskId) openTaskInList({ id: e.taskId, project_id: e.projectId ?? null })
    else if (e.projectId) navigate({ view: 'project', id: e.projectId })
  }, [])

  // By touch a tap on a row opens what it is about, as a row of a list does; with a mouse a click selects and a double click opens.
  // A tap on the row's own controls, or on a word that explains itself in a tooltip (tooltip-tap), is theirs.
  const coarse = useMediaQuery('(pointer: coarse)')
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const idx = shown.findIndex((x) => x.id === selected)
  useShortcutScope('view', {
    'feed.down': () => setSelected(shown[Math.min(shown.length - 1, idx + 1)]?.id ?? null),
    'feed.up': () => setSelected(shown[Math.max(0, idx - 1)]?.id ?? null),
    'feed.open': (e) => { if (idx < 0 || isActivationTarget(e.target)) return false; open(shown[idx]) },
  }, { view: 'feed' })
  useEffect(() => {
    if (selected) document.querySelector(`[data-feed-id="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  async function loadOlder() {
    setState('loading')
    try {
      const page = await fetchFeed({ cursor, project, actor, kinds })
      setOlder((prev) => [...prev, ...page.events])
      setCursor(page.cursor)
      setMore(page.more)
      setState('idle')
    } catch (err) {
      setState(isNetworkError(err) ? 'idle' : 'error')
    }
  }

  // Until the log, its task titles, the projects and who you are are read: the skeleton, so rows do not rewrap (motion-polish D2).
  const loading = shared === null || local === null || !tasksRead || !projectsRead || meRead === undefined
  const today = dayOf(Date.now())
  const yesterday = dayOf(Date.now() - 86_400_000)
  const dayLabel = (d: string) => (d === today ? t('Today') : d === yesterday ? t('Yesterday') : dt.formatDate(d, d.slice(0, 4) === today.slice(0, 4) ? 'heading' : 'long'))
  const isNew = (e: ActivityEvent) => !!seenAtOpen && !!e.projectId && countsAsUnread(e, me ?? null) && e.ts > (seenAtOpen.get(e.projectId) ?? Number.POSITIVE_INFINITY)

  return (
    <PageBody width="list">
      {/* Project, Person and Kind are one Filter menu in the header (a sheet on a phone), never a row of selects (header-diet). */}
      <PageHeader title={t('Updates')} help="updates" barActions={!desktop}
        actions={(
          <Menu kind="menu" label={t('Filter')} align="end" width="sm:w-64" triggerProps={{ 'data-feed-filter': true }}
            triggerClassName={`ui-btn ui-btn--ghost ui-btn--sm touch-target px-2 py-1 ${project || actor || kinds.length ? 'text-accent' : ''}`}
            trigger={<Icon name="filter" />}>
            <MenuGroup label={t('Project')}>
              <MenuItem label={t('All shared projects')} checked={!project} onSelect={() => setProject('')} />
              {(shared ?? []).map((id) => <MenuItem key={id} label={projectName(id)} checked={project === id} onSelect={() => setProject(id)} data-feed-project={id} />)}
            </MenuGroup>
            <MenuGroup label={t('Person')}>
              <MenuItem label={t('Everyone')} checked={!actor} onSelect={() => setActor('')} />
              {actors.map((a) => <MenuItem key={a} label={name(a)} checked={actor === a} onSelect={() => setActor(a)} data-feed-actor={a} />)}
            </MenuGroup>
            <MenuGroup label={t('Kind')}>
              {FEED_KINDS.map((k) => (
                <MenuItem key={k.value} label={k.label} checked={kinds.includes(k.value)} keepOpen data-kind-item={k.value}
                  onSelect={() => setKinds(FEED_KINDS.map((x) => x.value).filter((v) => (v === k.value ? !kinds.includes(v) : kinds.includes(v))))} />
              ))}
              <MenuItem label={t('All changes')} checked={kinds.length === 0} onSelect={() => setKinds([])} data-kind-item="all" />
            </MenuGroup>
          </Menu>
        )} />
      {loading ? <Skeleton shape="row" count={6} label={t('Loading activity')} /> : shared.length === 0 ? (
        <p className="py-12 text-center text-body text-faint">{t('Share a project to see what others change here.')}</p>
      ) : shown.length === 0 && local ? (
        <p className="py-12 text-center text-body text-faint">{project || actor || kinds.length ? t('No activity matches these filters.') : t('No activity on this device yet.')}</p>
      ) : null}
      <div className="space-y-4">
        {!loading && groups.map((g) => (
          <section key={g.day} aria-label={dayLabel(g.day)}>
            {/* A day is a group bar in sentence case, as every list's groups are (header-diet). */}
            <ListGroupHeader title={dayLabel(g.day)} bar />
            <ol className="divide-y divide-(--ot-border)" aria-label={t('Activity')}>
              {g.events.map((e, i) => {
                // The project once per run of its rows (header-diet): a row repeats it only when it changes.
                const sameProject = i > 0 && (g.events[i - 1].projectId ?? null) === (e.projectId ?? null)
                const title = e.taskId ? e.taskTitleThen || titles.get(e.taskId) || e.taskTitle || t('a task') : null
                const p = e.projectId ? projectById.get(e.projectId) : undefined
                const fresh = isNew(e)
                // A link, not a button: it stays inline and wraps with its sentence on a phone (header-diet).
                const link = title && e.entity !== 'project' ? (
                  <a href={e.taskId ? routePath({ view: 'task', id: e.taskId }) : '#'} className="text-default underline decoration-dotted"
                    onClick={(ev) => { if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return; ev.preventDefault(); open(e) }}>{title}</a>
                ) : null
                return (
                  <li key={e.id} data-feed-id={e.id} data-event={e.kind} data-actor={e.actor} data-unread={fresh || undefined}
                    onClick={(ev) => { setSelected(e.id); if (coarse && !(ev.target as Element).closest('a, button, [data-tip]')) open(e) }} onDoubleClick={() => open(e)}
                    className={`flex items-baseline gap-2 px-2 py-1.5 text-body ${e.id === selected ? 'bg-selected-row' : ''}`}>
                    <span className={`h-2 w-2 shrink-0 self-center rounded-full ${fresh ? 'bg-accent' : 'bg-transparent'}`}>{fresh && <span className="sr-only">{t('New')}</span>}</span>
                    <span className="min-w-0 flex-1">
                      <span className="text-muted">{activityLine(isOwnEvent(e.actor, e, me), guestActorLabel(e) ?? name(e.actor),
                        link && e.entity === 'comment' ? describeCommentOn(e, link) : describeEvent(e, name, (id) => projectName(id), undefined, undefined, (id) => id === me),
                        (s) => <strong className="font-medium text-default">{s}</strong>)}</span>
                      {link && e.entity !== 'comment' && <> · {link}</>}
                      {isPending(e, pending) && <Tooltip label={t('Not yet synced')}><span className="ms-1 rounded-chip text-meta italic text-warning" tabIndex={0}>{t('(pending)')}</span></Tooltip>}
                      {!sameProject && <span className="mt-0.5 flex items-center gap-1 text-meta text-faint" data-feed-project-line>
                        {p ? <ProjectMark project={p} size="xs" />
                          : <span className="inline-block h-2 w-2 rounded-full bg-hue-solid" data-hue={hueFor(undefined)} aria-hidden />}
                        <button type="button" className="min-h-6 min-w-0 truncate text-start hover:underline" onClick={() => e.projectId && navigate({ view: 'project', id: e.projectId })}>
                          {projectName(e.projectId, e.projectName)}
                        </button>
                      </span>}
                    </span>
                    <time className="shrink-0 text-meta text-faint" dateTime={new Date(e.ts).toISOString()}>
                      {dt.formatInstant(e.ts, 'time')}
                    </time>
                  </li>
                )
              })}
            </ol>
          </section>
        ))}
      </div>
      {!loading && more && online && shared && shared.length > 0 && (
        <Button variant="ghost" size="sm" className="mt-3 text-meta" disabled={state === 'loading'} onClick={() => void loadOlder()}>
          {state === 'loading' ? t('Fetching older updates…') : t('Load older updates')}
        </Button>
      )}
      {state === 'error' && <ErrorText className="mt-2">{t('Older updates could not be loaded.')}</ErrorText>}
    </PageBody>
  )
}
