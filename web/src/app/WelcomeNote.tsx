// The welcome note's dialog and its links (OpenSpec change welcome-note), loaded on
// first use by WelcomeDialog and by Settings → About.
import { Button, Dialog, Icon, type IconName } from '../ui'
import { t } from '../lib/i18n'
import { COFFEE_URL, DISCORD_URL, ISSUES_URL, REPO_URL, SPONSORS_URL } from './WelcomeDialog'

function LinkRow({ href, icon, title, detail }: { href: string; icon: IconName; title: string; detail: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" data-welcome-link={icon}
      className="flex items-start gap-3 rounded-control px-3 py-2.5 hover:bg-sunken focus-visible:bg-sunken dark:hover:bg-raised dark:focus-visible:bg-raised">
      <Icon name={icon} className="mt-0.5 shrink-0 text-muted" />
      <span className="min-w-0 flex-1">
        <span className="block text-body font-medium">{title}</span>
        <span className="block text-meta text-muted">{detail}</span>
      </span>
      <Icon name="external-link" size="xs" className="mt-1 shrink-0 text-faint" />
    </a>
  )
}

/** The note itself: shown once by WelcomeDialog, and again on demand from Settings → About. */
export function WelcomeNote({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title={t('Thanks for installing OpenTodo')} onClose={onClose} size="md" testId="welcome">
      <div className="space-y-4 p-4">
        <p className="text-body">
          {t('OpenTodo is free and open source, made by one person in the open. It is yours now: your server, your data, no subscription.')}
        </p>
        <div className="-mx-1 space-y-0.5">
          <LinkRow href={ISSUES_URL} icon="message-circle" title={t('Share feedback or report a problem')} detail={t('Open an issue on GitHub. Every report is read.')} />
          <LinkRow href={DISCORD_URL} icon="messages-square" title={t('Join the community on Discord')} detail={t('Ask questions and see what other people build.')} />
          <LinkRow href={REPO_URL} icon="star" title={t('Star OpenTodo on GitHub')} detail={t('A star helps other people find it.')} />
        </div>
        <CoffeeButton />
        <SponsorLink />
        <p className="text-meta text-muted">{t('This message will not appear again. You can open it from Settings → About.')}</p>
        <div className="flex justify-end">
          <Button variant="primary" onClick={onClose} data-welcome-close data-autofocus>{t('Start using OpenTodo')}</Button>
        </div>
      </div>
    </Dialog>
  )
}

/** Buy Me a Coffee in its brand yellow: a plain link, nothing is loaded from the site. */
export function CoffeeButton({ className = '' }: { className?: string }) {
  return (
    <a href={COFFEE_URL} target="_blank" rel="noopener noreferrer" data-welcome-coffee
      className={`flex items-center justify-center gap-2 rounded-control bg-coffee px-4 py-2.5 text-body font-semibold text-on-coffee shadow-1 hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${className}`}>
      <Icon name="coffee" />
      {t('Buy me a coffee')}
    </a>
  )
}

/** GitHub Sponsors, quieter than the coffee button that comes first (sponsors-beside-coffee). */
export function SponsorLink({ className = '' }: { className?: string }) {
  return (
    <p className={`text-center text-meta ${className}`}>
      <a href={SPONSORS_URL} target="_blank" rel="noopener noreferrer" data-welcome-sponsors className="text-muted underline underline-offset-2 hover:text-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        {t('Or sponsor on GitHub')}
      </a>
    </p>
  )
}
