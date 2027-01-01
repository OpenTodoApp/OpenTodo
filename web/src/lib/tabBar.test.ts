// The phone tab bar's places (OpenSpec change tab-bar-places, design D2, D3).
import { describe, expect, it } from 'vitest'
import { defaultPlaces, movedPlace, tabBarPlaces, withPlace, type PlaceContext } from './tabBar'

const ctx = (o: Partial<PlaceContext> = {}): PlaceContext => ({ on: () => true, people: true, views: new Set(['v1']), projects: new Set(['p1']), ...o })

describe('tabBarPlaces', () => {
  it('is the default bar with nothing stored: the three lists in the sidebar order, then Projects', () => {
    expect(tabBarPlaces({}, ctx())).toEqual(['inbox', 'today', 'upcoming', 'projects'])
    expect(tabBarPlaces({ sidebar_order: 'today,calendar,upcoming,inbox' }, ctx())).toEqual(['today', 'upcoming', 'inbox', 'projects'])
  })

  it('shows the stored places in order', () => {
    expect(tabBarPlaces({ tab_bar: 'inbox,today,calendar,view:v1' }, ctx())).toEqual(['inbox', 'today', 'calendar', 'view:v1'])
    expect(tabBarPlaces({ tab_bar: 'project:p1,habits,notes,anytime' }, ctx())).toEqual(['project:p1', 'habits', 'notes', 'anytime'])
  })

  it('replaces a place that is gone, off, unknown or repeated by the first default place the bar lacks', () => {
    expect(tabBarPlaces({ tab_bar: 'inbox,today,calendar,view:gone' }, ctx())).toEqual(['inbox', 'today', 'calendar', 'upcoming'])
    expect(tabBarPlaces({ tab_bar: 'calendar,today,upcoming,inbox' }, ctx({ on: (f) => f !== 'calendar' }))).toEqual(['projects', 'today', 'upcoming', 'inbox'])
    expect(tabBarPlaces({ tab_bar: 'later,today,today,project:old' }, ctx())).toEqual(['inbox', 'today', 'upcoming', 'projects'])
  })

  it('shows People while the person has it on', () => {
    expect(tabBarPlaces({ tab_bar: 'inbox,today,people,projects' }, ctx())).toEqual(['inbox', 'today', 'people', 'projects'])
    expect(tabBarPlaces({ tab_bar: 'inbox,today,people,projects' }, ctx({ people: false }))).toEqual(['inbox', 'today', 'upcoming', 'projects'])
  })

  it('holds Search, which opens the search palette (#3763)', () => {
    expect(tabBarPlaces({ tab_bar: 'inbox,today,upcoming,search' }, ctx())).toEqual(['inbox', 'today', 'upcoming', 'search'])
  })

  it('fills a short stored list', () => {
    expect(tabBarPlaces({ tab_bar: 'calendar' }, ctx())).toEqual(['calendar', 'inbox', 'today', 'upcoming'])
  })
})

describe('changing the bar', () => {
  it('swaps a place another slot holds', () => {
    expect(withPlace(['inbox', 'today', 'upcoming', 'projects'], 0, 'projects')).toEqual(['projects', 'today', 'upcoming', 'inbox'])
    expect(withPlace(['inbox', 'today', 'upcoming', 'projects'], 2, 'calendar')).toEqual(['inbox', 'today', 'calendar', 'projects'])
  })

  it('moves a place, and not past an end', () => {
    expect(movedPlace(['inbox', 'today', 'upcoming', 'projects'], 1, -1)).toEqual(['today', 'inbox', 'upcoming', 'projects'])
    expect(movedPlace(['inbox', 'today', 'upcoming', 'projects'], 3, 1)).toBeNull()
  })

  it('the default follows the destination order', () => {
    expect(defaultPlaces({ sidebar_order: 'upcoming' })).toEqual(['upcoming', 'inbox', 'today', 'projects'])
  })
})
