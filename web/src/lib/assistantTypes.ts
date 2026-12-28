// Wire types of the in-app assistant routes (OpenSpec `in-app-assistant`).
import type { Entity } from './types'

export type ProviderName = 'anthropic' | 'openai' | 'gemini' | 'compatible'
export const PROVIDERS: ProviderName[] = ['anthropic', 'openai', 'gemini', 'compatible']

export interface ProviderView {
  enabled: boolean
  model: string
  key_set: boolean
  label: string
  base_url?: string
  /** The compatible endpoint reads images (voice-ramble D5). */
  images?: boolean
}

/** The owner's view of GET/PUT /api/v1/settings/assistant: presence flags, never keys. */
export interface AssistantOwnerSettings {
  enabled: boolean
  active: boolean
  providers: Record<ProviderName, ProviderView>
  default_provider: ProviderName
  allow_member_keys: boolean
  monthly_token_cap_per_user: number
  allow_private_endpoint: boolean
  anthropic_models: string[]
  default_model: string
  /** assistant-member-provider (absent on older servers). */
  cap_member_keys?: boolean
  member_providers?: ProviderName[]
  /** Accounts whose turns use their own provider and key. */
  own_key_members?: number
  /** The on-device assistant for encrypted accounts (assistant-on-device D2). */
  device?: DeviceSettings
  /** The API origin of each built-in provider (what the page's policy adds). */
  device_origins?: Record<string, string>
}

export interface DeviceSettings {
  enabled: boolean
  providers: ProviderName[]
  origins: string[]
}

/** What a member reads from the same route. */
export interface AssistantMemberSettings {
  enabled: boolean
  provider: ProviderName
  provider_label: string
  model: string
  allow_member_keys: boolean
  monthly_token_cap_per_user: number
  cap_member_keys?: boolean
}

export interface AssistantSettingsInput {
  enabled?: boolean
  providers?: Partial<Record<ProviderName, { enabled: boolean; model: string; base_url?: string; images?: boolean }>>
  default_provider?: ProviderName
  allow_member_keys?: boolean
  monthly_token_cap_per_user?: number
  allow_private_endpoint?: boolean
  cap_member_keys?: boolean
  device?: DeviceSettings
  /** A value sets the key, "" clears it, absent keeps it. */
  keys?: Partial<Record<ProviderName, string>>
}

/** The owner's on-screen values for one provider sent with "Test connection"; absent fields use the saved settings. */
export interface AssistantTestDraft {
  model?: string
  base_url?: string
  /** Absent: the saved key; "": no key; otherwise used for this test only. */
  key?: string
  allow_private_endpoint?: boolean
  /** The compatible endpoint's "This model reads images". */
  images?: boolean
}

/** A member's on-screen provider, model and key sent with "Test connection". */
export interface MyAssistantTestDraft {
  provider?: string
  model?: string
  key?: string
}

export interface AssistantTestResult {
  ok: boolean
  code?: string
  message?: string
  status?: number
}

export interface AssistantUsage {
  month: string
  /** Fresh input; cached_tokens and cache_write_tokens were read from and written to the provider's cache (assistant-usage-cache). */
  input_tokens: number
  cached_tokens?: number
  cache_write_tokens?: number
  output_tokens: number
  total_tokens: number
  turns: number
  cap: number
  resets_at: string
  /** assistant-member-provider: what counts toward `cap`, and the turns on your own key. */
  counted_tokens?: number
  cap_member_keys?: boolean
  own_key?: { input_tokens: number; output_tokens: number; total_tokens: number; turns: number }
  /** routines-ai-step: the month's routine AI calls (already in the totals). */
  routines?: { input_tokens: number; output_tokens: number; total_tokens: number; calls: number }
  /** routines-describe-it: the month's routine drafts of Describe it (already in the totals). */
  drafts?: { input_tokens: number; output_tokens: number; total_tokens: number; calls: number }
}

/** PUT /api/v1/me/assistant. */
export interface MyAssistantInput {
  consent?: boolean
  provider?: string
  /** A value sets your key (for your own provider when one is chosen), "" removes it. */
  own_key?: string
  /** Your own provider (anthropic, openai, gemini); "" goes back to the server's assistant. */
  own_provider?: string
  own_model?: string
  /** routines-ai-step D10: with consent: true, accept (or withdraw) the terms for routines' AI steps. */
  routines?: boolean
}

/** Providers a member may choose for their own key. */
export const MEMBER_PROVIDERS: ProviderName[] = ['anthropic', 'openai', 'gemini']
/** Model ids a member may type for OpenAI and Gemini (the server checks the same). */
export const MEMBER_MODEL_RE = /^[A-Za-z0-9._:-]{1,100}$/

/** One proposed entity change (agenttools.Change plus the shared mark). */
export interface ProposedChange {
  entity: Entity
  entityId: string
  create?: boolean
  patch: Record<string, unknown>
  base?: Record<string, unknown>
  shared?: boolean
  /** The task this one is a copy of (Change.copyOf). */
  copyOf?: string
}

export type TurnEvent =
  | { type: 'text'; text: string }
  | { type: 'status'; text: string }
  | { type: 'changeset'; items: ProposedChange[]; limit: number }
  | { type: 'usage'; input: number; output: number; cached?: number; cache_write?: number; month_total: number; cap: number; own_key?: boolean }
  | { type: 'done'; stop_reason: string; message?: string; server_time?: string }
  | { type: 'error'; code: string; message: string }
  /** assistant-generative-ui D3: a block's kind and parameters, read with `blockOf`. */
  | ({ type: 'block' } & Record<string, unknown>)
  /** assistant-tool-sources D2: what a read tool returned, read with `sourceOf`. */
  | ({ type: 'source' } & Record<string, unknown>)

export function isOwnerSettings(s: AssistantOwnerSettings | AssistantMemberSettings | null): s is AssistantOwnerSettings {
  return !!s && 'providers' in s
}
