// One way to show an inline error (wave 2 web audit §11): a sentence in the danger
// colour, announced as an alert. It takes the size of the text around it unless told
// (meta, the default, beside a control; body for a screen's own message), and is a
// <span> where a <p> cannot go (inside a label, a status or a description slot).
// A field's own error passes role={undefined}: the control's aria-describedby reads
// it, so it is not announced on every keystroke.
import type { HTMLAttributes } from 'react'

const SIZE = { meta: 'text-meta ', body: 'text-body ', inherit: '' }

export interface ErrorTextProps extends HTMLAttributes<HTMLElement> {
  size?: keyof typeof SIZE
  inline?: boolean
}

export function ErrorText({ size = 'meta', inline, className, ...props }: ErrorTextProps) {
  const Tag = inline ? 'span' : 'p'
  return <Tag role="alert" {...props} className={`${SIZE[size]}text-danger${className ? ` ${className}` : ''}`} />
}
