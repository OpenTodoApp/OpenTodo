// The origin chip of a row and a card (OpenSpec change task-origin, design D7;
// task-list-presentation "Metadata language"): an icon for the kind, the
// external id or the URL's host, and the stored page title as a tooltip. With a
// URL it is a link that opens the source in a new tab without the referrer.
// An Obsidian note (obsidian-origin D4, D5) reads as the note's name with a note
// icon and opens the note through the system: in a browser by an ordinary link
// activation, in a native shell through its external-link method. An origin
// with a URL the device will not open (a shell without `obsidian-links`, an
// unsafe decrypted value) is a menu with Copy link instead.
//
// A link cannot live inside the row's open button (interactive content inside
// a button), so the chip sits at the row's trailing edge beside the metadata,
// outside the open control. Detailed rows show it as a neutral chip. Calm rows
// show it quiet, like the counts (faint, muted while the row is hovered or
// holds focus), so it is never one of the full-contrast metadata items the Calm
// budget caps (calm-rows D10, MAX_CALM_ROW_ITEMS).
import { Icon, Menu, MenuItem, NeutralChip, ReadAs, Tooltip } from '../ui'
import type { ReactElement, SyntheticEvent } from 'react'
import { copyText } from '../lib/clipboard'
import { t } from '../lib/i18n'
import { safeUrl } from '../lib/share'
import { shell } from '../lib/shell'
import { originText } from '../lib/originText'
import { obsidianPlace, originIcon } from '../lib/taskOrigin'
import { openOrigin, originLink } from '../lib/originOpen'
import { appLinkActivation, isAppLink, useAppLinkSchemes } from '../lib/appLinks'
import type { Origin } from '../lib/types'
import type { RowLink } from '../lib/attachments'
import { act } from './actionError'
import { openNoteOrigin } from './noteOrigin'

/** The text a chip reads as (lib/taskOrigin `originText`): never an import's id. */
export { originText }

/**
 * The tooltip of an origin: "Open in Obsidian: <vault> › <path>" for a valid
 * Obsidian note (obsidian-origin D5), else the stored page title, else nothing.
 */
export function originTip(origin: Origin): string | undefined {
  const place = obsidianPlace(origin)
  if (place) return t('Open in Obsidian: {vault} › {path}', place)
  // A link into another app shows its address (app-links D5).
  return origin.title || (origin.kind === 'url' && origin.url && isAppLink(origin.url) ? origin.url : undefined)
}

const QUIET = 'inline-flex max-w-40 min-w-0 items-center gap-1 text-meta text-faint transition-colors duration-(--duration-ui) group-hover:text-muted group-focus-within:text-muted'
// A row's origin (quiet; at narrow widths only its icon shows) is a 44 px target on touch (WCAG 2.5.8).
const TOUCH = 'touch-target pointer-coarse:min-w-11 items-center justify-center'
const LINK = 'inline-flex max-w-40 min-w-0 rounded-chip outline-none hover:text-default focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus'

// Activating the chip acts on the source only: the row neither opens nor starts a drag.
const stop = (e: SyntheticEvent) => e.stopPropagation()

/**
 * A task's link attachment read as a `url` origin, so its row shows it like one
 * (row-link D1): the host, and the attachment's name as the tooltip when it says more.
 */
export function linkOrigin(link: RowLink): Origin {
  const origin: Origin = { kind: 'url', url: link.url }
  return link.name && link.name !== originText(origin) ? { ...origin, title: link.name } : origin
}

/**
 * `attached` marks a link attachment shown in a task's row (`linkOrigin`): named "Open
 * link <name>" rather than as a source. `iconOnly` shows the kind's icon without the text (an imported origin in a row, whose id
 * is not for reading); the text stays in the chip's accessible name. A row under 30 rem
 * shows every quiet chip so (row-title-first-on-phones, index.css "The property column").
 */
export function OriginChip({ origin, quiet = false, iconOnly = false, attached = false }: { origin: Origin; quiet?: boolean; iconOnly?: boolean; attached?: boolean }) {
  const text = originText(origin)
  const icon = originIcon(origin)
  // Re-reads when the viewer changes their list of app link schemes (app-links D5).
  useAppLinkSchemes()
  // The stored page title or the Obsidian note's place, as a tooltip (never a second line).
  const tip = originTip(origin)
  const withTip = (el: ReactElement<Record<string, unknown>>) => (tip ? <Tooltip label={tip}>{el}</Tooltip> : el)
  const face = quiet
    ? <span className={QUIET}><Icon name={icon} size="xs" /><span className={iconOnly ? 'sr-only' : 'truncate'} data-origin-text>{text}</span></span>
    : <NeutralChip icon={icon}>{text}</NeutralChip>
  // An import already reads as a sentence ("Imported from Trello"); the others name their source.
  const imported = origin.kind === 'import'
  // A link's name holds the host it shows (WCAG 2.5.3 Label in Name; row-link-label-in-name).
  const label = imported ? text : attached ? t('Open link {name}', { name: origin.title ? `${origin.title}, ${text}` : text }) : t('Opens the source {text}', { text })
  const from = imported ? text : t('From {text}', { text })
  // A note of this app opens in the app by its id (note-tasks D2).
  const noteId = origin.kind === 'note' ? origin.id : undefined
  if (noteId) {
    return withTip(
      <button type="button" data-origin={origin.kind} aria-label={label} className={`mt-0.5 shrink-0 cursor-pointer ${LINK} ${quiet ? TOUCH : ''}`}
        onClick={(e) => { stop(e); void openNoteOrigin(noteId) }} onPointerDown={stop}>
        {face}
      </button>,
    )
  }
  const link = originLink(origin)
  if (link?.app) {
    // A link into another app this viewer allowed: through openAppLink, which asks
    // the first time on this device, never as a tab.
    return withTip(
      <a data-origin={origin.kind} data-app-link="open" aria-label={label} className={`mt-0.5 shrink-0 cursor-pointer ${LINK} ${quiet ? TOUCH : ''}`}
        {...appLinkActivation(link.href, () => openOrigin(origin))} onPointerDown={stop}>
        {face}
      </a>,
    )
  }
  if (link?.obsidian) {
    // A same-page link activation: the browser asks before it opens Obsidian and
    // leaves no tab. A shell never navigates its web view to it: it hands it over.
    return withTip(
      <a href={link.href} rel="noreferrer" data-origin={origin.kind} aria-label={label} className={`mt-0.5 shrink-0 ${LINK} ${quiet ? TOUCH : ''}`}
        onClick={(e) => { stop(e); if (shell()) { e.preventDefault(); openOrigin(origin) } }} onPointerDown={stop}>
        {face}
      </a>,
    )
  }
  // Decrypted values never passed the server's URL check: only http(s) is a link
  // (attachment-client-hardening D3).
  const href = origin.kind === 'obsidian' ? null : safeUrl(origin.url)
  if (href) {
    return withTip(
      <a href={href} target="_blank" rel="noopener noreferrer" data-origin={attached ? 'attachment' : origin.kind}
        aria-label={label} className={`mt-0.5 shrink-0 ${LINK} ${quiet ? TOUCH : ''}`}
        onClick={stop} onPointerDown={stop}>
        {face}
      </a>,
    )
  }
  const url = origin.url
  if (url) {
    return (
      <span data-origin={origin.kind} className="mt-0.5 inline-flex max-w-40 min-w-0 shrink-0" onClick={stop} onPointerDown={stop}>
        <Menu kind="menu" label={from} title={origin.title || undefined} trigger={face} triggerClassName={LINK} tip={origin.title || undefined} width="sm:w-48">
          <MenuItem label={t('Copy link')} icon="copy" onSelect={() => act(copyText(url))} data-origin-copy />
        </Menu>
      </span>
    )
  }
  return withTip(
    <span data-origin={origin.kind} className="mt-0.5 inline-flex max-w-40 min-w-0 shrink-0">
      <ReadAs label={from}>{face}</ReadAs>
    </span>,
  )
}
