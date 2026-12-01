// Today's tracked total as a link to Statistics on Today, where the day's time entries
// are listed (OpenSpec change statistics-time-entries, design D7). A real address, so it
// opens in a new tab too; a plain click navigates in the app. Underlined, not told apart
// by colour alone, with a taller hit area on touch that does not move the line.
import { navigate, routePath, type Route } from '../router'

const STATS_TODAY: Route = { view: 'stats', period: 'today' }

export function TrackedLink({ text }: { text: string }) {
  return (
    <a href={routePath(STATS_TODAY)} className="lead-link" data-tracked-link
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        navigate(STATS_TODAY)
      }}>{text}</a>
  )
}
