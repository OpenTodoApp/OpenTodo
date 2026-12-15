// Card and Badge (OpenSpec change ui-primitives, design D9 / "Surfaces and data display").
import type { HTMLAttributes, ReactNode } from 'react'
import { hueFor, type HueName } from './tokens/palette'
import { Tooltip } from './Tooltip'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Padding: none for lists that bring their own rows. */
  padding?: 'none' | 'md'
  as?: 'div' | 'section' | 'article'
}

export function Card({ padding = 'md', as: Tag = 'div', className, ...rest }: CardProps) {
  return (
    <Tag
      {...rest}
      className={`surface-card ${padding === 'md' ? 'p-4 sm:p-6' : ''}${className ? ` ${className}` : ''}`}
    />
  )
}

export interface BadgeProps {
  children: ReactNode
  /** A palette hue, or any stored colour (mapped to its nearest hue). */
  hue?: HueName
  color?: string | null
  /** soft: tinted background with readable text; solid: a coloured dot before the text. */
  look?: 'soft' | 'solid'
  className?: string
  /** An explanation, shown as a tooltip and reachable by keyboard (never the native title). */
  tooltip?: string
}

export function Badge({ children, hue, color, look = 'soft', className, tooltip }: BadgeProps) {
  const name = hue ?? (color ? hueFor(color) : 'slate')
  const badge = (
    <span
      data-hue={name}
      tabIndex={tooltip ? 0 : undefined}
      className={`inline-flex max-w-full items-center gap-1.5 rounded-chip px-2 py-0.5 text-meta font-medium ${look === 'soft' ? 'bg-hue-soft text-hue' : 'border border-default text-default'}${className ? ` ${className}` : ''}`}
    >
      {look === 'solid' && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-hue-solid" />}
      <span className="truncate">{children}</span>
    </span>
  )
  return tooltip ? <Tooltip label={tooltip}>{badge}</Tooltip> : badge
}
