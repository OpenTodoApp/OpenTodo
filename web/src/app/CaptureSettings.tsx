// Settings → Capture: bookmarklet and extension (OpenSpec share-capture; settings-redesign D3).
import { useEffect, useRef } from 'react'
import { Button, LinkButton } from '../ui'
import { Tooltip } from '../ui'
import { Notice, useCopy } from '../ui'
import { SettingRow, SettingsSection } from '../ui'
import { bookmarklet } from '../lib/share'
import { navigate } from './router'
import { t } from '../lib/i18n'
import { cardCopy, noticeCopy, rowCopy, SETTINGS_COPY } from '../lib/settingsCopy'

// The extension's listings, the same as in docs/capture.md; the stores' names are not translated.
const CHROME_STORE = 'Chrome Web Store'
const CHROME_STORE_URL = 'https://chromewebstore.google.com/detail/opentodo-capture/aohlkamgjanbbmkobfhhemdbliadlned'
const FIREFOX_STORE = 'Firefox Add-ons'
const FIREFOX_STORE_URL = 'https://addons.mozilla.org/firefox/addon/opentodo-capture/'

/**
 * Bookmarklet for this server. The href is set through the DOM because React refuses
 * `javascript:` URLs; clicking it here does nothing (the app's CSP would block it
 * anyway), it is meant to be dragged to the bar.
 */
export function CaptureSection() {
  const code = bookmarklet(location.origin)
  const linkRef = useRef<HTMLAnchorElement>(null)
  const { copy, copied, failed } = useCopy()
  useEffect(() => {
    linkRef.current?.setAttribute('href', code)
  }, [code])

  return <CaptureView code={code} linkRef={linkRef} copied={copied ? 'yes' : failed ? 'failed' : null} onCopy={() => void copy(code)} https={location.protocol === 'https:'} />
}

/** Presentational part, rendered without effects for tests and stories. */
export function CaptureView({ code, linkRef, copied, onCopy, https = true }: {
  code: string; linkRef?: React.Ref<HTMLAnchorElement>; copied: 'yes' | 'failed' | null; onCopy: () => void
  /** The app is on https: Outlook loads add-ins only from there (outlook-add-in). */
  https?: boolean
}) {
  return (
    <SettingsSection {...cardCopy('capture')}>
      <SettingRow label={rowCopy('capture', 'bookmarklet').label} description={
        <>{t.rich(SETTINGS_COPY.capture.rows.bookmarklet.description, { strong: (chunks) => <strong>{chunks}</strong> })}</>
      } control={
        <>
          <Tooltip label={t('Drag to your bookmarks bar')}>
            <LinkButton data-drag-id="bookmarklet" ref={linkRef} draggable variant="primary" icon="plus" className="cursor-grab" onClick={(e) => e.preventDefault()}>
              {t('Add to OpenTodo')}
            </LinkButton>
          </Tooltip>
          <Button icon="copy" onClick={onCopy}>{t('Copy bookmarklet')}</Button>
        </>
      } />
      {copied === 'yes' && <Notice tone="success">{noticeCopy('capture', 'copied')}</Notice>}
      {copied === 'failed' && (
        <label className="block py-2 text-meta text-muted">
          {t('Copy this code and paste it as a bookmark\'s address:')}
          <textarea className="ui-input mt-1 font-mono text-meta" readOnly rows={3} value={code} onFocus={(e) => e.currentTarget.select()} />
        </label>
      )}
      <SettingRow {...rowCopy('capture', 'extension')} control={
        <>
          <LinkButton external href={CHROME_STORE_URL} data-extension-store="chrome">{CHROME_STORE}</LinkButton>
          <LinkButton external href={FIREFOX_STORE_URL} data-extension-store="firefox">{FIREFOX_STORE}</LinkButton>
          <LinkButton icon="circle-help" href="/help/capture" onClick={(e) => { e.preventDefault(); navigate({ view: 'help', page: 'capture' }) }}>{t('How to install')}</LinkButton>
        </>
      } />
      {/* The Outlook add-in made for this server (outlook-add-in D1). */}
      <SettingRow {...rowCopy('capture', https ? 'outlook' : 'outlookHttp')} control={
        <>
          {https && <LinkButton icon="download" href="/outlook/manifest.xml" download="opentodo-outlook.xml">{t('Download')}</LinkButton>}
          <LinkButton icon="circle-help" href="/help/outlook" onClick={(e) => { e.preventDefault(); navigate({ view: 'help', page: 'outlook' }) }}>{t('How to install')}</LinkButton>
        </>
      } />
      <SettingRow {...rowCopy('capture', 'phone')} />
    </SettingsSection>
  )
}
