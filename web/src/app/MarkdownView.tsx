// The Markdown renderer without the local database (the public task page uses it
// as it is; app/Markdown.tsx adds images and live task links from the device).
import { type ComponentType, Fragment, type ReactNode, useMemo } from 'react'
import { type Block, type Inline, LINK_REL, parseMarkdown } from '../lib/markdown'
import { originFromUrl } from '../lib/taskOrigin'
import { allowsAppLink, appLinkActivation, useAppLinkSchemes } from '../lib/appLinks'
import { t } from '../lib/i18n'
import { Icon, Tooltip } from '../ui'
import { calloutOfQuote } from '../lib/callout'
import { Callout } from './Callout'
import { CodeBlock } from './CodeBlock'

/** What the app resolves on the device: embedded attachments and links to tasks. */
export interface MarkdownEmbeds {
  Image: ComponentType<{ id: string; alt: string; taskId: string | null }>
  /** `line`: one line of a note, by its mark (note-block-refs D4). */
  RefLink: ComponentType<{ kind: 'task' | 'note' | 'project'; id: string; line?: string; children: ReactNode }>
  /** Another note shown in place (note-embeds); without it the embed reads as a link. */
  Note?: ComponentType<{ id: string; label: string }>
}

export interface MarkdownProps {
  source: string
  className?: string
  /** The task the text belongs to: only its attachments are shown as images. */
  taskId?: string | null
  /** Mention tokens of members and groups (`@token` → display name), shown as chips. */
  mentions?: ReadonlyMap<string, string>
  /** The tokens among `mentions` that name a workspace group: a group chip (group-mentions D4). */
  mentionGroups?: ReadonlySet<string>
}

interface Ctx {
  taskId: string | null
  mentions: ReadonlyMap<string, string> | undefined
  mentionGroups: ReadonlySet<string> | undefined
  embeds: MarkdownEmbeds | undefined
  appLinks: readonly string[]
}

/**
 * Renders a comment body or a note's projection (lib/markdown.ts) as React
 * elements. Nothing is ever injected as HTML: text is text, and links open in a
 * new tab without referrer and marked nofollow/ugc (LINK_REL). Images come
 * only from the task's own attachments (OpenSpec editor-everywhere D5).
 */
export function MarkdownView({ source, className = '', taskId = null, mentions, mentionGroups, embeds }: MarkdownProps & { embeds?: MarkdownEmbeds }) {
  const blocks = useMemo(() => parseMarkdown(source, 0, mentions?.size ? { mention: (token) => mentions.has(token) } : {}), [source, mentions])
  // The viewer's own list decides which links into other apps open (app-links D3).
  const appLinks = useAppLinkSchemes()
  const ctx: Ctx = { taskId, mentions, mentionGroups, embeds, appLinks }
  return <div className={`markdown user-text space-y-2 ${className}`}>{blocks.map((b, i) => renderBlock(b, i, ctx))}</div>
}

/** Note headings sit under the page's h1: # is h2, ## h3, the rest h4. */
const HEADING: Record<number, { tag: 'h2' | 'h3' | 'h4'; cls: string }> = {
  1: { tag: 'h2', cls: 'text-h2 font-semibold text-strong' },
  2: { tag: 'h3', cls: 'text-h3 font-semibold text-strong' },
}

/** Whether a paragraph's content is one link to a task and nothing else but spaces (live-task-lines D1). */
function isTaskLine(c: Inline[]): boolean {
  const kept = c.filter((n) => !(n.t === 'text' && !n.v.trim()))
  return kept.length === 1 && kept[0].t === 'ref' && kept[0].kind === 'task'
}

function renderBlock(b: Block, i: number, ctx: Ctx): ReactNode {
  const inl = (c: Inline[]) => c.map((n, k) => renderInline(n, k, ctx))
  switch (b.t) {
    case 'p':
      // A paragraph that is only a link to a task is a task line (live-task-lines D1).
      return <p key={i} className={isTaskLine(b.c) ? 'task-line' : undefined}>{inl(b.c)}</p>
    case 'pre':
      return <CodeBlock key={i} text={b.v} lang={b.lang} />
    case 'quote': {
      // A quote led by `[!NOTE]` and the like is a callout box (note-callouts).
      const callout = calloutOfQuote(b.c)
      if (callout) return <Callout key={i} kind={callout.kind}>{callout.blocks.map((x, k) => renderBlock(x, k, ctx))}</Callout>
      return <blockquote key={i} className="space-y-2 border-s-2 border-input ps-2 text-muted">{b.c.map((x, k) => renderBlock(x, k, ctx))}</blockquote>
    }
    case 'h': {
      const h = HEADING[b.level] ?? { tag: 'h4' as const, cls: 'text-body font-semibold text-strong' }
      const Tag = h.tag
      return <Tag key={i} className={h.cls} data-heading-level={b.level}>{inl(b.c)}</Tag>
    }
    case 'table':
      // The table scrolls inside its own box; the page never scrolls sideways.
      return (
        <div key={i} className="max-w-full overflow-x-auto" data-scroll-x>
          <table className="md-table border-collapse text-meta">
            <thead><tr>{b.head.map((c, k) => <th key={k} style={b.align[k] ? { textAlign: b.align[k] as 'left' } : undefined} className="border border-default px-2 py-1 text-start font-semibold">{inl(c)}</th>)}</tr></thead>
            <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k} style={b.align[k] ? { textAlign: b.align[k] as 'left' } : undefined} className="border border-default px-2 py-1">{inl(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )
    case 'img':
      return ctx.embeds ? <ctx.embeds.Image key={i} id={b.id} alt={b.alt} taskId={ctx.taskId} /> : <ImagePlaceholder key={i} text={t('Image')} alt={b.alt} />
    case 'embed':
      if (ctx.embeds?.Note) return <ctx.embeds.Note key={i} id={b.id} label={b.label} />
      return <p key={i}>{ctx.embeds ? <ctx.embeds.RefLink kind="note" id={b.id}>{b.label}</ctx.embeds.RefLink> : b.label}</p>
    case 'list': {
      if (b.checks) {
        // Check items read as a list of read-only boxes; editing happens in the editor.
        return (
          <ul key={i} className="space-y-1 ps-1">
            {b.items.map((item, j) => (
              <li key={j} className="flex items-start gap-2" data-checked={b.checks![j] ?? undefined}>
                {b.checks![j] !== null && <input type="checkbox" disabled checked={!!b.checks![j]} className="mt-1 h-4 w-4 shrink-0" aria-label={b.checks![j] ? t('Done') : t('Not done')} />}
                <div className={`min-w-0 flex-1 space-y-2 ${b.checks![j] ? 'text-muted line-through' : ''}`}>{item.map((x, k) => renderBlock(x, k, ctx))}</div>
              </li>
            ))}
          </ul>
        )
      }
      const items = b.items.map((item, j) => <li key={j}>{item.map((x, k) => renderBlock(x, k, ctx))}</li>)
      // A list of only task lines drops its bullets and indent: the circles are the marks.
      const lines = b.items.every((item) => item.length === 1 && item[0].t === 'p' && isTaskLine(item[0].c))
      return b.ordered
        ? <ol key={i} start={b.start} className="list-decimal space-y-1 ps-5">{items}</ol>
        : <ul key={i} className={lines ? 'space-y-1' : 'list-disc space-y-1 ps-5'}>{items}</ul>
    }
  }
}

function renderInline(n: Inline, i: number, ctx: Ctx): ReactNode {
  const inl = (c: Inline[]) => c.map((x, k) => renderInline(x, k, ctx))
  switch (n.t) {
    case 'text': return <Fragment key={i}>{n.v}</Fragment>
    case 'br': return <br key={i} />
    case 'code': return <code key={i} className="rounded-control bg-sunken dark:bg-raised px-1 font-mono text-meta">{n.v}</code>
    case 'em': return <em key={i}>{inl(n.c)}</em>
    case 'strong': return <strong key={i}>{inl(n.c)}</strong>
    case 'strike': return <s key={i}>{inl(n.c)}</s>
    case 'mention':
      if (ctx.mentionGroups?.has(n.v)) {
        return (
          <Tooltip key={i} label={t('Group: {name}', { name: ctx.mentions?.get(n.v) ?? n.v })}>
            <span className="mention-chip mention-chip--group" data-mention-token={n.v} data-mention-group=""><Icon name="users" size="xs" />@{n.v}</span>
          </Tooltip>
        )
      }
      return <Tooltip key={i} label={ctx.mentions?.get(n.v) ?? `@${n.v}`}><span className="mention-chip" data-mention-token={n.v}>@{n.v}</span></Tooltip>
    case 'ref':
      return ctx.embeds ? <ctx.embeds.RefLink key={i} kind={n.kind} id={n.id} line={n.line}>{inl(n.c)}</ctx.embeds.RefLink> : <Fragment key={i}>{inl(n.c)}</Fragment>
    case 'link': {
      if (n.app) {
        // A link into another app: text with the address in its tooltip unless
        // this viewer allowed its scheme; then it opens after the confirmation.
        if (!allowsAppLink(ctx.appLinks, n.href)) {
          return <Tooltip key={i} label={n.href}><span data-app-link="text" tabIndex={0}>{inl(n.c)}</span></Tooltip>
        }
        return (
          <Tooltip key={i} label={n.href}>
            <a key={i} className="cursor-pointer text-accent underline" data-app-link="open" {...appLinkActivation(n.href)}>
              {inl(n.c)}<Icon name="external-link" size="xs" className="ms-0.5 inline" />
            </a>
          </Tooltip>
        )
      }
      const origin = originFromUrl(n.href)
      if (origin?.kind === 'issue' && origin.id) {
        // A recognised issue address reads as its id; recognition makes no request.
        return (
          <Tooltip key={i} label={n.href}>
            <a href={n.href} target="_blank" rel={LINK_REL} className="issue-chip">
              <Icon name="link" size="xs" />{origin.id}
            </a>
          </Tooltip>
        )
      }
      return <a key={i} href={n.href} target="_blank" rel={LINK_REL} className="text-accent underline">{inl(n.c)}</a>
    }
  }
}

/** Where an image would be: its state in words, announced with the alternative text. */
export function ImagePlaceholder({ text, alt, state, locked = false }: { text: string; alt: string; state?: string; locked?: boolean }) {
  return (
    <span role="img" aria-label={alt ? `${text}: ${alt}` : text} className="image-placeholder inline-flex items-center gap-2 rounded-control border border-dashed border-input px-2 py-1 text-meta text-muted" data-state={state}>
      <Icon name={locked ? 'lock' : 'image'} size="sm" />{text}
    </span>
  )
}
