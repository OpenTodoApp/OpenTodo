// AI assistants (OpenSpec changes `mcp-server`, `mcp-write-tools`): the owner's
// switches for the MCP endpoint and for assistant writes, the user's own
// "Allow AI assistants to make changes" switch, API token scopes and the
// connection snippet shown in Settings. Server-side account data, cached
// locally for the offline view.
import { ApiError } from './api'
import { getMeta, setMeta } from './db'
import { t } from './i18n'

/**
 * `agent`: an assistant token that can make changes through MCP write tools only.
 * `admin`: a full token that may also manage credentials and administration
 * (second factor, passkeys, tokens, app passwords, accounts, single sign-on,
 * encryption keys, settings with secrets); created only from a signed-in session.
 */
export type TokenScope = 'full' | 'read' | 'agent' | 'admin'

export interface ApiToken {
  id: string
  name: string
  /** Absent on servers from before token scopes: those tokens are full. */
  scope?: TokenScope
  createdAt: number
  lastUsedAt: number | null
  /** The only workspaces the token reaches (token-workspaces); absent means every workspace. */
  workspaces?: string[]
}

export interface McpStatus {
  enabled: boolean
  /** The owner allows assistant writes (absent on older servers: off). */
  writes_enabled?: boolean
  /** Absolute URL of the endpoint as the server sees itself. */
  endpoint: string
}

/**
 * One OAuth client for the MCP endpoint (mcp-oauth): an app that signs in
 * instead of taking a pasted token. `secret_set` never carries the value.
 */
export interface McpOAuthClient {
  id: string
  name: string
  redirect_uris: string[]
  scope: 'read' | 'agent'
  dynamic: boolean
  created_by: string
  created_at: number
  last_used_at: number | null
  secret_set: boolean
}

/** GET /api/v1/me/mcp-consent: who asks to connect, for what, and where the answer goes. */
export interface McpConsentInfo {
  /**
   * `name` is the app's identity: for a self-registered client, the platform its
   * redirect belongs to. `claimedName` is the name it gave itself, quoted only.
   */
  client: { id: string; name: string; dynamic: boolean; claimedName?: string }
  scope: 'read' | 'agent'
  redirectHost: string
}

/** A known AI connector platform and the redirect addresses its clients accept (mcp-oauth-connector-redirects). */
export interface McpOAuthPlatform {
  id: string
  /** The app's name (Gemini, ChatGPT, Claude): a proper noun, not translated. */
  name: string
  redirect_uris: string[]
}

/** What a new client is for: a known platform, or one exact custom redirect address. */
export type McpOAuthTarget = { platform: string } | { redirect_uris: string[] }

/**
 * What a client row names: the platform whose addresses the client holds (all of
 * them, and nothing else), or the host of its custom address.
 */
export function oauthClientApp(client: Pick<McpOAuthClient, 'redirect_uris'>, platforms: McpOAuthPlatform[]): string {
  const uris = new Set(client.redirect_uris)
  const platform = platforms.find((p) => p.redirect_uris.length === uris.size && p.redirect_uris.every((u) => uris.has(u)))
  if (platform) return platform.name
  try {
    return new URL(client.redirect_uris[0] ?? '').host
  } catch {
    return ''
  }
}

/** GET /api/v1/settings/mcp/clients: the clients plus the addresses to paste. */
export interface McpOAuthClients {
  clients: McpOAuthClient[]
  platforms?: McpOAuthPlatform[]
  redirect_uris: string[]
  authorize_url: string
  token_url: string
  discovery_url: string
  metadata_url: string
  resource: string
}

/** The user's own choices, GET/PUT /api/v1/me/agent-access. */
export interface AgentAccess {
  allow_writes: boolean
  /** AI apps may see the people the user keeps (people D8); absent from an older server. */
  allow_people?: boolean
  /** The user's text for every AI app that connects (mcp-custom-instructions); absent from an older server. */
  instructions?: string
  owner_allows_writes: boolean
}

/** Label for a token's scope in the token list. @internal */
export function scopeLabel(scope: TokenScope | undefined): string {
  if (scope === 'agent') return t('AI app, can make changes')
  if (scope === 'admin') return t('admin')
  return scope === 'read' ? t('read-only') : t('full access')
}

/** Whether an assistant token that can make changes may be offered. */
export function writesAllowed(status: McpStatus | null, access: AgentAccess | null): boolean {
  return !!status?.enabled && !!status.writes_enabled && !!access?.allow_writes
}

/**
 * Connection snippet for MCP clients that take a JSON server entry: the endpoint
 * URL plus the bearer header. The token placeholder is used when the secret is
 * not on screen (it is shown once, at creation).
 */
export function connectionSnippet(endpoint: string, token?: string | null): string {
  return JSON.stringify({
    mcpServers: {
      opentodo: { type: 'http', url: endpoint, headers: { Authorization: `Bearer ${token || '<your token>'}` } },
    },
  }, null, 2)
}

/**
 * Claude Desktop's claude_desktop_config.json starts only local commands and
 * skips an entry with a URL (#2745): the entry runs the `ot mcp` bridge, given
 * the server and the token through its environment (docs/mcp.md).
 */
export function desktopSnippet(endpoint: string, token?: string | null): string {
  return JSON.stringify({
    mcpServers: {
      opentodo: { command: 'ot', args: ['mcp'], env: { OPENTODO_URL: endpoint.replace(/\/mcp\/?$/, ''), OPENTODO_TOKEN: token || '<your token>' } },
    },
  }, null, 2)
}

export function describeAssistantsError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 403 && err.code === 'insufficient_scope') return t('Only you can change this, signed in to the app.')
    if (err.status === 403) return t('Only the server owner can change the AI assistants settings of this server.')
    return err.message
  }
  return t('The server is unreachable. This setting lives on the server and needs a connection.')
}

const CACHE_KEY = 'assistants.status'
const ACCESS_KEY = 'assistants.access'

/** Last fetched status, for the offline view (cleared on sign-out with the meta table). */
export async function loadCachedStatus(): Promise<McpStatus | null> {
  try {
    return await getMeta<McpStatus | null>(CACHE_KEY, null)
  } catch {
    return null
  }
}

export async function cacheStatus(status: McpStatus): Promise<void> {
  try {
    await setMeta(CACHE_KEY, status)
  } catch {
    // Caching is a convenience; ignore storage failures.
  }
}

/** Last fetched agent access switch, for the offline view. */
export async function loadCachedAccess(): Promise<AgentAccess | null> {
  try {
    return await getMeta<AgentAccess | null>(ACCESS_KEY, null)
  } catch {
    return null
  }
}

export async function cacheAccess(access: AgentAccess): Promise<void> {
  try {
    await setMeta(ACCESS_KEY, access)
  } catch {
    // Caching is a convenience; ignore storage failures.
  }
}
