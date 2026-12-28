// The sidebar's features sheet (start-guide-discovery D6, new-features-come-back): the
// features a release added and the account has not been offered yet under New, then the
// workspace's tiles for its owner and admins, then the person's own switches, under
// short headings, each with its line and writing at once, What each one does and Hide this button.
// Opening it records the new features as offered, so each comes back only once.
import { useEffect, useState } from 'react'
import { Button, Dialog, type IconName } from '../ui'
import { setBilling } from '../lib/billing'
import { setEnergyLevels } from '../lib/energy'
import { FEATURE_DISCOVERY_ORDER, featureLine, featureName, featureOn, type FeatureId } from '../lib/features'
import { PERSONAL_FEATURES, personalOn, seenTip, type AnyFeature, type PersonalFeature } from '../lib/featureDiscovery'
import { setGoalsOn } from '../lib/goalPrefs'
import { openHelp } from '../lib/helpRequest'
import { msg, t } from '../lib/i18n'
import { useUserPrefsRow } from '../lib/localData'
import { setObjectivesOn } from '../lib/objectivePrefs'
import { useOnline } from '../lib/online'
import { setPeopleOn } from '../lib/peoplePrefs'
import { setTimeSectors } from '../lib/sectorPrefs'
import { rowCopy } from '../lib/settingsCopy'
import { markTipsOffered } from '../lib/tips'
import type { Workspace } from '../lib/types'
import { workspaceApi } from '../lib/workspaceApi'
import { act } from './actionError'
import { FeatureTile } from './FeatureTile'
import { FEATURE_ICON } from './WorkspaceFeatures'

const PERSONAL: Record<PersonalFeature, { icon: IconName; line: string; set: (on: boolean) => Promise<void> }> = {
  people: { icon: 'users', line: msg('Who you know, and what is open with them'), set: setPeopleOn },
  goals: { icon: 'flag', line: msg('Targets with a date and progress'), set: setGoalsOn },
  objectives: { icon: 'compass', line: msg('A few aims for the quarter and the week'), set: setObjectivesOn },
  sectors: { icon: 'calendar-range', line: msg('This week or next, without a date'), set: setTimeSectors },
  energy: { icon: 'flame', line: msg('Tasks by the energy they need'), set: setEnergyLevels },
  billing: { icon: 'wallet', line: msg('Billable work and the text for the invoice'), set: setBilling },
}

const isPersonal = (id: AnyFeature): id is PersonalFeature => (PERSONAL_FEATURES as readonly string[]).includes(id)

export default function MoreFeaturesSheet({ ws, manager, fresh, onClose }: {
  ws: Workspace | undefined; manager: boolean
  /** The new features to put first, as they were when the sheet opened. */
  fresh: readonly AnyFeature[]
  onClose: () => void
}) {
  const prefs = useUserPrefsRow()
  const online = useOnline()
  // A switch follows the press at once; the server's answer (or the synced row) replaces it.
  const [pending, setPending] = useState<Partial<Record<AnyFeature, boolean>>>({})
  useEffect(() => { if (fresh.length) act(markTipsOffered(fresh.map(seenTip))) }, [fresh])

  const on = (id: AnyFeature): boolean => pending[id] ?? (isPersonal(id) ? personalOn(prefs, id) : featureOn(ws, id))
  const flip = (id: AnyFeature) => {
    const next = !on(id)
    setPending((p) => ({ ...p, [id]: next }))
    const done = () => setPending((p) => { const rest = { ...p }; delete rest[id]; return rest })
    if (isPersonal(id)) act(PERSONAL[id].set(next).finally(done))
    else if (ws) act(workspaceApi.update(ws.id, { features: { [id]: next } }).finally(done))
  }
  const tile = (id: AnyFeature) => isPersonal(id)
    ? <FeatureTile key={id} id={id} icon={PERSONAL[id].icon} name={rowCopy('features', id).label} line={t(PERSONAL[id].line)}
        checked={on(id)} fresh={fresh.includes(id) && !on(id)} onToggle={() => flip(id)} />
    : <FeatureTile key={id} id={id} icon={FEATURE_ICON[id] ?? 'sliders-horizontal'} name={featureName(id)} line={featureLine(id)}
        checked={on(id)} fresh={fresh.includes(id) && !on(id)} disabled={!online} onToggle={() => flip(id)} />

  const workspace: FeatureId[] = manager && ws ? FEATURE_DISCOVERY_ORDER.filter((id) => !fresh.includes(id)) : []
  const personal = PERSONAL_FEATURES.filter((id) => !fresh.includes(id) && (id !== 'objectives' || featureOn(ws, 'reviews')))
  const grid = 'grid grid-cols-2 gap-2.5 sm:grid-cols-3'
  return (
    <Dialog title={t('More features')} onClose={onClose} placement="sheet" size="md" testId="more-features">
      {!online && workspace.length > 0 && <p className="pb-3 text-meta text-muted" data-more-features-offline>{t('Some switches need a connection to your server.')}</p>}
      <div className="space-y-5">
        {fresh.length > 0 && (
          <section aria-label={t('New')} data-more-features-group="new">
            <h3 className="pb-2 text-meta font-medium text-muted">{t('New')}</h3>
            <div className={grid}>{fresh.map(tile)}</div>
          </section>
        )}
        {workspace.length > 0 && (
          <section aria-label={t('For everyone in this workspace')} data-more-features-group="workspace">
            <h3 className="pb-2 text-meta font-medium text-muted">{t('For everyone in this workspace')}</h3>
            <div className={grid}>{workspace.map(tile)}</div>
          </section>
        )}
        {personal.length > 0 && (
          <section aria-label={t('Just for you')} data-more-features-group="personal">
            <h3 className="pb-2 text-meta font-medium text-muted">{t('Just for you')}</h3>
            <div className={grid}>{personal.map(tile)}</div>
          </section>
        )}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <button type="button" className="text-meta text-accent underline" data-features-what-else
          onClick={(e) => openHelp('first-run/more', e.currentTarget)}>{t('What each one does')}</button>
        <Button size="sm" variant="ghost" icon="eye-off" data-more-features-hide
          onClick={() => { onClose(); act(markTipsOffered(['features', ...fresh.map(seenTip)])) }}>{t('Hide this button')}</Button>
      </div>
    </Dialog>
  )
}
