import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import { Avatar, Button, Icon, IconButton, LinkButton } from '../ui'

// Design proposal for OpenSpec change person-pictures (docs/design-system.md "Proposing a
// design"). A person's page with a photo of their face and a picture across the top, and
// where the user changes them. A: two pictures, changed at the top of the side panel that
// edits the person. B: one picture, the top is the same photo, blurred. C: two pictures,
// changed right on the page. The pictures are drawn placeholders, not people. Fixture data;
// deleted when the change is archived.

const svg = (body: string, w: number, h: number) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

/** A drawn head and shoulders, standing for a photo of a face. */
const FACE = svg(
  '<rect width="200" height="200" fill="#c9b8a6"/><circle cx="150" cy="40" r="70" fill="#e2d6c6"/>' +
  '<path d="M30 200c6-52 38-76 70-76s64 24 70 76z" fill="#3f5a74"/>' +
  '<ellipse cx="100" cy="88" rx="34" ry="40" fill="#e8b996"/>' +
  '<path d="M64 86c-4-36 16-58 38-58 26 0 40 20 36 56-6-18-16-28-36-30-18 2-30 12-38 32z" fill="#5b3a29"/>',
  200, 200,
)

/** Hills under an evening sky, standing for the picture across the top. */
const COVER = svg(
  '<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6c89f"/><stop offset="1" stop-color="#e98f6f"/></linearGradient></defs>' +
  '<rect width="1200" height="400" fill="url(#s)"/><circle cx="860" cy="210" r="70" fill="#fbe3c4"/>' +
  '<path d="M0 260c180-60 340-70 520-20s360 40 680-40v200H0z" fill="#8c6d8a"/>' +
  '<path d="M0 320c220-50 420-40 620 0s380 30 580-20v100H0z" fill="#4f4766"/>',
  1200, 400,
)

const NAME = 'Marta Rossi'

/** The page as it is today, with room for the pictures: name, one-tap reach, the line under the name and the details. */
function Page({ top, face, edit }: { top: ReactNode; face: ReactNode; edit?: ReactNode }) {
  return (
    <div className="@container min-w-0 flex-1 px-4 pb-10 pt-4 sm:px-8 sm:pt-8">
      <div className="mx-auto max-w-[44rem]">
        <div className="mb-3 flex items-center justify-end gap-1 @lg:hidden">
          <IconButton icon="pencil" label="Edit" />
          <IconButton icon="ellipsis" label="More" />
        </div>
        <section className="mb-6" data-hue="teal" aria-label={NAME}>
          <div className="relative">{top}{edit}</div>
          <div className="-mt-10 flex flex-wrap items-end gap-x-2 gap-y-3 px-1 @lg:-mt-12 @lg:flex-nowrap @lg:gap-x-4 @lg:ps-4">
            {face}
            <p className="order-last w-full min-w-0 text-display text-strong @lg:order-none @lg:w-auto @lg:flex-1">{NAME}</p>
            <LinkButton href="#" variant="secondary" size="sm" icon="phone" className="ms-auto"><span className="sr-only @lg:not-sr-only">Call</span></LinkButton>
            <LinkButton href="#" variant="secondary" size="sm" icon="mail"><span className="sr-only @lg:not-sr-only">Email</span></LinkButton>
          </div>
          <p className="truncate px-1 pt-1 text-body text-muted">5 weeks ago · Birthday in 9 days</p>
        </section>
        <div className="space-y-2 text-body">
          {['Call about the flat in Turin', 'Send the photos from the trip'].map((t) => (
            <div key={t} className="flex min-h-10 items-center gap-3 px-2">
              <span aria-hidden className="size-4.5 shrink-0 rounded-full border-[1.5px] border-strong" />
              <span className="min-w-0 flex-1 truncate text-default">{t}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** The face: a photo in the hero circle, ringed so it stands off the picture behind it. */
const Face = ({ src }: { src?: string }) => <Avatar id="marta" name={NAME} size="hero" src={src} className="size-24 ring-4 ring-canvas" />

/** The side panel that edits the person (on a phone it comes up over the page). */
function Panel({ children }: { children: ReactNode }) {
  return (
    <aside aria-label="Edit person" className="w-full shrink-0 border-soft bg-surface max-sm:border-t sm:w-[24rem] sm:border-s dark:bg-raised">
      <div className="flex items-center gap-2 border-b border-soft px-4 py-3">
        <h2 className="flex-1 text-h3 font-semibold text-strong">Edit person</h2>
        <IconButton icon="x" label="Close" />
      </div>
      <div className="space-y-5 p-4">
        {children}
        <label className="block">
          <span className="mb-1 block text-meta text-muted">Name</span>
          <span className="block rounded-control border border-soft px-3 py-2 text-body text-default">{NAME}</span>
        </label>
        <label className="block">
          <span className="mb-1 block text-meta text-muted">Nickname</span>
          <span className="block rounded-control border border-soft px-3 py-2 text-body text-faint">Optional</span>
        </label>
      </div>
    </aside>
  )
}

/** A picture row in the panel: what it looks like now, Change and Remove. */
function PictureRow({ label, thumb, round }: { label: string; thumb: string; round?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <img src={thumb} alt="" className={`shrink-0 object-cover ${round ? 'size-12 rounded-full' : 'h-12 w-20 rounded-control'}`} />
      <span className="min-w-0 flex-1 text-body text-default">{label}</span>
      <Button variant="secondary" size="sm">Change</Button>
      <IconButton icon="trash-2" size="sm" label={`Remove ${label.toLowerCase()}`} />
    </div>
  )
}

function Layout({ page, panel }: { page: ReactNode; panel?: ReactNode }) {
  return <div className="flex min-h-[760px] bg-canvas text-default max-sm:flex-col">{page}{panel}</div>
}

const Cover = ({ className = '' }: { className?: string }) => <img src={COVER} alt="" className={`h-28 w-full rounded-card object-cover @lg:h-40 ${className}`} />

// ------------------------------------------------------------ A · two pictures, in the panel

function InPanel() {
  return (
    <Layout
      page={<Page top={<Cover />} face={<Face src={FACE} />} />}
      panel={(
        <Panel>
          <PictureRow label="Photo" thumb={FACE} round />
          <PictureRow label="Top picture" thumb={COVER} />
        </Panel>
      )}
    />
  )
}

// ------------------------------------------------------------ B · one picture, blurred behind

function OnePicture() {
  const blurred = (
    <div className="h-28 overflow-hidden rounded-card @lg:h-40">
      <img src={FACE} alt="" className="h-full w-full scale-125 object-cover blur-2xl saturate-150" />
    </div>
  )
  return (
    <Layout
      page={<Page top={blurred} face={<Face src={FACE} />} />}
      panel={(
        <Panel>
          <div className="flex flex-col items-center gap-2 pb-1">
            <img src={FACE} alt="" className="size-24 rounded-full object-cover" />
            <div className="flex gap-2">
              <Button variant="secondary" size="sm">Change photo</Button>
              <IconButton icon="trash-2" size="sm" label="Remove photo" />
            </div>
          </div>
        </Panel>
      )}
    />
  )
}

// ------------------------------------------------------------ C · two pictures, on the page

function OnPage() {
  const camera = 'absolute flex items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/70'
  return (
    <Layout
      page={(
        <Page
          top={<Cover />}
          edit={(
            <button type="button" className={`${camera} end-2 top-2 gap-1.5 px-3 py-1.5 text-meta`}>
              <Icon name="camera" size="xs" />Change top picture
            </button>
          )}
          face={(
            <span className="relative shrink-0">
              <Face src={FACE} />
              <button type="button" aria-label="Change photo" className={`${camera} bottom-0 end-0 size-8 ring-2 ring-canvas`}>
                <Icon name="camera" size="xs" />
              </button>
            </span>
          )}
        />
      )}
    />
  )
}

const meta: Meta = { title: 'Proposals/person-pictures', tags: ['no-visual', '!autodocs'] }
export default meta
export const AInPanel: StoryObj = { name: 'A: Two pictures, in the panel', render: () => <InPanel /> }
export const BOnePicture: StoryObj = { name: 'B: One photo, blurred on top', render: () => <OnePicture /> }
export const COnPage: StoryObj = { name: 'C: Two pictures, on the page', render: () => <OnPage /> }
