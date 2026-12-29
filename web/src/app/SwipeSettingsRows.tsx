import { t } from '../lib/i18n'
import { isRtl } from '../lib/direction'
import { Select, SettingRow } from '../ui'
import { swipeChoices, swipeName, swipeSettings, type SwipeChoice } from './swipeSettings'

export function setSlot(side: SwipeChoice[], index: number, action: SwipeChoice | ''): SwipeChoice[] {
  const next = [...side]
  if (!action) next.splice(index, 1)
  else {
    const other = side.indexOf(action)
    if (other >= 0) next[other] = side[index]
    next[index] = action
  }
  return next.filter(Boolean).slice(0, 3)
}

export function SwipeSettings() {
  const settings = swipeSettings.use()
  return (['left', 'right'] as const).map((side) => {
    const label = (side === 'left') !== isRtl() ? t('Swipe left') : t('Swipe right')
    const actions = settings[side]
    return (
      <SettingRow key={side} label={label} scope="device" control={
        <div className="flex flex-col gap-1">
          {[...actions, ''].slice(0, 3).map((action, i) => (
            <Select key={i} aria-label={label + ' ' + (i + 1)} value={action}
              onChange={(e) => swipeSettings.set({ ...settings, [side]: setSlot(actions, i, e.target.value as SwipeChoice | '') })}>
              <option value="">{action || !i ? t('Off') : t('Add')}</option>
              {swipeChoices.filter((c) => action || !actions.includes(c)).map((c) => <option key={c} value={c}>{swipeName(c)}</option>)}
            </Select>
          ))}
        </div>
      } />
    )
  })
}
