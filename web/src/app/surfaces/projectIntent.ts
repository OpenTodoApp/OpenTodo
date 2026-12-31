// The `project` intent of the native Projects tab (native-projects D2, D3): each action through the
// function the web page calls (New project's createProject, the sidebar's favourite, the project
// menu's Archive), or the web part of the page opened over the native screen.
import type { ShellChannelErrorCode, ShellIntentResult, ShellProjectIntent } from '../../generated/bridge'
import { encryptionSnapshot } from '../../lib/e2ee'
import { setFavourite } from '../../lib/favourites'
import { t } from '../../lib/i18n'
import { archiveProject, createProject } from '../../lib/ops'
import { getProject } from '../../lib/localData'
import { navigate, routePath } from '../router'
import { requestTemplateDialog } from '../TemplateDialogHost'

type Answer = ShellIntentResult | { error: ShellChannelErrorCode; message?: string }

const status = (): ShellIntentResult['status'] => (typeof navigator !== 'undefined' && navigator.onLine === false ? 'queued' : 'applied')

export async function runProjectIntent(args: ShellProjectIntent): Promise<Answer> {
  const enc = encryptionSnapshot()
  if (enc.enabled && !enc.unlocked) return { error: 'locked' }
  switch (args.action) {
    case 'create': {
      const name = args.name?.trim()
      if (!name) return { error: 'invalid', message: 'create needs a name' }
      const id = await createProject({ name })
      return { status: status(), route: routePath({ view: 'project', id }) }
    }
    case 'favourite': {
      if (!args.id || args.on === undefined) return { error: 'invalid', message: 'favourite needs an id and on' }
      if (!(await live(args.id))) return { error: 'not-found' }
      await setFavourite('project', args.id, args.on)
      return { status: status() }
    }
    case 'archive': {
      if (!args.id) return { error: 'invalid', message: 'archive needs an id' }
      const p = await live(args.id)
      if (!p) return { error: 'not-found' }
      await archiveProject(args.id)
      return { status: status(), message: t('Archived {name}.', { name: p.name || t('Untitled') }) }
    }
    case 'template':
      requestTemplateDialog()
      return { status: 'applied' }
    case 'archived':
      navigate({ view: 'projects', archived: true })
      return { status: 'applied' }
    default:
      return { error: 'invalid', message: `unknown action ${args.action}` }
  }
}

async function live(id: string) {
  const p = await getProject(id)
  return p && !p.deleted_at && !p.archived ? p : undefined
}
