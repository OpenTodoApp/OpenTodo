// The Add theme sheet (OpenSpec change theme-library, design D4; theme-links "Add
// theme sheet"): the themes a link or a paste brought, each with its name, author,
// kind, swatches and a "Low contrast · n" mark, then one decision. Add and use keeps
// them and sets each side; Add keeps them; Edit first opens the theme of the side
// shown as an unsaved draft. Nothing is written before a choice, and a theme the
// user already keeps is reused, not copied. At the limit of 20 only Cancel is left.
import { useEffect, useState } from 'react'
import { t } from '../../lib/i18n'
import { planAdd } from '../../lib/theme/addFromLink'
import type { Side } from '../../lib/theme/choice'
import { limitMessage, type LiveTheme } from '../../lib/theme/custom'
import type { ThemeDocument } from '../../lib/theme/format'
import { createResolver } from '../../lib/theme/resolver'
import { Button, Dialog, DialogFooter, Notice } from '../../ui'
import { ThemeSwatches } from './ThemeList'
import { docSwatches } from './swatches'

export interface AddThemeSheetProps {
  /** One theme, or one light and one dark. */
  docs: readonly ThemeDocument[]
  /** The user's custom themes now. */
  themes: readonly LiveTheme[]
  /** The side the app is showing: Edit first opens that theme of a pair. */
  side: Side
  onAdd: (use: boolean) => void | Promise<void>
  onEdit: (doc: ThemeDocument) => void
  onCancel: () => void
}

type Measure = { low: number; tokens: Record<string, string> }

/** The low-contrast count and resolved colours of each document, measured one after the other off the main thread. */
function useMeasures(docs: readonly ThemeDocument[]): Record<number, Measure> {
  const [measures, setMeasures] = useState<Record<number, Measure>>({})
  useEffect(() => {
    const resolver = createResolver()
    let live = true
    void (async () => {
      for (let i = 0; i < docs.length; i++) {
        const r = await resolver.resolve(docs[i])
        if (!live) return
        if (r) setMeasures((m) => ({ ...m, [i]: { low: r.failures.length, tokens: r.resolved.tokens } }))
      }
    })()
    return () => { live = false; resolver.dispose() }
  }, [docs])
  return measures
}

export function AddThemeSheet({ docs, themes, side, onAdd, onEdit, onCancel }: AddThemeSheetProps) {
  const plan = planAdd(docs, themes)
  const measures = useMeasures(docs)
  const [busy, setBusy] = useState(false)
  const pair = docs.length === 2
  const editDoc = docs.find((d) => d.kind === side) ?? docs[0]
  const add = (use: boolean) => {
    setBusy(true)
    void Promise.resolve(onAdd(use)).finally(() => setBusy(false))
  }
  const blocked = !plan.fits || busy
  return (
    <Dialog title={pair ? t('Add these themes?') : t('Add this theme?')} onClose={onCancel} size="sm" testId="add-theme-sheet">
      <div className="flex flex-col gap-4" data-add-theme-sheet {...(Object.keys(measures).length === docs.length ? { 'data-add-theme-measured': '' } : {})}>
        <ul className={`grid gap-2 ${pair ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {plan.items.map((item, i) => {
            const low = measures[i]?.low ?? 0
            return (
              <li key={i} className="flex flex-col gap-2 rounded-card border border-default bg-surface p-2" data-add-theme={item.doc.kind}>
                <ThemeSwatches swatches={docSwatches(item.doc, measures[i]?.tokens)} />
                <div className="min-w-0">
                  <span className="block truncate text-meta font-medium text-default" dir="auto">{item.doc.name}</span>
                  {item.doc.author && <span className="block truncate text-hint text-muted" dir="auto">{item.doc.author}</span>}
                  <span className="block truncate text-hint text-muted">
                    {item.doc.kind === 'light' ? t('Light') : t('Dark')}
                    {item.existing ? ` · ${t('Already in Your themes')}` : ''}
                  </span>
                  {low > 0 && <span className="block truncate text-hint font-medium text-warning" data-add-theme-low={low}>{t('Low contrast · {n}', { n: low })}</span>}
                </div>
              </li>
            )
          })}
        </ul>
        {!plan.fits && <Notice tone="warning">{limitMessage()}</Notice>}
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel} data-add-theme-cancel>{t('Cancel')}</Button>
          <Button variant="secondary" disabled={blocked} onClick={() => onEdit(editDoc)} data-add-theme-edit>{t('Edit first')}</Button>
          <Button variant="secondary" disabled={blocked} onClick={() => add(false)} data-add-theme-add>{t('Add')}</Button>
          <Button variant="primary" disabled={blocked} onClick={() => add(true)} data-add-theme-use>{t('Add and use')}</Button>
        </DialogFooter>
      </div>
    </Dialog>
  )
}
