// The settings copy table (OpenSpec change settings-copy, design D1; settings-navigation
// "Settings copy"): the English text of every settings card, row, option and notice,
// keyed by the card's heading id without "-heading". Every text is a msg() literal, so
// the extractor and the catalogs see it; the panels read it through cardCopy(),
// rowCopy() and noticeCopy(), or pass an entry to t.rich() when it carries tags.
//
// The rule (settingsCopy.test.ts): a title or label has at most 4 words; a card, row
// or notice description is one line of at most 90 characters; an option at most 60.
// What does not fit goes to the guide section the card's `learnMore` screen opens.
// A description that depends on state is a record of named variants, each checked.
//
// It lives in src/lib, not src/app, so the design-system stories can read it too
// (web-layering: src/ui never imports src/app).
import { msg, t } from './i18n'
import type { TValues } from './i18n/catalog'

/** A text, or named variants of it chosen by state. */
export type CopyText = string | Readonly<Record<string, string>>

export interface RowCopyEntry {
  readonly label: string
  readonly description?: CopyText
  /** Synonyms and search terms for this row, never shown on screen. */
  readonly keywords?: readonly string[]
}

export interface CardCopyEntry {
  readonly title?: string
  /** The card's icon, from the interface icon set, drawn before the title (settings-navigation "Card icons"). */
  readonly icon?: string
  readonly description?: CopyText
  /** The Help screen id the card's Learn more opens. */
  readonly learnMore?: string
  /** Synonyms and search terms for this card, never shown on screen. */
  readonly keywords?: readonly string[]
  readonly rows?: Readonly<Record<string, RowCopyEntry>>
  /** Choices of a choice card: a label and at most 60 characters. */
  readonly options?: Readonly<Record<string, { readonly label: string; readonly description: string }>>
  /** One-line notices shown in the card (offline notes, warnings, pointers). */
  readonly notices?: Readonly<Record<string, CopyText>>
}

/** Suggested queries shown when settings search finds no match (settings-navigation "Settings search"). */
export const SETTINGS_SEARCH_SUGGESTIONS = [
  msg('time zone'),
  msg('password'),
  msg('backup'),
  msg('notifications'),
] as const

export const SETTINGS_COPY = {
  // Settings → Account
  profile: {
    title: msg('Profile'),
    icon: 'user-round',
    description: msg('How people who share a project with you see you.'),
    rows: {
      picture: { label: msg('Picture'), description: msg('Shown instead of your initials. Not end-to-end encrypted.') },
      name: { label: msg('Name') },
      email: {
        label: msg('Email'),
        description: {
          link: msg('You sign in with it. A new address is confirmed by a link sent to it.'),
          now: msg('You sign in with it. A new address applies at once.'),
          managed: msg('Your sign-in provider manages it: {provider}.'),
        },
      },
    },
    notices: {
      offline: msg('Changing your profile needs a connection.'),
      pending: msg('Waiting for confirmation: {email}'),
      unconfirmed: msg('This address is not confirmed yet.'),
    },
  },
  // The day-to-day settings of How you work, in their own card under the method choice.
  'your-day': { title: msg('Your day'), icon: 'sun' },
  'how-you-work': {
    title: msg('How you work'),
    icon: 'compass',
    description: msg('How much of the Open Loops method the app shows. Synced; never changes a task.'),
    options: {
      lists: { label: msg('Simple lists'), description: msg('Just your tasks and lists, nothing else.') },
      companion: { label: msg('Lists with method hints'), description: msg("Same sidebar, plus a hint on each screen's purpose.") },
      first: { label: msg('Full Open Loops method'), description: msg('Method hints, plus the Monthly look in the review.') },
    },
    rows: {
      guide: { label: msg('Setup'), description: msg('Welcome, how you work, a start and your features.') },
      features: { label: msg('Features'), description: msg('Turn optional features such as Habits, Time sectors and Billing on or off.') },
    },
  },
  // Today's focus style and Bento order (bento-daily-check D4): synced user_prefs, as in the Daily check's menu; on the Today page since settings-see-and-try.
  'daily-focus': {
    title: msg('Today’s focus'),
    icon: 'star',
    rows: {
      focus: { label: msg('Daily focus'), description: msg('Three tasks of any size, or a Bento: one Large, one Medium and one Small.') },
      order: { label: msg('Order'), description: msg('Frog does the Large task first; Summit warms up with the Medium one.') },
    },
  },
  features: {
    title: msg('Features'),
    icon: 'sliders-horizontal',
    description: msg('Optional features you can turn on or off. Turning one off keeps your data.'),
    learnMore: 'settings/general',
    rows: {
      habits: { label: msg('Habits'), description: msg('A Habits screen, a strip in Today and a thread of the last seven days.') },
      sectors: { label: msg('Time sectors'), description: msg('Plan tasks into this week, next week or this month without a fake date.') },
      objectives: { label: msg('Objectives'), description: msg('Pin up to five quarterly and weekly objectives in Plan and the weekly review.') },
      // Goals (OpenSpec change goals): synced user_prefs.goals, off by default; off hides the space and trackers, never a goal.
      goals: { label: msg('Goals'), description: msg('Dated targets with progress derived from habits, projects, labels or a metric.') },
      // People (OpenSpec change people): synced user_prefs.people, off by default; off never deletes a person.
      people: { label: msg('People'), description: msg('The people in your life, and what is open with each of them.') },
      energy: { label: msg('Energy levels'), description: msg('Mark tasks Deep, Medium or Low and filter by the energy they need.') },
      ownEnergy: { label: msg('One more level'), description: msg('Below Low, for days when only the bare minimum counts. Give it a name.') },
      billing: { label: msg('Billing'), description: msg('Mark tasks billable and write the text for the invoice.') },
      snippets: { label: msg('Billing snippets'), description: msg('Lines to reuse in billing texts, one per line.') },
      unlinked: { label: msg('Unlinked mentions'), description: msg('Notes that name a task, note or project without linking it, below Linked references.') },
      // Workspace features (features-one-list D2): the switch is the workspace's.
      notes: { label: msg('Notes'), description: msg('Write notes that are not tasks, and turn their lines into tasks.') },
      calendar: { label: msg('Calendar'), description: msg('A calendar of your dated tasks, with your other calendars beside them.') },
      routines: { label: msg('Routines'), description: msg('Steps that run on a schedule, such as making the same tasks every Friday.') },
      reviews: { label: msg('Reviews'), description: msg('The weekly review, the Daily check, Close the day and Statistics.') },
      focus: { label: msg('Focus'), description: msg('A Pomodoro, Flowtime or Countdown timer for one task at a time.') },
      tracking: { label: msg('Time tracking'), description: msg('Start and stop a timer on a task, or add past work by hand.') },
      locations: { label: msg('Locations'), description: msg('Give a task a place, and keep the places you use on a map.') },
      sharing: { label: msg('Sharing'), description: msg('Share projects, assign tasks and publish pages.'), keywords: ['invite', 'alone', 'personal', 'solo'] },
      // desk-switch-settings: the owner switch desks.enabled, for the server owner only.
      desk: { label: msg('Desk'), description: msg('Shared projects take requests from clients through a form, without an account.'), keywords: ['desk', 'service desk', 'request form', 'requests', 'clients', 'helpdesk', 'support'] },
      formatting: { label: msg('Formatting button'), description: msg('A button beside notes and comments on a computer that shows bold, lists and links.'), keywords: ['formatting', 'toolbar', 'bold', 'italic', 'lists', 'links', 'editor'] },
    },
  },
  // Settings → Features, its three groups by purpose (features-one-list D1).
  'features-plan': { title: msg('Planning'), icon: 'calendar-range' },
  'features-work': { title: msg('Work'), icon: 'timer' },
  'features-notes': { title: msg('Notes and habits'), icon: 'notebook-pen' },
  // Settings → Account → Invitations (member-add-consent).
  invitations: {
    title: msg('Invitations'),
    icon: 'mail',
    description: msg('People who asked to add you to a project or workspace. Nothing is shared until you accept.'),
    learnMore: 'settings/invitations',
    notices: {
      offline: msg('Answering an invitation needs a connection.'),
      empty: msg('No invitations are waiting for you.'),
    },
  },
  session: {
    title: msg('Session'),
    icon: 'monitor',
    description: msg('This device is signed in to your server.'),
    learnMore: 'settings/session',
    rows: {
      device: { label: msg('Sign out here'), description: msg('Clears your tasks from this device after uploading unsynced changes.') },
      everywhere: { label: msg('Sign out everywhere'), description: msg('Every device, plus your API tokens and app passwords.') },
      connect: { label: msg('Connect an app'), description: msg('Apps such as OpenTodo Family find this server from a code.') },
    },
  },
  password: {
    title: msg('Password'),
    icon: 'key-round',
    description: msg('Changing it signs out your other sessions; this one stays signed in.'),
    learnMore: 'settings/password',
    rows: { password: { label: msg('Password'), description: msg('Used to sign in on new devices.') } },
    notices: {
      offline: msg('You are offline. Changing your password needs a connection to your server.'),
      changed: msg('Password changed. Your other sessions were signed out.'),
    },
  },
  mfa: {
    title: msg('Two-factor authentication'),
    icon: 'shield-check',
    description: msg('A six-digit code from an authenticator app after your password.'),
    learnMore: 'settings/two-factor',
    keywords: ['2fa', 'totp', 'mfa', 'two factor'],
    rows: {
      status: { label: msg('Status') },
      recovery: { label: msg('Recovery codes'), description: msg('Use one to sign in if you lose your phone. Each works once.') },
      off: {
        label: msg('Turn off'),
        description: {
          required: msg('Required by the server owner for your account, so it cannot be turned off.'),
          optional: msg('Sign-in needs only your password; remembered browsers are forgotten.'),
        },
      },
    },
    notices: {
      offline: msg('You are offline. Two-factor authentication needs a connection to your server.'),
      few: msg('Few recovery codes left. Generate a new set and store it safely.'),
    },
  },
  security: {
    title: msg('Passkeys'),
    icon: 'fingerprint',
    description: msg('Sign in with your fingerprint, face or PIN instead of your password.'),
    learnMore: 'settings/security',
    keywords: ['webauthn', 'passkey'],
    rows: { count: { label: msg('Passkeys'), description: msg('Tied to <span>{domain}</span>.') } },
    notices: {
      domain: msg('Passkeys will not work at {host}: open the app at {link}, or set {variable} to {url}.'),
      offline: msg('You are offline. Managing passkeys needs a connection to your server.'),
      unsupported: msg('This browser does not support passkeys.'),
    },
  },
  linked: {
    title: msg('Linked accounts'),
    icon: 'link',
    description: {
      on: msg('Sign in with {name} instead of a password.'),
      off: msg('Single sign-on is off on this server; your links are kept.'),
    },
    learnMore: 'settings/linked-accounts',
    notices: { offline: msg('Offline: linked accounts are managed on the server.') },
  },
  // The Android app's lock (android-app-lock D1): the shell's switch for this phone.
  'app-lock': {
    title: msg('App lock'),
    icon: 'fingerprint',
    description: msg('Ask for your fingerprint or screen lock when the app opens.'),
    learnMore: 'android-app',
    rows: { phone: { label: msg('On this phone') } },
  },
  e2ee: {
    title: msg('End-to-end encryption'),
    icon: 'lock',
    description: msg('Your task text is encrypted on your devices before it syncs.'),
    learnMore: 'settings/encryption',
    rows: {
      status: { label: msg('Status') },
      passphrase: { label: msg('Passphrase'), description: msg('Your content is not re-encrypted; other devices keep working.') },
      forgot: { label: msg('Forgot your passphrase?'), description: msg('Your recovery key sets a new one and is then replaced.') },
      history: { label: msg('Plaintext history'), description: msg("Removes earlier versions of encrypted fields from the server's history.") },
      device: { label: msg('This device'), description: msg('Asks for your passphrase again before showing your tasks.') },
      off: { label: msg('Turn off encryption'), description: msg('Your content is synced in plaintext again.') },
      lost: { label: msg('Lost both keys?'), description: msg('Without your passphrase or recovery key, encrypted content cannot be recovered.') },
      // routines-ai-step D7: routines that read text or ask AI run on a device.
      routines: { label: msg('Run my routines'), description: msg('Routines that read text or ask AI run here, while this device is online and unlocked.') },
      routinesDevices: { label: msg('Devices running routines') },
      routinesRecent: { label: msg('Recent routine runs'), description: msg('What this device ran, without the text.') },
    },
  },
  activity: {
    title: msg('Recent activity'),
    icon: 'history',
    description: msg('Sign-ins and token changes from the last 90 days; revoke tokens if one is not yours.'),
    learnMore: 'settings/sessions',
  },

  // Settings → Appearance
  appearance: {
    title: msg('Appearance'),
    icon: 'palette',
    description: msg('Light or dark, colour and row density, on all your devices.'),
    learnMore: 'settings/appearance',
    rows: {
      ownColours: { label: msg('Own colours'), keywords: ['per device', 'e-ink'] },
      mode: { label: msg('Mode'), description: msg("System follows your device's light or dark setting.") },
      themes: { label: msg('Theme') },
      customThemes: { label: msg('Your themes'), description: msg('Make your own theme, or import a theme file.') },
      theme: { label: msg('Accent') },
      textSize: { label: msg('Text size') },
      backgroundPicture: { label: msg('Background picture'), description: msg('Stays on this device.'), keywords: ['wallpaper', 'photo', 'image'] },
      priorityCircles: { label: msg('Priority circles'), description: msg('Choose how P1 and P2 look in task lists and details.') },
      density: { label: msg('Density'), description: msg('Compact tightens rows, headers and the sidebar; touch targets stay full size.') },
      rows: { label: msg('Task rows'), description: msg('Detailed adds the parent task and a line of dates, priority and labels.') },
      titles: { label: msg('Show full task titles'), description: msg('Long titles wrap in lists, boards and Today instead of ending with an ellipsis.'), keywords: ['truncate', 'wrap', 'ellipsis'] },
      deadlineDates: { label: msg('Show deadlines as dates'), keywords: ['countdown', 'deadline'] },
      haptics: { label: msg('Haptic feedback'), description: msg('A short vibration when you complete a task or pick one up with a long press.') },
      completionSound: { label: msg('Task completion sound'), description: msg('Play a short sound when you complete a task.') },
      zoom: { label: msg('Allow pinch zoom'), description: msg('Pinch to zoom the app on this device. Turn it off for a more app-like feel.') },
      nativeScreens: { label: msg('Native screens'), description: msg('The app draws the tab bar and page transitions itself, on this device.') },
    },
  },
  sidebar: {
    title: msg('Sidebar'),
    icon: 'panel-left-open',
    description: {
      standard: msg('Pick which More destinations sit next to Inbox, Today, Upcoming and Calendar.'),
      arranged: msg('The full Open Loops method arranges the sidebar; these choices apply in the other modes.'),
    },
    learnMore: 'settings/appearance',
    rows: {
      counts: { label: msg('Sidebar counts'), description: msg('Every list adds open-task numbers to each project, label and view.') },
      schedule: { label: msg('Schedule'), description: msg("Show today's schedule at the bottom of the sidebar.") },
      destinations: { label: msg('Sidebar destinations'), description: msg("Drag or use a row's menu to reorder.") },
    },
  },
  // The phone tab bar's four places (tab-bar-places D1): the synced user_prefs.tab_bar.
  'tab-bar': {
    title: msg('Tab bar'),
    icon: 'rows-2',
    learnMore: 'settings/appearance',
  },
  // How a task opens from a list (task-side-panel D1): the synced user_prefs.task_open.
  'task-details': {
    title: msg('Task details'),
    icon: 'panel-right',
    description: msg('How a task opens from a list, on all your devices.'),
    learnMore: 'settings/appearance',
    rows: {
      open: { label: msg('Open tasks'), description: msg('The side panel and the dialog need a window at least 1024 px wide; phones open the page.') },
      // click-default D1: the synced user_prefs.row_click, or the server's default.
      click: { label: msg('Click a task to') },
      // #3311: the synced user_prefs.panel_page, shown while tasks open in the side panel.
      page: { label: msg('Double-click opens the page'), description: msg('Also Enter on the task the panel shows. Off keeps the task in the panel.') },
      // task-fields D5: the synced user_prefs.task_fields.
      fields: { label: msg('Fields'), description: msg('Always shows a field on every task; Hidden keeps it out of Add. Same on all your devices.') },
    },
  },

  // Settings → General
  language: {
    title: msg('Language'),
    icon: 'languages',
    description: msg('The language of the app on all your devices. Tasks are not translated.'),
    learnMore: 'settings/language',
    rows: { interface: { label: msg('Interface language') } },
    notices: {
      failed: msg('This language could not be loaded; your choice applies once it can be.'),
      community: msg('Community translation, some text in English'),
    },
  },
  'start-view': {
    title: msg('Start view'),
    icon: 'house',
    description: msg('The view this device opens on. Not synced.'),
    learnMore: 'settings/start-view',
    rows: { open: { label: msg('Open on launch') } },
  },
  // The day pages' briefing (precision-polish-2): the same synced choice as Hide briefing in their menu.
  briefing: {
    title: msg('Briefing'),
    icon: 'text-quote',
    description: msg('The sentence under the title of Today and Upcoming. On all your devices.'),
    learnMore: 'settings/briefing',
    rows: { show: { label: msg('Show the briefing') } },
  },
  // Today by part of the day (day-parts D4): the synced user_prefs.day_parts, as in Today's menu.
  // The Inbox card of routines (routines-editor D10): the synced user_prefs.routines_hide_successes.
  'routine-runs': {
    title: msg('Routines'),
    icon: 'zap',
    description: msg('Runs you did not start show in the Inbox card "Routines since your last visit".'),
    learnMore: 'routines',
    rows: { hide: { label: msg('Hide successful runs'), description: msg('The card shows only runs that failed or wait for you.') } },
  },
  'day-parts': {
    title: msg('Today'),
    icon: 'sun',
    description: msg('How Today lists the day, on all your devices.'),
    learnMore: 'settings/day-parts',
    rows: { group: { label: msg('Group by day part'), description: msg('Morning, Afternoon and This Evening; a task with a time goes to its part.') } },
  },
  // Today's closed list (today-closed-list D5): the synced user_prefs.today_limit and today_done; Done today is also switched in Today's display options (completed-everywhere).
  'today-limit': {
    title: msg('Today limit'),
    icon: 'list-checks',
    description: msg('How many tasks Today holds, and what you got done. On all your devices.'),
    learnMore: 'settings/today-limit',
    rows: {
      limit: { label: msg('Today holds'), description: msg('The rest wait for a slot and come in by priority when you finish one.') },
      done: { label: msg('Show done today'), description: msg('A folded list of what you completed today, at the end of Today.') },
    },
  },
  'date-time': {
    title: msg('Date and time'),
    icon: 'calendar-clock',
    description: msg('How dates and times look and where weeks start, on all your devices.'),
    learnMore: 'settings/date-time',
    keywords: ['time zone', 'timezone', 'clock'],
    rows: {
      dateFormat: { label: msg('Date format') },
      timeFormat: { label: msg('Time format'), keywords: ['clock', 'time zone', 'timezone'] },
      weekStart: { label: msg('Week starts on'), keywords: ['first day of the week', 'week', 'monday', 'sunday'] },
      dayStart: { label: msg('My day starts at'), description: msg('Work done before this time counts for the previous day.') },
      preview: { label: msg('Sample') },
    },
  },
  calendar: {
    title: msg('Calendar'),
    icon: 'calendar-days',
    description: msg('Working hours and day length for Day and Week, on this device.'),
    learnMore: 'settings/calendar',
    rows: {
      gridStart: { label: msg('Grid starts') },
      gridEnd: { label: msg('Grid ends') },
      dayLength: { label: msg('Day length'), description: msg('Your daily capacity; the Day view warns when planned work goes over it.') },
      countEvents: { label: msg('Count meetings in capacity'), description: msg('Busy calendar events add to each day in Day, Week and Month.') },
    },
  },
  keyboard: {
    title: msg('Keyboard'),
    icon: 'keyboard',
    description: msg('Every action has a shortcut; press ? to list them.'),
    learnMore: 'settings/keyboard',
    rows: {
      hints: { label: msg('Show shortcut hints'), description: msg('Print the keys in the app itself, not only in tooltips. This device only.') },
      singleKeys: { label: msg('Single-key shortcuts'), description: msg('Letters and symbols alone run commands. Turn off for speech input. This device only.') },
      vim: { label: msg('Vim keybindings'), description: msg('Normal, Insert and Command modes with counts, {kbd}, {kbd2} and {kbd3}. This device only.') },
    },
  },
  focus: {
    title: msg('Focus'),
    icon: 'timer',
    description: msg('The Focus timer: mode, lengths, breaks and sound. Synced to your devices.'),
    learnMore: 'settings/focus',
    rows: {
      mode: { label: msg('Timer mode'), description: msg('Pomodoro alternates work and breaks, Flowtime counts up, Countdown runs a set length.') },
      work: { label: msg('Work session'), description: msg('Pomodoro work length in minutes') },
      shortBreak: { label: msg('Short break') },
      // Flowtime's break ratio (GitHub issue #2130): synced user_prefs.focus_flow_ratio, 1:5 by default.
      flowRatio: { label: msg('Flowtime break'), description: msg('One minute of break for this many minutes of work.') },
      longBreak: { label: msg('Long break') },
      longEvery: { label: msg('Long break after'), description: msg('Work sessions before a long break') },
      autoBreaks: { label: msg('Start breaks automatically') },
      autoWork: { label: msg('Start work automatically') },
      reminder: { label: msg('Break reminder'), description: msg('A notice on any screen after a long stretch of work without a break.') },
      remindAfter: { label: msg('Remind me after') },
      sound: { label: msg('Sound') },
      presets: { label: msg('Countdown presets'), description: msg('Up to four lengths in minutes, offered when a countdown starts.') },
      noise: { label: msg('Background noise'), description: msg('Generated on this device; plays only while you work.') },
      volume: { label: msg('Noise volume'), description: msg('This device only.') },
    },
  },

  // Settings → Notifications
  notifications: {
    title: msg('Notifications'),
    icon: 'bell',
    description: msg('Get reminders while the app is closed. Each device decides for itself.'),
    learnMore: 'settings/notifications',
    rows: {
      device: { label: msg('This device') },
      titles: { label: msg('Include task titles'), description: msg('Off: the push carries only encrypted ids and this device adds the title.') },
      // push-categories: one row per category, in the order of the delivery channels' events.
      reminder: { label: msg('Reminders') },
      assigned: { label: msg('Assigned to me') },
      mentioned: { label: msg('Mentions') },
      unblocked: { label: msg('Ready to start') },
      status: { label: msg('Completed or reopened') },
      page: { label: msg('Task page replies') },
      routine: { label: msg('Routine notices') },
      // A native shell's rows (native-shells): no push service, the app schedules reminders.
      shell: { label: msg('Notifications through the app'), description: msg('Reminders are scheduled on this phone and shown without a push service.') },
      shellTitles: { label: msg('Include task titles'), description: msg('Off: reminders read "Reminder" until you open the app.') },
      // encrypted-reminder-titles: an encrypted account's own switch, in the place of shellTitles.
      shellEncryptedTitles: { label: msg('Show decrypted task titles'), description: msg('When on, reminders name the task. The lock screen can show it.'), keywords: ['encryption', 'encrypted'] },
      // android-reminders-alarm-clock (#3661): every reminder armed as an alarm clock, for phones that hold reminders back.
      shellOnTime: { label: msg('Ring on time'), description: msg('For phones that hold reminders back. Android lists them as alarms.') },
      // shell-push: the Android app as a push subscriber through the user's UnifiedPush app.
      shellPush: { label: msg('Deliver instantly through UnifiedPush') },
      // ios-push-relay D9: the iPhone's own switch, offered while the owner's is on.
      applePush: { label: msg('Deliver on time'), description: msg('<a>The relay</a> and Apple wake the app but never see a task, a name or an account.') },
    },
    notices: {
      noUnifiedPush: msg('Needs a UnifiedPush app such as ntfy'),
      serverOff: msg('Push notifications are turned off on this server. Reminders are shown in the app.'),
      unsupported: msg('This browser cannot receive push notifications; installing the app may help.'),
      blocked: msg('Notifications are blocked in your browser settings; reminders still appear in the app.'),
      renew: msg('The push service stopped accepting notifications for this device.'),
    },
  },
  // Settings → Notifications → Location reminders (location-reminders D4): a per-device switch in the phone app.
  'location-reminders': {
    title: msg('Location reminders'),
    icon: 'map-pin',
    description: msg('Reminders when you arrive at or leave a place. Your position stays on the phone.'),
    learnMore: 'settings/location-reminders',
    rows: {
      phone: { label: msg('On this phone'), description: msg('Watches the places of your location reminders, even with the app closed.') },
    },
    notices: {
      browser: msg('Location reminders fire only in the Android or iPhone app, with Location reminders on.'),
      update: msg('Update the OpenTodo app on this phone to use location reminders here.'),
      play: msg('Location reminders come to the Google Play version later; the GitHub/F-Droid app has them.'),
    },
  },
  // Settings → Notifications → App icon badge (app-icon-badge): a device-local flag.
  'app-badge': {
    title: msg('App icon badge'),
    icon: 'bell',
    description: msg('The installed app\'s icon shows how many of today\'s tasks are open.'),
    learnMore: 'app-icon-badge',
    rows: { count: { label: msg('Count'), description: msg('This device only.') } },
    notices: { permission: msg('On iPhone and iPad the badge appears only once notifications are allowed.') },
  },
  // Settings → Notifications → Delivery channels (notification-channels).
  'notification-channels': {
    title: msg('Delivery channels'),
    icon: 'send',
    description: msg('Send notifications to ntfy, Pushover, Gotify or any address you choose.'),
    learnMore: 'settings/notification-channels',
    rows: {
      server: {
        label: msg('On this server'),
        description: {
          owner: msg('People can send their notifications to ntfy, Pushover, Gotify or a webhook.'),
          member: msg('The server owner has turned delivery channels off.'),
        },
      },
      channels: { label: msg('Channels'), description: msg('Up to 5. Each one chooses the events it receives.') },
    },
    notices: {
      offline: msg('Changing delivery channels needs a connection. You are seeing the last loaded list.'),
      encrypted: msg('With end-to-end encryption, messages never name a task or a person.'),
    },
  },
  // Settings → Notifications → Delivery channels → iPhone app (ios-push-relay D8): the owner's opt-in.
  'iphone-push': {
    title: msg('iPhone app'),
    icon: 'bell',
    description: msg('Reminders on time, also while the app is closed.'),
    learnMore: 'settings/iphone-push',
    rows: {
      relay: { label: msg('Push through OpenTodo\'s relay'), description: msg('<a>The relay</a> and Apple wake iPhones but never see a task, a name or an account.') },
    },
    notices: { offline: msg('Changing this needs a connection.') },
  },
  'email-digest': {
    title: msg('Weekly digest'),
    icon: 'mail',
    description: msg("An email on your review day with last week's numbers and what is due."),
    learnMore: 'settings/digest',
    rows: { email: { label: msg('Email me the digest'), description: msg('It names your tasks and projects and goes to your account’s email address.') } },
    notices: {
      offline: msg('The weekly digest is set on the server, so changing it needs a connection.'),
      demo: msg('The weekly digest is not available on this demo instance: it would send email.'),
      noEmail: msg('Needs outgoing email, set up by the server owner under Settings → Server.'),
      encrypted: msg('Not available with end-to-end encryption: the email would show your task titles.'),
    },
  },

  // Settings → Capture
  'quick-add': {
    title: msg('Quick add'),
    icon: 'zap',
    description: msg('How quick add reads what you type, on this device.'),
    learnMore: 'settings/quick-add',
    rows: {
      parse: { label: msg('Parse natural language'), description: msg('Dates and times, {project}, {label}, {p1}–{p4} and {estimate}; "quotes" keep text as is.') },
      keepDates: { label: msg('Keep dates in titles'), description: msg('"22 December Fix the car" is due on 22 December and keeps its whole title.') },
    },
  },
  // The fastest ways to add a task on this device (fastest-capture D2); the notification's switch is the shell's (android-quick-add-notification D1).
  'fastest-capture': {
    title: msg('Fastest on this device'),
    icon: 'zap',
    description: msg('Add a task without opening the app first.'),
    rows: {
      notification: { label: msg('Quick add notification'), keywords: ['android', 'notification', 'shade'] },
      tile: { label: msg('Quick settings tile'), keywords: ['android', 'tile', 'shortcut'] },
      widget: { label: msg('Home screen widget'), keywords: ['android', 'widget', 'launcher'] },
      siri: { label: msg('Siri'), keywords: ['voice', 'shortcuts', 'iphone', 'ipad'] },
      control: { label: msg('Control Center'), keywords: ['iphone', 'ipad', 'action button'] },
      lock: { label: msg('Lock Screen'), keywords: ['iphone', 'ipad', 'widget'] },
      extension: { label: msg('From the browser'), keywords: ['extension', 'chrome', 'firefox', 'edge'] },
      buddy: { label: msg('From any app'), keywords: ['buddy', 'global shortcut', 'desktop'] },
    },
    notices: { denied: msg('Android refused notifications for OpenTodo. Allow them in Android\'s settings.') },
  },
  // Default reminders (default-reminders D8): the synced user_prefs.reminder_default_*.
  'default-reminders': {
    title: msg('Default reminders'),
    icon: 'bell',
    description: msg('Added when a task gets a date. You can remove it from any task.'),
    learnMore: 'settings/default-reminders',
    rows: {
      timed: { label: msg('Tasks with a time'), description: msg('Counted from the due time.') },
      dated: { label: msg('Tasks with no time'), description: msg('Counted from 09:00 on the due date.') },
    },
  },
  // Reminder notifications' sound (reminder-sound D1): the synced user_prefs.reminder_sound.
  'reminder-sound': {
    title: msg('Sound'),
    icon: 'bell',
    rows: {
      sound: { label: msg('Reminder sound'), description: msg('On all your devices. Urgent reminders still ring.') },
    },
  },
  // Reminders as cards inside the app (reminders-in-app-switch D1): a per-device switch.
  'reminder-cards': {
    title: msg('In the app'),
    icon: 'bell',
    rows: {
      cards: { label: msg('Reminders in the app'), description: msg('Only on this device. Push and system notifications still arrive.') },
    },
  },
  // Where new tasks are added (add-position D1): the synced user_prefs.add_position.
  'add-position': {
    title: msg('New tasks'),
    icon: 'list-ordered',
    description: msg('Where a task added from a list goes, on all your devices.'),
    learnMore: 'settings/quick-add',
    rows: {
      place: { label: msg('Add new tasks'), description: msg('Lists sorted by date or priority keep their order.') },
    },
  },
  'voice-settings': {
    title: msg('Voice capture'),
    icon: 'mic',
    description: msg('Speak a task instead of typing it, on this device.'),
    learnMore: 'settings/voice',
    rows: {
      dictate: {
        label: msg('Dictate tasks'),
        description: {
          supported: msg('A microphone in quick add, or {kbd}; nothing is saved until you press Enter.'),
          unsupported: msg('This browser has no speech recognition, so voice capture is not available here.'),
        },
      },
      recognizer: { label: msg('Recognition'), description: msg('Who turns your speech into text; each choice shows what it means first.') },
      lang: { label: msg('Recognition language') },
    },
  },
  capture: {
    title: msg('Capture'),
    icon: 'send',
    description: msg('Save pages and selected text from your browser as tasks.'),
    learnMore: 'settings/capture',
    rows: {
      bookmarklet: { label: msg('Bookmarklet'), description: msg('Drag <strong>Add to OpenTodo</strong> to your bookmarks bar, then click it on any page.') },
      extension: { label: msg('Browser extension'), description: msg('For Firefox, and for Chrome, Edge, Brave and other Chromium browsers.') },
      outlook: { label: msg('Outlook'), description: msg("Make an email a task. Download this server's add-in, then add it in Outlook from a file.") },
      outlookHttp: { label: msg('Outlook'), description: msg('Outlook loads add-ins only from https. Open OpenTodo over https to download it.') },
      phone: { label: msg('On a phone'), description: msg("Install the app and use your phone's share menu.") },
    },
    notices: { copied: msg('Copied. Create a bookmark and paste it as the address.') },
  },
  'email-inbox': {
    title: msg('Email to task'),
    icon: 'mail',
    description: msg('Send any email to your personal address and it becomes an Inbox task.'),
    learnMore: 'settings/email',
    rows: {
      address: { label: msg('Your address'), description: msg('Keep it private: anyone who knows it can add tasks. If it leaks, make a new one.') },
      create: { label: msg('Create tasks from email'), description: msg('Mail to your address becomes a task. Turn it off to pause and keep the address.') },
    },
    notices: {
      offline: msg('Email to task settings are available when you are online.'),
      operatorOff: msg('The server operator has not enabled email to task. See docs/email.md to set it up.'),
      copied: msg('Copied.'),
    },
  },

  // Settings → About
  about: {
    title: msg('About OpenTodo'),
    icon: 'heart',
    description: {
      version: msg('OpenTodo {version} · free and open source · no tracking, no telemetry.'),
      plain: msg('Free and open source · no tracking, no telemetry.'),
    },
    rows: {
      help: { label: msg('Help'), description: msg('The guides of this version, inside the app and offline.') },
      docs: { label: msg('Documentation'), description: msg('The same guides on the website, with setup and self-hosting.') },
      website: { label: msg('Website'), description: msg('News, guides, comparisons and what is new in each release.') },
      feedback: { label: msg('Feedback and problems'), description: msg('Write it here. It opens as a GitHub issue or an email.'), keywords: ['feedback', 'issue', 'bug', 'problem', 'github', 'report'] },
      community: { label: msg('Community'), description: msg('Questions, ideas and other people who use OpenTodo, on Discord.'), keywords: ['discord', 'community', 'chat', 'forum'] },
      x: { label: msg('Follow on X'), description: msg('Releases and what is being built, on X.'), keywords: ['x', 'twitter', 'social'] },
      source: { label: msg('Source code'), description: msg('A star on GitHub helps other people find it.') },
      welcome: { label: msg('Welcome note'), description: msg('The thank-you shown the first time you opened this server.') },
      channel: { label: msg('Native channel'), description: msg('Dropped messages: {list}') },
    },
  },
  // Settings → About → What's new (OpenSpec whats-new): the card's copy; its entries are English.
  'about-news': {
    title: msg("What's new"),
    icon: 'sparkles',
    description: msg('What changed in each version, in English.'),
    keywords: ['news', 'changelog', "what's new", 'release notes'],
    rows: {
      notices: { label: msg('Version notices'), description: msg('A dot shows when this version has notes you have not read yet.') },
    },
  },
  'about-support': {
    title: msg('Support OpenTodo'),
    icon: 'messages-square',
    description: msg('No paid plan: if it saves you a subscription, a coffee helps.'),
  },

  // Settings → Integrations
  caldav: {
    title: msg('Calendar apps (CalDAV)'),
    icon: 'calendar-sync',
    description: msg('Sync your tasks with calendar and reminder apps; each project is a list.'),
    learnMore: 'settings/caldav',
    rows: {
      server: {
        label: msg('On this server'),
        description: { owner: msg('Let calendar and contacts apps sync with this server.'), member: msg('Ask the server owner to turn it on.') },
      },
      address: { label: msg('Server address') },
      user: { label: msg('User name'), description: msg('Sign in with an app password, never your account password.') },
      push: {
        label: msg('Push to calendar apps'),
        description: msg('Apps such as DAVx⁵ sync right after a change, through their own push service.'),
      },
    },
    notices: {
      offline: msg('CalDAV status is available when you are online.'),
      encrypted: msg('Not available with end-to-end encryption: calendar apps cannot read encrypted titles.'),
      plainHttp: msg('Plain http: app passwords would travel unencrypted. Use HTTPS outside your home network.'),
    },
  },
  'calendar-feeds': {
    title: msg('Calendar feeds'),
    icon: 'rss',
    description: msg('Other calendars in Day and Week, and your tasks in a calendar app.'),
    learnMore: 'settings/calendar-feeds',
    rows: {
      server: {
        label: msg('On this server'),
        description: {
          owner: msg('People can subscribe to calendar addresses and get a private feed of their tasks.'),
          member: msg('The owner has not enabled calendar feeds on this server.'),
        },
      },
      feed: { label: msg('Feed URL') },
      habits: { label: msg('Include habits') },
    },
    notices: {
      offline: msg('Changing calendar feeds needs a connection. You are seeing the last loaded state.'),
      eventsPlain: msg('Events from other calendars are stored unencrypted on the server.'),
      titlesEncrypted: msg('Titles appear as “Encrypted item” in calendar apps: the server cannot read them.'),
    },
  },
  // Task locations (task-locations D6): the owner's switch and providers, and each user's own switch.
  'maps-server': {
    title: msg('Maps'),
    icon: 'map',
    description: msg('Maps and address search from the provider below, always through this server.'),
    learnMore: 'locations',
  },
  // click-default D2: what a click on a task does for accounts that have not chosen.
  'task-lists-server': {
    title: msg('Task lists'),
    icon: 'list-checks',
    learnMore: 'settings/server',
    rows: {
      click: { label: msg('Click a task to') },
      // #3311: the synced user_prefs.panel_page, shown while tasks open in the side panel.
      page: { label: msg('Double-click opens the page'), description: msg('Also Enter on the task the panel shows. Off keeps the task in the panel.') },
    },
  },
  // Automation rules (automation-rules D9): the owner's switch for every account.
  'speech-server': {
    title: msg('Speech to text'),
    icon: 'audio-lines',
    description: msg('Dictation through a speech service you run; members choose it in Capture.'),
    learnMore: 'settings/server',
    notices: {
      private: msg('A service on your own network needs “Allow private network targets” in Webhooks.'),
    },
  },
  'automations-server': {
    title: msg('Automations'),
    icon: 'repeat',
    description: msg('Off: no account’s rules run on this server. Rules stay and run again when turned back on.'),
    learnMore: 'rules',
  },
  // Settings → General → Priorities (priority-names): the four level names, synced user_prefs.
  priorities: {
    title: msg('Priorities'),
    icon: 'flag',
    description: msg('Your own names for the four levels. p1 to p4 still work when you type.'),
    learnMore: 'settings/priorities',
    notices: {
      tooLong: msg('At most {n} characters'),
    },
  },
  // Settings → Integrations → Your apps (your-apps): the other apps of the family, synced user_prefs.
  'your-apps': {
    title: msg('Your apps'),
    icon: 'blocks',
    description: msg('Apps you connect to OpenTodo add themselves here.'),
    learnMore: 'settings/your-apps',
    notices: {
      invalid: msg('Use a web address, like https://read.example.com'),
      duplicate: msg('Already on the list'),
      full: msg('At most {n} apps'),
    },
  },
  // Settings → Integrations → Links to other apps (app-links): the person's schemes, synced user_prefs.
  'app-links': {
    title: msg('Links to other apps'),
    icon: 'external-link',
    description: msg('Links to these apps open after you confirm. Other links stay text.'),
    learnMore: 'settings/app-links',
    notices: {
      denied: msg('This kind of link can never open'),
      invalid: msg('Use the app’s scheme, like zotero'),
      duplicate: msg('Already on the list'),
      full: msg('At most {n} apps'),
    },
  },
  // Settings → General → Notes (daily-notes): one note per day, synced user_prefs.
  'resurface': {
    title: msg('Resurface'),
    icon: 'history',
    description: msg('A few older notes come back each day, one at a time.'),
    learnMore: 'notes-resurface',
    rows: {
      perDay: { label: msg('Notes per day') },
    },
  },
  'daily-notes': {
    title: msg('Daily notes'),
    icon: 'notebook-pen',
    description: msg('One note per day, opened with g j, from Today or the Notes sidebar.'),
    learnMore: 'settings/notes',
    rows: {
      enabled: { label: msg('Daily notes') },
      project: { label: msg('Project'), description: msg('Where new daily notes go. Earlier ones stay where they are.') },
      template: { label: msg('Template') },
    },
  },
  // keep-open-subtasks D1: what completing a parent does to its open subtasks.
  tasks: {
    title: msg('Completing tasks'),
    icon: 'list-checks',
    learnMore: 'settings/tasks',
    rows: {
      completeSubtasks: { label: msg('Complete subtasks with parent') },
      completeParent: { label: msg('Complete parent after subtasks') },
    },
  },
  'maps-user': {
    title: msg('Maps'),
    icon: 'map',
    description: msg('Off: no maps or address search on your devices; locations still work.'),
    learnMore: 'locations',
  },
  issues: {
    title: msg('Issues'),
    icon: 'git-pull-request',
    description: msg('Issues assigned to you in GitHub, Jira, Linear and more become tasks.'),
    learnMore: 'settings/issues',
    rows: {
      server: {
        label: msg('On this server'),
        description: {
          owner: msg('People can connect GitHub, Jira, Linear and more; the server polls them.'),
          member: msg('The owner has not enabled issue connections on this server.'),
        },
      },
      connections: { label: msg('Connections'), description: msg('Up to 5. Nothing is ever written back.') },
    },
    notices: {
      offline: msg('Changing issue connections needs a connection. You are seeing the last loaded state.'),
      encrypted: msg('Not available with end-to-end encryption: polls would store issue text unencrypted.'),
    },
  },
  'calendar-sync': {
    title: msg('Calendar sync'),
    icon: 'calendar-sync',
    description: msg('Your dated tasks become events in your own calendar; moving an event moves the task.'),
    learnMore: 'settings/calendar-sync',
    rows: {
      server: {
        label: msg('On this server'),
        description: {
          owner: msg('People can connect a CalDAV, Google or Microsoft calendar; tasks and events stay in step.'),
          member: msg('The owner has not enabled calendar sync on this server.'),
        },
      },
      google: { label: msg('Google client'), description: msg('Lets people connect Google Calendar. Register the redirect address in your OAuth client.') },
      microsoft: { label: msg('Microsoft client'), description: msg('Lets people connect Outlook and Microsoft 365. Register the redirect address in Entra ID.') },
      connections: { label: msg('Calendar accounts'), description: msg('Up to {max}.') },
    },
    notices: {
      offline: msg('Changing calendar sync needs a connection. You are seeing the last loaded state.'),
      encrypted: msg('With encryption, events are titled “Encrypted item”; calendar renames are not applied.'),
    },
  },
  webhooks: {
    title: msg('Webhooks'),
    icon: 'webhook',
    description: msg('Notify any HTTP endpoint when tasks and projects change. Requests are signed.'),
    learnMore: 'settings/webhooks',
    rows: {
      private: { label: msg('Allow private network targets'), description: msg('Webhooks, calendar subscriptions and issue connections on your LAN. Off on public servers.') },
      add: { label: msg('Add a webhook'), description: msg('Posts a signed request to your endpoint when tasks or projects change.') },
    },
    notices: {
      offline: msg('Offline: changing or testing webhooks needs a connection. This is the last list fetched.'),
      plainHttp: msg('Plain http://: task content travels unencrypted. Use https:// outside a trusted network.'),
    },
  },
  tokens: {
    title: msg('API tokens'),
    icon: 'key',
    description: msg('For scripts, the ot command and AI assistants. Sent as {header}.'),
    learnMore: 'settings/tokens',
    rows: { new: { label: msg('New token'), description: msg('A token is shown once, when you create it.') } },
  },
  'assistant-settings': {
    title: msg('Assistant'),
    icon: 'sparkles',
    description: msg('Plan and change your tasks by talking. Every change is proposed for review.'),
    learnMore: 'settings/assistant',
    rows: {
      server: { label: msg('On this server') },
      providers: { label: msg('Providers allowed') },
      cap: { label: msg('Monthly tokens per person') },
      memberKeys: { label: msg('Members’ own keys') },
      device: { label: msg('Encrypted accounts'), description: msg('The assistant on the person’s own device, with their own key.') },
      thisDevice: { label: msg('On this device'), description: msg('Provider and key kept in this browser only.') },
      yours: { label: msg('Your assistant') },
      usage: { label: msg('Usage') },
      auto: { label: msg('Small changes without review'), description: msg('This device: up to 3 existing tasks, done, dates, priority or labels. Undo appears.') },
      suggest: { label: msg('Suggest after adding'), description: msg('This device: after an add, the assistant proposes a title, project, subtasks. You review.') },
      conversations: { label: msg('Conversations'), description: msg('Stored only on this device, never on the server.') },
    },
    notices: {
      offline: msg('You are offline. These settings live on the server and need a connection.'),
      encrypted: msg('The assistant cannot read end-to-end encrypted tasks, so it is off for your account.'),
      ownerOff: msg('The server owner has not turned the assistant on.'),
      kept: msg('Your own provider ({provider_label}) is kept but unused: own keys are not allowed now.'),
    },
  },
  'assistant-routines': {
    title: msg('Routines with AI steps'),
    icon: 'rotate-ccw',
    description: msg('Let routines run Ask AI and Summarise steps with your assistant, on schedule or on events.'),
    rows: {
      consent: { label: msg('Consent for routines'), description: msg('Required before routines can run Ask AI or Summarise steps.') },
    },
  },
  'assistant-memory': {
    title: msg('Memory'),
    icon: 'notebook-pen',
    description: msg('Short facts the assistant keeps in mind across conversations, synced across your devices.'),
  },
  'agent-accounts': {
    title: msg('Agent accounts'),
    icon: 'bot',
    description: msg('Give an AI its own account to assign tasks to'),
    learnMore: 'settings/assistants',
    rows: {
      a2aSwitch: { label: msg('Agents may forward tasks'), description: msg('An agent account can pass the tasks assigned to it on to a remote agent.') },
    },
  },
  assistants: {
    title: msg('AI apps'),
    icon: 'bot',
    description: msg('Let Claude, ChatGPT or another app use your tasks'),
    learnMore: 'settings/assistants',
    rows: {
      endpoint: {
        label: msg('AI apps may connect'),
        description: {
          on: msg('Every account can connect an app with its own token.'),
          off: msg('The endpoint answers “not found” until turned on.'),
        },
      },
      writes: {
        label: msg('AI may change tasks'),
        description: {
          on: msg('People can let an app or agent with a dedicated token change their tasks.'),
          off: msg('AI apps and agents can only read, whatever people choose.'),
        },
      },
      server: { label: msg('On this server') },
      mine: {
        label: msg('Changes to my tasks'),
        description: {
          on: msg('An assistant with a token for changes can edit your tasks; you can undo each one.'),
          ownerOff: msg('No effect yet: the server owner has not allowed assistants to make changes.'),
        },
      },
      url: { label: msg('Endpoint') },
      token: { label: msg('Token for an assistant'), description: msg('Creates an API token to paste into the assistant. Read-only is the safe default.') },
      // Device relay (mcp-device-relay): the trust model in plain words.
      relay: {
        label: msg('Answer AI connectors here'),
        description: msg('Lets connectors such as Claude.ai read and write your encrypted text through this device.'),
      },
      relayConfirm: { label: msg('Confirm changes first'), description: msg('Each change an AI connector asks for shows here before it is written.') },
      relayConfirmReads: { label: msg('Confirm reads first'), description: msg('Each request to read your text shows here before this device sends it.') },
      relayDevices: { label: msg('Devices that answer') },
      relayRecent: { label: msg('Recent requests'), description: msg('What this device answered, without the text.') },
      // OAuth clients (mcp-oauth): the one row that shows a new client's credentials.
      oauthClient: { label: msg('Client ID'), description: msg('The secret is shown only now, next to the client ID.') },
      oauthApps: { label: msg('OAuth apps'), description: msg('For apps like Gemini, ChatGPT or Claude that sign in with OAuth.') },
    },
    notices: { offline: msg('Offline: these settings live on the server; this is the last state fetched.') },
  },
  // What the person tells every AI app that connects (mcp-custom-instructions).
  'ai-instructions': {
    title: msg('Instructions for AI apps'),
    icon: 'bot',
    description: msg('Sent to every AI app and agent when it connects.'),
    learnMore: 'settings/assistants',
    notices: { encrypted: msg('Not end-to-end encrypted: the server stores this text as you write it.') },
  },

  // Settings → Data
  data: {
    title: msg('Your data'),
    icon: 'download',
    description: msg('Everything you see is stored on this device and on your server.'),
    learnMore: 'settings/data',
    rows: {
      export: { label: msg('Export'), description: msg('Everything you can see as one JSON file, including the Trash.') },
      readable: {
        label: msg('Readable copy'),
        description: { encrypted: msg('Decrypted on this device, for reading or a spreadsheet.'), plain: msg('Your tasks and notes for a spreadsheet.') },
      },
      attachments: {
        label: msg('Attachments'),
        description: { on: msg('Files may be up to {bytes} each.'), off: msg('Adding files is turned off on this server.') },
      },
      import: { label: msg('Import'), description: msg('An OpenTodo export, a CSV file or another app’s JSON export; open it with {kbd}.') },
      sync: { label: msg('Sync') },
      backups: { label: msg('Backups') },
    },
  },
  projects: {
    title: msg('Projects'),
    icon: 'folder',
    description: msg('Deleted items stay in the <a>Trash</a> until restored or purged.'),
    learnMore: 'settings/projects',
    rows: {
      auto: { label: msg('Archive automatically'), description: msg('Archive projects after 30 days without open tasks. Each device keeps its own setting.') },
      archived: { label: msg('Archived projects'), description: msg('Listed on the All projects page, where each can be restored.') },
      fields: { label: msg('Fields'), description: msg('Fields every project of yours has, in every workspace.') },
    },
  },

  // Settings → People
  users: {
    title: msg('Users'),
    icon: 'users',
    description: {
      owner: msg('Everyone with an account; you manage every account and choose admins.'),
      admin: msg('Everyone with an account; admins can deactivate, reset and delete members.'),
    },
    learnMore: 'settings/users',
    rows: { accounts: { label: msg('Accounts') } },
    notices: { offline: msg('Offline: user administration needs a connection; other accounts are not kept here.') },
  },
  members: {
    title: msg('Members'),
    icon: 'users',
    description: msg('Invite someone with a single-use link; sign-up stays closed.'),
    learnMore: 'settings/members',
    rows: { invitations: { label: msg('Invitations'), description: msg("Optionally bind a link to someone's email so only they can use it.") } },
    notices: { offline: msg('Offline: invitations live on the server; this is the last list fetched.') },
  },
  'mfa-policy': {
    title: msg('Two-factor policy'),
    icon: 'shield-check',
    description: msg('Who must use two-factor authentication. API tokens are never affected.'),
    learnMore: 'settings/access',
    rows: { policy: { label: msg('Policy for this server') } },
  },
  sso: {
    title: msg('Single sign-on'),
    icon: 'globe',
    description: msg('Sign in with an OpenID Connect provider you run; only that issuer is contacted.'),
    learnMore: 'settings/sso',
    rows: { status: { label: msg('Status') } },
    notices: { offline: msg('Offline: these settings are on the server and read-only until you reconnect.') },
  },
  'project-invite-policy': {
    title: msg('Project invite links'),
    icon: 'user-check',
    description: msg('Whether project links can also create accounts for new people.'),
    learnMore: 'settings/project-invites',
    rows: { members: { label: msg('Invite new people'), description: msg("Off: members' links only work for people who already have an account.") } },
    notices: { offline: msg('This setting is available when you are online.') },
  },

  // Settings → Server
  // Instance branding (instance-branding): the owner's name and logo.
  branding: {
    title: msg('Branding'),
    icon: 'palette',
    description: msg('Your own name and logo in the tab, the app icon, the sign-in screen and the sidebar.'),
    learnMore: 'settings/branding',
    rows: {
      name: { label: msg('Name'), description: msg('Shown in place of OpenTodo. Up to 40 characters; empty keeps OpenTodo.') },
      logo: { label: msg('Logo'), description: msg('A square PNG or JPEG of at least 192 pixels; the server renders every size.') },
      // The server's default theme and themes (theme-instance-default D4).
      defaultTheme: { label: msg('Default theme'), description: msg('People who never chose a theme see this one; their own choice always wins.') },
      serverThemes: { label: msg('Server themes'), description: msg('Everyone on this server can choose these, or customise a copy. Up to 20.') },
    },
    notices: { offline: msg('You are offline. These settings need a connection to the server.') },
  },
  backups: {
    title: msg('Backups'),
    icon: 'archive',
    description: msg('Scheduled copies of the whole server to a folder, S3 or WebDAV, restored here.'),
    learnMore: 'settings/backups',
    rows: {
      destination: { label: msg('Destination') },
      schedule: { label: msg('Schedule') },
      retention: { label: msg('Retention') },
      encryption: { label: msg('Encryption') },
    },
    notices: { offline: msg('Offline: backups run on the server; the status below is the last one fetched.') },
  },
  // Download a backup (backups "Download a backup from the browser"): the archive of a self-hosted server.
  'backup-download': {
    title: msg('Download a backup'),
    icon: 'download',
    description: msg('The whole server as it is now, in one file you can restore here or on another server.'),
    learnMore: 'settings/backups',
    rows: { archive: { label: msg('Server archive'), description: msg('Every account, task, note, file and setting, with all sign-in data. Keep it private.') } },
    notices: { offline: msg('You are offline. The download needs a connection to the server.') },
  },
  // Database storage (op-log-compaction D7): the database file and the notes compaction job.
  'database-storage': {
    title: msg('Database storage'),
    icon: 'layers',
    description: msg('Old note versions go after 30 days, and the space they took returns to the disk.'),
    learnMore: 'settings/backups',
    rows: {
      size: { label: msg('Database') },
      compaction: { label: msg('Last compacted') },
    },
    notices: {
      offline: msg('Database storage needs a connection to the server.'),
      noSpace: msg('Shrinking the file once needs {bytes} of free disk space; old versions still go.'),
      waiting: msg('The file is shrunk once, at a quiet moment; old versions already go.'),
    },
  },
  'attachments-settings': {
    title: msg('Attachments'),
    icon: 'paperclip',
    description: msg('Files on tasks and comments, stored under the data directory and backed up.'),
    learnMore: 'settings/attachments',
    rows: {
      allow: { label: msg('Allow attachments'), description: msg('When off, nobody can add files or links; existing ones stay and can still be opened.') },
      size: { label: msg('Size per file'), description: msg('Larger files are refused before they are sent.') },
      quota: { label: msg('Total per account'), description: msg('Removing a file frees its space at once.') },
    },
    notices: { offline: msg('You are offline. These settings need a connection to the server.') },
  },
  'outgoing-email': {
    title: msg('Outgoing email'),
    icon: 'send',
    description: msg('Lets this server mail password resets, confirmations and invitations.'),
    learnMore: 'settings/outgoing-email',
    keywords: ['smtp', 'mail', 'sender', 'email', 'forgot password'],
    rows: { server: { label: msg('Mail server'), description: msg('Not configured: nobody can reset a password or get an invitation by email.') } },
    notices: {
      offline: msg('Outgoing email settings need a connection to the server.'),
      plainRelay: msg('Messages travel unencrypted to the mail server; use it only for a relay on your network.'),
      noTls: msg('Without encryption, no sign-in can be used and messages travel in the clear.'),
    },
  },
  'server-archive': {
    title: msg('Download your data'),
    icon: 'upload',
    description: msg('The whole server as one archive, to restore into your own OpenTodo server.'),
    learnMore: 'settings/server',
    rows: { archive: { label: msg('Server archive'), description: msg('Keep it private: it holds every account’s sign-in data.') } },
    notices: { offline: msg('You are offline. The download needs a connection to the server.') },
  },
  audit: {
    title: msg('Audit log'),
    icon: 'scroll-text',
    description: msg('Sign-ins, tokens, invitations, exports and setting changes. Never task content.'),
    learnMore: 'settings/server',
    rows: {
      retention: { label: msg('Keep events for'), description: msg('Between 7 and 3650 days. Older events are deleted.') },
      addresses: { label: msg('Record client addresses (IP)'), description: msg('Off by default; turning it off erases every stored address.') },
    },
    notices: { offline: msg('You are offline. The {what} needs a connection and is not shown until you are back.') },
  },
  'audit-settings': {
    title: msg('Audit settings'),
    icon: 'settings',
    description: msg('How long the audit log keeps events, and whether it records addresses.'),
    learnMore: 'settings/server',
  },

  // The demo note at the top of a settings page (settings-navigation "Demo instance sections").
  demo: {
    learnMore: 'demo',
    notices: {
      restricted: {
        one: msg('Demo instance: {features} is disabled here.'),
        other: msg('Demo instance: {features} are disabled here.'),
      },
    },
  },
  // Settings → Workspaces (OpenSpec change workspaces).
  'workspaces-list': {
    title: msg('Your workspaces'),
    icon: 'layers',
    description: msg('Each workspace has its own projects, labels and views, and its own people.'),
  },
  'workspace-identity': { title: msg('Name and colour'), icon: 'palette' },
  // A workspace's own priority names (priority-names-per-workspace D3): personal, synced user_prefs.
  'workspace-priorities': {
    title: msg('Priorities'),
    icon: 'flag',
    description: msg('Your names for the levels in this workspace. Only you see them.'),
  },
  // The person's own look in a workspace (workspace-look D1); the title names the workspace.
  'workspace-look': { title: msg('Look per workspace'), icon: 'palette', description: msg('Only for you, on all your devices. What you leave as it is follows Appearance.') },
  'workspace-members': {
    title: msg('Members'),
    icon: 'users',
    description: {
      created: msg('Projects in this workspace can be shared with these people and their groups only.'),
      default: msg('Yours alone. Share its projects by email, or create a workspace for a team.'),
    },
  },
  'workspace-groups': {
    title: msg('Groups'),
    icon: 'users',
    description: msg('Share a project with a group in one step: everyone in it gets the group’s role.'),
  },
  'workspace-invites': {
    title: msg('Invite links'),
    icon: 'link',
    description: msg('A link adds whoever opens it. It works once and expires after the time you choose.'),
  },
  'workspace-danger': {
    title: msg('Danger zone'),
    icon: 'trash-2',
    rows: {
      transfer: { label: msg('Transfer'), description: msg('Make another member the owner; you become an admin.') },
      delete: { label: msg('Delete workspace'), description: msg('Possible once its projects are moved or deleted and its other members removed.') },
      leave: { label: msg('Leave workspace'), description: msg('You lose access to the projects shared with you here.') },
    },
  },
} as const satisfies Readonly<Record<string, CardCopyEntry>>

type Copy = typeof SETTINGS_COPY
export type SettingsCopyId = keyof Copy
type RowsOf<I extends SettingsCopyId> = Copy[I] extends { rows: infer R } ? keyof R & string : never
type NoticesOf<I extends SettingsCopyId> = Copy[I] extends { notices: infer N } ? keyof N & string : never

export interface CopyOptions {
  /** The named variant of a description that depends on state. */
  variant?: string
  values?: TValues
}

/** The source text of an entry, picking its variant. */
export function pickText(text: CopyText | undefined, variant: string | undefined, where: string): string | undefined {
  if (text === undefined || typeof text === 'string') return text
  const v = variant !== undefined ? text[variant] : undefined
  if (v === undefined) throw new Error(`settings copy ${where}: needs one of the variants ${Object.keys(text).join(', ')}`)
  return v
}

const entry = (id: SettingsCopyId): CardCopyEntry => SETTINGS_COPY[id]

/**
 * Which lines still show on the page (settings-see-and-try D4): a row's line on Features,
 * the About page's, a line that changes with state, the few that say what a choice costs
 * or where data goes, and a card's line where it leads a page the card is alone on.
 * Every other line stays in the table for the settings search (its matches and the line
 * under each result) but not on the page: the label, a choice's own words and the page's
 * scope say it.
 */
export const SHOWN_CARDS: ReadonlySet<string> = new Set(['features', 'about', 'about-news', 'about-support'])
export const SHOWN_LINES: ReadonlySet<string> = new Set([
  'profile.picture', 'session.device', 'session.everywhere', 'password', 'location-reminders',
  'workspace-danger.transfer', 'workspace-danger.delete', 'workspace-danger.leave',
  'e2ee', 'email-inbox.address', 'backup-download.archive', 'server-archive.archive', 'outgoing-email.server',
  'assistants.relay', 'assistants.relayConfirmReads', 'e2ee.routines',
  'iphone-push', 'iphone-push.relay',
  // Who wakes the iPhone and what they see (ios-push-relay, OT-1594).
  'notifications.applePush',
  // encrypted-reminder-titles: turning it on shows names an encrypted account keeps hidden.
  'notifications.shellEncryptedTitles',
  // A rule the label cannot carry.
  'date-time.dayStart', 'branding.name', 'branding.logo',
  // How to use it: the syntax, the drag, the shortcut.
  'quick-add.parse', 'capture.bookmarklet', 'data.import',
  // A value: the domain passkeys are tied to.
  'security.count',
])
export function lineShown(id: string, row?: string, text?: CopyText): boolean {
  if (SHOWN_CARDS.has(id) || (text !== undefined && typeof text !== 'string')) return true
  return SHOWN_LINES.has(row ? `${id}.${row}` : id)
}

/** A card's heading, line, Learn more and heading id, translated, to spread into SettingsSection. */
export function cardCopy(id: SettingsCopyId, opts: CopyOptions = {}): { title: string; icon?: string; description?: string; learnMore?: string; quiet?: true; headingId: string } {
  const e: CardCopyEntry = entry(id)
  const description = pickText(e.description, opts.variant, id)
  return {
    title: t(e.title ?? id),
    ...(e.icon ? { icon: e.icon } : {}),
    ...(description !== undefined ? { description: t(description, opts.values) } : {}),
    ...(e.learnMore ? { learnMore: e.learnMore } : {}),
    // The line still leads a page the card is alone on; under the card's own heading it goes.
    ...(lineShown(id, undefined, e.description) ? {} : { quiet: true }),
    headingId: `${id}-heading`,
  }
}

/** The icon of the card whose heading id is `anchor` ("mfa-heading"), for settings search results; undefined for a row anchor. */
export function cardIcon(anchor: string): string | undefined {
  if (!anchor.endsWith('-heading')) return undefined
  const e = (SETTINGS_COPY as Readonly<Record<string, CardCopyEntry>>)[anchor.slice(0, -'-heading'.length)]
  return e?.icon
}

/** A row's label and line, translated, to spread into SettingRow. */
export function rowCopy<I extends SettingsCopyId>(id: I, row: RowsOf<I>, opts: CopyOptions = {}): { label: string; description?: string } {
  const r = entry(id).rows?.[row]
  if (!r) throw new Error(`settings copy ${id}: no row ${row}`)
  const description = lineShown(id, row, r.description) ? pickText(r.description, opts.variant, `${id}.${row}`) : undefined
  return { label: t(r.label), ...(description !== undefined ? { description: t(description, opts.values) } : {}) }
}

/** A card's one-line notice, translated. */
export function noticeCopy<I extends SettingsCopyId>(id: I, key: NoticesOf<I>, opts: CopyOptions = {}): string {
  const n = entry(id).notices?.[key]
  const text = pickText(n, opts.variant, `${id}.notices.${key}`)
  if (text === undefined) throw new Error(`settings copy ${id}: no notice ${key}`)
  return t(text, opts.values)
}

/** Every entry of the table, flattened, for the copy lint: where, kind and the English text. */
export function copyEntries(): { where: string; kind: 'title' | 'label' | 'description' | 'option' | 'notice'; text: string }[] {
  const out: ReturnType<typeof copyEntries> = []
  const texts = (text: CopyText | undefined): [string, string][] =>
    text === undefined ? [] : typeof text === 'string' ? [['', text]] : Object.entries(text).map(([k, v]) => [`:${k}`, v])
  for (const [id, raw] of Object.entries(SETTINGS_COPY)) {
    const e = raw as CardCopyEntry
    if (e.title) out.push({ where: id, kind: 'title', text: e.title })
    for (const [k, v] of texts(e.description)) out.push({ where: `${id}${k}`, kind: 'description', text: v })
    for (const [row, r] of Object.entries(e.rows ?? {})) {
      out.push({ where: `${id}.${row}`, kind: 'label', text: r.label })
      for (const [k, v] of texts(r.description)) out.push({ where: `${id}.${row}${k}`, kind: 'description', text: v })
    }
    for (const [opt, o] of Object.entries(e.options ?? {})) {
      out.push({ where: `${id}.options.${opt}`, kind: 'label', text: o.label })
      out.push({ where: `${id}.options.${opt}`, kind: 'option', text: o.description })
    }
    for (const [key, n] of Object.entries(e.notices ?? {})) for (const [k, v] of texts(n)) out.push({ where: `${id}.notices.${key}${k}`, kind: 'notice', text: v })
  }
  return out
}
