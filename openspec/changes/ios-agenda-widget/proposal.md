# Proposal

## Why

No widget shows a day with its meetings. The iPhone's Today widget lists tasks only, so someone who plans around calendar events has to open the app, or keep a second calendar widget beside it, to see what comes next. The app itself already puts both together, in the Calendar and in Today's agenda.

## What Changes

- **An Agenda widget on the iPhone**, medium and large: what is next today, tasks and calendar events in time order, then the tasks still open, then tomorrow where there is room. Tasks have the Today widget's completion circle.
- **It moves with the day.** An event leaves when it ends, and the next day starts without the app having to run.
- **Taps go where the item is.** A task opens over the Calendar's Day, an event or the header opens that day.
- **Events in the widget publication.** The web app publishes the agenda of today and the next two days, from the calendars Today's agenda uses. The bridge contract gains one optional field.

No op field, API route, environment variable or dependency. Not **BREAKING**.

## Out of scope

- **Android.** The published field is the same for both apps, so an Android Agenda widget is a small follow-up. Android has Upcoming and Calendar widgets today.
- **The small size and the Lock Screen.** The Today widget covers both.
- **Editing events, or opening one event's details.** Events are read-only here.
- **The Calendar's own Day view** (`calendar-timeline`). Neither change needs the other.

## Roadmap

No row in `ROADMAP.md` yet; the maintainer adds one if the change is accepted. It extends the iPhone app's widgets (`ios-shell`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: adds the published agenda and the iPhone's Agenda widget.

## Impact

- **Contract:** `mobile/contract/schema/widgets.json` and its generated TypeScript, Kotlin and Swift.
- **Web:** `web/src/lib/shellPublish.ts`, reading the cached events (`lib/calendarFeeds.ts`, `lib/hiddenEvents.ts`).
- **iOS:** a new `AgendaWidget.swift`, `WidgetPublication.swift`, and a `day` link in `AppModel.swift`.
- **Privacy:** event titles reach the app's private storage on the phone and the Home Screen. Nothing leaves the device, and a locked account publishes no event.
- **Docs:** `docs/ios-app.md`.
