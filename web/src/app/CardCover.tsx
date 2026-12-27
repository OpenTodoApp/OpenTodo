// The picture cover of a board card (OpenSpec change board-covers, design D5, D6): the
// task's cover image across the top of the card, above the title. Its bytes come from
// the device, the app's own content route or, for an encrypted file, a decryption on
// the device (useEmbeddedImage); until they are ready, or when they cannot be, the card
// shows nothing more. Decorative: the title names the card. Loaded with the first cover.
import { useState } from 'react'
import { coverId } from '../lib/attachments'
import { useEmbeddedImage } from '../lib/embeds'
import { useTaskAttachments } from '../lib/localData'
import type { Task } from '../lib/types'

export default function CardCover({ task }: { task: Pick<Task, 'id' | 'cover'> }) {
  const id = coverId(task.cover, useTaskAttachments(task.id))
  return id ? <CoverImage key={id} id={id} taskId={task.id} /> : null
}

function CoverImage({ id, taskId }: { id: string; taskId: string }) {
  const state = useEmbeddedImage(id, taskId)
  const [failed, setFailed] = useState(false)
  if (state.kind !== 'ready' || failed) return null
  return (
    <img src={state.src} alt="" loading="lazy" decoding="async" draggable={false} data-card-cover={id} onError={() => setFailed(true)}
      className="pointer-events-none -mx-2 -mt-2.5 mb-0.5 block h-32 w-[calc(100%+1rem)] max-w-none shrink-0 basis-[calc(100%+1rem)] rounded-t-[inherit] object-cover" />
  )
}
