// One feature as a tile with its switch (start-guide-discovery D1): its icon, On or Off,
// its name and, in the setup and the sidebar's features sheet, its line. The setup, the
// workspace's Features tab and the features sheet draw the same tile.
import { Icon, type IconName } from '../ui'
import { t } from '../lib/i18n'

export function FeatureTile({ id, icon, name, line, checked, disabled, onToggle, fresh = false }: {
  id: string; icon: IconName; name: string; line?: string; checked: boolean; disabled?: boolean; onToggle: () => void
  /** A feature a release added that this account has not been offered before (new-features-come-back). */
  fresh?: boolean
}) {
  return (
    <button id={`feature-${id}`} type="button" role="switch" aria-checked={checked}
      disabled={disabled} data-feature-switch={id} {...(fresh ? { 'data-feature-new': '' } : {})}
      onClick={onToggle}
      className={`touch-target flex flex-col items-start ${line !== undefined ? 'justify-start' : 'justify-between'} gap-2 rounded-card border p-3 text-start transition duration-(--duration-ui) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60 ${checked ? 'border-accent bg-accent-soft text-on-accent-soft' : 'border-default bg-surface text-default hover:bg-sunken'}`}>
      <div className="flex w-full items-center justify-between gap-2">
        <Icon name={icon} size="sm" className={checked ? 'text-accent' : 'text-muted'} />
        <span className={`text-hint font-medium ${checked ? 'text-accent' : 'text-faint'}`}>{checked ? t('On') : fresh ? t('New') : t('Off')}</span>
      </div>
      <span className="flex flex-col gap-0.5">
        <span className="text-body font-medium leading-snug">{name}</span>
        {line !== undefined && <span className={`text-meta leading-snug ${checked ? 'text-on-accent-soft' : 'text-muted'}`} data-feature-line>{line}</span>}
      </span>
    </button>
  )
}
