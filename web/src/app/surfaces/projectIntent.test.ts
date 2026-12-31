// The `project` intent of the native Projects tab (native-projects D2): New project, pin, archive,
// and the web parts it opens; a locked account or a gone project is refused.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { publishEncryption } from '../../lib/e2ee'
import { isFavourite } from '../../lib/favourites'
import { createProject, resetDeviceId } from '../../lib/ops'
import { USER_PREFS_ID } from '../../lib/userPrefs'
import { runProjectIntent } from './projectIntent'

const opened = vi.hoisted(() => ({ template: vi.fn(), navigate: vi.fn() }))
vi.mock('../TemplateDialogHost', () => ({ requestTemplateDialog: opened.template }))
vi.mock('../router', async (real) => ({ ...(await real<typeof import('../router')>()), navigate: opened.navigate }))

let n = 0
beforeEach(() => {
  useDatabase(`project-intents-${Date.now()}-${n++}`)
  resetDeviceId()
  opened.template.mockReset()
  opened.navigate.mockReset()
})
afterEach(() => publishEncryption({ enabled: false, unlocked: false }))

describe('the project intent', () => {
  it('creates a project and answers with its page', async () => {
    const r = await runProjectIntent({ action: 'create', name: '  Garden ' })
    const made = (await db.projects.toArray()).find((p) => p.name === 'Garden')
    expect(made).toBeDefined()
    expect(r).toEqual({ status: 'applied', route: `/project/${made!.id}` })
    expect(await runProjectIntent({ action: 'create', name: ' ' })).toMatchObject({ error: 'invalid' })
  })

  it('pins and unpins a project, and archives it', async () => {
    const id = await createProject({ name: 'Home' })
    expect(await runProjectIntent({ action: 'favourite', id, on: true })).toEqual({ status: 'applied' })
    expect(isFavourite(await db.userPrefs.get(USER_PREFS_ID), 'project', id)).toBe(true)
    expect(await runProjectIntent({ action: 'favourite', id, on: false })).toEqual({ status: 'applied' })
    expect(isFavourite(await db.userPrefs.get(USER_PREFS_ID), 'project', id)).toBe(false)
    expect(await runProjectIntent({ action: 'archive', id })).toEqual({ status: 'applied', message: 'Archived Home.' })
    expect((await db.projects.get(id))?.archived).toBe(true)
    expect(await runProjectIntent({ action: 'archive', id })).toEqual({ error: 'not-found' })
    expect(await runProjectIntent({ action: 'favourite', id: 'gone', on: true })).toEqual({ error: 'not-found' })
  })

  it('opens the template dialog and the archived projects over the native screen', async () => {
    expect(await runProjectIntent({ action: 'template' })).toEqual({ status: 'applied' })
    expect(opened.template).toHaveBeenCalledOnce()
    expect(await runProjectIntent({ action: 'archived' })).toEqual({ status: 'applied' })
    expect(opened.navigate).toHaveBeenCalledWith({ view: 'projects', archived: true })
  })

  it('refuses everything while an encrypted account is locked, and an action it does not know', async () => {
    publishEncryption({ enabled: true, unlocked: false })
    expect(await runProjectIntent({ action: 'create', name: 'Garden' })).toEqual({ error: 'locked' })
    publishEncryption({ enabled: false, unlocked: false })
    expect(await runProjectIntent({ action: 'rename' as 'create' })).toMatchObject({ error: 'invalid' })
  })
})
