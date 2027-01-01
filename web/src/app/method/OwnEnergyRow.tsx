// The name of the energy level below Low (OpenSpec change own-energy-level D2), on
// Settings → Features under Energy levels while it is on. Naming it offers the level;
// an empty name stops offering it and leaves tasks that have it as they are. Not shown
// while the stored name is hidden from this device: what the row shows is what it writes.
import { useState } from 'react'
import { composing } from '../../lib/composeKey'
import { useEncryption } from '../../lib/e2ee'
import { OWN_ENERGY_MAX, ownEnergyHidden, readOwnEnergy } from '../../lib/energy'
import { mutate } from '../../lib/ops'
import { rowCopy } from '../../lib/settingsCopy'
import type { UserPrefs } from '../../lib/types'
import { useResetOnChange } from '../../lib/useResetOnChange'
import { USER_PREFS_ID } from '../../lib/userPrefs'
import { Input, SettingRow } from '../../ui'
import { act } from '../actionError'

export function OwnEnergyRow({ prefs }: { prefs: Partial<UserPrefs> | null | undefined }) {
  const enc = useEncryption()
  const stored = readOwnEnergy(prefs)
  const [text, setText] = useState(stored)
  useResetOnChange([stored], () => setText(stored))
  if (ownEnergyHidden(prefs, enc.enabled && !enc.unlocked)) return null
  const commit = () => {
    const next = readOwnEnergy({ energy_own: text })
    setText(next)
    if (next !== stored) act(mutate('user_prefs', USER_PREFS_ID, { energy_own: next }))
  }
  return (
    <SettingRow {...rowCopy('features', 'ownEnergy')} id="own-energy" htmlFor="own-energy-field" control={
      <Input id="own-energy-field" className="max-sm:min-h-11 sm:w-56" value={text} maxLength={OWN_ENERGY_MAX} autoComplete="off"
        onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => {
          if (composing(e)) return
          if (e.key === 'Enter') commit()
        }} />
    } />
  )
}
