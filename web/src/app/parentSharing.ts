// A project moved under a shared project (GitHub issue #3433): after the move, the
// toast offers the parent's sharing (parentSharingOffer.ts). Both the check and the
// offer load lazily, so the first load does not carry them.

/** Runs a project move and, when it put the project under a new parent, offers the parent's sharing. */
export async function withSharingOffer<T>(projectId: string, move: () => Promise<T>): Promise<T> {
  const { projectPlace } = await import('../lib/parentSharing')
  const before = (await projectPlace(projectId)).parentId
  const result = await move()
  const after = (await projectPlace(projectId)).parentId
  if (after && after !== before) void import('./parentSharingOffer').then((m) => m.offerParentSharing(projectId))
  return result
}
