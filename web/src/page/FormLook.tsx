// A request form's look (OpenSpec change desk-form-look, design D3, layout "A"): the
// logo and the name beside it, then the form's name, its introduction and a rule. The
// colour is the form's accent, set on the element that holds the page, so only the
// Send button, links and focus take it. Shared by the public page and the builder's
// preview; it imports nothing that writes data, as the public page carries no app.
import type { CSSProperties } from 'react'
import { t } from '../lib/i18n'
import type { FormAccent } from '../lib/types'

/** What a form's look is drawn from. */
export interface FormLookView {
  /** The logo's address, or none. */
  logoUrl?: string
  brand?: string
  intro?: string
  accent?: FormAccent | null
}

/**
 * The attributes that give an element the form's accent: the custom accent's
 * properties, as `customAccentStyle` in lib/appearance writes them (a test keeps the
 * two the same), without loading the app's appearance code into the public page.
 */
export function accentAttrs(accent: FormAccent | null | undefined): { 'data-accent'?: string; style?: CSSProperties } {
  if (!accent) return {}
  return {
    'data-accent': 'custom',
    style: {
      '--ot-al-accent': accent.light,
      '--ot-ad-accent-text': accent.dark,
      '--ot-a-on-accent': accent.on,
      '--ot-ad-accent': accent.button ?? 'initial',
    } as CSSProperties,
  }
}

/** The top of a form: logo and name (not when embedded), the form's name, the introduction, a rule. */
export function FormHeading({ name, look, embed = false, level = 1 }: { name: string; look: FormLookView; embed?: boolean; level?: 1 | 3 }) {
  const Heading = level === 1 ? 'h1' : 'h3'
  const showBrand = !embed && (look.logoUrl || look.brand)
  const intro = look.intro?.trim()
  return (
    <header className="space-y-5" data-form-heading>
      {showBrand && (
        <div className="flex items-center gap-3" data-form-brand>
          {look.logoUrl && <img src={look.logoUrl} alt={look.brand ? '' : t('Logo')} className="h-11 max-w-40 shrink-0 object-contain" data-form-logo />}
          {look.brand && <span className="user-text text-body font-semibold text-strong">{look.brand}</span>}
        </div>
      )}
      <div className="space-y-2">
        <Heading className={`user-text ${level === 1 ? 'text-h1' : 'text-h3'} font-semibold text-strong`}>{name || t('Untitled form')}</Heading>
        {intro && <p className="user-text whitespace-pre-line text-prose text-muted" data-form-intro>{intro}</p>}
      </div>
      {(showBrand || intro) && <hr className="border-default" />}
    </header>
  )
}
