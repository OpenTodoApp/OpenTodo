// A project moved under a shared project (GitHub issue #3433): sharing is per
// project, so the moved project keeps its own members. The toast that follows the
// move offers to share it with the parent's people too, each with their role there
// (an owner of the parent as an admin), as far as the mover may grant it. Membership
// is never an op: the offer adds members through the API, so it needs a connection.
import { api } from '../lib/api'
import { t } from '../lib/i18n'
import { parentPeople, projectPlace } from '../lib/parentSharing'
import { requestSync } from '../lib/sync'
import { actionErrorMessage } from './actionError'
import { showActionToast, showBulkToast, TIP_TOAST_MS } from './bulk/toastStore'

/** After a move under another project: offer to share with the parent's people when it is shared. */
export async function offerParentSharing(projectId: string): Promise<void> {
  const { parent, people } = await parentPeople(projectId)
  if (!people.length) return
  const { name } = await projectPlace(projectId)
  showBulkToast(t('“{project}” is now in “{parent}”. Share it with the same people?', { project: name, parent }), null, {
    ttl: TIP_TOAST_MS,
    action: {
      label: t('Share with them'),
      run: () => {
        void (async () => {
          try {
            for (const p of people) await api.addMemberById(projectId, p.member.userId, p.role)
            showActionToast(t('“{project}” is shared like “{parent}”.', { project: name, parent }))
          } catch (e) {
            showActionToast(actionErrorMessage(e))
          } finally {
            requestSync(0)
          }
        })()
      },
    },
  })
}

/** Runs a project move and, when it put the project under a new parent, offers the parent's sharing. */
export async function withSharingOffer<T>(projectId: string, move: () => Promise<T>): Promise<T> {
  const before = (await projectPlace(projectId)).parentId
  const result = await move()
  const after = (await projectPlace(projectId)).parentId
  if (after && after !== before) void offerParentSharing(projectId)
  return result
}
