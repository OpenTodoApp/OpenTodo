// The page template (OpenSpec change ux-overhaul, design-system "Page template
// primitives", app-shell "Page template"): every view renders a PageHeader inside a
// PageBody that fills the content surface (precision-shell D3). From 768 px every page
// has one compact 40 px row (`page-row`, calm-precise-desktop D2): the title at the
// header step, the lead line beside it, the actions, the overflow menu and Help; a day
// page (Today, Upcoming) adds its briefing as one quiet line under that row. The
// header stays visible while the content scrolls. Below 768 px the shell's bar takes
// the title and the actions, except on a day page, whose title, date and briefing stay
// in the page under the bar and scroll with it (precision-phone D1). A header narrower
// than 40 rem (a tablet beside the sidebar, a list beside the docked task panel) keeps
// its row as the phone bar does: Help joins the menu, the title gives way before the
// actions wrap, and the lead line shows whole or not at all (tablet-header-room).
// Every page shares one rhythm (page-rhythm-tokens): the `page-gutter` at the sides,
// `page-top` above the header row and `page-gap` between the header and the content,
// spacing tokens in index.css that PageBody and this header apply, so no view sets its own.
import { createContext, use, useEffect, useMemo, useRef, useState, type HTMLAttributes, type ReactNode, type Ref, type RefObject } from 'react'
import { openHelp } from '../../lib/helpRequest'
import { takePageMenuRequest, usePageMenuRequest } from '../../lib/surfaceRequests'
import { Menu } from '../overlay/Menu'
import { MenuItem, MenuTailContext, type MenuTail } from '../Menu'
import { IconButton, LinkButton } from '../Button'
import { Icon, type IconName } from '../Icon'
import { TruncatedText } from '../TruncatedText'
import { setPageBar } from './pageBar'
import { DESKTOP_HEADER_QUERY, useMediaQuery } from '../useMediaQuery'
import { useCut, useNarrow } from '../useHeaderRoom'
import { t } from '../../lib/i18n'

export type PageWidth = 'list' | 'form' | 'wide' | 'full'

/**
 * Which frame a page has (page-rhythm D3): `standalone` (no layout switch) is its
 * content width plus the padding; `layout` (a project, a board or timeline
 * view, the calendars) is the shared 80 rem frame, content from its left edge.
 */
export type PageFrame = 'standalone' | 'layout'

/** The page frame (app-shell "Page template"): the whole content surface (precision-shell D3); `data-page-body` keeps a form's fields at 42 rem (index.css), `data-page-frame` names the frame. */
export const PAGE_FRAME = 'page-frame min-w-0 w-full'

export interface PageBodyProps extends HTMLAttributes<HTMLDivElement> {
  /** list, wide and full: the whole content surface; form: fields at 42 rem from the left edge (settings and forms). */
  width?: PageWidth
  /** No bottom padding: the page's own scroller (a board, the calendar grid) fills the column. */
  flush?: boolean
  /** The frame (page-rhythm D3): standalone unless the page offers a layout switch; a `full` page is always a layout page. */
  frame?: PageFrame
  /** The page's element, for a page that measures its column (tablet-header-room). */
  ref?: Ref<HTMLDivElement>
  children: ReactNode
}

/** A page: its frame with the padding; the content inside takes the page type's width. */
export function PageBody({ width = 'list', flush = false, frame, className, children, ...rest }: PageBodyProps) {
  const kind = frameKind(width, frame)
  return (
    <div {...rest} data-page-body={width} data-page-frame={kind} className={`${PAGE_FRAME} px-page-gutter ${flush ? '' : 'pb-6'}${className ? ` ${className}` : ''}`}>
      {children}
    </div>
  )
}

/** The frame of a page: a `full` page fills the shared frame, so it is a layout page. */
export function frameKind(width: PageWidth, frame?: PageFrame): PageFrame {
  return width === 'full' ? 'layout' : frame ?? 'standalone'
}

export interface PageHeaderProps {
  /** The page title; a string renders in the page title size, a node (an inline rename field) is placed as is. */
  title: ReactNode
  /** The lead line under the title (page-rhythm D1): a date and totals, members and role, a count, a read-only note. */
  meta?: ReactNode
  /** Below 768 px, the line under the title in the shell's bar (the board's current column); defaults to the lead line. */
  subtitle?: ReactNode
  /** Before the title: a colour dot or an icon. */
  leading?: ReactNode
  /** Up to two visible actions; everything else goes in `overflow`. */
  actions?: ReactNode
  /** Below 768 px `actions` sit in the shell's bar (two slots at most) instead of a row in the page (phone-v2 D1). */
  barActions?: boolean
  /** Below 768 px one action for the shell's bar while `actions` stay in the page's row (the calendar's Today, calm-calendar). */
  barAction?: ReactNode
  /** Menu items (MenuItem, MenuSeparator) of the overflow menu. */
  overflow?: ReactNode
  /** A complete menu element in place of the default overflow (a menu with picker steps). */
  menu?: ReactNode
  /** Help screen id (docs front matter `screens`): shows the Help action. */
  help?: string
  /** A back action, shown before the title (phones, nested pages); `hideFrom: 'lg'` hides it where a side list takes its place. */
  back?: { label: string; href?: string; onClick: () => void; hideFrom?: 'lg' }
  /** The heading element, for focus after navigation. */
  titleRef?: Ref<HTMLHeadingElement>
  /** -1 lets a view move focus to the heading after navigation. */
  titleTabIndex?: -1
  /** Below 768 px the shell's bar carries the title; the header then shows only its actions. */
  level?: 1 | 2
  /** Stays visible while the content scrolls (default). */
  sticky?: boolean
  /** A second row, for a segmented control or tabs; counts against the interface budget. */
  children?: ReactNode
  icon?: IconName
  testId?: string
  /** The head: `day` (Today, Upcoming) keeps the display title on a phone and adds the briefing line; from 768 px every head is one compact row (calm-precise-desktop D2). */
  kind?: 'day' | 'tool'
  /** A day page's briefing: under the title at the prose step on a phone, one quiet line under the row from 768 px. */
  briefing?: ReactNode
  /** The page shows its title itself (a note's title field, notes-foglio D3): its header's title is left for screen readers only, and a phone's bar takes it once scrolled. */
  titleInBody?: boolean
}

/** The title of a day page at the display step, of every other page at the header step (precision-shell D1). */
const TITLE = { day: 'text-display text-strong', tool: 'text-h3 text-strong' } as const

/**
 * A tool page's title asks for 6 rem at most before the actions wrap under it, then takes the
 * room up to its whole text (tablet-header-room D2), so a long title (a subtask's path, GitHub
 * issue 2134) is cut in its row instead of taking a row of its own at any width.
 */
const TOOL_TITLE = 'basis-24 grow-[999] max-w-max'

/**
 * A tool page's lead line (tablet-header-room D3): it takes the room the title and the
 * actions leave and shows whole or not at all, never cut. A lead holding a button (the
 * calendar's "Re-plan") keeps its width, so it is never hidden.
 */
function LeadLine({ children }: { children: ReactNode }) {
  const [ref, cut] = useCut<HTMLDivElement>()
  return <div ref={ref} className={`min-w-0 flex-1 basis-0 truncate text-meta text-muted has-[button]:min-w-fit ${cut ? 'invisible' : ''}`} data-page-lead data-page-meta>{children}</div>
}

/**
 * What draws a page's header in place of this component (OpenSpec change phone-lists,
 * design D3): the phone UI gives its own bar and large title, fed by the same props, so
 * a page's title, lead line, actions and menus are built once for both.
 */
export const PageHeaderDrawContext = createContext<((props: PageHeaderProps) => ReactNode) | null>(null)

export function PageHeader(props: PageHeaderProps) {
  const draw = use(PageHeaderDrawContext)
  // A header inside a page (level 2) is the page's own, whoever draws the page's header.
  return draw && props.level !== 2 ? draw(props) : <OwnPageHeader {...props} />
}

function OwnPageHeader({ title, subtitle, meta, leading, actions, barActions = false, barAction, overflow, menu, help, back, level = 1, sticky = true, children, icon, testId, titleRef, titleTabIndex, kind = 'tool', briefing, titleInBody = false }: PageHeaderProps) {
  const H = level === 1 ? 'h1' : 'h2'
  // The shell's phone bar shows this page's title and actions below 768 px (app-shell
  // "No desktop top bar"); the header's own row exists only above it, so the actions
  // (menus, dialogs, their shortcuts) are mounted once.
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const ownRow = level !== 1 || desktop
  const day = kind === 'day' && level === 1
  // A day page on a phone keeps its title, date and briefing in the page, under a bar
  // that holds only the menu button and the actions (precision-phone D1).
  const phoneDay = day && !ownRow
  // The header's own width decides how much its row holds (tablet-header-room D1).
  const self = useRef<HTMLElement | null>(null)
  const [room, measuredNarrow] = useNarrow<HTMLElement>(self)
  // From 768 px a page's own sticky header is an island over the content, and it draws in
  // once the content scrolls under it (island-header D1). A page that shows its title itself keeps its band.
  const island = ownRow && level === 1 && sticky && !titleInBody
  const scrolled = useScrolledUnder(island ? self : null)
  const narrow = ownRow && measuredNarrow
  // From 768 px a day page has the tool page's row (calm-precise-desktop D2); only the phone keeps the day head.
  const toolTitle = phoneDay ? '' : ` ${TOOL_TITLE}`
  // The bar takes the title, Back, the overflow menu, the page menu and Help; the
  // page's own actions stay in the page as a wrapping row, so nothing is clipped at 360 px,
  // unless the page fitted them into the bar's two slots (phone-v2 D1).
  useEffect(() => {
    if (ownRow) return
    setPageBar({ title, subtitle: subtitle ?? meta, overflow, menu, help, back, actions: barActions ? actions : barAction, day: phoneDay || undefined })
    return () => setPageBar(null)
  })
  // Everything went to the phone bar: no empty header row in the page.
  if (!ownRow && !phoneDay && (!actions || barActions) && !children) return null
  const backLink = back && (
    <LinkButton href={back.href ?? '#'} variant="ghost" size="sm" icon="arrow-left" className={`-ms-2 ${back.hideFrom === 'lg' ? 'lg:hidden' : ''}`} data-page-back
      onClick={(e) => { if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); back.onClick() }}>
      {back.label}
    </LinkButton>
  )
  const heading = titleInBody && !phoneDay
    ? <H ref={titleRef} tabIndex={titleTabIndex} className="sr-only" data-page-title>{title}</H>
    : typeof title === 'string'
    ? <TruncatedText as={H} text={title} elRef={titleRef} tabIndex={titleTabIndex} className={`min-w-0 ${TITLE[phoneDay ? 'day' : 'tool']} outline-none${toolTitle}`} data-page-title="" />
    : <H ref={titleRef} tabIndex={titleTabIndex} className={`flex min-w-0 items-center ${TITLE[phoneDay ? 'day' : 'tool']} outline-none${toolTitle}`} data-page-title>{title}</H>
  // The lead line: beside a day page's title at the prose step, beside a tool page's title at the metadata step;
  // there it takes the room that is left (basis 0), so a narrow head wraps its actions under the title, never sideways.
  // A lead holding a button (the calendar's "2 blocks behind · Re-plan") is never cut: it keeps its width and the tools wrap instead.
  const lead = (ownRow || phoneDay) && meta && (phoneDay ? <div className="min-w-0 text-prose text-muted" data-page-lead data-page-meta>{meta}</div> : <LeadLine>{meta}</LeadLine>)
  // At most the row's width: actions longer than a line (the calendar's range, view switch and
  // menus in German or French at 768 px) wrap inside it instead of pushing the page sideways.
  const toolsEnd = <div className="ms-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-1" data-page-actions><PageActions actions={actions} overflow={overflow} menu={menu} help={help} helpInMenu={narrow} /></div>
  const ownRowContent = ownRow && <>
      <div className="flex min-h-page-row min-w-0 flex-wrap items-center gap-x-2 gap-y-1 py-1" data-page-header-row>
        {backLink}
        {icon && <span className="flex h-5 w-5 shrink-0 items-center justify-center text-muted" aria-hidden="true"><Icon name={icon} /></span>}
        {leading}
        {heading}
        {lead}
        {toolsEnd}
      </div>
      {/* A day page's briefing: one quiet line under the row (calm-precise-desktop D2). */}
      {day && briefing && <div className="mt-1 truncate pb-2 text-meta text-muted [&_*]:[color:inherit] [&_*]:[font-weight:inherit]" data-page-briefing>{briefing}</div>}
      {island && children && <div className="flex flex-wrap items-center gap-2 py-2" data-page-secondary>{children}</div>}
  </>
  return (
    <header ref={room} data-page-header data-page-head={day ? 'day' : 'tool'} data-page-narrow={narrow || undefined} data-testid={testId}
      data-page-island={island ? (scrolled ? 'scrolled' : '') : undefined}
      className={island ? 'page-island-band sticky top-0 z-raised -mx-page-gutter mb-page-gap bg-surface px-page-gutter pt-page-top' : `${sticky && !phoneDay ? 'sticky top-0 z-raised -mx-page-gutter bg-canvas px-page-gutter md:bg-surface' : ''} ${ownRow || phoneDay || (actions && !barActions) ? (phoneDay ? 'mb-page-gap pb-1' : 'mb-page-gap border-b border-soft') : ''} ${level === 1 ? (ownRow || phoneDay ? 'pt-page-top' : '') : 'pt-5'}`}>
      {/* The phone's day head scrolls with the list; the bar above it stays (precision-phone D1). */}
      {phoneDay && <>
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1" data-page-header-row>
          {leading}
          {heading}
          {lead}
        </div>
        {briefing && <div className="mt-2 text-prose text-muted" data-page-briefing>{briefing}</div>}
      </>}
      {!ownRow && actions && !barActions && <div className="flex flex-wrap items-center gap-1 pt-2" data-page-actions>{actions}</div>}
      {island ? <div className="page-island">{ownRowContent}</div> : ownRowContent}
      {!island && children && <div className={`flex flex-wrap items-center gap-2 ${phoneDay ? 'mt-2' : 'py-2'}`} data-page-secondary>{children}</div>}
    </header>
  )
}

/** Past this many pixels of scrolled content the island draws in (island-header D1). */
const ISLAND_SCROLL_PX = 12

/** True once the scroller that holds the header has moved its content under it. */
function useScrolledUnder(header: RefObject<HTMLElement | null> | null) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const scroller = header?.current?.closest<HTMLElement>('[data-main-scroller]')
    if (!scroller) { setScrolled(false); return }
    const update = () => setScrolled(scroller.scrollTop > ISLAND_SCROLL_PX)
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    return () => scroller.removeEventListener('scroll', update)
  }, [header])
  return scrolled
}

/**
 * The page's title in the shell's phone bar (below 768 px): the level-one heading
 * there, since the header's own title row is hidden at that width.
 */
export function PageBarTitle({ children }: { children: ReactNode }) {
  // A plain title keeps its full text reachable when cut (ux-fixes-phone D2); an element
  // (a project's Rename button) cuts itself, so the bar's heading is a flex row.
  if (typeof children === 'string') return <TruncatedText as="h1" text={children} className="min-w-0 flex-1 text-h3 font-semibold text-strong" data-phone-title="" />
  return <h1 className="flex min-w-0 flex-1 items-center text-h3 font-semibold text-strong" data-phone-title>{children}</h1>
}

/** How long a native list's request for the page's menu waits for a header to take it. */
const PAGE_MENU_ASK_MS = 2000

/**
 * The right side of a page header or of the phone bar: actions, the overflow menu, Help.
 * `helpInMenu` (the phone bar, phone-header-room; a narrow header, tablet-header-room): Help is the last item of the page's
 * menu, so the title gets its room; a page without a menu keeps the button.
 */
export function PageActions({ actions, overflow, menu, help, helpInMenu = false }: Pick<PageHeaderProps, 'actions' | 'overflow' | 'menu' | 'help'> & { helpInMenu?: boolean }) {
  const [held, setHeld] = useState(0)
  const tail = useMemo<MenuTail | null>(() => (help && helpInMenu ? {
    render: (trigger) => <MenuItem label={t('Help')} icon="circle-help" data-help-screen={help} onSelect={() => openHelp(help, trigger)} />,
    claim: () => { setHeld((n) => n + 1); return () => setHeld((n) => n - 1) },
  } : null), [help, helpInMenu])
  // A native list's More options (native-list-menus D1) opens this page's menu: the page's own, else the overflow.
  const menus = useRef<HTMLSpanElement>(null)
  const asked = usePageMenuRequest()
  useEffect(() => {
    if (asked === null) return
    const trigger = menus.current?.querySelector<HTMLButtonElement>('button[aria-haspopup]')
    if (!trigger) return
    takePageMenuRequest()
    if (Date.now() - asked < PAGE_MENU_ASK_MS) trigger.click()
  }, [asked, menu, overflow])
  return (
    <>
      {actions}
      <MenuTailContext.Provider value={tail}>
        <span ref={menus} className="contents" data-page-menus>
          {menu}
          {overflow && (
            <Menu kind="menu" label={t('More actions')} trigger={<Icon name="ellipsis" size="md" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-2 py-1.5" width="sm:w-60">
              {overflow}
            </Menu>
          )}
        </span>
      </MenuTailContext.Provider>
      {help && !(tail && held > 0) && <IconButton icon="circle-help" label={t('Help')} size="sm" data-help-screen={help} aria-haspopup="dialog" onClick={(e) => openHelp(help, e.currentTarget)} />}
    </>
  )
}
