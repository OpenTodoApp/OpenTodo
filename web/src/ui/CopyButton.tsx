// A Copy button (useCopy on Button): it says `copiedLabel` once `text` is on the
// clipboard, and goes back to its own label when `text` changes (a new link replaced
// the one copied) or after `resetMs`. A refused copy calls `onCopy(false)`, where the
// screen shows its manual-copy hint.
import { forwardRef, type ReactNode } from 'react'
import { t } from '../lib/i18n'
import { Button, type ButtonProps } from './Button'
import { useCopy } from './useCopy'

export interface CopyButtonProps extends Omit<ButtonProps, 'onClick' | 'children' | 'onCopy'> {
  /** What goes on the clipboard. */
  text: string
  /** The button's name ("Copy", "Copy link"). */
  children: ReactNode
  /** What it says once copied; "Copied" by default. */
  copiedLabel?: ReactNode
  /** Back to its name this long after a copy; omitted, it says copied until `text` changes. */
  resetMs?: number
  /** After each copy: whether it reached the clipboard. */
  onCopy?: (ok: boolean) => void
}

export const CopyButton = forwardRef<HTMLButtonElement, CopyButtonProps>(function CopyButton(
  { text, children, copiedLabel, resetMs, onCopy, ...rest },
  ref,
) {
  const { copy, copied, target } = useCopy({ resetMs })
  return (
    <Button ref={ref} {...rest} onClick={() => { void copy(text, text).then((ok) => onCopy?.(ok)) }}>
      {copied && target === text ? copiedLabel ?? t('Copied') : children}
    </Button>
  )
})
