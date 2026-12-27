// @vitest-environment happy-dom
// The Focus addresses (OpenSpec change focus-mode, task 3.1): /focus and
// /focus/<id> parse and print back, and Esc on the Focus screen returns to the
// last view shown before it.
import { describe, expect, it } from 'vitest'
import { addressOf, navigate, NOTES_VIEW_KEY, parseRoute, projectsTabRoute, routeBeforeFocus, routePath, setLeaveGuard, STATS_PERIODS } from './router'
import { PERIOD_KINDS } from '../lib/stats'

describe('focus routes', () => {
  it('parses and prints /focus and /focus/<task id>', () => {
    expect(parseRoute('/focus')).toEqual({ view: 'focus' })
    expect(parseRoute('/focus/t-1')).toEqual({ view: 'focus', id: 't-1' })
    expect(routePath({ view: 'focus' })).toBe('/focus')
    expect(routePath({ view: 'focus', id: 't-1' })).toBe('/focus/t-1')
    expect(parseRoute(routePath({ view: 'focus', id: 'a b' }))).toEqual({ view: 'focus', id: 'a b' })
  })

  it('remembers the view before Focus, across moves between focus tasks', () => {
    navigate({ view: 'today' })
    navigate({ view: 'focus' })
    navigate({ view: 'focus', id: 't-2' })
    expect(routeBeforeFocus()).toEqual({ view: 'today' })
    navigate({ view: 'upcoming' })
    navigate({ view: 'focus' })
    expect(routeBeforeFocus()).toEqual({ view: 'upcoming' })
  })
})

describe('sidebar navigation scroll', () => {
  function withScroller(run: (scroller: HTMLDivElement) => void): void {
    const scroller = document.createElement('div')
    scroller.setAttribute('data-main-scroller', '')
    document.body.append(scroller)
    try { run(scroller) } finally { scroller.remove(); setLeaveGuard(null) }
  }

  it('starts a different sidebar destination at the top', () => withScroller((scroller) => {
    navigate({ view: 'today' })
    scroller.scrollTop = 500
    navigate({ view: 'project', id: 'one' }, { resetScroll: true })
    expect(scroller.scrollTop).toBe(0)
    scroller.scrollTop = 300
    navigate({ view: 'project', id: 'two' }, { resetScroll: true })
    expect(scroller.scrollTop).toBe(0)
  }))

  it('keeps the scroll when reselecting the same destination or opening a task', () => withScroller((scroller) => {
    navigate({ view: 'today' })
    scroller.scrollTop = 500
    navigate({ view: 'today' }, { resetScroll: true })
    expect(scroller.scrollTop).toBe(500)
    navigate({ view: 'task', id: 'one' })
    expect(scroller.scrollTop).toBe(500)
  }))

  it('resets only when the guarded navigation goes ahead', () => withScroller((scroller) => {
    navigate({ view: 'rules', id: 'r1' })
    scroller.scrollTop = 500
    let proceed!: () => void
    setLeaveGuard((go) => { proceed = go; return true })
    navigate({ view: 'today' }, { resetScroll: true })
    expect(scroller.scrollTop).toBe(500)
    proceed()
    expect(scroller.scrollTop).toBe(0)
  }))
})

// The leave guard of a page with unsaved changes (routines-editor-page D4).
describe('leave guard', () => {
  it('asks before navigating, continues on go, and is gone afterwards', () => {
    navigate({ view: 'rules', id: 'r1' })
    let go: (() => void) | null = null
    setLeaveGuard((g) => { go = g; return true })
    navigate({ view: 'today' })
    expect(location.pathname).toBe('/routines/r1')
    go!()
    expect(location.pathname).toBe('/today')
    navigate({ view: 'upcoming' })
    expect(location.pathname).toBe('/upcoming')
  })

  it('lets a navigation through when the guard declines, and stops asking once removed', () => {
    let asked = 0
    setLeaveGuard(() => { asked++; return false })
    navigate({ view: 'someday' })
    expect(location.pathname).toBe('/someday')
    setLeaveGuard(null)
    navigate({ view: 'today' })
    expect(asked).toBe(1)
  })

  // An overlay's marker entry (useBackToClose) has the page's own address: popping it is not leaving.
  it('does not ask when a popstate stays on the same address, and asks when it leaves', () => {
    navigate({ view: 'rules', id: 'r2' })
    let asked = 0
    setLeaveGuard(() => { asked++; return true })
    history.pushState({ overlay: 1 }, '')
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(asked).toBe(0)
    history.pushState(null, '', '/today')
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(asked).toBe(1)
    expect(location.pathname).toBe('/routines/r2')
    setLeaveGuard(null)
  })
})

// The Notes page's Graph mode (OpenSpec change notes-graph-page, D1).
describe('notes graph routes', () => {
  it('parses and prints ?view=graph, and keeps it in the tracked address', () => {
    localStorage.clear()
    expect(parseRoute('/notes?view=graph')).toEqual({ view: 'notes', graph: true })
    expect(parseRoute('/notes/n1?view=graph')).toEqual({ view: 'notes', id: 'n1', graph: true })
    expect(parseRoute('/notes')).toEqual({ view: 'notes' })
    expect(routePath({ view: 'notes', graph: true })).toBe('/notes?view=graph')
    expect(routePath({ view: 'notes', id: 'n1', graph: true })).toBe('/notes/n1?view=graph')
    expect(routePath({ view: 'notes', graph: false })).toBe('/notes')
    expect(addressOf({ pathname: '/notes', search: '?view=graph&task=t1' })).toBe('/notes?view=graph')
    expect(addressOf({ pathname: '/notes', search: '?new=1' })).toBe('/notes')
  })

  it('opens the mode last shown on the device when none is named', () => {
    localStorage.clear()
    expect(routePath({ view: 'notes' })).toBe('/notes')
    localStorage.setItem(NOTES_VIEW_KEY, 'graph')
    expect(routePath({ view: 'notes' })).toBe('/notes?view=graph')
    expect(routePath({ view: 'notes', create: true })).toBe('/notes?new=1&view=graph')
    expect(routePath({ view: 'notes', graph: false })).toBe('/notes')
    localStorage.clear()
  })
})

describe('habit routes (habits-polish D3)', () => {
  it('parses and prints /habits/<id> and a habit\'s task page', () => {
    expect(parseRoute('/habits')).toEqual({ view: 'habits' })
    expect(parseRoute('/habits/t-1')).toEqual({ view: 'habits', id: 't-1' })
    expect(routePath({ view: 'habits', id: 't-1' })).toBe('/habits/t-1')
    expect(parseRoute('/task/t-1?as=task')).toEqual({ view: 'task', id: 't-1', asTask: true })
    expect(routePath({ view: 'task', id: 't-1', asTask: true })).toBe('/task/t-1?as=task')
    expect(routePath({ view: 'task', id: 't-1' })).toBe('/task/t-1')
  })
})

// A daily note's address (OpenSpec change daily-notes).
describe('daily note routes', () => {
  it('parses and writes /notes/day/YYYY-MM-DD', () => {
    expect(parseRoute('/notes/day/2026-11-12')).toEqual({ view: 'notes', day: '2026-11-12' })
    expect(routePath({ view: 'notes', day: '2026-11-12' })).toBe('/notes/day/2026-11-12')
    expect(parseRoute('/notes/day/tomorrow')).not.toHaveProperty('day')
  })
})

describe('Statistics on a period (statistics-time-entries D7)', () => {
  it('parses and prints /stats?period=<kind> for every offered period; anything else is plain /stats', () => {
    for (const period of STATS_PERIODS) {
      expect(parseRoute(`/stats?period=${period}`)).toEqual({ view: 'stats', period })
      expect(routePath({ view: 'stats', period })).toBe(`/stats?period=${period}`)
    }
    expect(parseRoute('/stats')).toEqual({ view: 'stats' })
    expect(parseRoute('/stats?period=fortnight')).toEqual({ view: 'stats' })
    expect(parseRoute('/stats?period=4-weeks')).toEqual({ view: 'stats' })
    expect(routePath({ view: 'stats' })).toBe('/stats')
  })

  it('accepts exactly the periods Statistics offers', () => {
    expect(STATS_PERIODS).toEqual(PERIOD_KINDS)
  })
})

// OpenSpec change ai-settings-clarity, ai-settings "AI pages": the old addresses open the new pages.
describe('AI pages', () => {
  it('opens the four AI pages and API tokens under Integrations from the old addresses', () => {
    expect(parseRoute('/settings/ai/mcp')).toEqual({ view: 'settings', section: 'ai', page: 'apps' })
    expect(parseRoute('/settings/integrations/mcp')).toEqual({ view: 'settings', section: 'ai', page: 'apps' })
    expect(parseRoute('/settings/ai/device')).toEqual({ view: 'settings', section: 'ai', page: 'assistant', anchor: 'assistant-device' })
    expect(parseRoute('/settings/ai/tokens')).toEqual({ view: 'settings', section: 'integrations', page: 'tokens' })
    expect(parseRoute('/settings/ai')).toEqual({ view: 'settings', section: 'ai' })
  })
})

// The Projects tab's screen (OpenSpec change projects-tab-restores-screen, issue #3244).
describe('projects tab route', () => {
  it('returns to the project last shown after another tab', () => {
    navigate({ view: 'projects' })
    expect(projectsTabRoute()).toEqual({ view: 'projects' })
    navigate({ view: 'project', id: 'sub' })
    navigate({ view: 'today' })
    expect(projectsTabRoute()).toEqual({ view: 'project', id: 'sub' })
    navigate(projectsTabRoute())
    expect(location.pathname).toBe('/project/sub')
    // From the project itself the tab still reaches every project.
    expect(projectsTabRoute()).toEqual({ view: 'projects' })
    navigate({ view: 'projects' })
    navigate({ view: 'today' })
    expect(projectsTabRoute()).toEqual({ view: 'projects' })
  })
})
