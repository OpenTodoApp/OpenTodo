// Settings → About → App code (OpenSpec change signed-web-app, design D10):
// who signed the code this device runs, the key's short fingerprint linking to
// the website's Security page, Verify, the last check's result with its cause
// (D18), and a diagnostics line to copy. Read from the service worker's trust
// record; without one (no worker yet, a plain-http address, `make dev`), no row.
import { useState } from 'react'
import { compareVersions, shortFingerprint } from '../lib/appCode'
import { causeMessage, REFUSED, REPORTED, SIGNED_UPDATES_PAGE, WHAT_TO_DO } from '../lib/appCodeCopy'
import { diagnosticsLine, loadTrust, officialFingerprints, type TrustRecord } from '../lib/appTrust'
import { t } from '../lib/i18n'
import { useLoaded } from '../lib/useLoaded'
import { Badge, Button, CopyButton, LinkButton, Notice, SettingRow } from '../ui'
import { navigate } from './router'

export const SECURITY_URL = 'https://open-todo.app/security#app-signing'
// The website's check page (signed-web-app 5.5) compares the full fingerprint after # in the
// browser; a fragment never reaches a server (#1778).
export const verifyURL = (fingerprint: string) => `https://open-todo.app/security/verify#${encodeURIComponent(fingerprint)}`

/** The trust record and whether its key is an official one; undefined while loading. */
function useTrust(): { record: TrustRecord | null | undefined; official: boolean } {
  return useLoaded<{ record: TrustRecord | null | undefined; official: boolean }>(() => loadTrust()
    .then(async (record) => ({ record, official: !!record?.signer && (await officialFingerprints()).includes(record.signer) }))
    .catch(() => ({ record: null, official: false })), [], { initial: { record: undefined, official: false } }).data
}

function status(r: TrustRecord, official: boolean): string {
  if (r.mode === 'signed') return official ? t('Signed by OpenTodo') : t("Signed with this server's key")
  return r.mode === 'preview' ? t('Preview build') : t('Self-built')
}

export function AppCodeView({ record, official, serverVersion }: { record: TrustRecord; official: boolean; serverVersion: string | null }) {
  const version = record.current?.version
  const differs = !!version && !!serverVersion && compareVersions(serverVersion, '0.0.0') > 0 && compareVersions(version, serverVersion) !== 0
  const signed = record.mode === 'signed' && !!record.signer
  const line = diagnosticsLine(record)
  const [copyFailed, setCopyFailed] = useState(false)
  const description = (
    <>
      {signed
        ? <a href={SECURITY_URL} target="_blank" rel="noopener noreferrer" className="font-mono underline" data-app-code-fingerprint>{shortFingerprint(record.signer!)}</a>
        : t('Updates are not signature-checked.')}
      {version && <> · {t('Version {version}', { version })}</>}
      {differs && <> · {t('This server runs {version}', { version: serverVersion })}</>}
      {copyFailed && <code className="mt-1 block select-all break-all font-mono text-default" data-app-code-line>{line}</code>}
      <span role="status" className="mt-1 block empty:hidden" data-app-code-copy-failed>{copyFailed ? t('Copying is blocked here; select the text above and copy it.') : ''}</span>
    </>
  )
  const check = record.lastCheck
  return (
    <>
      <SettingRow id="about-app-code" label={t('App code')} status={<Badge hue={signed ? 'green' : 'slate'}>{status(record, official)}</Badge>} description={description}
        control={
          <>
            {signed && (
              <LinkButton href={verifyURL(record.signer!)} external size="sm" className="gap-1.5 whitespace-nowrap" data-app-code-verify>
                {t('Verify key')}
              </LinkButton>
            )}
            <CopyButton size="sm" text={line} copiedLabel={t('Copied.')} onCopy={(ok) => setCopyFailed(!ok)} data-app-code-copy>{t('Copy diagnostics')}</CopyButton>
          </>
        } />
      {check && !check.passed && (
        <Notice tone="warning" action={
          <Button size="sm" onClick={() => navigate({ view: 'help', page: SIGNED_UPDATES_PAGE })} data-app-code-help>{t(WHAT_TO_DO)}</Button>
        }>
          <span data-app-code-check={check.refused ? 'refused' : 'reported'}>
            {t(check.refused ? REFUSED : REPORTED)} {t(causeMessage(check.cause, signed && !official))}
          </span>
        </Notice>
      )}
    </>
  )
}

export function AppCodeRow({ serverVersion }: { serverVersion: string | null }) {
  const { record, official } = useTrust()
  if (!record) return null
  return <AppCodeView record={record} official={official} serverVersion={serverVersion} />
}
