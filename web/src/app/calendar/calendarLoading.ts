// While the calendar's tasks are still being read (state-fixes): the grid keeps its frame
// (the weekday header, the cells, the hour lines) and leaves out what would read as an empty
// day before it is one: a day's load ("0m / 8h"), the Unscheduled lane's word and "Nothing planned."
import { createContext, useContext } from 'react'

export const CalendarLoading = createContext(false)

/** Whether the calendar's tasks are still being read. */
export const useCalendarLoading = (): boolean => useContext(CalendarLoading)
