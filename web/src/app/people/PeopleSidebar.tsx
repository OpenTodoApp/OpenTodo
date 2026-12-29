// The sidebar's People space (OpenSpec change people): the pinned people with how much
// is open with each, under All people, which the sidebar itself draws.
import { openCount } from '../../lib/persons'
import { t } from '../../lib/i18n'
import { SidebarGroup, SidebarItem } from '../../ui'
import { navigate, type Route } from '../router'
import { PersonFace } from './PersonFace'
import { usePeopleModel } from './usePeopleModel'
import { openTasksWords } from './words'

export default function PeopleSidebar({ route, collapsed }: { route: Route; collapsed: boolean }) {
  const { people, open } = usePeopleModel()
  const pinned = people.filter((p) => p.pinned)
  if (pinned.length === 0) return null
  return (
    <SidebarGroup title={t('Pinned')} collapsed={collapsed} testId="sidebar-people-pinned">
      {pinned.map((p) => {
        const n = openCount(open.get(p.id))
        return (
          <SidebarItem key={p.id} data-space-person={p.id} label={p.name} leading={<PersonFace person={p} size="xs" />}
            count={n || undefined} countLabel={openTasksWords(n)} active={route.view === 'people' && route.id === p.id} collapsed={collapsed}
            onClick={() => navigate({ view: 'people', id: p.id })} />
        )
      })}
    </SidebarGroup>
  )
}
