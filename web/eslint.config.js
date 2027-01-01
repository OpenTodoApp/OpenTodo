// ESLint has two jobs here: the Rules of Hooks and effect dependencies (OpenSpec
// web-lint-and-test-hygiene), names that assistive technology ignores
// (assistive-tech-semantics, a local rule in eslint/), and the layering of the web
// app (web-layering): src/ui never imports src/app, and screens in src/app read
// local data through src/lib, never IndexedDB. Types are checked by tsc,
// design rules by scripts/ui-check.mjs; formatting and style are deliberately not linted.
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import noGenericAriaLabel from './eslint/no-generic-aria-label.js'
import noFixedWait from './eslint/no-fixed-wait.js'
import compositionGuard from './eslint/composition-guard.js'
import noRawButtonClass from './eslint/no-raw-button-class.js'
import noRawErrorText from './eslint/no-raw-error-text.js'
import noRawKbd from './eslint/no-raw-kbd.js'

// The kit's own rules: buttons, keycaps and inline errors are drawn by src/ui, never by hand.
const kit = { rules: { 'no-raw-button-class': noRawButtonClass, 'no-raw-kbd': noRawKbd, 'no-raw-error-text': noRawErrorText } }

// One lazy() for the app (OpenSpec change lazy-retry-online): React's keeps a failed
// import forever, src/lib/lazy.ts lets a part that failed offline load again.
const reactLazy = { name: 'react', importNames: ['lazy'], message: "Import lazy from src/lib/lazy: React's keeps a failed import (lazy-retry-online)." }
// Floating UI sits behind one hook, so the positioning engine can be swapped in one file.
const floatingUi = { name: '@floating-ui/dom', message: 'Place a panel next to its trigger with useAnchored (src/ui/overlay/anchored.ts), the one file that imports Floating UI.' }
const uiApart = { regex: '(^|/)app(/|$)', message: 'src/ui must not import from src/app (web-layering); move what it needs into src/ui or src/lib.' }

// What the phone UI may import from src/app (phone-ui-trial D1, D4): the hooks and
// models both sets of screens run on, and the editors and sections the phone task
// page shows as they are. Paths are relative to src/app. A desktop screen is never
// listed; when one holds logic a phone screen needs, the logic moves to a hook first.
const PHONE_MAY_IMPORT = [
  // Shared hooks and models.
  'router', 'undoable', 'motion', 'actionError', 'signals', 'taskTrail', 'panel', 'PanelHost', 'useViews', 'DateTimePrefsProvider', 'shortcuts',
  'task-list/useListModel', 'task-list/useClosedList', 'task-list/RowSwipe', 'task-list/slotChoices', 'calendar/TodayAgenda',
  'task-detail/useTaskDetail', 'task-detail/useTaskFacts', 'task-detail/usePropertiesModel', 'task-detail/occurrenceView', 'task-detail/taskPageProps',
  // Editors and sections shown unchanged.
  'task-detail/Facets', 'task-detail/AddFactMenu', 'task-detail/TaskActionsMenu', 'task-detail/TaskNotes', 'task-detail/Subtasks', 'task-detail/FieldsGroup',
  'task-detail/AttachmentsRow', 'task-detail/TaskTimeline', 'task-detail/TaskHead', 'task-detail/TaskPageDialog', 'task-detail/RotationLine', 'task-detail/EventLine', 'task-detail/TimeBlocksLine', 'task-detail/WithLine',
  'task-detail/WhenControl', 'task-list/EarlierActions', 'habits/TodayStrip', 'habits/shared', 'NamePrompt', 'TemplateDialogHost', 'TitleField', 'LabelPicker', 'ProjectMark', 'WorkspaceMark', 'locations/LocationPreview', 'SampleNotice',
  // The task list (phone-lists D1 to D5): its wiring, its groups and row renderer, and the parts of a list shown as they are.
  'task-list/useListScreen', 'task-list/ListGroups', 'task-list/ListHeader', 'task-list/ListChrome', 'task-list/TaskListRow', 'task-list/rowHold', 'task-list/rowDraw', 'task-list/belowLine', 'listDrop',
  'bulk/BulkActions', 'useUrgency', 'ProjectHeader', 'ProjectNote', 'Markdown', 'Sections', 'CloseDayRow', 'routines/InboxSlot', 'people/TodayPeopleSlot', 'calendar/UpcomingAgenda', 'completed/CompletedBar',
]

export default [
  { ignores: ['node_modules/**', 'storybook-static/**', 'public/**', 'scripts/**'] },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser, ecmaVersion: 'latest', sourceType: 'module' },
    // A suppression that no longer suppresses anything fails the lint, so every
    // remaining eslint-disable comment is load-bearing.
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    plugins: { 'react-hooks': reactHooks, a11y: { rules: { 'no-generic-aria-label': noGenericAriaLabel } } },
    // Only the two classic hook rules. The plugin's React Compiler diagnostics
    // (refs, purity, set-state-in-effect, ...) target code compiled by the React
    // Compiler, which this app does not use; see the change's design.md. Except
    // react-hooks/refs for src/lib/useLoaded.ts, below.
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': ['error', { additionalHooks: '^useLoaded$' }],
      'a11y/no-generic-aria-label': 'error',
      'no-restricted-imports': ['error', { paths: [reactLazy, floatingUi] }],
    },
  },
  {
    // useLoaded never writes refs during render.
    files: ['src/lib/useLoaded.ts'],
    rules: { 'react-hooks/refs': 'error' },
  },
  {
    // The workbench freezes the clock (web/src/app/stories/clock.ts): Date.now() does not advance,
    // so a difference of two readings in a story is always zero. Measure elapsed time with
    // performance.now() (design-workbench-hardening D7). An offset from the frozen now stays
    // allowed: a literal, arithmetic or an UPPER_CASE constant on the right (Date.now() - 10 * MIN).
    files: ['src/**/*.stories.{ts,tsx}', 'src/app/stories/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', {
        selector: "BinaryExpression[operator='-'][left.type='CallExpression'][left.callee.object.name='Date'][left.callee.property.name='now'][right.type!='Literal'][right.type!='BinaryExpression'][right.name!=/^[A-Z][A-Z0-9_]*$/]",
        message: 'Date.now() does not advance in a story (the workbench freezes the clock): measure elapsed time with performance.now().',
      }, {
        selector: "BinaryExpression[operator='-'][left.type='NewExpression'][left.callee.name='Date'][right.type!='Literal'][right.type!='BinaryExpression'][right.name!=/^[A-Z][A-Z0-9_]*$/]",
        message: 'new Date() does not advance in a story (the workbench freezes the clock): measure elapsed time with performance.now().',
      }],
    },
  },
  {
    // Function size (OpenSpec web-component-structure): a component or hook longer
    // than 250 lines is split into hooks, pure functions in src/lib and smaller
    // bodies. Tests, stories and test kits are exempt (a describe block is long).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/**/*.testkit.{ts,tsx}', 'src/**/*.stories.{ts,tsx}'],
    rules: { 'max-lines-per-function': ['error', { max: 250, IIFEs: true }] },
  },
  // Allow-list: functions that were already longer than 250 lines when the limit
  // came in. Each entry is a ceiling a little above its size then; lower it as the
  // function is split and drop the entry once it fits. Never raise one.
  ...[
    ['src/app/AuthScreen.tsx', 320], // AuthScreen (309): sign-in, setup, second factor and SSO steps
    ['src/app/TimelineView.tsx', 270], // TimelineView (263): bars, drag and keyboard of the project timeline
    ['src/app/App.tsx', 270], // App (256): boot, auth state and routing
    ['src/lib/db.ts', 290], // the Dexie constructor (277): one schema version per release, kept together on purpose
  ].map(([file, max]) => ({ files: [file], rules: { 'max-lines-per-function': ['error', { max, IIFEs: true }] } })),
  {
    // Data-layer tests and test kits: useDatabase(name) opens a named Dexie
    // database (lib/db.ts) and `use` is a local test helper; neither is a React hook.
    files: ['src/**/*.test.ts', 'src/**/*.testkit.tsx'],
    rules: { 'react-hooks/rules-of-hooks': 'off' },
  },
  {
    // Tests wait for a condition, never for a fixed time (test audit F2): `await
    // flush(40)` before an assertion passes on an idle laptop and fails on a loaded
    // CI runner. Use waitFor from ui/test-utils. A wait that is itself the behaviour
    // under test keeps a reasoned `eslint-disable-next-line test-hygiene/no-fixed-wait -- why`.
    files: ['src/**/*.test.{ts,tsx}', 'src/**/*.testkit.{ts,tsx}'],
    plugins: { 'test-hygiene': { rules: { 'no-fixed-wait': noFixedWait } } },
    rules: { 'test-hygiene/no-fixed-wait': 'error' },
  },
  {
    // Keys wait for the input method (OpenSpec composition-keys): a text field's
    // keydown handler that acts on Enter, Escape, Tab or an arrow returns first while
    // Japanese, Chinese or Korean text is being composed (composing, src/lib/composeKey.ts).
    files: ['src/app/**/*.{ts,tsx}', 'src/ui/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/**/*.testkit.{ts,tsx}', 'src/**/*.stories.tsx'],
    plugins: { 'input-method': { rules: { 'composition-guard': compositionGuard } } },
    rules: { 'input-method/composition-guard': 'error' },
  },
  {
    // Screens use the kit's buttons (design-system "Buttons"): a button is a <Button> or
    // <IconButton> and a link drawn as a button a <LinkButton>, never a <button> or <a>
    // with className="ui-btn …". The kit itself (src/ui) renders the classes; the phone
    // UI (src/phone) is not checked yet.
    files: ['src/**/*.tsx'],
    ignores: ['src/ui/**', 'src/phone/**'],
    plugins: { kit },
    rules: { 'kit/no-raw-button-class': 'error' },
  },
  {
    // A key is a <Kbd> (src/ui/Kbd.tsx), never a <kbd> or a ui-kbd class by hand.
    files: ['src/**/*.tsx'],
    ignores: ['src/ui/**', 'src/phone/**'],
    plugins: { kit },
    rules: { 'kit/no-raw-kbd': 'error' },
  },
  {
    // An inline error is an <ErrorText> (src/ui/ErrorText.tsx), never a
    // <p role="alert" className="… text-danger"> by hand.
    files: ['src/**/*.tsx'],
    ignores: ['src/ui/**', 'src/phone/**', 'src/app/UnlockScreen.tsx'],
    plugins: { kit },
    rules: { 'kit/no-raw-error-text': 'error' },
  },
  {
    // The design system stands alone (web-layering): primitives are tested and shown
    // in the workbench without the screens, so nothing under src/ui imports src/app.
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { paths: [reactLazy, floatingUi], patterns: [uiApart] }],
    },
  },
  // The one file that imports Floating UI.
  { files: ['src/ui/overlay/anchored.ts'], rules: { 'no-restricted-imports': ['error', { paths: [reactLazy], patterns: [uiApart] }] } },
  // Screens read local data through src/lib (web-layering, AGENTS.md "data access
  // only via src/lib"): lib/localData.ts and lib/liveTasks.ts hold the shared live
  // snapshots and the one visibility rule. Only the sign-out and storage lifecycle
  // calls of lib/db are open to screens. Tests and test kits seed the database.
  // The phone UI (src/phone, OpenSpec phone-ui-trial D1) is held to the same rule,
  // and the two sets of screens are kept apart: a desktop screen imports the phone
  // UI only where it is chosen (Shell), and a
  // phone screen imports from src/app only the shared hooks, models and editors
  // listed in PHONE_MAY_IMPORT, never a desktop screen.
  ...[
    // The native surfaces' views (native-today-android D1) are the phone screens' data for a native list: they read the phone's row model and glance.
    { files: ['src/app/**/*.{ts,tsx}'], ignores: ['src/app/Shell.tsx', 'src/app/surfaces/**'], extra: [{ regex: '(^|/)phone(/|$)', message: 'Only Shell.tsx imports the phone UI (phone-ui-trial D1).' }] },
    { files: ['src/app/Shell.tsx', 'src/app/surfaces/**/*.{ts,tsx}'], ignores: [], extra: [] },
    { files: ['src/phone/**/*.{ts,tsx}'], ignores: [], extra: [{ regex: `(^|/)app/(?!(${PHONE_MAY_IMPORT.join('|')})$)`, message: 'A phone screen imports from src/app only what PHONE_MAY_IMPORT lists (shared hooks, models and editors), never a desktop screen (phone-ui-trial D1).' }] },
  ].map(({ files, ignores, extra }) => ({
    files,
    ignores: [...ignores, 'src/**/*.test.{ts,tsx}', 'src/**/*.testkit.tsx', 'src/**/*.stories.tsx', 'src/app/stories/**', 'src/phone/stories/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: '(^|/)lib/db$', allowImportNames: ['clearLocalData', 'hasLocalData', 'requestPersistentStorage'],
          message: 'Screens read local data through src/lib (lib/localData.ts, lib/liveTasks.ts), not lib/db (web-layering).',
        }, ...extra],
        // Every live read is a named hook in src/lib (wave 4, M5): shared snapshots
        // where one exists (lib/localData.ts), else a hook beside its query.
        paths: [reactLazy, floatingUi, { name: 'dexie-react-hooks', message: 'Screens read live data through a named hook in src/lib (lib/localData.ts or beside the query), not useLiveQuery.' }],
      }],
      'no-restricted-syntax': ['error', {
        selector: "MemberExpression[object.name='db']",
        message: 'Screens read local data through src/lib (lib/localData.ts, lib/liveTasks.ts), not the Dexie database (web-layering).',
      }],
    },
  })),
  // The one place React's lazy() is wrapped.
  { files: ['src/lib/lazy.ts'], rules: { 'no-restricted-imports': 'off' } },
]
