// The device switches of projected occurrences (OpenSpec change series-occurrences,
// design D4): "Show repeating occurrences" for the calendar's Day, Week and Month
// (on by default) and for Upcoming (off by default). Per device, never synced. Kept
// apart from the drawing code so the first load and the shell's publisher carry only the switches.
import { createStoredValue } from './deviceStorage'

export const CALENDAR_PROJECTIONS_KEY = 'calendar.projections'
export const UPCOMING_PROJECTIONS_KEY = 'upcoming.projections'
/** Upcoming lists projections of this many days after today (design D4). */
export const UPCOMING_PROJECTION_DAYS = 14

export const calendarProjections = createStoredValue<boolean>(CALENDAR_PROJECTIONS_KEY, { parse: (raw) => raw !== '0', serialize: (on) => (on ? null : '0') }, { crossTab: true })
/** Upcoming's switch; the Upcoming widget follows it too (upcoming-widget-options D2). */
export const upcomingProjections = createStoredValue<boolean>(UPCOMING_PROJECTIONS_KEY, { parse: (raw) => raw === '1', serialize: (on) => (on ? '1' : null) }, { crossTab: true })
