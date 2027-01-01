// Whether a route is the Projects tab drawn natively (native-projects D1): `/projects` (not its
// archived part) in a shell that lists `projects-native`. Its own module: the channel host reads
// it on every route, without the Projects view's chunk.
import { has } from '../../lib/shell'
import { parseRoute, type Route } from '../router'

export function nativeProjectsRoute(path: string): boolean {
  if (!has('projects-native')) return false
  const r: Route = parseRoute(path)
  return r.view === 'projects' && !r.archived
}

/** The same for a parsed route. */
export const isNativeProjects = (r: Route): boolean => has('projects-native') && r.view === 'projects' && !r.archived
