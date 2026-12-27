// Floo template (deploy/floo), modeled on scripts/deploy/railway.mjs. Floo deploys are created
// by an agent through Floo's MCP server (https://api.getfloo.com/mcp) or API; there is no file
// to import. deploy/floo/template.json records what the deploy holds, and this checks it: one
// service from the stable image, a volume on /data, /healthz, HTTP on the container port, the
// base URL set to the address Floo assigns after the first deploy, and the setup token held as
// a secret in the app's Floo environment (never a value in this file, so no default credential).

import { checkShared, isMap, readText, ROOT } from './common.mjs'

export const TEMPLATE = 'deploy/floo/template.json'
export const README = 'deploy/floo/README.md'

const ROOT_FIELDS = ['$comment', 'name', 'description', 'icon', 'service']
const SERVICE_FIELDS = ['name', 'source', 'healthcheckPath', 'replicas', 'networking', 'volume', 'variables']
/** Values the template must set exactly this way. */
const FIXED = {
  OPENTODO_BASE_URL: '',
  OPENTODO_SETUP_TOKEN: '',
  OPENTODO_ALLOW_SIGNUP: 'false',
  OPENTODO_TRUSTED_PROXIES: '',
  PORT: '8080',
}
const PLATFORM_VALUES = new Set(['OPENTODO_BASE_URL', 'OPENTODO_SETUP_TOKEN'])

export function checkTemplate(text, ctx) {
  if (text === null) return [`${TEMPLATE} is missing`]
  let t
  try {
    t = JSON.parse(text)
  } catch (e) {
    return [`template.json is not valid JSON: ${e.message}`]
  }
  const errors = []
  if (!isMap(t)) return ['template.json must be an object']
  for (const k of Object.keys(t)) if (!ROOT_FIELDS.includes(k)) errors.push(`template.json: "${k}" is not a template field`)
  if (t.name !== 'OpenTodo') errors.push('template.json: name must be OpenTodo (the brand spelling)')
  if (t.description !== ctx.facts.summary) errors.push('template.json: description must be the summary in deploy/deploy.json')
  if (typeof t.icon !== 'string' || !t.icon.startsWith('https://') || !t.icon.endsWith('.png')) errors.push('template.json: icon must be an https URL of a PNG (1:1, transparent background)')
  const s = t.service
  if (!isMap(s)) return [...errors, 'template.json: service is required']
  for (const k of Object.keys(s)) if (!SERVICE_FIELDS.includes(k)) errors.push(`service: "${k}" is not a field this template uses`)
  if (!isMap(s.source) || Object.keys(s.source).join() !== 'image') errors.push('service: source must be { image } (the released image, no repository build)')
  if (s.healthcheckPath !== '/healthz') errors.push('service: healthcheckPath must be /healthz')
  if (s.replicas !== 1) errors.push('service: replicas must be 1 (SQLite has one writer)')
  if (!isMap(s.networking) || s.networking.http !== true) errors.push('service: networking.http must be true (an https address)')
  const variables = new Map()
  const values = new Map()
  for (const v of Array.isArray(s.variables) ? s.variables : []) {
    if (!isMap(v) || typeof v.name !== 'string' || typeof v.value !== 'string') { errors.push('variables: every entry needs a name and a string value'); continue }
    if (values.has(v.name)) errors.push(`variables: ${v.name} is listed twice`)
    if (typeof v.description !== 'string' || v.description.length < 10) errors.push(`variables ${v.name}: a description is required`)
    values.set(v.name, v.value)
    if (v.name.startsWith('OPENTODO_')) variables.set(v.name, { default: PLATFORM_VALUES.has(v.name) ? undefined : v.value, required: false })
    else if (v.name !== 'PORT') errors.push(`variables: ${v.name} is not read by OpenTodo or Floo`)
  }
  for (const [name, want] of Object.entries(FIXED)) {
    if (values.get(name) !== want) errors.push(`variables ${name}: must be ${JSON.stringify(want)}`)
  }
  const port = values.get('PORT') ?? null
  if (!isMap(s.networking) || String(s.networking.targetPort) !== String(port)) errors.push('service: networking.targetPort must equal PORT')
  if (port === null) errors.push('variables: PORT must be set to the container port, so Floo routes and health-checks it')
  errors.push(...checkShared({ image: isMap(s.source) ? s.source.image : null, port, dataTarget: isMap(s.volume) ? s.volume.mountPath : null, variables, policy: 'stable' }, ctx))
  return errors
}

export function check(ctx, root = ROOT) {
  const errors = [...checkTemplate(readText(TEMPLATE, root), ctx)]
  if (readText(README, root) === null) errors.push(`${README} is missing`)
  return errors
}

export const summary = 'template record: one image service, stable tag, /data volume, /healthz, HTTP on PORT, base URL set after first deploy, setup token held as a Floo secret'
