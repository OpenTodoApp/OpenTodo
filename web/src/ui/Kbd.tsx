// Keycaps (keyboard-shortcuts, design-system "Keyboard hints on touch devices"): the
// one place a key badge is drawn. `Kbd` is one key or chord, `KeySequence` a shortcut
// as a tooltip and the palette spell it ("G then T"), `Keys` the keys of a registry
// entry as the cheat sheet lists them (alternatives, sequences, gestures as text).
import type { HTMLAttributes, ReactNode } from 'react'
import { inlineArrows } from '../lib/direction'
import { t } from '../lib/i18n'
import { parseKeys } from '../lib/shortcuts'
import { useShortcutHints } from '../lib/shortcutHints'

export interface KbdProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  /** The key or chord as text; ← and → follow the reading direction. */
  k?: string
  /** Drawn instead of `k`, for a key shown as an icon (with its name as sr-only text). */
  children?: ReactNode
  /**
   * The badge is all the line says (a menu's or a row's key), not a word in a
   * sentence: it is hidden on a touch device until a key is pressed, and with `hint`
   * off it renders nothing. Without it the key belongs to a sentence and stays.
   */
  only?: boolean
  /**
   * A shortcut hint in the chrome, printed as a badge only while "Show shortcut hints"
   * is on; off, it is plain text (or nothing, with `only`). Menus, tooltips, the
   * palette and the cheat sheet leave it out: they show their keys always.
   */
  hint?: boolean
}

export function Kbd({ k = '', children, only = false, hint = false, className, ...rest }: KbdProps) {
  const hints = useShortcutHints()
  const content = children ?? inlineArrows(k)
  if (hint && !hints) return only ? null : <span className={className || undefined} {...rest}>{content}</span>
  // A key inside a sentence stays on a touch device, or the sentence would break; a
  // line that is only about keys carries `data-kbd-hint` and goes as a whole.
  return <kbd className={className ? `ui-kbd ${className}` : 'ui-kbd'} data-kbd-keep={only ? undefined : ''} {...rest}>{content}</kbd>
}

/**
 * A shortcut as keys: a sequence like "g t" reads "G then T" (precision-shell D4); a
 * chord or a single key is one badge; alternatives written "1 / 2 / 3 / 4" are one
 * badge each with a slash between. It never wraps inside: a narrow tooltip moves it
 * whole to the next line.
 */
export function KeySequence({ keys }: { keys: string }) {
  const alternatives = keys.split(' / ')
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap" data-key-sequence data-kbd-hint>
      {alternatives.map((alt, a) => {
        const steps = /^\S+( \S+)+$/.test(alt) && !alt.includes('+') ? alt.split(' ') : [alt]
        return (
          <span key={a} className="inline-flex items-center gap-1">
            {a > 0 && <span className="text-muted">/</span>}
            {steps.map((k, i) => (
              <span key={i} className="inline-flex items-center gap-1">
                {i > 0 && <span className="text-muted">{t('then')}</span>}
                <Kbd k={k.length === 1 ? k.toUpperCase() : k} only />
              </span>
            ))}
          </span>
        )
      })}
    </span>
  )
}

/**
 * The keys of a registry entry as keycaps (shortcut-spotlight D5): one keycap per
 * chord, "then" between the chords of a sequence, "or" between alternatives. A keycap
 * never wraps; only the gaps between keycaps do. Keys that are not chords (a gesture,
 * a typing rule) read as plain text.
 */
export function Keys({ keys, className = '' }: { keys: string[]; className?: string }) {
  return (
    <span className={`inline-flex flex-wrap items-center justify-end gap-1 ${className}`.trim()} data-keys data-kbd-hint>
      {keys.map((k, i) => {
        const seq = parseKeys(k)
        return (
          <span key={`${i}-${k}`} className="inline-flex items-center gap-1">
            {i > 0 && <span className="text-hint text-faint">{t('or')}</span>}
            {seq && k.includes(' ')
              ? k.split(' ').map((part, j) => (
                <span key={j} className="inline-flex items-center gap-1">
                  {j > 0 && <span className="text-hint text-faint">{t('then', { context: 'keys' })}</span>}
                  <Kbd k={part} only />
                </span>
              ))
              : seq ? <Kbd k={k} only /> : <span className="text-meta text-muted">{k}</span>}
          </span>
        )
      })}
    </span>
  )
}
