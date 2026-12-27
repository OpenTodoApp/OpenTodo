// A one-row field that wraps a long title instead of scrolling it sideways (GitHub issue
// 1549): "Add subtask" under a task, and the list's add lines ("Add a subtask", "Add task
// below"). As in quick add's line (quick-add-notes D1), a hidden copy of the text in the
// same grid cell sets the height, up to five lines, then the field scrolls. Enter submits
// the form, as the one-line input did, and a line break never reaches the title, as in
// TitleField's multiline mode. Given `tints`, the copy shows the recognised spans behind
// the text, as quick add's tint layer does (subtask-line-tokens D3).
import { type Ref, type TextareaHTMLAttributes, useRef } from 'react'
import { composingEnter } from '../lib/composeKey'
import type { Chip } from '../lib/nlp'
import { CHIP_HUE } from './ParseChips'
import { tintSegments } from './QuickAddTint'

export function LineField({ value, onValue, className = '', onKeyDown, onScroll, ref, tints, ...rest }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange' | 'rows'> & {
  value: string
  onValue: (value: string) => void
  ref?: Ref<HTMLTextAreaElement>
  /** The line's chips while parsing is on: the copy tints their spans and the field lets them show through. */
  tints?: readonly Chip[]
}) {
  const copy = useRef<HTMLSpanElement>(null)
  const text = value
    ? tints ? tintSegments(value, tints).map((s, i) => s.kind ? <mark key={i} className="quick-add-tint" data-hue={CHIP_HUE[s.kind]} data-tint={s.kind}>{s.text}</mark> : <span key={i}>{s.text}</span>) : value
    : rest.placeholder
  return (
    <span className="grid min-w-0 flex-1 grid-cols-1 *:col-start-1 *:row-start-1">
      {/* The copy takes the field's classes, so it wraps the same text at the same width; index.css gives it the field's text size on a touch screen.
          Empty, it holds the placeholder, up to two lines, so a hint that wraps on a phone is not cut off mid-line (issue 1980). */}
      <span ref={copy} aria-hidden="true" data-line-field-copy data-line-field-tints={tints ? '' : undefined}
        className={`${tints ? 'pointer-events-none text-transparent' : 'invisible'} ${value ? 'line-clamp-5' : 'line-clamp-2'} whitespace-pre-wrap break-words ${className}`}>{text}{'​'}</span>
      <textarea
        {...rest}
        ref={ref}
        rows={1}
        value={value}
        className={`resize-none ${className} ${tints ? 'bg-transparent dark:bg-transparent' : ''}`}
        onChange={(e) => onValue(e.target.value.replace(/\n/g, ' '))}
        onScroll={(e) => { if (copy.current) copy.current.scrollTop = e.currentTarget.scrollTop; onScroll?.(e) }}
        onKeyDown={(e) => {
          onKeyDown?.(e)
          if (e.defaultPrevented || e.key !== 'Enter' || composingEnter(e)) return
          e.preventDefault()
          e.currentTarget.form?.requestSubmit()
        }}
      />
    </span>
  )
}
