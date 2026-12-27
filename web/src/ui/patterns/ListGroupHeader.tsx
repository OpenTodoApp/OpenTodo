// One header for every group of a task list (OpenSpec change ux-overhaul,
// task-list-presentation "Group headers"): a title, a count, a collapse control
// and trailing actions that appear on hover, focus or touch. Date groups, section
// groups, project groups, "Later" and "Sub-projects" all render through it. In a
// list it is a quiet group line (calm-precise-desktop D2): no fill, a hairline under it,
// the label at the metadata size, semibold in the muted tone, in sentence case whoever
// named the group, and the count a plain figure in the faint tone. On a board
// column's sunken surface it stays a plain heading. No header is red: how late a task
// is shows on its row. A coloured section's header is tinted with its hue (section-tint):
// the bar's fill, or on a board a strip of the same fill, never its rows.
//
// The header follows the rows' columns (OpenSpec change list-alignment, D1 and D2): the
// bar has the rows' 8 px inset and lead, so a collapsible header's chevron stands in the
// checkboxes' 20 px column and its label where the titles start; a bar without a
// chevron keeps the chevron's place, so every bar's label starts at the titles. The count stands apart from
// the label in a lighter weight and tone, so "Wednesday 9 Dec" and "3" never read as one.
import { createContext, use, type ReactNode } from 'react'
import type { HueName } from '../tokens/palette'
import { Icon } from '../Icon'
import { CatalogueIcon } from '../CatalogueIcon'
import { ReadAs } from '../Chips'
import { t } from '../../lib/i18n'
import { inlineKey } from '../../lib/direction'

export interface ListGroupHeaderProps {
  title: ReactNode
  /** A decorative catalogue icon beside the title, when available. */
  icon?: string | null
  /** Open tasks beneath the header (omit to show none). */
  count?: number
  /** What the count is read as; "n open tasks" unless the group lists something else (such as completed tasks). */
  countLabel?: (n: number) => string
  /** `generated` by the view (a date, Earlier, Today, Blocked, Later, Completed, No section): uppercase; `named` by the user (a section, a project, a label): sentence case. */
  kind?: 'generated' | 'named'
  /** Collapsible groups show a chevron; the header's button toggles them. */
  collapsed?: boolean
  onToggle?: () => void
  /** Trailing actions (quick add, the section menu, a reveal control); hidden until hover, focus or touch. */
  actions?: ReactNode
  /** The actions are the group's purpose (Today's Earlier group): always visible, wrapping under the label on a phone. */
  actionsAlwaysVisible?: boolean
  /** Always-visible trailing text ("2 completed"). */
  note?: ReactNode
  /**
   * Words after the count, part of the heading and its toggle's name, cut short before
   * the label is (Today's folded Waiting for a slot: "next: Send the form, 4:00 PM";
   * a summarised Upcoming day's first titles).
   */
  detail?: ReactNode
  /** Heading level inside the page; h2 under a page title. */
  level?: 2 | 3
  /** Marks the header's element for tests and drop targets. */
  testId?: string
  className?: string
  /** The group line of a list (a hairline under it); a board column passes false (its column is the surface). */
  bar?: boolean
  /** A palette hue tints the header (a coloured section): the bar's fill, or a strip of the same fill on a board column. */
  hue?: HueName
}

/** The label's classes (precision-rows D4): one style whether the view or the user named the group; `kind` stays a hook for tests and drop targets. */
const GROUP_LABEL = 'min-w-0 truncate text-meta font-semibold text-muted'


/**
 * Whether a list's group headers are filled bars where they do not say (OpenSpec change
 * phone-lists, design D2): the phone list turns the fill off, so a group is a quiet name
 * over its card of rows.
 */
export const GroupBarContext = createContext(true)

export function ListGroupHeader({ title, icon, count, countLabel, kind = 'generated', collapsed, onToggle, actions, actionsAlwaysVisible = false, note, detail, level = 2, testId, className = '', bar: ownBar, hue }: ListGroupHeaderProps) {
  const filled = use(GroupBarContext)
  const bar = ownBar ?? filled
  const H = level === 2 ? 'h2' : 'h3'
  // A bar (or a tinted header) stands over a list's rows and follows their columns.
  const columns = bar || !!hue
  const collapsible = onToggle !== undefined
  const text = (
    <>
      {icon && <CatalogueIcon name={icon} size="xs" className="text-default" />}
      <span className={`${GROUP_LABEL} ${detail ? 'shrink-0' : ''}`} data-group-label={kind}>{title}</span>
      {/* The count: a plain faint figure in a list (calm-precise-desktop D2); a quiet pill on a board column and the phone's group name (list-alignment D2). */}
      {count !== undefined && <span className={`ms-0.5 shrink-0 tabular-nums ${bar ? 'text-meta text-faint' : 'inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-selected px-1.5 text-hint text-muted'}`} data-group-count><ReadAs label={countLabel ? countLabel(count) : t('{n, plural, one {# open task} other {# open tasks}}', { n: count })}>{count}</ReadAs></span>}
      {detail && <span className="min-w-0 truncate text-meta text-muted" data-group-detail><span aria-hidden="true" className="text-faint">— </span>{detail}</span>}
    </>
  )
  return (
    <div className={`group flex items-center gap-1.5 ${bar ? (hue ? 'mt-1 min-h-9 row-inset rounded-chip' : 'mx-2 mt-1 min-h-9 border-b border-soft ps-(--row-lead)') : `min-h-9 ${hue ? 'rounded-chip row-inset' : 'px-1'}`} ${hue ? 'ui-group-tint' : ''} ${actionsAlwaysVisible ? 'flex-wrap' : ''} ${className}`} data-group-header data-group-bar={bar || undefined} data-hue={hue} data-testid={testId} data-collapsed={collapsed || undefined}>
      <H className="flex min-w-0 flex-1 items-center">
        {collapsible ? (
          // Named by its visible title and count (WCAG 2.5.3 Label in Name); aria-expanded says whether it is open.
          <button type="button" className="flex min-w-0 items-center gap-1.5 rounded-control py-1 pe-1 text-start hover:text-strong"
            aria-expanded={!collapsed} onClick={onToggle} data-group-toggle
            // → opens a closed group and ← closes an open one, as on a tree (sidebar-brand-and-row-grid D8).
            onKeyDown={(e) => {
              if ((inlineKey(e) === 'ArrowRight' && collapsed) || (inlineKey(e) === 'ArrowLeft' && !collapsed)) { e.preventDefault(); e.stopPropagation(); onToggle() }
            }}>
            {/* In the checkboxes' column, the label then where the titles start (list-alignment D1). */}
            {/* On a board column and a phone's quiet heading, the chevron stays beside the label. */}
            {/* In a bar the 12 px glyph is centred over the 20 px checkboxes (4 px each side) and the label starts 8 px after them. */}
            <Icon name="chevron-right" size="xs" className={`shrink-0 text-faint transition-transform duration-(--duration-ui) ${columns ? 'ms-1 me-1.5' : ''} ${collapsed ? '' : 'rotate-90'}`} />
            {text}
          </button>
        ) : (
          // A bar without a chevron keeps its place (list-alignment D2): every bar's label starts where the titles start.
          <span className="flex min-w-0 items-center gap-1.5 py-1">{columns && <span aria-hidden="true" className="ms-1 me-1.5 w-3 shrink-0" data-group-chevron-slot />}{text}</span>
        )}
      </H>
      {note && <span className="text-meta text-faint" data-group-note>{note}</span>}
      {actions && <span className={`flex items-center gap-0.5 ${actionsAlwaysVisible ? 'flex-wrap' : 'hover-reveal'}`} data-group-actions={actionsAlwaysVisible ? 'always' : ''}>{actions}</span>}
    </div>
  )
}
