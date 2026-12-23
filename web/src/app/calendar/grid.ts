// Shared measures of the Day and Week grids (OpenSpec `time-blocking`).
import { createContext, useContext } from 'react'
import { MAX_HOUR_PX, MIN_HOUR_PX, formatTime as toHHMM } from '../../lib/calendar'
import { formatTime as formatWallTime } from '../../lib/dates'

/** 48 px per hour, 12 px per 15-minute slot: the grid's height before it is zoomed. */
export const PX_PER_MIN = 0.8

/** An hour's height scaled by `factor`, held within the bounds (grid-zoom D2); unrounded, so slow pinches add up. */
export function zoomHour(hourPx: number, factor: number): number {
  return Math.min(MAX_HOUR_PX, Math.max(MIN_HOUR_PX, hourPx * factor))
}

/** The grid's pixels per minute where it is drawn (grid-zoom D1); the Day and Week views set it from the device's zoom. */
export const GridScale = createContext(PX_PER_MIN)
export const useGridScale = (): number => useContext(GridScale)
/** Minutes after midnight where each logical day column begins (tied to `user_prefs.day_start`). */
export const DayAxisStart = createContext(0)
export const useDayAxisStart = (): number => useContext(DayAxisStart)
/** Pointer-down this close to a block's lower edge starts a resize. */
export const RESIZE_ZONE_PX = 7
/** The same for a finger (OpenSpec change phone-calendar, design D5): WCAG 2.2's target size. */
export const TOUCH_RESIZE_ZONE_PX = 24

/**
 * How tall the zone at a block's top and at its bottom is that starts a resize: a few
 * pixels for a mouse or a pen, more for a finger, and never more than a third of the
 * block, so its middle always moves it.
 */
export function resizeZone(blockHeight: number, pointerType: string): number {
  return Math.min(pointerType === 'touch' ? TOUCH_RESIZE_ZONE_PX : RESIZE_ZONE_PX, blockHeight / 3)
}

/** Placement mode (`s`): the task and where its ghost sits. */
export interface Placement {
  taskId: string
  date: string
  start: number
}

/** A dashed ghost block: a drag, a resize or a placement in progress. */
export interface Preview {
  id: string
  start: number
  length: number
  title: string
  /** A resize: the ghost names the length it would take (GitHub issue 2938). */
  resize?: boolean
}

/** Minutes from midnight as shown to the user, in their time format (date-time-preferences D2). */
export const formatTime = (minutes: number): string => formatWallTime(toHHMM(minutes))

export function minutesOf(ms: number): number {
  const d = new Date(ms)
  return d.getHours() * 60 + d.getMinutes()
}
