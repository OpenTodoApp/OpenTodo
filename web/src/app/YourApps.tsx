// The person's other apps of the family (OpenSpec change your-apps, app-shell): a row of
// their marks above the account row, stacked on the icon rail. Nothing without another app.
// Each is an ordinary link in the same tab; the address was checked again before it got here.
import { parseApps, yourApps } from '../lib/apps'
import { t } from '../lib/i18n'
import { useUserPrefsRow } from '../lib/localData'
import { AppMark, Tooltip } from '../ui'

export function YourApps({ compact }: { compact: boolean }) {
  const apps = yourApps(parseApps(useUserPrefsRow()?.apps))
  if (!apps.length) return null
  return (
    <nav aria-label={t('Your apps')} className={`flex gap-0.5 pb-1 ${compact ? 'flex-col items-center' : 'flex-wrap'}`} data-your-apps>
      {apps.map((a) => (
        <Tooltip key={a.url} label={a.name} side={compact ? 'right' : 'top'}>
          <a href={a.url} referrerPolicy="no-referrer" aria-label={a.name} data-your-app={a.app}
            className="touch-target flex h-8 w-9 items-center justify-center rounded-control text-default hover:bg-sunken max-md:h-11 max-md:w-11 pointer-coarse:h-11 pointer-coarse:w-11 pointer-coarse:[&>svg]:size-6 dark:hover:bg-raised">
            <AppMark app={a.app} />
          </a>
        </Tooltip>
      ))}
    </nav>
  )
}
