// The web app's layers (OpenSpec change web-layering): src/ui never imports src/app,
// and screens read local data through src/lib, never IndexedDB. The rules live in
// eslint.config.js (run by `npm run lint` and `make check`); this test pins what
// they refuse and allow, so loosening one fails here too.
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const eslint = new ESLint({ cwd: new URL('..', import.meta.url).pathname })

async function rules(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath })
  return result.messages.map((m) => m.ruleId ?? m.message)
}

describe('web layering', () => {
  it('refuses src/app imports inside src/ui', async () => {
    expect(await rules('src/ui/Fake.tsx', "import { Menu } from '../app/overlay'\nexport const x = Menu\n")).toEqual(['no-restricted-imports'])
    expect(await rules('src/ui/patterns/Fake.tsx', "import { openHelp } from '../../app/help/store'\nexport const x = openHelp\n")).toEqual(['no-restricted-imports'])
    expect(await rules('src/ui/Fake.tsx', "import { t } from '../lib/i18n'\nexport const x = t\n")).toEqual([])
  })

  it('refuses lib/db and the database object in screens', async () => {
    expect(await rules('src/app/Fake.tsx', "import { db } from '../lib/db'\nexport const x = db\n")).toEqual(['no-restricted-imports'])
    expect(await rules('src/app/sub/Fake.tsx', "import { getMeta } from '../../lib/db'\nexport const x = getMeta\n")).toEqual(['no-restricted-imports'])
    expect(await rules('src/app/Fake.tsx', 'declare const db: { tasks: unknown }\nexport const x = db.tasks\n')).toEqual(['no-restricted-syntax'])
  })

  it('refuses useLiveQuery in screens: live reads are named hooks in src/lib (wave 4, M5)', async () => {
    expect(await rules('src/app/Fake.tsx', "import { useLiveQuery } from 'dexie-react-hooks'\nexport const x = useLiveQuery\n")).toEqual(['no-restricted-imports'])
    expect(await rules('src/lib/fake.ts', "import { useLiveQuery } from 'dexie-react-hooks'\nexport const x = useLiveQuery\n")).toEqual([])
    expect(await rules('src/app/fake.test.tsx', "import { useLiveQuery } from 'dexie-react-hooks'\nexport const x = useLiveQuery\n")).toEqual([])
  })

  it('imports Floating UI in one file only, behind useAnchored', async () => {
    const code = "import { computePosition } from '@floating-ui/dom'\nexport const x = computePosition\n"
    expect(await rules('src/ui/overlay/anchored.ts', code)).toEqual([])
    for (const file of ['src/ui/overlay/Popover.tsx', 'src/ui/Tooltip.tsx', 'src/app/Fake.tsx', 'src/phone/Fake.tsx', 'src/lib/fake.ts', 'src/app/fake.test.tsx']) {
      expect(await rules(file, code)).toEqual(['no-restricted-imports'])
    }
  })

  it('allows the lifecycle calls and tests', async () => {
    expect(await rules('src/app/Fake.tsx', "import { clearLocalData } from '../lib/db'\nexport const x = clearLocalData\n")).toEqual([])
    expect(await rules('src/app/fake.test.tsx', "import { db } from '../lib/db'\nexport const x = db.tasks\n")).toEqual([])
  })

  it('has no exceptions left: the split screens are held to the rule too (web-component-structure)', async () => {
    for (const file of ['src/app/TaskListView.tsx', 'src/app/task-detail/Properties.tsx', 'src/app/CalendarView.tsx', 'src/app/assistant/AssistantPanel.tsx']) {
      expect(await rules(file, "import { db } from '../lib/db'\nexport const x = db.tasks\n")).toContain('no-restricted-imports')
    }
  })

  it('keeps the phone UI and the desktop screens apart (phone-ui-trial D1)', async () => {
    // A phone screen never imports a desktop screen; shared hooks, models and listed editors are fine.
    expect(await rules('src/phone/screens/Fake.tsx', "import { TaskRow } from '../../app/TaskRow'\nexport const x = TaskRow\n")).toEqual(['no-restricted-imports'])
    expect(await rules('src/phone/screens/Fake.tsx', "import { TaskListView } from '../../app/TaskListView'\nexport const x = TaskListView\n")).toEqual(['no-restricted-imports'])
    expect(await rules('src/phone/screens/Fake.tsx', "import { completeWithUndo } from '../../app/undoable'\nexport const x = completeWithUndo\n")).toEqual([])
    expect(await rules('src/phone/screens/Fake.tsx', "import { useListModel } from '../../app/task-list/useListModel'\nexport const x = useListModel\n")).toEqual([])
    expect(await rules('src/phone/components/Fake.tsx', "import { Icon } from '../../ui'\nexport const x = Icon\n")).toEqual([])
    // The phone UI reads local data through src/lib, like every screen.
    expect(await rules('src/phone/screens/Fake.tsx', "import { db } from '../../lib/db'\nexport const x = db\n")).toEqual(['no-restricted-imports'])
    // A desktop screen imports the phone UI only where it is chosen: the shell.
    expect(await rules('src/app/TaskListView.tsx', "import { PhoneRow } from '../phone/components/PhoneRow'\nexport const x = PhoneRow\n")).toEqual(['no-restricted-imports'])
    expect(await rules('src/app/Shell.tsx', "import { usePhoneOwnBar } from '../phone/chrome'\nexport const x = usePhoneOwnBar\n")).toEqual([])
    expect(await rules('src/app/PreferencesPanels.tsx', "import { usePhoneOwnBar } from '../phone/chrome'\nexport const x = usePhoneOwnBar\n")).toEqual(['no-restricted-imports'])
  })
})
