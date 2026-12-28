// People or Diary on a phone, where the sidebar's two entries are a tap away
// (OpenSpec change people-diary, design D5).
import { t } from '../../lib/i18n'
import { SegmentedControl } from '../../ui'
import { DIARY, navigate } from '../router'

export function PeopleSwitch({ value }: { value: 'people' | 'diary' }) {
  return (
    <SegmentedControl label={t('Show')} value={value} className="mb-6 w-full md:hidden" data-people-switch
      onChange={(id) => navigate(id === 'diary' ? { view: 'people', id: DIARY } : { view: 'people' })}
      options={[{ id: 'people', label: t('People') }, { id: 'diary', label: t('Diary') }]} />
  )
}
