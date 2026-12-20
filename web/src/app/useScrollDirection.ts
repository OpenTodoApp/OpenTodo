// The phone's bottom chrome: the tab bar and the add button stay in place while the
// page scrolls (calm-steady-bar); only the toast's lift is published here.
import { useEffect } from 'react'
import { DESKTOP_HEADER_QUERY, useMediaQuery } from '../ui'
import { TAB_BAR_HEIGHT_REM } from './TabBar'

/**
 * The toast's lift above the tab bar and the add button (above a sheet's bottom row
 * while one is open), published as `--toast-lift` (phone-v2 D5).
 */
export function usePhoneChrome(phoneChrome: boolean): void {
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  useEffect(() => {
    const lift = desktop ? '0px' : phoneChrome ? `${TAB_BAR_HEIGHT_REM + 1.25}rem` : '5rem'
    document.documentElement.style.setProperty('--toast-lift', lift)
  }, [desktop, phoneChrome])
}
