// Settings → About (OpenSpec change welcome-note): the version, the documentation,
// the website, the source code, where to report a problem, the Discord server
// (discord-community), the account on X (x-account-link), Buy Me a Coffee, and the
// owner's welcome note on demand. Every link is a plain link opening a new tab;
// the version comes from this server's status while online. What's new (OpenSpec whats-new)
// loads with this section. The App code row says who signed the code this device
// runs (signed-web-app).
import { Suspense, useState } from 'react'
import { lazy } from '../lib/lazy'
import { Badge, Button, Icon, LinkButton, Notice, SettingRow, SettingsSection } from '../ui'
import { DOCS_URL, WEBSITE_URL } from '../lib/website'
import { t } from '../lib/i18n'
import type { User } from '../lib/types'
import { navigate } from './router'
import { DISCORD_URL, REPO_URL, SPONSORS_URL, X_URL } from './WelcomeDialog'
import { CoffeeButton, WelcomeNote } from './WelcomeNote'
import { openFeedback } from '../lib/feedbackRequest'
import { cardCopy } from '../lib/settingsCopy'
import { shell, shellOutdated, type OpenTodoShell } from '../lib/shell'
import { useServerVersion } from '../lib/serverVersion'
import { AppCodeRow } from './AppCodeRow'
import { ChannelRow } from './ChannelRow'
import { useChannelState } from '../lib/shellChannelState'
import { channelOffered } from './ShellChannelGate'

const WhatsNew = lazy(() => import('./WhatsNew'))

export { DOCS_URL, WEBSITE_URL }

function ExternalLink({ href, label, testId }: { href: string; label: string; testId: string }) {
  return (
    <LinkButton href={href} external size="sm" className="gap-1.5 whitespace-nowrap" data-about-link={testId}>
      {label}
    </LinkButton>
  )
}

const PLATFORM_NAME: Record<OpenTodoShell['platform'], string> = { android: 'Android', ios: 'iOS', desktop: 'desktop' }

/**
 * The native shell this page runs in (native-shells): its name and version, the exact server
 * address it opened (ios-setup-address: the shell loads only that origin, so it is this page's),
 * and a notice when it is older than this server expects.
 */
export function ShellAppRow({ app }: { app: { platform: OpenTodoShell['platform']; version: string; outdated: boolean; server?: string } | null }) {
  if (!app) return null
  return (
    <>
      <SettingRow id="about-shell" label={t('OpenTodo for {platform}', { platform: PLATFORM_NAME[app.platform] ?? app.platform })}
        description={app.server && <span className="break-all" data-about-shell-server>{app.server}</span>}
        status={<Badge hue="slate">{app.version}</Badge>} />
      {app.outdated && <Notice tone="warning">{t('This app is older than this server expects. Update OpenTodo from your app store to keep everything working.')}</Notice>}
    </>
  )
}

export function AboutSection({ user }: { user: User }) {
  const version = useServerVersion()
  const s = shell()
  const app = s ? { platform: s.platform, version: s.app, outdated: shellOutdated(), server: window.location.origin } : null
  const [note, setNote] = useState(false)
  const channel = useChannelState()
  return (
    <>
      <SettingsSection {...cardCopy('about', { variant: version ? 'version' : 'plain', values: { version } })}>
        <ShellAppRow app={app} />
        <ChannelRow state={channelOffered() ? channel : null} />
        <AppCodeRow serverVersion={version} />
        <div className="flex flex-wrap gap-2 py-3.5" data-about-links>
          <Button size="sm" onClick={() => navigate({ view: 'help' })} data-about-help>{t('Open Help')}</Button>
          <ExternalLink href={DOCS_URL} label={t('Read the docs')} testId="docs" />
          <ExternalLink href={WEBSITE_URL} label="open-todo.app" testId="website" />
          <Button size="sm" onClick={openFeedback} data-about-feedback>{t("Something isn't working")}</Button>
          <ExternalLink href={DISCORD_URL} label={t('Join on Discord')} testId="discord" />
          <ExternalLink href={X_URL} label={t('Follow on X')} testId="x" />
          <ExternalLink href={REPO_URL} label="GitHub" testId="source" />
          {user.role === 'owner' && (
            <Button size="sm" onClick={() => setNote(true)} data-about-welcome>{t('Show welcome note')}</Button>
          )}
        </div>
      </SettingsSection>
      <Suspense fallback={null}>
        <WhatsNew serverVersion={version} />
      </Suspense>
      <SettingsSection {...cardCopy('about-support')}>
        <div className="grid gap-2 pt-1 sm:grid-cols-2" data-about-support>
          <CoffeeButton />
          <a href={SPONSORS_URL} target="_blank" rel="noopener noreferrer" data-welcome-sponsors
            className="flex items-center justify-center gap-2 rounded-control border border-default bg-surface px-4 py-2.5 text-body font-semibold text-default shadow-1 hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
            <Icon name="heart" />
            {t('Sponsor on GitHub')}
          </a>
        </div>
        <p className="pt-3 text-meta text-muted" data-about-thanks>{t('Thank you for keeping OpenTodo running.')}</p>
      </SettingsSection>
      {note && <WelcomeNote onClose={() => setNote(false)} />}
    </>
  )
}
