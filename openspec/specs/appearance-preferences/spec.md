# appearance-preferences Specification

## Purpose
Lets each user choose how the web app looks, with a light, dark or system mode and one of a fixed set of accent themes, once for all of their devices, while colours that carry meaning stay the same.

## Requirements

### Requirement: Appearance preferences
Each user SHALL have these appearance preferences:
- mode: `system`, `light` or `dark`
- theme: `emerald`, `blue`, `indigo`, `violet`, `rose`, `orange`, `teal`, `graphite` or `custom` (the accent theme, applied to the OpenTodo themes, see `themes` "Accent themes apply to the OpenTodo themes")
- custom colour: a colour written `#rrggbb`, used when the theme is `custom` (see "Custom accent colour")
- light theme and dark theme: the theme of each side, empty for OpenTodo Light and OpenTodo Dark (see `themes` "Theme choice per light and dark side, synced")

Mode SHALL default to `system`, which follows the operating system's colour scheme. Theme SHALL default to `emerald`. The light and dark theme SHALL default to empty. A client SHALL treat an unknown or missing value as the default and SHALL keep the stored value unchanged; the theme `custom` with a missing or malformed custom colour SHALL read as `emerald`.

#### Scenario: New account
- **WHEN** a user who never opened the appearance settings opens the app on a device whose system is dark
- **THEN** the app is OpenTodo Dark with the emerald accent, exactly as before this change

#### Scenario: Unknown theme from a newer client
- **WHEN** a device receives a theme value it does not know
- **THEN** it shows the emerald theme and does not write any op

#### Scenario: Any mode with any theme
- **WHEN** the user picks the `violet` theme and the `dark` mode
- **THEN** the app is dark with the violet accent

#### Scenario: Custom without a colour
- **WHEN** a device receives the theme `custom` and no valid custom colour
- **THEN** it shows the emerald theme and does not write any op

#### Scenario: Older client
- **WHEN** a device with an app version before this change receives the theme `custom`, or a light or dark theme choice
- **THEN** it shows the emerald theme on OpenTodo's tokens, as for any value it does not know, and writes nothing

### Requirement: Appearance is personal, synced and offline
The appearance preferences SHALL be written as operations on the user's personal data, so that they apply on every device of that user and never on another user's. They SHALL be editable offline and take effect at once on the editing device. Concurrent edits SHALL converge per preference by last-writer-wins. A device MAY keep its own mode, accent and themes (see "Own colours on one device"); no other appearance preference SHALL have a per-device override unless its requirement says so.

#### Scenario: Change on one device
- **WHEN** the user picks the `blue` theme on a laptop and a phone later syncs
- **THEN** both devices show the blue accent, the phone without a reload

#### Scenario: Change offline
- **WHEN** the device is offline and the user sets the mode to `dark`
- **THEN** the device turns dark immediately, and the change reaches the other devices on the next sync

#### Scenario: Concurrent edits
- **WHEN** device A sets the theme to `teal` and device B sets it to `rose`, both offline, and both sync
- **THEN** every device ends with the value written with the greater timestamp, and a mode change made on either device in the meantime is kept

#### Scenario: Not shared with project members
- **WHEN** a user who shares a project with someone picks the `orange` theme
- **THEN** the other member's devices keep their own appearance

#### Scenario: Included in the export
- **WHEN** a user with the `indigo` theme downloads their JSON export and imports it into a new account
- **THEN** the export contains the mode and theme, and the new account shows the indigo theme

### Requirement: Mode decides light or dark
With mode `light` the app SHALL use the light values of every token, and with `dark` the dark values, whatever the operating system's colour scheme. With `system` it SHALL follow the operating system and switch when the system switches, without a reload.

#### Scenario: Dark app on a light system
- **WHEN** the system colour scheme is light and the user's mode is `dark`
- **THEN** every screen uses the dark token values

#### Scenario: System switches at sunset
- **WHEN** the mode is `system` and the operating system changes from light to dark while the app is open
- **THEN** the app turns dark without a reload

### Requirement: A theme changes only the accent
On the OpenTodo themes, an accent theme SHALL change the accent colours: primary actions, the focus ring, links, selection, the current navigation item and accent-tinted surfaces. It SHALL NOT change neutrals and surfaces, priority colours p1 to p4, status colours (success, warning, danger, info) or the rendering of stored project, label and view colours. No accent theme SHALL use a red accent. A full theme (`themes`) MAY change every semantic token, but SHALL keep each meaning: success, warning, danger and info stay told apart from each other and from the accent, priorities keep their order of emphasis, and stored project, label and view colours keep rendering through the theme's 12-hue palette.

#### Scenario: Completed task under another theme
- **WHEN** the theme is `blue` and a task is completed
- **THEN** primary buttons are blue and the completed check mark keeps the success colour

#### Scenario: Priority and project colours
- **WHEN** the user switches from `emerald` to `rose`
- **THEN** a p1 task's flag and a green project's dot look exactly as before the switch

#### Scenario: A green project under a palette
- **WHEN** a dark palette is active and a project stored with a green colour is shown
- **THEN** its dot uses that palette's green label hue, not OpenTodo's green, and the stored colour is unchanged

### Requirement: No flash of the wrong appearance
A device SHALL remember the last appearance it applied, including the resolved active themes, and SHALL apply it before the first frame of the app is drawn, so the app never briefly shows another mode, accent or theme on start. When the synced value differs, the app SHALL switch to it as soon as it is read, without a reload. Remembering the appearance on the device SHALL NOT write an op.

#### Scenario: Reopening a dark app
- **WHEN** a user whose mode is `dark` on a light system reopens the app
- **THEN** the first frame drawn is already dark

#### Scenario: First start on a new device
- **WHEN** the user signs in on a device that has never run the app
- **THEN** it starts with the defaults and switches to the user's synced appearance once their data has synced

#### Scenario: Reopening with a palette
- **WHEN** a user whose light theme is a light palette reopens the app in light mode
- **THEN** the first frame drawn is already in that palette

### Requirement: Browser and system bar colour follows the appearance
The colour the browser or operating system uses around the app (address bar, installed app's title bar, phone status bar) SHALL follow the appearance live: on the OpenTodo themes the accent in light mode and the dark canvas colour in dark mode, and on another theme that theme's bar colour (see `themes` "System bars follow the theme"), including when `system` mode switches. The install splash screen, which is fixed when the app is installed and the same for every user of the server, SHALL keep its neutral colour.

#### Scenario: Installed app on a phone
- **WHEN** the app is installed on a phone, the mode is `light` and the theme is `orange`
- **THEN** the status bar is the orange accent, and after switching the mode to `dark` it becomes the dark canvas colour without a reload

#### Scenario: Splash screen
- **WHEN** the installed app is launched
- **THEN** the splash screen shows the server's neutral colour, and the first frame after it uses the user's remembered appearance

### Requirement: Density preference
Each user SHALL have a density preference, `comfortable` (default) or `compact`, stored and synced like mode and theme as an additive preference, applied at once to task rows, group headers and the sidebar. Comfortable rows SHALL be 36 px and compact rows 32 px with a fine pointer. Below 768 px a phone list's task row with a one-line title and no line of facts SHALL be 48 px in Comfortable and 44 px in Compact, and grow by its title's second line and its line of facts only; its check, tick box, fold and end cell SHALL be as tall as that row. A client SHALL treat an unknown value as `comfortable` and keep the stored value unchanged. Touch targets SHALL stay 44 px on coarse pointers in both densities. This is presentation only: the preference is written offline like any other and converges by last-writer-wins.

#### Scenario: Compact on two devices
- **WHEN** the user picks Compact on a laptop
- **THEN** rows are 32 px tall there at once and on the user's tablet after sync, where touch targets remain 44 px

#### Scenario: A project on a phone
- **WHEN** a project with the tasks "Task 1", "Task 2" and "Task 3" is open on a 390 px phone in Comfortable
- **THEN** each row is 48 px tall and its check is a 48 px tall target

#### Scenario: Compact on a phone
- **WHEN** the user picks Compact and opens the Inbox on a 390 px phone
- **THEN** a row with a one-line title is 44 px tall, as in 1.0, and its check and its open control are each at least 44 px tall

### Requirement: Sidebar destinations preference
Each user SHALL have a synced list of promoted and hidden sidebar items stored in `sidebar_destinations`. Inbox stays always visible; any of the other five default-primary destinations (Today, Upcoming, Anytime, Calendar and Views) starts shown in the primary sidebar items and MAY be hidden, and any of the six More destinations (Completed, Updates, Trash, New view, Focus and Review) starts in More and MAY be promoted to the primary items. A hidden default-primary destination SHALL leave the primary items and appear in More instead, so it stays reachable. The bottom Schedule box (`SidebarSchedule`, shown while the Calendar feature is on) starts shown and MAY be hidden via `-schedule` in `sidebar_destinations`, removing it from the sidebar completely instead of only collapsing it. A promoted Review SHALL keep its due marker and tooltip (`weekly-review` "Rhythm markers") among the primary items, and SHALL be left out of the primary items and of the Appearance list while the workspace has the Reviews feature off, as Focus is with Focus off and Calendar is with Calendar off; the stored entry SHALL be kept. The default is empty (all six default-primary destinations and the Schedule box shown, none promoted, none hidden). Settings → Appearance SHALL offer one switch per optional destination (all except Inbox) and a Schedule switch while Calendar is on, in every "How you work" mode. Changes SHALL be written offline through the op log and converge by last-writer-wins on `sidebar_destinations`. A client SHALL ignore unknown entries and keep the stored value unchanged. An entry written before this version for a place that is no longer a destination (Loop home, Next, Anytime, Waiting, Someday, Assigned to me, Habits) SHALL be ignored the same way and kept; Anytime is a default-primary destination, Habits is a sidebar space (`app-shell` "Sidebar spaces"), and a promoted Waiting, Someday or Assigned to me SHALL be shown in the Favourites group as a pinned built-in view (`custom-views` "Built-in views") until it is unpinned, which removes that entry from the list.

#### Scenario: Promote Someday
- **WHEN** the user opens Settings → Appearance after this change
- **THEN** Someday has no switch, since it is a built-in view pinned from the Views page, and turning on Completed lists Completed after Views in the primary items on every device after sync

#### Scenario: Older client
- **WHEN** a client that predates this change receives a promotion list containing `trash`
- **THEN** it shows Trash as before and keeps the stored value unchanged

#### Scenario: Open Loops first
- **WHEN** a user in `first` mode opens Settings → Appearance
- **THEN** the destination switches work as in every other mode, and no sentence says that the method arranges the sidebar

#### Scenario: Companion promotes Next
- **WHEN** a user's stored list holds `next` from an earlier version
- **THEN** no Next destination is shown, Anytime is among the six primary destinations, and the stored value is kept unchanged

#### Scenario: A promoted Someday from before
- **WHEN** a user's stored list is `next,someday` from an earlier version
- **THEN** the sidebar shows the six primary destinations, Someday is in the Favourites group, nothing is written, and unpinning Someday writes the list `next`

#### Scenario: Promote Focus
- **WHEN** the user turns on Focus in Settings → Appearance
- **THEN** Focus is listed among the primary items on every device after sync, and a client that predates this change ignores the `focus` entry and keeps the stored value unchanged

#### Scenario: A promoted Habits from before
- **WHEN** a user's stored list is `focus,habits` from an earlier version
- **THEN** Focus is among the primary items, Habits is not, Appearance has no Habits switch, the Habits space is in the switch, and nothing is written; a client that predates this change still shows Habits promoted

#### Scenario: Promote Review
- **WHEN** the user turns on Review in Settings → Appearance while a weekly review is due
- **THEN** Review is listed among the primary items with its due dot on every device after sync, More no longer lists it, and a client that predates this change ignores the `review` entry and keeps the stored value unchanged

#### Scenario: Reviews off
- **WHEN** Review is promoted and the workspace turns the Reviews feature off
- **THEN** Review is neither among the primary items nor in the Appearance list, and the stored promotion is kept for when Reviews is on again

#### Scenario: Hide Anytime, Views and the Schedule box
- **WHEN** the user turns off Anytime, Views and Schedule in Settings → Appearance → Sidebar
- **THEN** Anytime and Views leave the primary sidebar items and appear in More, the bottom Schedule box is removed from the sidebar, and turning any of them back on restores it on this device at once and on the user's other devices after sync

#### Scenario: Hide offline and converge
- **WHEN** device A hides Anytime while offline and device B later syncs
- **THEN** device A hides Anytime immediately through the outbox and device B hides Anytime after sync without a reload; concurrent edits to `sidebar_destinations` converge by last-writer-wins

#### Scenario: Older client receives a hidden destination
- **WHEN** a client that predates this change receives `-anytime` in `sidebar_destinations`
- **THEN** it ignores `-anytime`, keeps showing Anytime as before, and keeps `-anytime` in the stored value unchanged

### Requirement: Favourites preference
Each user SHALL have a synced, ordered list of favourites, each an entry naming a kind (project, label, saved filter or standalone note) and an id, stored and synced like the promoted destinations as an additive preference; the default is empty. A client SHALL ignore entries of an unknown kind or whose item is missing, archived or deleted, and keep the stored value unchanged. A saved filter whose own pinned flag is set SHALL be treated as a favourite even when the list does not name it, after the listed entries.

#### Scenario: Pin on two devices
- **WHEN** the user pins a project on a laptop
- **THEN** the project is in Favourites there at once and on the user's phone after sync, in the same position

#### Scenario: Unknown kind from a newer device
- **WHEN** a device receives a favourites list containing an entry of a kind it does not know
- **THEN** it shows the entries it knows, keeps the stored value unchanged, and a later write from this device preserves the unknown entry

#### Scenario: Filter pinned on an older device
- **WHEN** an older device sets a saved filter's pinned flag without writing the favourites list
- **THEN** devices with this change list the filter in Favourites after the listed entries, and unpinning it on a new device clears the flag and removes it from the list

#### Scenario: Concurrent pins converge
- **WHEN** two devices pin different projects while offline and then sync
- **THEN** both devices show the same Favourites group, the later write's order winning for the list and no project duplicated

#### Scenario: Pinned note on a 1.0 device
- **WHEN** a 1.0 device receives a favourites list holding a pinned note and then pins a project
- **THEN** the list it writes still holds the note entry, and devices with this change keep showing the note as pinned

### Requirement: Retired row detail preference
The `row_detail` field of the user's appearance preferences SHALL remain in the operation schema and the client defaults as a retired field: it is accepted, stored, synced and exported exactly as before, converges by last-writer-wins on the field, and SHALL have no effect on how rows render. No client SHALL write it, and no client SHALL remove or rename it; an older client that still writes `detailed` SHALL cause no change on a current client.

#### Scenario: Older client writes Detailed
- **WHEN** a device running the previous version picks Detailed and syncs
- **THEN** the current devices receive the op, keep the value, and keep rendering the one row

#### Scenario: Export round-trip
- **WHEN** a user whose stored `row_detail` is `detailed` exports and imports into a new account
- **THEN** the value travels in the export and is stored, and the rows are unchanged

#### Scenario: Nothing is written
- **WHEN** a user opens Settings → Appearance and changes the density
- **THEN** one op for `density` is queued and none for `row_detail`

### Requirement: Haptic feedback preference
Each user SHALL have a `haptics` preference, `on` or `off`, defaulting to `on`, synced like the other appearance preferences as an additive field and editable offline, converging by last-writer-wins. With it on, a device that can vibrate SHALL give a short tick (at most 15 ms) when a task is completed, when a task is created, and when a long press lifts a task for dragging; with it off, or on a device that cannot vibrate, nothing SHALL vibrate. A tick SHALL mark a deliberate moment and SHALL NOT fire on an ordinary tap such as opening or scrolling, so the feedback stays meaningful. The switch SHALL appear in Settings → Appearance only on devices that can vibrate; a client that receives an unknown value SHALL treat it as `on` and keep the stored value.

#### Scenario: Complete on a phone
- **WHEN** the preference is on and the user completes a task on a phone whose browser supports vibration
- **THEN** the device ticks once as the check mark fills, and does not tick again when the row leaves

#### Scenario: Create on a phone
- **WHEN** the preference is on and the user adds a task with quick add on a phone that can vibrate
- **THEN** the device ticks once as the task is created, and does not tick again while typing

#### Scenario: An ordinary tap does not tick
- **WHEN** the preference is on and the user taps a row to open a task
- **THEN** the device does not tick, since opening is not one of the deliberate moments

#### Scenario: Turned off on one device
- **WHEN** the user turns haptics off on their phone while offline and later opens a tablet
- **THEN** the phone stops ticking at once, the preference syncs when online, and the tablet stops ticking too

#### Scenario: Desktop hides the switch
- **WHEN** the user opens Settings → Appearance in a desktop browser without vibration support
- **THEN** no haptics row is shown and nothing is written to the preference

#### Scenario: Older device
- **WHEN** a device with an app version before this preference receives the field
- **THEN** it ignores the field and keeps syncing as before

### Requirement: Task opening preference
Each user SHALL have a preference for how a task opens from a list, `panel` (the default), `page` or `dialog`, stored as the additive field `task_open` of the user's preferences. It SHALL be written as an operation on the user's personal data like mode and theme, so it applies on every device of that user and never on another user's. It SHALL be editable offline and take effect at once on the editing device, and concurrent edits SHALL converge by last-writer-wins. A client SHALL treat an empty value as `panel` and an unknown value as `page`, and keep the stored value unchanged. `panel` opens tasks in the side panel of `web-app` "Task details in a side panel", on screens at least 1024 px wide only, and `dialog` opens them in the centred dialog of `web-app` "Task details in a dialog", on screens at least 1024 px wide only; on a narrower screen the preference has no effect.

Settings → Appearance → Task details SHALL offer it as "Open tasks" with the choices "In a side panel", "As a page" and "In a dialog", saying that the panel and the dialog need a window at least 1024 px wide and that the choice applies on all the user's devices. Searching settings for "side panel" or "open tasks" SHALL find the row.

#### Scenario: New account
- **WHEN** a user who never changed the preference opens a task in Today on a 1280 px wide screen
- **THEN** the task opens in the side panel beside Today, and on a 390 px phone it opens as its page

#### Scenario: Choose the side panel on two devices
- **WHEN** the user picks "In a side panel" on a desktop and the user's laptop syncs later
- **THEN** both open tasks in the side panel, the laptop without a reload, and the user's phone still opens them as pages

#### Scenario: Choose the dialog
- **WHEN** the user picks "In a dialog" and opens a task from Upcoming on a 1280 px wide screen
- **THEN** the task opens in a centred dialog over Upcoming, and the user's phone still opens tasks as pages

#### Scenario: Choose offline
- **WHEN** the device is offline and the user picks "In a side panel"
- **THEN** the next task opened shows in the panel at once, and the choice reaches the other devices on the next sync

#### Scenario: Unknown value from a newer client
- **WHEN** a device receives a `task_open` value it does not know
- **THEN** it opens tasks as pages and writes no operation

#### Scenario: Older device
- **WHEN** a device with an app version before this preference receives the field
- **THEN** it ignores the field and keeps opening tasks as before

### Requirement: Appearance in Settings
Settings → Appearance SHALL be its own section offering a mode control, the theme choice (one list of theme cards for the current side when the mode is `light` or `dark`, and two labelled lists, Light and Dark, when it is `system`; each card names the theme, previews its canvas, surface, text, accent and label hues, and credits its author), one tile per accent theme followed by a Custom tile that opens the custom colour picker (a horizontal row of swatches below 640 px; shown as coming from the theme when the current side's theme is not an OpenTodo theme), the density choice, the task rows choice (One line or Detailed, see `row-layouts` "Where the row layout is chosen"), the haptic feedback switch on devices that can vibrate, and the sidebar destination switches. Each tile SHALL preview its theme's accent on the current mode and name the theme in text. A choice SHALL apply at once, without a reload. Every control SHALL be operable by keyboard alone, and the current mode, theme of each side, accent theme (for the custom theme, "Custom" and its colour), density, task rows and haptics state SHALL be announced to assistive technology. The section SHALL NOT offer the retired row detail choice (Calm or Detailed, `row_detail`).

#### Scenario: Pick a theme by keyboard
- **WHEN** the user tabs to the theme tiles, moves with the arrow keys to `teal` and presses Enter or Space
- **THEN** the app switches to the teal accent at once and the teal tile is marked as selected

#### Scenario: Previews follow the mode
- **WHEN** the user switches the mode from `light` to `dark` in the panel
- **THEN** the app and every tile preview turn dark at once

#### Scenario: Swatches on a phone
- **WHEN** the user opens Appearance on a 390 px screen
- **THEN** the eight themes are a single scrollable row of named swatches, not a grid of cards

#### Scenario: Task rows after Density
- **WHEN** the user tabs through Settings → Appearance after Density
- **THEN** the next control is the Task rows choice, One line or Detailed, and choosing Detailed writes one op for `row_layout` and none for `row_detail`

#### Scenario: Custom tile on a phone
- **WHEN** the user opens Appearance on a 390 px screen
- **THEN** the Custom swatch ends the scrollable row after the eight themes, and tapping it opens the colour picker as a bottom sheet

#### Scenario: Two sides under system
- **WHEN** the mode is `system` and the user opens Appearance
- **THEN** the theme choice shows a Light list and a Dark list, each announced with its name and selected theme, and choosing a card in the Dark list writes one op for the dark side only

### Requirement: Sidebar counts preference
Each user SHALL have a synced sidebar counts preference: "Inbox and Today" (the default) or "Every list", offered in Settings → Appearance with a short description of each. It decides which sidebar rows show their count at rest (`app-shell` "Sidebar structure"). Counts are always computed on the device from local rows and are never stored, so they are correct offline and follow every sync. The preference is an additive field of the user's preferences row: written offline through the outbox, converging by last-writer-wins, included in the export. An unknown value reads as the default and is kept unchanged.

#### Scenario: Turn every count on
- **WHEN** the user chooses "Every list" in Settings → Appearance on the laptop
- **THEN** the laptop's sidebar shows the counts of projects, labels and views at once, and the phone does after sync

#### Scenario: Default
- **WHEN** a user who never changed the preference opens Settings → Appearance
- **THEN** "Inbox and Today" is selected and the sidebar shows numbers only on Inbox, Today and collapsed group headers

#### Scenario: Offline
- **WHEN** the device is offline and the user switches to "Every list"
- **THEN** the counts show at once from local data and the choice reaches the other devices when the network returns

#### Scenario: Unknown value
- **WHEN** a newer client stores a value this client does not know
- **THEN** this client shows the default and keeps the stored value unchanged

### Requirement: Primary destination order
Each user SHALL have a synced order of the primary sidebar destinations. Settings → Appearance SHALL list every destination that can be primary in that order: Inbox (always visible), Today, Upcoming, Anytime, Calendar, Views, Completed, Updates, Trash, New view, Focus and Review, with a switch on every destination except Inbox to show or hide it among the primary items. Each row SHALL have a drag handle and Move up and Move down in its menu, and Alt+↑ and Alt+↓ SHALL move the focused row.

The sidebar SHALL list the primary destinations that are shown in this order:
- destinations missing from it follow in the default order;
- ids a client does not know, and ids of places that are no longer destinations, are ignored and kept.

The order is an additive field of the user's preferences row, separate from the promotion and hide list: written offline through the outbox, converging by last-writer-wins on the whole order, and included in the export. It SHALL apply in every "How you work" mode. Unless the person chose the tab bar's places ("Tab bar places"), on a phone the tab bar lists Inbox, Today and Upcoming in this order, then Projects. The drawer lists the primary destinations in the stored order and does not repeat those the bar holds. The bar reads the stored order from the local preferences row, so it is right offline and follows a reorder from another device after sync.

#### Scenario: Move Today first
- **WHEN** the user moves Today above Inbox with Move up in Settings → Appearance
- **THEN** the sidebar lists Today, Inbox, Upcoming, Anytime, Calendar, Views on this device at once and on the user's other devices after sync

#### Scenario: Phone tab bar follows the order
- **WHEN** the user moved Today above Inbox and opens the app on a 390 px phone
- **THEN** the tab bar shows Today, Inbox, Upcoming and Projects, and the drawer lists Anytime, Calendar and Views without repeating those three

#### Scenario: Keyboard
- **WHEN** focus is on the Calendar row of the list and the user presses Alt+↑ twice
- **THEN** Calendar moves above Anytime and Upcoming, the change is announced, and focus stays on the Calendar row

#### Scenario: Newly promoted destination
- **WHEN** the stored order holds `today,inbox,upcoming,anytime,calendar,views` and the user promotes Completed
- **THEN** Completed is listed last among the primary destinations, and can then be moved

#### Scenario: Order from before
- **WHEN** the stored order is `today,inbox,someday,upcoming,calendar` from an earlier version
- **THEN** the sidebar lists Today, Inbox, Upcoming, Calendar, Anytime, Views, and the stored order is unchanged

#### Scenario: Concurrent reorders
- **WHEN** the laptop moves Calendar first and the phone moves Upcoming first, both offline, then both sync
- **THEN** every device shows the order written last, whole

#### Scenario: Older client
- **WHEN** a client that predates this change syncs a stored order
- **THEN** it shows its default order and keeps the field unchanged, and a later promotion from that client does not remove it

#### Scenario: Optional destinations have switches in Settings
- **WHEN** the user opens Settings → Appearance → Layout
- **THEN** Inbox has no hide switch, Today, Upcoming, Anytime, Calendar and Views have switches on by default, the six More destinations have switches off by default, and Schedule has a switch on by default while Calendar is on

### Requirement: Custom accent colour
The user SHALL be able to pick one colour as their accent from the Custom tile of Settings › Appearance, in a picker that offers curated swatches as a keyboard-operable radio group and a field for a hex colour (`rgb` or `rrggbb`, with or without `#`, stored as lowercase `#rrggbb`), with no native colour input. The picker SHALL preview the result in light and in dark (a primary button, a link, a selected row and a soft chip) while the user chooses, without writing anything. Picking a swatch, or committing a valid hex with Enter or by leaving the field, SHALL write the theme `custom` and the custom colour in one batch and apply at once; an invalid hex SHALL show an inline error and write nothing. Choosing a built-in theme afterwards SHALL keep the stored custom colour, and the Custom tile SHALL show it. The device SHALL derive from the picked colour the light accent, the dark-mode accent text, the text colour on the accent (white) and, when needed, a dark-mode button value, keeping the picked hue and moving only its lightness (and its chroma to stay displayable) until every contrast pair the design system measures for an accent passes in both modes. It SHALL also keep the accent at least as far from the danger and priority-1 colours as the built-in Rose theme is, turning the hue away by the least amount when needed. When the colour was adjusted, the picker SHALL say so and show the picked and the used colour together. The derivation SHALL be deterministic, so every device of the user shows the same accent from the same stored colour, and SHALL run on the device only. The theme SHALL change only the accent, as every theme does; under the high-contrast presentation the accent SHALL be that presentation's black or white, as for every theme.

#### Scenario: Pick a brand colour
- **WHEN** the user opens the Custom tile, types `#1f6feb` in the hex field and presses Enter
- **THEN** the app's buttons, links, focus ring and selection use the derived blue at once in the current mode, the tile shows it, and the other devices switch after sync

#### Scenario: Pale colour adjusted for contrast
- **WHEN** the user picks `#ffe066`, a pale yellow
- **THEN** the light-mode accent is a darker yellow of the same hue on which white text reaches 4.5:1, the dark-mode accent text is a light yellow that reaches 4.5:1 on the dark surfaces, and the picker reads "Adjusted for contrast" with both colours shown

#### Scenario: A red pick is turned away from the error red
- **WHEN** the user picks `#d93025`
- **THEN** the accent's hue is turned away from the danger colour until it is at least as far from it as the Rose theme is, and the picker says the colour was turned away from the colour for errors

#### Scenario: Keep the colour while trying a theme
- **WHEN** the user with a custom colour chooses Teal and later chooses Custom again
- **THEN** the previous custom colour is applied at once and the picker opens with it selected, since it was never cleared

#### Scenario: Picker by keyboard
- **WHEN** the user tabs to the Custom tile, presses Enter, moves through the swatches with the arrow keys and presses Space
- **THEN** the chosen swatch is applied, it is announced as selected, and Escape closes the picker with focus back on the Custom tile

#### Scenario: Offline and concurrent
- **WHEN** device A picks a custom colour and device B picks Blue, both offline, and both sync
- **THEN** both devices show the theme written with the greater timestamp, and A's custom colour stays stored either way

#### Scenario: High contrast
- **WHEN** the theme is `custom` and the high-contrast presentation is on
- **THEN** the accent is pure black in light mode and pure white in dark mode, exactly as for a built-in theme

### Requirement: Custom accent in the first frame and the bar
A device SHALL remember the derived values of the custom accent with the rest of the last applied appearance and SHALL apply them before the first frame, without running the derivation and without writing an op. The browser and system bar colour SHALL be the derived light accent in light mode and the dark canvas colour in dark mode, following `system` mode live; the install splash screen and the instance's icons SHALL keep their neutral colours whatever the user's accent.

#### Scenario: Reopen with a custom accent
- **WHEN** a user with a custom accent and mode `light` reopens the installed app
- **THEN** the first frame is drawn in the custom accent and the status bar is the derived light accent

#### Scenario: Export and import
- **WHEN** a user with a custom accent downloads their JSON export and imports it into a new account
- **THEN** the export holds the theme `custom` and the custom colour, and the new account shows the same accent

### Requirement: Full task titles preference
Each user SHALL have a full task titles preference, off by default, stored as the additive field `full_titles` of the user's preferences (`"on"`, else off). It SHALL be written as an operation on the user's personal data like the density, so it is editable offline, applies at once on the editing device, reaches the user's other devices with sync and converges by last-writer-wins. A client SHALL treat an empty or unknown value as off and keep the stored value unchanged.

While it is on, every task title in list rows (in both row layouts), on board cards and in Today, the app's native lists included, SHALL be shown in full, wrapped onto as many lines as it takes, at every width, instead of ending with an ellipsis after two lines; the phone row's end cell SHALL stay on the title's first line, as it does with the preference off. The calendar's compact rows and other one-line mentions of a task keep their shapes. A long list SHALL keep its scroll height close to the real one with the taller rows, so End and the scroll bar reach the last task.

Settings → Appearance SHALL offer it as the switch "Show full task titles" after the task rows choice, announced with its state to assistive technology. Searching settings for "full task titles", "truncate" or "wrap" SHALL find it.

#### Scenario: Turn it on
- **WHEN** a user turns on Show full task titles and opens a project whose task has a title of four lines' length on a 390 px phone
- **THEN** the row shows the whole title on four lines, with its date beside the first line, and no ellipsis

#### Scenario: Board and Today
- **WHEN** the preference is on and the same task is shown as a board card and in Today on a desktop
- **THEN** the card and the Today row show the whole title, wrapped

#### Scenario: Off by default
- **WHEN** a user who never changed the preference opens the same project
- **THEN** the title ends with an ellipsis after two lines on the phone and on a desktop, and resting the pointer on it shows the whole title

#### Scenario: Offline on two devices
- **WHEN** the user turns the preference on while offline on a phone and the laptop syncs later
- **THEN** the phone shows full titles at once and the laptop shows them after sync without a reload

#### Scenario: A long project
- **WHEN** the preference is on and the user presses End in a project of 2,000 tasks
- **THEN** the list scrolls to its last task

#### Scenario: Unknown value from a newer client
- **WHEN** a device receives a `full_titles` value it does not know
- **THEN** it shows titles cut as by default and writes no operation

#### Scenario: Older device
- **WHEN** a device with an app version before this preference receives the field
- **THEN** it ignores the field and keeps syncing as before

#### Scenario: Native screens
- **WHEN** the preference is on and the iPhone or Android app draws Today, Upcoming, the Inbox or a project with its native screens
- **THEN** each row shows the whole title, wrapped, as the web row does, and an app version older than this change keeps two lines

### Requirement: Text size per device
Settings → Appearance SHALL offer **Text size** with Default, Large, Larger and Largest. It SHALL scale all of the app's type, and the spacing sized with it, by setting the root font size (Large 112.5 %, Larger 125 %, Largest 150 %), so rows, sheets, the editor and the calendar reflow and wrap rather than being zoomed. Default SHALL be the device's own text size: in the iPhone app the Dynamic Type size, in the Android app the system font scale, each clamped to 85–200 %, and in a browser the browser's text size. The choice SHALL be kept on this device only, never synced, exported or cleared at sign-out, applied before the first frame is drawn, and kept separate from the theme's list text size. It SHALL work offline and write no op, so there is nothing to converge. On a touch screen fields SHALL stay at least 16 px and grow with the text size. At Largest at 360 px task rows, sheets and the tab bar SHALL keep their controls inside the viewport without overlap. At every text size and in every language, a tab's name too long for its tab SHALL wrap at a space to at most two lines without making the tab bar taller, and a word that does not fit SHALL end in an ellipsis inside the tab; a name SHALL NOT run into its neighbours.

#### Scenario: Larger text on a phone
- **WHEN** a person picks Largest on their phone
- **THEN** task text, headings and buttons are 1.5 times as large at once, long titles wrap, and their laptop keeps its size

#### Scenario: The iPhone follows Dynamic Type
- **WHEN** the text size is Default in the iPhone app and the person raises Dynamic Type in iOS Settings
- **THEN** the app's text grows when it is shown again, without a reload

#### Scenario: An explicit step overrides the phone
- **WHEN** the Android system font scale is 130 % and the person picks Large
- **THEN** the app uses 112.5 %

#### Scenario: No flash on start
- **WHEN** a person with Larger reopens the app
- **THEN** the first frame drawn is already at Larger

#### Scenario: Offline and unknown values
- **WHEN** the device is offline, or holds a text size value it does not know
- **THEN** a change applies at once without an op, and an unknown value reads as Default

#### Scenario: Tab names stay in their tabs
- **WHEN** the text size is Largest on a 360 px phone and "Upcoming" is wider than its tab
- **THEN** it ends in an ellipsis inside the Upcoming tab and the next tab's name stays clear of it

#### Scenario: A long name wraps at a space
- **WHEN** the interface is in French on a 360 px phone at the default text size
- **THEN** "Boîte de réception" wraps to two lines inside the Inbox tab, a word too long for the tab ends in an ellipsis, and the tab bar is as tall as in English, where every name shows whole on one line

### Requirement: Background picture per device
Settings → Appearance SHALL offer a Background picture row. The person SHALL be able to choose a picture file or one of the pictures that come with OpenTodo, change it and remove it, and with a picture kept choose Off, Veil or Header; without one the mode SHALL be Off. The picture SHALL be redrawn on the device as a JPEG of at most 1600 px on its longest side, kept in device storage, and SHALL NOT be synced, uploaded or exported; a picture that comes with OpenTodo SHALL be fetched only from the person's own server, and no picture SHALL be requested from anywhere else. A file that is not a raster picture, an SVG, or a file over 15 MB SHALL be refused with a message and change nothing; a picture device storage refuses SHALL leave the kept one as it was. The picture's strength SHALL be fixed.

#### Scenario: Choosing the first picture
- **WHEN** the person chooses a JPEG in the Background picture row with no picture kept
- **THEN** the picture is kept on the device and the mode is Header

#### Scenario: Veil
- **WHEN** the mode is Veil
- **THEN** the picture is shown blurred behind the whole app under a veil of the theme's colours, and a drawer keeps its solid surface

#### Scenario: Header
- **WHEN** the mode is Header
- **THEN** the head of Today and Upcoming shows the picture under a dark scrim with its text in white, and no other page shows it

#### Scenario: A file that is not a picture
- **WHEN** the person chooses a text file or an SVG
- **THEN** the row shows a message, and the kept picture and the mode stay as they were

#### Scenario: Removing the picture
- **WHEN** the person removes the picture
- **THEN** it is deleted from the device and the mode is Off

#### Scenario: Choosing a picture that comes with OpenTodo
- **WHEN** the person taps the Dunes tile with no picture kept
- **THEN** the picture is fetched from their server, redrawn and kept on the device, its tile is marked, and the mode is Header

#### Scenario: A picture that cannot be fetched
- **WHEN** the person taps a tile while the server cannot be reached
- **THEN** the row says the picture could not be loaded, and the kept picture and the mode stay as they were

#### Scenario: Back to one's own
- **WHEN** a picture that comes with OpenTodo is kept and the person chooses a file of their own
- **THEN** the file replaces it and the tile for one's own picture is marked

### Requirement: Tab bar places
Each user SHALL be able to choose the four places of the phone's tab bar, in order, in Settings → Appearance → Layout under **Tab bar**, shown on a phone, on a touch tablet and in the native frame. Each of the four rows SHALL offer Inbox, Today, Upcoming, Anytime, Calendar, Projects, Notes and Habits (each of the last three only while its feature is on in the current workspace), Search, the person's saved views and their open projects; choosing a place another row holds SHALL swap the two. Each row SHALL have Move up and Move down, and **Reset** SHALL return to the default once the bar differs from it. The tab bar, the touch tablet's rail and the native frames SHALL show the chosen places in that order. Search is not a screen: its tab SHALL open the search palette and is never the current tab, and the touch tablet's rail, which has its own Search button, SHALL leave it out.

The choice is an additive field of the user's preferences row: written offline through the outbox, converging by last-writer-wins on the whole list, and included in the export. Without a stored choice the bar SHALL be the default of "Phone navigation". On read, a stored place that is unknown, repeated, a saved view or project that no longer exists or is archived, or a feature that is off SHALL be shown as the first default place the bar does not hold, and the stored value SHALL stay unchanged. The bar reads the choice from the local preferences row, so it is right offline and follows a change from another device after sync.

#### Scenario: Calendar instead of Upcoming
- **WHEN** the person chooses Calendar in the third row of Tab bar on a phone
- **THEN** the tab bar shows Inbox, Today, Calendar and Projects at once on this phone, and on their other phones after sync

#### Scenario: Swap two places
- **WHEN** the bar is Inbox, Today, Upcoming, Projects and the person chooses Projects in the first row
- **THEN** the bar is Projects, Today, Upcoming, Inbox

#### Scenario: Move a place
- **WHEN** the person uses Move up on the Today row
- **THEN** Today and Inbox change places in the list and in the bar

#### Scenario: A deleted view
- **WHEN** the saved view in the bar's fourth place is deleted on another device and the change syncs
- **THEN** the fourth tab becomes Projects, and when the view is restored from the Trash it comes back

#### Scenario: Calendar turned off
- **WHEN** Calendar is in the bar and the workspace turns the calendar feature off
- **THEN** the bar shows the first default place it does not hold instead, and the stored choice is unchanged

#### Scenario: Reset
- **WHEN** the person taps Reset under Tab bar
- **THEN** the stored choice is cleared and the bar follows the destination order again

#### Scenario: Not on a desktop
- **WHEN** Settings → Appearance → Layout is open with a mouse at 1280 px
- **THEN** there is no Tab bar section

#### Scenario: Older client
- **WHEN** a client that predates this change syncs a stored choice
- **THEN** it shows its own bar and keeps the field unchanged

#### Scenario: Search in the bar
- **WHEN** the person chooses Search in the fourth row of Tab bar on a phone and taps that tab
- **THEN** the search palette opens over the current screen, and the tab is not marked as current

### Requirement: Task fields preference
Each user SHALL be able to lay out the fields of a task in Settings → Appearance → Layout → Task details under **Fields**: Do, Time sector, Start, Deadline, Reminder, Repeat, Priority, Estimate, Energy, Assignee, Blocked by, Location, Labels, Project, Section and Parent task, in the person's order, each **Always**, **If set** or **Hidden**. Each row SHALL have a drag handle that Alt+↑ and Alt+↓ move, announcing the new position, and Move up and Move down in its menu; **Reset** SHALL return to the default once the layout differs from it. Every field SHALL be listed whatever features the current workspace has on. The default SHALL be Do, Reminder and Project Always and every other field If set, in the order above. The side panel, the task page and the phone's task page SHALL follow the layout (see `web-app` "Task facts: what is set, and Add", "Task panel facets" and `phone-ui` "What a task could have, in one Add row").

The layout is an additive field of the user's preferences row, a setting and never content: written offline through the outbox, converging by last-writer-wins on the whole layout, and included in the export. Without a stored layout every surface SHALL show what it shows by default. On read, a stored field that is unknown or repeated SHALL be ignored and kept, and a field the stored layout lacks SHALL follow the listed ones in the default order with its default mode. The surfaces read the layout from the local preferences row, so it is right offline and follows a change from another device after sync.

#### Scenario: Always show the dates
- **WHEN** the person sets Start, Do, Deadline and Labels to Always, Reminder and Project to If set, and moves the four to the top of Fields
- **THEN** every task they may change shows those four in that order, each in a quiet tone with its action while empty ("Set a start"), at once on this device and on their other devices after sync

#### Scenario: Hide a field
- **WHEN** the person sets Energy to Hidden
- **THEN** Add no longer offers Energy on any task, and a task that has an energy level still shows it

#### Scenario: Move a field
- **WHEN** focus is on the Deadline row's handle and the person presses Alt+↑
- **THEN** Deadline moves one place up, the new position is announced, and the tasks show it in that place

#### Scenario: Reset
- **WHEN** the person chooses Reset under Fields
- **THEN** the stored layout is cleared and every surface shows its default again

#### Scenario: Offline
- **WHEN** the person changes Fields while offline
- **THEN** the task surfaces follow it at once, and the change syncs when the device is back online

#### Scenario: Older client
- **WHEN** a client that predates this change syncs a stored layout
- **THEN** it shows its own layout and keeps the field unchanged

### Requirement: API clients read the favourites
`GET /api/v1/me` SHALL carry `favourites`, the account's stored favourites as a list of `kind:id` entries in the user's order, each entry once, and an empty list when there are none. Entries of an unknown kind or whose item is missing, archived or deleted SHALL be included as stored, so the client decides what it can show. The field is read-only here; the preference is written through sync like every preference. A token limited to chosen workspaces SHALL NOT receive the field, since an entry can name an item outside them.

#### Scenario: Pinned items
- **WHEN** the user pinned a project and then a label on any device and a REST client calls `GET /api/v1/me`
- **THEN** the answer carries `favourites` with the project's entry followed by the label's

#### Scenario: Nothing pinned
- **WHEN** the account has no favourites
- **THEN** the answer carries an empty `favourites` list

#### Scenario: Limited token
- **WHEN** a token limited to one workspace calls `GET /api/v1/me`
- **THEN** the answer has no `favourites` field

### Requirement: Priority circles preference

Settings → Appearance SHALL offer a personal **Priority circles** preference with **Filled** and **Outline only**. The same choice SHALL apply to open-task completion circles in desktop and phone task lists, including cards, and task details. **Filled** SHALL use a stronger fill for P1 and a lighter fill for P2. **Outline only** SHALL leave both centres empty. Both modes SHALL retain the blue P3 outline, neutral P4 outline and the completed check style. The preference SHALL apply offline and converge by last-writer-wins on the account's devices.

#### Scenario: An existing account

- **WHEN** the stored preference is absent or unrecognised
- **THEN** Filled is selected and P1 and P2 use their respective fills

#### Scenario: Select Outline only

- **WHEN** the user chooses Outline only
- **THEN** desktop and phone lists and the task details reflect it without changing task priorities or completion state

#### Scenario: Switch offline

- **WHEN** the user changes the setting offline and reloads the app
- **THEN** the selected value remains in effect and syncs with the other devices after reconnecting

#### Scenario: Conflicting changes

- **WHEN** two devices change the preference independently
- **THEN** the latest operation by the account's normal ordering wins on both

### Requirement: Task completion sound preference

Settings → Appearance → Theme and density SHALL offer a keyboard-accessible **Task completion sound** switch beside **Haptic feedback** when both controls are available. Sound SHALL be off for new and existing accounts unless explicitly enabled. The switch SHALL be independent of haptics and Focus alerts. An explicit on/off preference SHALL take effect locally while offline and sync to the user's other devices with last-writer-wins. Missing or unknown values SHALL read as off without a corrective write.

#### Scenario: First use
- **WHEN** the user opens Appearance with no saved value on a device that supports completion sound
- **THEN** the sound switch is off and toggling it does not change Haptic feedback or any Focus option

#### Scenario: Opt in offline
- **WHEN** the user enables the sound offline and the devices later sync
- **THEN** the active device uses the preference immediately and the latest explicit preference wins on the user's other devices

### Requirement: Own colours on one device
Settings → Appearance SHALL offer a switch **Own colours**, first in the Colours group, marked as this device only and off by default. While it is on, the mode, the accent theme with its custom colour, and the light and dark theme SHALL be read from this device instead of the account and of the current workspace's own themes, and a choice of any of them SHALL be kept on this device without writing an op. Turning the switch on SHALL start from the account's current values; turning it off SHALL show the account's values again at once. The state and the choices SHALL never be synced or exported, SHALL be kept at sign-out, and SHALL apply in the first frame drawn. They SHALL work offline, and as no op is written there is nothing to converge. A stored state that cannot be read SHALL read as off.

#### Scenario: Graphite on the e-ink tablet
- **WHEN** a person turns Own colours on on a tablet and picks Graphite there
- **THEN** the tablet shows the Graphite accent at once, no op is written, and their laptop and phone keep the account's accent

#### Scenario: A change on another device
- **WHEN** the laptop picks another theme and mode while the tablet has its own colours
- **THEN** the tablet looks the same after syncing

#### Scenario: Turned on
- **WHEN** the person turns Own colours on and chooses nothing else
- **THEN** the mode, themes and accent are the ones Appearance showed before

#### Scenario: Turned off
- **WHEN** the person turns Own colours off
- **THEN** the device shows the account's mode, themes and accent at once, without a reload

#### Scenario: A workspace with its own themes
- **WHEN** a device with its own colours opens a workspace that has its own themes
- **THEN** it keeps its own colours

#### Scenario: Reopening offline
- **WHEN** a device with its own colours reopens the app offline
- **THEN** the first frame drawn is already in its own colours
