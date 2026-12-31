// The quiet example under an empty, focused line row (add-row-c D5): shown until this
// device has added three tasks with at least one chip from a line row. Device state only.
import { createStoredValue, jsonCodec } from '../../lib/deviceStorage'
import { t } from '../../lib/i18n'

export const EXAMPLE_KNOWN_AFTER = 3
const uses = createStoredValue<number>('quickAddExampleUses', jsonCodec(0, (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null)))

/** One more task added with chips. */
export function countExampleUse(): void {
  const n = uses.get()
  if (n < EXAMPLE_KNOWN_AFTER) uses.set(n + 1)
}

export function useExampleKnown(): boolean {
  return uses.use() >= EXAMPLE_KNOWN_AFTER
}

/** The example itself, shown only on an empty line while it is not known. */
export function LineExample({ empty }: { empty: boolean }) {
  const known = useExampleKnown()
  return !known && empty ? <span className="quick-add-example" aria-hidden="true">{t('tomorrow 10:00 · #project · @label · !1')}</span> : null
}
