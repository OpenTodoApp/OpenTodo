// The issue trackers an issue connection can read (issue-connections; OpenSpec change
// issue-providers): what the editor needs to know of each to ask for the right host,
// token and repositories, and how the card names it. Provider names are brands and stay
// untranslated.
import { t } from '../lib/i18n'
import type { IssueProvider } from '../lib/types'

/** What the repositories scope names for a provider. */
export type PlaceKind = 'repositories' | 'projects' | 'teams' | 'boards' | 'lists'

export interface ProviderInfo {
  id: IssueProvider
  name: string
  /** The host a new connection starts with; '' asks for the person's own. */
  host: string
  /** A hosted-only service: the host is never asked for. */
  fixed?: boolean
  /** An example host, shown while the field is empty. */
  hostExample?: string
  /** The token's shape when it is two parts, shown in the empty token field. */
  tokenShape?: string
  /** Where the person creates a token, from the host they entered. */
  tokenPage: (host: string) => string
  places: PlaceKind
  placesExample: string
  /** Whether items carry labels or tags. */
  labels: boolean
}

export const PROVIDERS: readonly ProviderInfo[] = [
  { id: 'github', name: 'GitHub', host: 'https://github.com', tokenPage: (h) => `${h}/settings/tokens`, places: 'repositories', placesExample: 'acme/web, acme/api', labels: true },
  { id: 'gitlab', name: 'GitLab', host: 'https://gitlab.com', tokenPage: (h) => `${h}/-/user_settings/personal_access_tokens`, places: 'repositories', placesExample: 'acme/web, acme/api', labels: true },
  { id: 'gitea', name: 'Gitea / Forgejo', host: 'https://codeberg.org', tokenPage: (h) => `${h}/user/settings/applications`, places: 'repositories', placesExample: 'acme/web, acme/api', labels: true },
  { id: 'jira', name: 'Jira', host: '', hostExample: 'https://acme.atlassian.net', tokenShape: 'you@example.com:api-token',
    tokenPage: (h) => (/\.atlassian\.net$/.test(h) || !h ? 'https://id.atlassian.com/manage-profile/security/api-tokens' : `${h}/secure/ViewProfile.jspa`), places: 'projects', placesExample: 'WEB, OPS', labels: true },
  { id: 'linear', name: 'Linear', host: 'https://linear.app', fixed: true, tokenPage: () => 'https://linear.app/settings/account/security', places: 'teams', placesExample: 'ENG, DES', labels: true },
  { id: 'trello', name: 'Trello', host: 'https://trello.com', fixed: true, tokenShape: 'key:token', tokenPage: () => 'https://trello.com/power-ups/admin', places: 'boards', placesExample: 'aBc12XyZ', labels: true },
  { id: 'redmine', name: 'Redmine', host: '', hostExample: 'https://redmine.example.com', tokenPage: (h) => `${h}/my/account`, places: 'projects', placesExample: 'website, api', labels: false },
  { id: 'openproject', name: 'OpenProject', host: '', hostExample: 'https://openproject.example.com', tokenPage: (h) => `${h}/my/access_token`, places: 'projects', placesExample: 'website, api', labels: false },
  { id: 'deck', name: 'Nextcloud Deck', host: '', hostExample: 'https://cloud.example.com', tokenShape: 'user:app-password', tokenPage: (h) => `${h}/index.php/settings/user/security`, places: 'boards', placesExample: '12, 15', labels: true },
  { id: 'azure', name: 'Azure DevOps', host: '', hostExample: 'https://dev.azure.com/acme', tokenPage: (h) => `${h}/_usersSettings/tokens`, places: 'projects', placesExample: 'Fabrikam', labels: true },
  { id: 'clickup', name: 'ClickUp', host: 'https://app.clickup.com', fixed: true, tokenPage: () => 'https://app.clickup.com/settings/apps', places: 'lists', placesExample: '901234567', labels: true },
]

export function providerInfo(id: string): ProviderInfo {
  return PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0]
}

/** The scope choice that limits a connection to some repositories, projects, teams, boards or lists. */
export function placesScopeLabel(kind: PlaceKind): string {
  switch (kind) {
    case 'repositories': return t('Assigned to you in these repositories')
    case 'projects': return t('Assigned to you in these projects')
    case 'teams': return t('Assigned to you in these teams')
    case 'boards': return t('Assigned to you in these boards')
    case 'lists': return t('Assigned to you in these lists')
  }
}

/** The label of the scope that takes every issue of the listed places, whoever it is assigned to. */
export function allScopeLabel(kind: PlaceKind): string {
  return kind === 'projects' ? t('All issues in these projects') : t('All issues in these repositories')
}

/** The label of the field that lists them. */
export function placesFieldLabel(kind: PlaceKind): string {
  switch (kind) {
    case 'repositories': return t('Repositories or projects')
    case 'projects': return t('Projects')
    case 'teams': return t('Teams')
    case 'boards': return t('Boards')
    case 'lists': return t('Lists')
  }
}
