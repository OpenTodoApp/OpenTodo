import { SettingsPendingGate } from './settingsPending'
import { PersonAvatar } from './PersonAvatar'
import { Badge, Icon, type IconName, Input, LearnMore, PageBody, PageHeader, SettingsPageProvider, TruncatedText, useMediaQuery, useSettingsPageLead, Kbd } from '../ui'
import { type FormEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import type { User } from '../lib/types'
import { LEGACY_SETTINGS_IDS, SETTINGS_TWO_COLUMN_QUERY, navigate, routePath, type SettingsSectionId } from './router'
import { firstSection, groupedSections, resolvePage, resolveSection, scopeOf, soleVisiblePage, visiblePages, type SettingsPage, type SettingsScope, type SettingsSection } from './settingsSections'
import { anchorTarget, entryRoute, openSetting, requestSettingsFocus, searchSettingsRanked, takeSettingsFocus, type RankedSettingHit } from './settingsIndex'
import { ConfigWarningsNotice } from './ConfigWarnings'
import { msg, t } from '../lib/i18n'
import { cardIcon, SETTINGS_SEARCH_SUGGESTIONS } from '../lib/settingsCopy'
import { ACCOUNT_ROLE_LABEL } from '../lib/roleNames'
import { useShortcutScope } from './shortcuts'
import { keysOf } from '../lib/shortcuts'
import { followLink } from './settingsLinks'
import { SettingsOverview } from './SettingsOverview'
import { TrySomethingNew } from './TrySomethingNew'
import { SettingsHome } from './SettingsHome'
import { SectionDemoNote, SettingsPageContent } from './settingsPages'
import { useServerVersion } from '../lib/serverVersion'
import { useNewsDot } from '../lib/whatsNew'
import { NewsDot } from './NewsDot'
import { composing } from '../lib/composeKey'

export { followLink }

/** Each page's Help screen (documentation "Help links name the same screens"); the guide's `screens` resolve them. */
const PAGE_HELP_SCREENS: Record<SettingsSectionId, string> = {
  account: 'settings/account', workspaces: 'settings/workspaces', appearance: 'settings/appearance', general: 'settings/general', features: 'settings/features',
  notifications: 'settings/notifications', capture: 'settings/capture', about: 'settings/about', ai: 'settings/assistant', integrations: 'settings/integrations', data: 'settings/data',
  people: 'settings/people', server: 'settings/server',
}

export { SETTINGS_TWO_COLUMN_QUERY }

/** How long a setting opened from search or a link stays highlighted (settings-subpages D3). */
export const HIGHLIGHT_MS = 1600

/** Scrolls to the element, focuses it and tints it briefly, so the eye finds the setting that was asked for. */
function revealSetting(el: HTMLElement): void {
  el.scrollIntoView({ block: 'start' })
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
  el.focus({ preventScroll: true })
  // A card heading tints its card; a row or a wrapper tints itself.
  const target = el.closest<HTMLElement>('[data-settings-card]') && /^H[23]$/.test(el.tagName) ? el.closest<HTMLElement>('[data-settings-card]')! : el
  target.setAttribute('data-settings-highlight', 'on')
  setTimeout(() => target.setAttribute('data-settings-highlight', 'off'), HIGHLIGHT_MS)
  setTimeout(() => target.removeAttribute('data-settings-highlight'), HIGHLIGHT_MS + 400)
}

/**
 * Runs `fn` once the page's cards are revealed (settingsPending): an element under
 * a settling gate is invisible and cannot take focus yet. Returns the cleanup.
 */
function whenSettled(el: HTMLElement, fn: () => void): () => void {
  let frame = 0
  const started = performance.now()
  const tick = () => {
    if (!el.closest('[data-settings-settling]') || performance.now() - started > 2000) fn()
    else frame = requestAnimationFrame(tick)
  }
  tick()
  return () => cancelAnimationFrame(frame)
}

// The sub-page a person left by going back to its overview, whose row then takes focus.
let leftPage: { section: string; page: string } | null = null

/**
 * Settings (OpenSpec change ux-overhaul, settings-navigation, design D6; settings-subpages):
 * one layout. The section list (profile card, search, groups, footer) is the left
 * column from 1024 px and the whole screen below it; `/settings/<id>` opens a
 * section as a page, and a section with sub-pages opens its overview, whose rows
 * open `/settings/<id>/<page>`. Below 1024 px each level is its own page with a back
 * action to the level above. Legacy ids and anchors open the page that now holds
 * their content, and an unknown or hidden id opens the first visible section (or the
 * section's overview), all replacing the address.
 */
export function SettingsView({ user, onLogout, section, page: pageId, anchor }: { user: User; onLogout: () => void; section?: SettingsSectionId; page?: string; anchor?: string }) {
  const current = resolveSection(user, section)
  const twoColumn = useMediaQuery(SETTINGS_TWO_COLUMN_QUERY)
  const first = firstSection(user)
  const parts = typeof location !== 'undefined' ? location.pathname.split('/') : []
  const requested = parts[2]
  const requestedPage = parts[3]
  const hash = typeof location !== 'undefined' ? decodeURIComponent(location.hash.slice(1)) : ''
  // The page shown: the section, or the first one for an unknown section; on wide screens `/settings` shows the Settings home.
  const isHome = twoColumn && !section && (!requested || requested === 'import')
  const shown: SettingsSection | null = current ?? (!isHome && (twoColumn || (requested && requested !== 'import')) ? first : null)
  const pages = shown ? visiblePages(user, shown) : []
  const hasOverview = pages.length > 0
  const resolvedSub: SettingsPage | null = shown && current ? resolvePage(user, shown, pageId) : null
  // settings-calm D1: from 1024 px, opening a section with sub-pages opens its first sub-page directly instead of a duplicate overview,
  // unless the section's overview says more than the pane (ai-settings-clarity D1).
  const skipsOverview = twoColumn && hasOverview && shown?.overview !== 'always'
  const sub: SettingsPage | null = resolvedSub ?? (skipsOverview ? pages[0] : null)
  const sole = shown ? soleVisiblePage(user, shown) : null

  const headingRef = useRef<HTMLHeadingElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const paneRef = useRef<HTMLElement>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const rankedHits = useMemo(() => searchSettingsRanked(searchQuery, user), [searchQuery, user])
  const shownId = shown?.id
  const subId = sub?.id
  const onSearchChange = (next: string) => { setSearchQuery(next); setActiveIndex(0) }
  const openRanked = (hit: RankedSettingHit) => {
    setSearchQuery('')
    setActiveIndex(0)
    openSetting(user, { section: hit.entry.section, page: hit.entry.page, anchor: hit.entry.anchor })
  }
  // Focus follows navigation: the setting a link or the search asked for, the row of the
  // sub-page just left (back to its overview), else the page heading.
  useEffect(() => {
    const target = anchor ?? takeSettingsFocus() ?? (hash || null)
    const el = target ? document.getElementById(target) : null
    const back = !subId && shownId && leftPage?.section === shownId
      ? document.querySelector<HTMLElement>(`[data-settings-subpage="${leftPage.page}"]`) : null
    leftPage = subId && shownId ? { section: shownId, page: subId } : null
    if (el) return whenSettled(el, () => revealSetting(el))
    if (back) return whenSettled(back, () => back.focus())
    // The page title: the header's h1, or the shell's phone bar below 768 px, else the page.
    const heading = headingRef.current ?? document.querySelector<HTMLElement>('[data-phone-title]') ?? pageRef.current
    if (heading && !heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1')
    heading?.focus({ preventScroll: true })
    // The hash only matters on the first render of an address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownId, subId, anchor])

  // Address repair, in place so Back leaves Settings (settings-navigation "Legacy settings addresses").
  // After the focus effect, so a setting it asks the next page to focus is not taken here.
  useEffect(() => {
    if (!requested || requested === 'import') return
    if (!current) { navigate({ view: 'settings', section: first.id }, { replace: true }); return }
    // An anchor of an earlier layout (/settings/integrations#webhooks, /settings/account/profile#habits) opens the page that holds it.
    const moved = hash ? anchorTarget(user, current.id, hash) : null
    if (moved && (moved.section !== current.id || (moved.page && moved.page !== pageId))) {
      if (moved.anchor) requestSettingsFocus(moved.anchor)
      navigate({ view: 'settings', section: moved.section, ...(moved.page ? { page: moved.page } : {}) }, { replace: true })
      return
    }
    const canonical = { view: 'settings' as const, section: current.id, ...(sub ? { page: sub.id } : {}) }
    // A moved sub-page (LEGACY_SUBPAGES: /settings/ai/mcp → /settings/ai/apps) shows its new address too.
    const relocated = requested !== current.id || (!!requestedPage && !!resolvedSub && requestedPage !== resolvedSub.id)
    if (requested in LEGACY_SETTINGS_IDS || relocated || (requestedPage && !resolvedSub) || (skipsOverview && !resolvedSub)) navigate(canonical, { replace: true })
  }, [requested, requestedPage, section, pageId, current, sub, resolvedSub, skipsOverview, first.id, hash, user])

  if (!shown && !isHome) {
    return (
      <PageBody width="form" className="space-y-6" data-settings-overview>
        <PageHeader title={t('Settings')} titleRef={headingRef} titleTabIndex={-1} help="settings" sticky={false} />
        <SettingsList user={user} />
      </PageBody>
    )
  }
  if (isHome) {
    return (
      <div ref={pageRef} className="outline-none" data-settings-section="home">
        <div className="px-page-gutter">
          <PageHeader title={t('Settings')} titleRef={headingRef} titleTabIndex={-1} help="settings" sticky={false} />
        </div>
        <div className="lg:-mt-page-gap lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
          <aside ref={paneRef} className="hidden border-e border-soft lg:sticky lg:top-0 lg:block lg:max-h-[calc(100dvh-4.5rem)] lg:min-h-[calc(100dvh-4.5rem)] lg:self-start lg:overflow-y-auto lg:ps-page-gutter lg:pe-3 lg:py-3 ui-scroller" aria-label={t('Settings')} data-settings-pane>
            <SettingsList user={user} compact
              query={searchQuery} onQueryChange={onSearchChange} hits={rankedHits}
              activeIndex={activeIndex} onActiveIndexChange={setActiveIndex} onOpenResult={openRanked}
              onEscapeEmpty={() => paneRef.current?.querySelector<HTMLElement>('[data-settings-link]')?.focus()} />
          </aside>
          <div className="min-w-0 space-y-8 px-page-gutter pt-page-section pb-10 lg:max-w-[59rem]" data-settings-width="wide">
            {searchQuery.trim() ? (
              <SettingsSearchResults user={user} query={searchQuery} hits={rankedHits} activeIndex={activeIndex}
                onActiveIndexChange={setActiveIndex} onOpen={openRanked} onSuggest={onSearchChange} />
            ) : (
              <SettingsHome user={user} />
            )}
          </div>
        </div>
      </div>
    )
  }
  if (!shown) return null
  const title = sub?.label ?? shown.label
  const toSection = { view: 'settings' as const, section: shown.id }
  // precision-settings D1–D3: from 1024 px the header is a breadcrumb across the surface,
  // the navigation pane sits under it on a hairline, and the page opens with its title
  // and lead line; below 1024 px the header carries Back and each level is its own page.
  const crumb = twoColumn && (
    <span className="flex min-w-0 shrink items-center gap-1 text-h3 font-normal text-muted" data-settings-crumb>
      <a href={routePath({ view: 'settings' })} className="shrink-0 rounded-control pointer-coarse:-my-3 pointer-coarse:py-3 hover:text-default focus-visible:outline-2 focus-visible:outline-focus"
        onClick={(e) => followLink(e, { view: 'settings' })}>{t('Settings')}</a>
      <Icon name="chevron-right" size="xs" />
      {sub && (
        <>
          <a href={routePath(toSection)} className="truncate rounded-control pointer-coarse:-my-3 pointer-coarse:py-3 hover:text-default focus-visible:outline-2 focus-visible:outline-focus"
            onClick={(e) => followLink(e, toSection)} data-settings-crumb-section>{shown.label}</a>
          <Icon name="chevron-right" size="xs" />
        </>
      )}
    </span>
  )
  const back = sub
    ? { label: shown.label, href: routePath(toSection), onClick: () => navigate(toSection) }
    : { label: t('Settings'), href: routePath({ view: 'settings' }), onClick: () => navigate({ view: 'settings' }), hideFrom: 'lg' as const }
  // settings-see-and-try D3: a page with a preview beside its rows needs the wide column too.
  const wide = shown.id === 'workspaces' || (!sub && !!sole && PREVIEW_PAGES.has(`${shown.id}/${sole.id}`))
  return (
    <div ref={pageRef} className="outline-none" data-settings-section={shown.id} data-settings-page={sub?.id}>
      <div className="px-page-gutter">
        <PageHeader title={title} leading={crumb} titleRef={headingRef} titleTabIndex={-1} help={sub?.help ?? PAGE_HELP_SCREENS[shown.id]} sticky={false}
          back={twoColumn && sub ? undefined : back} />
      </div>
      <div className="lg:-mt-page-gap lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
        {twoColumn && (
          <aside ref={paneRef} className="hidden border-e border-soft lg:sticky lg:top-0 lg:block lg:max-h-[calc(100dvh-4.5rem)] lg:min-h-[calc(100dvh-4.5rem)] lg:self-start lg:overflow-y-auto lg:ps-page-gutter lg:pe-4 lg:py-5 ui-scroller" aria-label={t('Settings')} data-settings-pane>
            <SettingsList user={user} current={shown.id} page={sub?.id} inPage={!!sub} compact
              query={searchQuery} onQueryChange={onSearchChange} hits={rankedHits}
              activeIndex={activeIndex} onActiveIndexChange={setActiveIndex} onOpenResult={openRanked}
              onEscapeEmpty={() => paneRef.current?.querySelector<HTMLElement>('[data-settings-link]')?.focus()} />
          </aside>
        )}
        {/* workspaces-settings-v2 D2: the Workspaces page's two panes need 56 rem; every other section keeps 45 (precision-settings D3). */}
        <div className={`min-w-0 space-y-8 px-page-gutter pt-page-section pb-16 lg:ps-8 ${wide ? 'lg:max-w-[60rem]' : 'lg:max-w-[49rem]'}`} data-settings-width={wide ? 'wide' : 'form'}>
          {twoColumn && searchQuery.trim() ? (
            <SettingsSearchResults user={user} query={searchQuery} hits={rankedHits} activeIndex={activeIndex}
              onActiveIndexChange={setActiveIndex} onOpen={openRanked} onSuggest={onSearchChange} />
          ) : (
            <SettingsPageProvider key={`${shown.id}/${sub?.id ?? ''}`} title={title}>
              <SettingsPageHead title={title} showTitle={twoColumn} scope={scopeOf(shown, sub ?? sole)}
                lead={!sub && sole && PREVIEW_PAGES.has(`${shown.id}/${sole.id}`) ? '' : sub ? (PAGE_LEADS[`${shown.id}/${sub.id}`] ? t(PAGE_LEADS[`${shown.id}/${sub.id}`]) : undefined) : PAGE_LEADS[shown.id] ? t(PAGE_LEADS[shown.id]) : shown.description(user)} />
              <SettingsPendingGate key={`${shown.id}/${sub?.id ?? ''}`}>
                {hasOverview && !sub
                  ? <SettingsOverviewPage section={shown} user={user} />
                  : <SettingsPageContent section={shown} page={sub} sole={sole} user={user} onLogout={onLogout} />}
              </SettingsPendingGate>
            </SettingsPageProvider>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * Pages that show what their choices do beside them (settings-see-and-try D3, D4): the
 * preview says what the page is for, so it has no lead line, and it takes the wide column.
 */
const PREVIEW_PAGES: ReadonlySet<string> = new Set(['appearance/theme', 'notifications/reminders'])

/**
 * The lead line of a sub-page whose sections all keep their headings (OpenSpec
 * change settings-foundation, design D1): one sentence saying what the page is for.
 * Other pages lead with their sole section's line, or the section's description.
 * Kept here, in the lazy Settings chunk, not in the copy table the shell loads.
 */
const PAGE_LEADS: Readonly<Record<string, string>> = {
  // settings-features-section D3: the section's list line names features; its page says what a switch does.
  features: msg('Optional features you can turn on or off. Turning one off keeps your data.'),
  'account/profile': msg('Who you are on this server, and how much of the method the app shows.'),
  // Two sections (the assistant and the agent accounts), so the page leads with its own line.
  'ai/apps': msg('Apps such as Claude or ChatGPT that use your tasks, and what they may do.'),
  'ai/routines': msg('Routines that use an AI step, and what the assistant keeps about you to answer better.'),
  'ai/agents': msg('An AI with its own account: it works in the projects you choose and takes the tasks you assign it.'),
  'account/security': msg('Your password, second factor and passkeys, and where you are signed in.'),
  'general/start': msg('Where the app opens, the briefing, and how Today fills up.'),
  // Two sections (Default reminders and Sound, reminder-sound D1), so the page leads with its own line.
  'notifications/reminders': msg('The reminder a task gets with its date, and whether reminders make a sound.'),
  'notifications/push': msg('Reminders on this device and how notifications reach it.'),
  'capture/quick-add': msg('How quick add reads what you type, and where new tasks go.'),
  'people/users': msg('Accounts and pending invitations.'),
  'people/access-policies': msg('Rules for signing in and inviting people that apply to every account.'),
  'ai/assistant': msg('The assistant inside OpenTodo: its provider, your consent and what it may do.'),
  'integrations/tokens': msg('Keys that let scripts and the command-line tool act as you. Each one can be revoked at any time.'),
  'server/backups': msg('Copies of the whole server, where they go, and how to restore one.'),
  'appearance/layout': msg('The sidebar you navigate with, and how a task opens.'),
  'features/notes': msg('Daily notes, and the older notes Resurface brings back.'),
  'features/all': msg('Turn on only what you use; everything else stays out of the way.'),
  'account/language': msg('The language, the date and time formats, and the calendar grid.'),
  'server/defaults': msg('What every account starts with: the map provider and what a click on a task does.'),
}

/**
 * The page head (settings-foundation D1, D4): the title from 1024 px (the header's h1
 * names the page for assistive technology), then on every width the lead line, which
 * is the page's own sentence or the line of the section that gave up its heading,
 * and whom the page applies to when that is not the viewer's account alone.
 */
function SettingsPageHead({ title, showTitle, lead, scope }: { title: string; showTitle: boolean; lead?: string; scope?: SettingsScope }) {
  const sectionLead = useSettingsPageLead()
  const line = lead ?? sectionLead?.description
  return (
    <div data-settings-page-head>
      {showTitle && <p aria-hidden="true" className="text-h1 text-strong">{title}</p>}
      {(line || sectionLead?.learnMore) && (
        <p className={`${showTitle ? 'mt-2 ' : ''}max-w-[72ch] text-body text-muted`} data-settings-lead>
          {line}
          {!lead && sectionLead?.learnMore && <>{line ? ' ' : ''}<LearnMore screen={sectionLead.learnMore} topic={title} className="text-body" /></>}
        </p>
      )}
      {scope && (
        <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-soft bg-surface px-2.5 py-0.5 text-meta text-muted" data-settings-scope={scope}>
          <Icon name={scope === 'server' ? 'users' : scope === 'device' ? 'monitor' : 'user-round'} size="xs" />
          {scope === 'server' ? t('Applies to everyone on this server') : scope === 'device' ? t('This device only') : t('On all your devices')}
        </p>
      )}
    </div>
  )
}

/** A section's overview with the demo note when the demo refuses something on its pages. */
function SettingsOverviewPage({ section, user }: { section: SettingsSection; user: User }) {
  return (
    <>
      <SectionDemoNote section={section} user={user} />
      <SettingsOverview section={section} user={user} />
    </>
  )
}

/**
 * The section list (settings-navigation "Settings overview"): profile card, search,
 * the groups as labelled lists, the free-software footer. `compact` is the column
 * beside a section page.
 */
interface SettingsListProps {
  user: User
  current?: SettingsSectionId
  page?: string
  inPage?: boolean
  compact?: boolean
  query?: string
  onQueryChange?: (q: string) => void
  hits?: RankedSettingHit[]
  activeIndex?: number
  onActiveIndexChange?: (i: number) => void
  onOpenResult?: (hit: RankedSettingHit) => void
  onEscapeEmpty?: () => void
}

export function SettingsList({
  user, current, page, inPage = false, compact = false,
  query: controlledQuery, onQueryChange, hits: controlledHits,
  activeIndex: controlledActive, onActiveIndexChange, onOpenResult, onEscapeEmpty,
}: SettingsListProps) {
  // The About row's What's new dot (OpenSpec whats-new): one marker, read live.
  const newsDot = useNewsDot(useServerVersion())
  const controlled = controlledQuery !== undefined && !!onQueryChange
  const [localQuery, setLocalQuery] = useState('')
  const [localActive, setLocalActive] = useState(0)
  const query = controlled ? controlledQuery : localQuery
  const setQuery = (next: string) => {
    if (controlled) onQueryChange(next)
    else { setLocalQuery(next); setLocalActive(0) }
  }
  const activeIndex = controlled ? (controlledActive ?? 0) : localActive
  const setActiveIndex = (i: number) => {
    if (controlled && onActiveIndexChange) onActiveIndexChange(i)
    else setLocalActive(i)
  }
  const hits = useMemo(() => controlledHits ?? searchSettingsRanked(query, user), [controlledHits, query, user])
  const open = (hit: RankedSettingHit) => {
    if (onOpenResult) onOpenResult(hit)
    else {
      setQuery('')
      openSetting(user, { section: hit.entry.section, page: hit.entry.page, anchor: hit.entry.anchor })
    }
  }
  return (
    <div className={compact ? 'space-y-4' : 'space-y-6'} data-settings-list>
      {/* The pane beside a page (precision-settings D2) keeps only search and the groups. */}
      {!compact && <ProfileCard user={user} />}
      <SettingsSearch user={user} compact={compact} query={query} onQueryChange={setQuery}
        hits={hits} activeIndex={activeIndex} onActiveIndexChange={setActiveIndex}
        onOpen={open} onEscapeEmpty={onEscapeEmpty} showInlineResults={!controlled} />
      {!compact && <ConfigWarningsNotice user={user} />}
      <nav aria-label={t('Settings sections')} className={compact ? 'space-y-4' : 'space-y-6'}>
        {groupedSections(user).map(({ group, sections }) => (
          <section key={group.id} aria-labelledby={`group-${group.id}`}>
            <h2 id={`group-${group.id}`} className={compact ? 'px-2 pb-1 text-hint text-faint' : 'mb-2 px-1 text-hint font-semibold uppercase tracking-wide text-faint'}>{group.label}</h2>
            <ul className={compact ? 'space-y-0.5' : 'divide-y divide-(--ot-border) overflow-hidden rounded-card border border-default bg-surface shadow-1'}>{/* surface-lint-allow: the section list, not a section */}
              {sections.map((s) => {
                const on = s.id === current
                return (
                  <li key={s.id}>
                    <a href={routePath({ view: 'settings', section: s.id })} data-settings-link={s.id} aria-current={on ? (inPage ? 'true' : 'page') : undefined}
                      className={compact
                        ? `touch-target flex min-h-[1.875rem] pointer-coarse:min-h-11 items-center gap-2.5 rounded-control px-2 text-body focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${on ? 'bg-selected font-medium text-strong' : 'text-default hover:bg-hover'}`
                        : 'flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus dark:hover:bg-raised'}
                      onClick={(e) => followLink(e, { view: 'settings', section: s.id })}>
                      {compact
                        ? <span className={on ? 'text-strong' : 'text-muted'}><Icon name={s.icon} /></span>
                        : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-accent-soft text-on-accent-soft"><Icon name={s.icon} size="md" /></span>}
                      <span className="min-w-0 flex-1">
                        <span className={`block font-medium ${compact ? 'truncate' : ''}`}>{s.label}</span>
                        {!compact && <span className="block text-meta text-muted">{s.description(user)}</span>}
                      </span>
                      {s.id === 'about' && newsDot && <NewsDot />}
                      {!compact && <span className="text-faint"><Icon name="chevron-right" /></span>}
                    </a>
                    {compact && on && <PanePages user={user} section={s} page={page} />}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </nav>
      {/* settings-see-and-try D7: on the phone's list, the features that are off, after the sections. */}
      {!compact && <TrySomethingNew />}
      {/* About is set apart from the sections, at the list's end (settings-regroup D1). */}
      {compact ? (
        <a href={routePath({ view: 'settings', section: 'about' })} data-settings-link="about" aria-current={current === 'about' ? (inPage ? 'true' : 'page') : undefined}
          className={`touch-target flex min-h-[1.875rem] pointer-coarse:min-h-11 items-center gap-2.5 rounded-control px-2 text-meta focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${current === 'about' ? 'bg-selected font-medium text-strong' : 'text-muted hover:bg-hover'}`}
          onClick={(e) => followLink(e, { view: 'settings', section: 'about' })}>
          <Icon name="heart" />{t('About and support')}{newsDot && <NewsDot />}
        </a>
      ) : (
        <p className="text-meta text-faint">
          {t('OpenTodo is free software (AGPL-3.0). No telemetry, no tracking, no subscription.')}<a className="ms-1 underline" href="https://github.com/OpenTodoApp/OpenTodo" target="_blank" rel="noreferrer">{t('Source code')}</a>
          {' · '}<a className="underline" href={routePath({ view: 'settings', section: 'about' })} data-settings-link="about" onClick={(e) => followLink(e, { view: 'settings', section: 'about' })}>{t('About and support')}</a>{newsDot && <NewsDot />}
        </p>
      )}
    </div>
  )
}

/**
 * The open section's sub-pages under its row in the wide pane (OpenSpec settings-tree D1):
 * indented rows linking to the same addresses as the overview. Nothing for a section
 * without sub-pages, or one the viewer sees as a single page.
 */
function PanePages({ user, section, page }: { user: User; section: SettingsSection; page?: string }) {
  const pages = visiblePages(user, section)
  if (pages.length === 0) return null
  return (
    <ul className="mt-1 mb-1.5 ms-3.5 space-y-0.5 border-s border-soft ps-2.5" aria-label={section.label} data-settings-pane-pages={section.id}>
      {pages.map((p) => {
        const on = p.id === page
        return (
          <li key={p.id}>
            <a href={routePath({ view: 'settings', section: section.id, page: p.id })} data-settings-pane-page={p.id} aria-current={on ? 'page' : undefined}
              className={`touch-target flex min-h-[1.875rem] pointer-coarse:min-h-11 items-center gap-2 rounded-control px-2 text-body focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${on ? 'bg-selected font-medium text-strong' : 'text-default hover:bg-hover'}`}
              onClick={(e) => followLink(e, { view: 'settings', section: section.id, page: p.id })}>
              <span className={on ? 'text-strong' : 'text-muted'}><Icon name={p.icon} size="xs" /></span>
              <TruncatedText text={p.label} className="min-w-0 flex-1" />
            </a>
          </li>
        )
      })}
    </ul>
  )
}

/** The search field (settings-navigation "Settings search"): ranked results, keyboard navigation, empty-state suggestions. */
function SettingsSearch({
  user, compact = false, query, onQueryChange, hits, activeIndex, onActiveIndexChange, onOpen, onEscapeEmpty, showInlineResults,
}: {
  user: User
  compact?: boolean
  query: string
  onQueryChange: (q: string) => void
  hits: RankedSettingHit[]
  activeIndex: number
  onActiveIndexChange: (i: number) => void
  onOpen: (hit: RankedSettingHit) => void
  onEscapeEmpty?: () => void
  showInlineResults: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  // `/` focuses the field from anywhere on a Settings page (precision-settings D2).
  useShortcutScope('view', { 'settings.search': () => inputRef.current?.focus() }, { view: 'settings' })
  const slash = keysOf('settings.search')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const target = hits[activeIndex] ?? hits[0]
    if (target) onOpen(target)
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (composing(e)) return
    if (e.key === 'ArrowDown' && hits.length) {
      e.preventDefault()
      onActiveIndexChange(Math.min(activeIndex + 1, hits.length - 1))
    } else if (e.key === 'ArrowUp' && hits.length) {
      e.preventDefault()
      onActiveIndexChange(Math.max(activeIndex - 1, 0))
    } else if (e.key === 'Escape') {
      e.preventDefault()
      if (query) onQueryChange('')
      else onEscapeEmpty?.()
    }
  }
  return (
    <form role="search" onSubmit={submit} className="space-y-2" data-settings-search>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 inset-s-2.5 -translate-y-1/2 text-faint"><Icon name="search" size="sm" /></span>
        <Input ref={inputRef} type="search" value={query} onChange={(e) => onQueryChange(e.target.value)} onKeyDown={onKey}
          placeholder={t('Search settings')} aria-label={t('Search settings')} autoComplete="off" aria-keyshortcuts={slash}
          className={compact ? 'min-h-8 py-1 pe-8 ps-8 text-body' : 'ps-8'} />
        {!query && slash && <Kbd aria-hidden="true" className="pointer-events-none absolute top-1/2 inset-e-2 -translate-y-1/2" k={slash} only />}
      </div>
      {showInlineResults && query.trim() && (
        <SettingsSearchResults user={user} query={query} hits={hits} activeIndex={activeIndex}
          onActiveIndexChange={onActiveIndexChange} onOpen={onOpen} onSuggest={onQueryChange} />
      )}
    </form>
  )
}

/** Full-width ranked search results and empty-state suggestions (settings-navigation "Settings search"). */
function SettingsSearchResults({
  user, query, hits, activeIndex, onActiveIndexChange, onOpen, onSuggest,
}: {
  user: User
  query: string
  hits: RankedSettingHit[]
  activeIndex: number
  onActiveIndexChange: (i: number) => void
  onOpen: (hit: RankedSettingHit) => void
  onSuggest: (q: string) => void
}) {
  const trimmed = query.trim()
  if (hits.length === 0) {
    return (
      <div className="space-y-3 py-2" data-settings-results>
        <p className="text-body text-muted">{t('No setting matches “{trim}”.', { trim: trimmed })}</p>
        <div className="flex flex-wrap gap-2" data-settings-suggestions>
          {SETTINGS_SEARCH_SUGGESTIONS.map((s) => {
            const label = t(s)
            return (
              <button key={s} type="button" data-settings-suggestion={s}
                className="rounded-control border border-default bg-surface px-2.5 py-1 text-meta text-default hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus"
                onClick={() => onSuggest(label)}>
                {label}
              </button>
            )
          })}
        </div>
      </div>
    )
  }
  return (
    <ul className="divide-y divide-(--ot-border)" aria-label={t('Matching settings')} data-settings-results>
      {hits.map((hit, i) => {
        const en = hit.entry
        const active = i === activeIndex
        const icon = cardIcon(en.anchor)
        return (
          <li key={`${en.section}:${en.cardId}:${en.rowKey ?? 'card'}`}>
            <a href={routePath(entryRoute(user, en))}
              data-settings-result={`${en.section}:${en.anchor}`}
              data-settings-result-index={i}
              data-active={active ? 'true' : undefined}
              aria-current={active ? 'true' : undefined}
              className={`flex min-h-11 items-start gap-3 rounded-control px-3 py-2.5 text-body focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${active ? 'bg-selected' : 'hover:bg-hover'}`}
              onMouseEnter={() => onActiveIndexChange(i)}
              onClick={(e) => { if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); onOpen(hit) }}>
              {icon ? <span className="mt-0.5 text-muted"><Icon name={icon as IconName} size="sm" /></span> : null}
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-medium text-strong">{en.label}</span>
                  <span className="text-meta text-muted">{hit.path}</span>
                </span>
                {en.description && <span className="mt-0.5 block text-meta text-muted">{en.description}</span>}
              </span>
            </a>
          </li>
        )
      })}
    </ul>
  )
}


/** Who is signed in: avatar initials, name, email and role (the list and Account). */
export function ProfileCard({ user, compact = false }: { user: User; compact?: boolean }) {
  return (
    <div id="profile" className={`flex flex-wrap items-center gap-3 rounded-card border border-default bg-surface ${compact ? 'p-3' : 'gap-4 p-4'} shadow-1`} data-profile-card>{/* surface-lint-allow: the profile card above the list */}
      <PersonAvatar id={user.id} name={user.name || user.email} size={compact ? 'md' : 'lg'} />
      {/* The role wraps under the card when the name needs the width (a phone with a large
          text size, precision-polish-2), so the name is not cut to a letter. */}
      <div className="min-w-0 flex-[1_1_8rem]">
        <p className="user-text truncate text-body font-semibold text-default">{user.name || user.email}</p>
        <TruncatedText as="p" className="user-text text-meta text-muted" text={user.email} />
      </div>
      <Badge hue={user.role === 'owner' ? 'green' : user.role === 'admin' ? 'indigo' : 'slate'}>{ACCOUNT_ROLE_LABEL[user.role]}</Badge>
    </div>
  )
}
