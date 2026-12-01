// The Place move in place (loop-guided-dashboard D4, loop-next-structure D5): the
// working projects without a next action, each with a field that adds one or
// chooses one of its open tasks (choose-next-action), then the stalled projects.
// Every row says why it is listed and offers its one-tap actions; the review's
// project walk is the card's footer row.
import { useRef } from 'react'
import { t } from '../../../lib/i18n'
import type { MoveProps } from '../LoopHome'
import { AddNext, DoToday, factLine, PlaceRow } from '../placeRows'
import { MoveFooter, MoveGroup } from './rows'

export default function PlaceMove({ data }: MoveProps) {
  const list = useRef<HTMLUListElement>(null)
  // The project leaves the list once it has a next action: the next field takes the focus.
  const focusNext = (index: number) => requestAnimationFrame(() => {
    const fields = list.current?.querySelectorAll<HTMLInputElement>('[data-loop-add-next]')
    fields?.[Math.min(index, fields.length - 1)]?.focus()
  })
  const stalledIds = new Set(data.stalled.map((p) => p.id))
  const stalled = data.stalled.filter((p) => !data.withoutNext.includes(p))
  const facts = (id: string, withoutNext: boolean) => factLine(data.facts.get(id)!, { withoutNext, stalled: stalledIds.has(id) })
  return (
    <div data-loop-part="place">
      <div className="divide-y divide-soft">
        <MoveGroup id="loop-without-next" title={t('Without a next action')} count={data.withoutNext.length} data-loop-without-next-group>
          {data.withoutNext.length === 0 ? (
            <p className="px-2 py-1 text-body text-muted" data-loop-place-done>{t('Every project has a next action')}</p>
          ) : (
            <ul ref={list} className="flex flex-col" data-loop-without-next>
              {data.withoutNext.map((p, i) => (
                <PlaceRow key={p.id} project={p} facts={facts(p.id, true)} canChange={data.canChange.has(p.id)} data-loop-project={p.id}
                  action={<AddNext project={p} choices={data.choices.get(p.id) ?? []} onAdded={() => focusNext(i)} />} />
              ))}
            </ul>
          )}
        </MoveGroup>
        {stalled.length > 0 && (
          <MoveGroup id="loop-stalled" title={t('Stalled')} count={stalled.length} data-loop-stalled>
            <ul className="flex flex-col">
              {stalled.map((p) => {
                const next = data.nextOf.get(p.id)
                return <PlaceRow key={p.id} project={p} facts={facts(p.id, false)} canChange={data.canChange.has(p.id)} data-loop-stalled-project={p.id}
                  action={next ? <DoToday task={next} today={data.today} /> : null} />
              })}
            </ul>
          </MoveGroup>
        )}
      </div>
      <MoveFooter route={{ view: 'review', step: 'projects' }}>{t('Walk your projects')}</MoveFooter>
    </div>
  )
}
