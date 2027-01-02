import CryptoKit
import Foundation
import UserNotifications
#if canImport(AlarmKit)
// ios-urgent-alarms D7: only an SDK with AlarmKit (iOS 26, Xcode 26) compiles the alarms; with
// an older one every urgent reminder is a notification. The framework is weak-linked, so the
// app still starts on iOS 16.4 to 18 (`ios-testflight.sh archive` checks it).
import AlarmKit
import AppIntents
import SwiftUI
#endif

/// Reminders without a push service (ios-shell design D3): the web app hands over the
/// next 7 days, the shell schedules one local notification each, and iOS decides when a
/// background refresh runs.
@MainActor
final class Reminders {
    static let shared = Reminders()

    nonisolated static let identifierPrefix = DueReminders.identifierPrefix
    static let categoryIdentifier = DueReminders.categoryIdentifier
    /// The bridge capability of `withdrawReminders` (ios-withdraw-reminders D6).
    nonisolated static let withdrawCapability = "withdraw-reminders"
    /// iOS keeps at most 64 pending notifications per app.
    static let maxPending = 64

    /// One handed-over reminder, as `web/src/lib/shell.ts` `ShellReminder` sends it.
    struct Handed: Equatable {
        let id: String
        let taskId: String
        let fireAt: Double
        let title: String?
        /// Rings as an alarm where it can (ios-urgent-alarms D3); absent in the hand-over means no.
        var urgent = false
        /// The notification's body, the due as of the firing day ("Today 14:00", push-due-date D4).
        var due: String? = nil
        /// Shown without a sound: the account's Reminder sound is off (reminder-sound D3); absent means no.
        var silent = false
    }

    /// A reminder handed over up to this late still fires, at once (ms).
    static let grace: Double = 60_000
    /// The furthest ahead a reminder is armed (ms); the web app hands over 7 days.
    static let horizon: Double = 8 * 24 * 60 * 60 * 1000

    /// The schedule the shell applies: from a minute ago (a late hand-over still fires) to the
    /// horizon, one per id (the first), earliest first, at most `limit`. The rule of Android's
    /// `ReminderSchedule.parse`; both apps read the cases in `reminders/schedule.json`.
    static func select(_ handed: [Handed], now: Date = Date(), limit: Int? = nil) -> [Handed] {
        let at = now.timeIntervalSince1970 * 1000
        var seen = Set<String>()
        return handed
            .filter { $0.fireAt >= at - grace && $0.fireAt <= at + horizon }
            .filter { seen.insert($0.id).inserted }
            .sorted { $0.fireAt < $1.fireAt }
            .prefix(limit ?? maxPending)
            .map { $0 }
    }

    /// Each entry on its own: one the shell cannot read is left out, never the whole schedule.
    static func parse(_ json: String) -> [Handed] {
        Contract.decodeEach(ShellReminder.self, from: json).compactMap { r in
            guard (1...100).contains(r.id.count), (1...100).contains(r.taskId.count), r.fireAt >= 0 else { return nil }
            let title = r.title.map { String($0.prefix(200)) }
            let due = r.due.map { String($0.prefix(100)) }
            return Handed(id: r.id, taskId: r.taskId, fireAt: Double(r.fireAt), title: title?.isEmpty == false ? title : nil,
                          urgent: r.urgent == true, due: due?.isEmpty == false ? due : nil, silent: r.silent == true)
        }
    }

    func registerCategory() {
        UNUserNotificationCenter.current().setNotificationCategories([Self.category()])
    }

    /// The reminders' category: Done, Snooze and Dismiss, which a paired Apple Watch shows on the
    /// mirrored notification too (watch-companion-ios 2.3).
    static func category() -> UNNotificationCategory {
        // Background actions (ios-notification-actions-background D1): the app hands each to a
        // hidden run of the web app, which performs it, so nothing comes to the front. They need
        // the phone unlocked: nobody changes tasks from a locked phone, and the run can read the
        // web app's storage. The identifiers are `Notifications.actions`.
        let done = UNNotificationAction(identifier: "done", title: String(localized: "Done"), options: [.authenticationRequired])
        let snooze = UNNotificationAction(identifier: "snooze", title: String(localized: "Snooze 10 min"), options: [.authenticationRequired])
        let dismiss = UNNotificationAction(identifier: "dismiss", title: String(localized: "Dismiss"), options: [.authenticationRequired])
        return UNNotificationCategory(identifier: categoryIdentifier, actions: [done, snooze, dismiss], intentIdentifiers: [])
    }

    /// The hand-over in progress. The screen and a background run each have a web view and
    /// both hand over schedules; a replace waits for the one before it, so their
    /// remove-then-add steps cannot interleave and leave an older schedule behind.
    private var latestReplace: Task<String, Never>?

    /// What a hand-over does about the notification permission.
    enum Permission: Equatable {
        /// Schedule what was handed over; nothing is asked.
        case schedule
        /// Ask the person, then schedule if they allow it.
        case ask
        /// Schedule nothing and answer `denied`.
        case refuse
    }

    /// The permission rule (shell-reminders-on D2): the question comes with the first
    /// reminder and only from the visible app (`interactive`). A background run that is
    /// handed reminders before anyone was asked refuses without asking, so the visible
    /// app's next hand-over asks; iOS itself never asks twice.
    nonisolated static func permission(status: UNAuthorizationStatus, interactive: Bool, hasReminders: Bool) -> Permission {
        guard hasReminders else { return .schedule }
        switch status {
        case .authorized, .provisional, .ephemeral: return .schedule
        case .denied: return .refuse
        default: return interactive ? .ask : .refuse
        }
    }

    /// Replaces the schedule; returns what `scheduleReminders` answers the web app.
    /// `interactive`: the hand-over comes from the visible app, which may ask.
    func replace(_ json: String, interactive: Bool) async -> String {
        let previous = latestReplace
        let task = Task { @MainActor in
            _ = await previous?.value
            return await self.apply(json, interactive: interactive)
        }
        latestReplace = task
        return await task.value
    }

    private func apply(_ json: String, interactive: Bool) async -> String {
        let handed = Self.parse(json)
        let chosen = Self.select(handed)
        await removeScheduled()
        guard !chosen.isEmpty else {
            _ = await AlarmScheduler.replace([], interactive: false)
            return "granted"
        }
        let center = UNUserNotificationCenter.current()
        let status = await center.notificationSettings().authorizationStatus
        // ios-urgent-alarms D3: the notification permission is the master switch; refused, no
        // alarm rings either.
        switch Self.permission(status: status, interactive: interactive, hasReminders: true) {
        case .schedule: break
        case .refuse:
            _ = await AlarmScheduler.replace([], interactive: false)
            return "denied"
        case .ask:
            let granted = (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
            guard granted else {
                _ = await AlarmScheduler.replace([], interactive: false)
                return "denied"
            }
            // The badge waited for this answer (ios-app-icon-badge D3).
            Self.showBadge()
        }
        registerCategory()
        // An urgent reminder always sounds, so it says nothing about the setting.
        let ordinary = chosen.filter { !$0.urgent }
        if !ordinary.isEmpty { ApplePush.shared.follow(silent: ordinary.allSatisfy(\.silent)) }
        // Urgent reminders still ahead ring as alarms where AlarmKit is there and allowed; the
        // rest, and an urgent one that could not be armed, are notifications.
        let armed = await AlarmScheduler.replace(Alarms.candidates(chosen), interactive: interactive)
        // What already showed, and when: a late reminder handed over again must not alert twice,
        // but the same reminder snoozed to a later time must (Android's `wasShown`, same minute).
        let delivered = await center.deliveredNotifications().map(DueReminders.shown)
        for reminder in chosen where !armed.contains(reminder.id) {
            let content = UNMutableNotificationContent()
            content.title = reminder.title ?? String(localized: "OpenTodo reminder")
            content.body = reminder.due ?? ""
            content.sound = reminder.silent ? nil : .default
            content.categoryIdentifier = Self.categoryIdentifier
            // `at`: the firing shown, so a Done answers that occurrence only (#2183).
            content.userInfo = ["reminder": reminder.id, "task": reminder.taskId, "at": Int64(reminder.fireAt)]
            if reminder.title != nil { content.userInfo[DueReminders.titledKey] = true }
            let identifier = Self.identifierPrefix + reminder.id
            let fireDate = Date(timeIntervalSince1970: reminder.fireAt / 1000)
            let trigger: UNNotificationTrigger
            if fireDate.timeIntervalSinceNow <= 1 {
                // Handed over late (within `grace`): now, unless it already showed.
                let shown = delivered.contains { $0.reminders.contains(identifier) && abs($0.date.timeIntervalSince(fireDate)) < Self.grace / 1000 }
                if shown { continue }
                trigger = UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false)
            } else {
                // This very firing already came through the relay, up to a minute early.
                if delivered.contains(where: { $0.firings[identifier] == Int64(reminder.fireAt) }) { continue }
                // fire_at is an instant: the components carry the zone they were read in, so a
                // change of time zone before it fires does not move it (#3706).
                var when = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: fireDate)
                when.timeZone = Calendar.current.timeZone
                trigger = UNCalendarNotificationTrigger(dateMatching: when, repeats: false)
            }
            let request = UNNotificationRequest(identifier: identifier, content: content, trigger: trigger)
            try? await center.add(request)
        }
        return "granted"
    }

    /// The delivered notifications a withdrawal removes (ios-withdraw-reminders D2): a listed
    /// reminder's, shown at or before the completion of its task. One shown later (the next
    /// occurrence of a repeating task) and every other notification stay. Pure, so the rule is
    /// tested against the shared fixture without a delivered notification.
    nonisolated static func withdrawn(_ withdrawals: [ShellReminderWithdrawal], delivered: [(identifier: String, date: Date)]) -> [String] {
        var before: [String: Int] = [:]
        for w in withdrawals {
            let id = identifierPrefix + w.id
            before[id] = max(before[id] ?? w.before, w.before)
        }
        return delivered.filter { d in
            guard let at = before[d.identifier] else { return false }
            return d.date.timeIntervalSince1970 * 1000 <= Double(at)
        }.map(\.identifier)
    }

    /// Removes what the web app's withdrawals make out of date (ios-withdraw-reminders D1, D5):
    /// shown notifications, and an urgent reminder's alarm that rings. Never asks for anything.
    func withdraw(_ json: String) async {
        let withdrawals = Contract.decodeEach(ShellReminderWithdrawal.self, from: json)
        guard !withdrawals.isEmpty else { return }
        let center = UNUserNotificationCenter.current()
        // One that came through the relay has Apple's identifier, so it goes by the reminders it
        // carries, and one that counts several goes when all of them do.
        let gone = await center.deliveredNotifications().map(DueReminders.shown)
            .filter { shown in
                !shown.reminders.isEmpty
                    && Self.withdrawn(withdrawals, delivered: shown.reminders.map { (identifier: $0, date: shown.date) }).count == shown.reminders.count
            }
            .map(\.identifier)
        await NotificationRemoval.delivered(gone)
        AlarmScheduler.stop(withdrawals)
    }

    /// Only the visible app calls this (`BridgeHost`), so it may ask.
    func test() async -> Bool {
        let center = UNUserNotificationCenter.current()
        guard await authorize() else { return false }
        registerCategory()
        let content = UNMutableNotificationContent()
        content.title = String(localized: "OpenTodo reminder")
        content.body = String(localized: "This is what a reminder looks like.")
        content.sound = .default
        content.categoryIdentifier = Self.categoryIdentifier
        content.userInfo = ["reminder": Notifications.testReminder, "task": ""]
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 2, repeats: false)
        return (try? await center.add(UNNotificationRequest(identifier: Self.identifierPrefix + "test", content: content, trigger: trigger))) != nil
    }

    /// The app icon badge (ios-app-icon-badge D2): the count the stored publication gives for the
    /// app's today, set when it is published, when the app becomes active and once notifications
    /// are allowed. Never asks: iOS shows it only once notifications (with `.badge`, which every
    /// request here includes) are allowed, and refuses quietly before that. The count is set on
    /// `badgeQueue`: the center waits there for a removal in progress (`NotificationRemoval`),
    /// which held the main thread for 30 s after Connect on a fresh install.
    nonisolated static func showBadge(_ publication: WidgetPublication.Publication? = WidgetPublication.load(), now: Date = Date(),
                                      set: @escaping @Sendable (Int) -> Void = { UNUserNotificationCenter.current().setBadgeCount($0) { _ in } }) {
        guard let count = publication?.badgeCount(now: now) else { return }
        badgeQueue.async { set(count) }
    }

    /// Serial, so the counts are set in the order they were published.
    nonisolated static let badgeQueue = DispatchQueue(label: "app.open-todo.badge", qos: .utility)

    /// Whether a publication locks an account that was readable in the one before
    /// (encrypted-reminder-titles D6): shown reminders name their task, so they go. Only the
    /// change counts: a locked account's later publications remove nothing.
    nonisolated static func justLocked(from before: WidgetPublication.Publication?, to after: WidgetPublication.Publication?) -> Bool {
        before?.locked == false && after?.locked == true
    }

    /// Deletes the schedule and what was shown: sign-out, a changed server.
    func clear() async {
        await removeScheduled()
        _ = await AlarmScheduler.replace([], interactive: false, force: true)
        await NotificationRemoval.allDelivered()
    }

    /// Whether notifications are allowed. Asks nothing.
    func authorized() async -> Bool {
        switch await UNUserNotificationCenter.current().notificationSettings().authorizationStatus {
        case .authorized, .provisional, .ephemeral: return true
        default: return false
        }
    }

    /// Asks for the permission when iOS has not yet; it never asks twice. The badge waited for the answer.
    func authorize() async -> Bool {
        if !(await authorized()) {
            let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
            guard granted else { return false }
        }
        Self.showBadge()
        return true
    }

    private func removeScheduled() async {
        let pending = await UNUserNotificationCenter.current().pendingNotificationRequests()
        let ids = pending.map(\.identifier).filter { $0.hasPrefix(Self.identifierPrefix) }
        await NotificationRemoval.pending(ids)
    }
}

/// The notification center's removals: each is a synchronous call to the system's notification
/// service, which can take many seconds (the first one after an install held the main thread past
/// 30 s in the simulator), so they run off the main thread. Awaiting one keeps the order of what follows.
enum NotificationRemoval {
    static func pending(_ ids: [String]) async {
        guard !ids.isEmpty else { return }
        await Task.detached { UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ids) }.value
    }

    static func delivered(_ ids: [String]) async {
        guard !ids.isEmpty else { return }
        await Task.detached { UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ids) }.value
    }

    static func allDelivered() async {
        await Task.detached { UNUserNotificationCenter.current().removeAllDeliveredNotifications() }.value
    }
}

/// Urgent reminders as alarms (OpenSpec change ios-urgent-alarms): the rules, pure so the
/// unit tests run on any SDK. The AlarmKit calls are in `AlarmKitScheduler` below.
enum Alarms {
    /// AlarmKit's authorization, without AlarmKit's type (it exists only in the iOS 26 SDK).
    enum Authorization: Equatable { case notDetermined, authorized, denied }

    /// What an urgent reminder becomes.
    enum Route: Equatable {
        /// An alarm: AlarmKit is there and allowed.
        case alarm
        /// Ask the person, then an alarm if they allow it.
        case ask
        /// An ordinary notification.
        case notification
    }

    /// The permission rule (design D4), the notification permission's own: the question comes
    /// with the first urgent reminder and only from the visible app; a background run leaves
    /// it to the visible app's next hand-over, and iOS never asks twice.
    static func route(available: Bool, state: Authorization, interactive: Bool) -> Route {
        guard available else { return .notification }
        switch state {
        case .authorized: return .alarm
        case .denied: return .notification
        case .notDetermined: return interactive ? .ask : .notification
        }
    }

    /// The urgent reminders an alarm can ring for (design D3): still more than a second away.
    /// One handed over at its time is a notification, whose duplicate check can see that it
    /// already showed; an alarm that rang leaves nothing to check.
    static func candidates(_ chosen: [Reminders.Handed], now: Date = Date()) -> [Reminders.Handed] {
        let at = now.timeIntervalSince1970 * 1000
        return chosen.filter { $0.urgent && $0.fireAt > at + 1000 }
    }

    /// The alarm's id for a reminder (design D5): the first 16 bytes of SHA-256 of
    /// `opentodo.reminder.<id>`, marked as a version 5 UUID, so a reminder keeps its alarm.
    static func alarmID(_ reminderId: String) -> UUID {
        var b = Array(SHA256.hash(data: Data(("opentodo.reminder." + reminderId).utf8)).prefix(16))
        b[6] = (b[6] & 0x0F) | 0x50
        b[8] = (b[8] & 0x3F) | 0x80
        return UUID(uuid: (b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], b[11], b[12], b[13], b[14], b[15]))
    }

    /// What an armed alarm was armed with: the time and a digest of the title, so a moved or
    /// renamed reminder is armed again, without keeping the title itself.
    static func signature(_ r: Reminders.Handed) -> String {
        let title = SHA256.hash(data: Data((r.title ?? "").utf8)).prefix(8).map { String(format: "%02x", $0) }.joined()
        return "\(Int64(r.fireAt))|\(title)"
    }

    /// The difference between the alarms the system holds (id → the signature they were armed
    /// with, nil when unknown) and the ones wanted (design D5): an unchanged alarm is left
    /// alone, a moved or renamed one is cancelled and armed again, any other one is cancelled.
    ///
    /// An alarm that is ringing is never cancelled, and one whose armed time has passed is left
    /// for the system to remove when it is stopped (design D5): the web app hands over only
    /// reminders still ahead, so the hand-over after the firing time no longer lists it.
    static func changes(current: [UUID: Armed], wanted: [Reminders.Handed], now: Date = Date()) -> Plan {
        let nowMs = now.timeIntervalSince1970 * 1000
        let byID = Dictionary(wanted.map { (alarmID($0.id), $0) }, uniquingKeysWith: { a, _ in a })
        var plan = Plan()
        for (id, armed) in current.sorted(by: { $0.key.uuidString < $1.key.uuidString }) {
            let r = byID[id]
            let same = r.map { armed.signature == signature($0) } ?? false
            if armed.alerting {
                // Ringing: left alone. Wanted again unchanged, it counts as armed; moved (a snooze
                // while it still rings), the reminder is a notification this time.
                if same, let r { plan.kept.append(r.id) }
                continue
            }
            if let r {
                if same { plan.kept.append(r.id) } else { plan.cancel.append(id) }
                continue
            }
            if let at = armedAt(armed.signature), at <= nowMs { continue }
            plan.cancel.append(id)
        }
        for r in wanted {
            let id = alarmID(r.id)
            guard let armed = current[id] else { plan.schedule.append(r); continue }
            if !armed.alerting && armed.signature != signature(r) { plan.schedule.append(r) }
        }
        return plan
    }

    /// The ringing alarms a withdrawal stops (ios-withdraw-reminders D5): a listed reminder's,
    /// armed for a time at or before the completion of its task. `ringing` holds the signatures
    /// of the ringing alarms; one whose signature is unknown is not in it and rings on.
    static func stops(ringing: [UUID: String], withdrawals: [ShellReminderWithdrawal]) -> [UUID] {
        var stop: [UUID] = []
        for w in withdrawals {
            let id = alarmID(w.id)
            guard let signature = ringing[id], let at = armedAt(signature), at <= Double(w.before), !stop.contains(id) else { continue }
            stop.append(id)
        }
        return stop
    }

    /// The time an alarm was armed for, read back from its signature (ms).
    static func armedAt(_ signature: String?) -> Double? {
        guard let head = signature?.split(separator: "|").first else { return nil }
        return Double(head)
    }

    /// What the system holds for an alarm: the signature it was armed with (nil when unknown)
    /// and whether it is ringing now.
    struct Armed: Equatable {
        var signature: String?
        var alerting = false
    }

    /// A hand-over's changes: alarms to cancel, reminders to arm, and reminders whose alarm is
    /// already armed as wanted.
    struct Plan: Equatable {
        var cancel: [UUID] = []
        var schedule: [Reminders.Handed] = []
        var kept: [String] = []
    }
}

/// The alarms of the app, armed or cancelled with the schedule. Without AlarmKit (an older
/// SDK or iOS) nothing is armed and every urgent reminder is a notification.
@MainActor
enum AlarmScheduler {
    /// Arms `candidates` where it can and cancels every other alarm of the app; returns the
    /// reminder ids armed as alarms, which then get no notification. A ringing alarm, or one past
    /// its time, is left to the system unless `force` (Change server) cancels everything.
    static func replace(_ candidates: [Reminders.Handed], interactive: Bool, force: Bool = false) async -> Set<String> {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            return await AlarmKitScheduler.replace(candidates, interactive: interactive, force: force)
        }
        #endif
        return []
    }

    /// Stops the ringing alarms of withdrawn reminders (ios-withdraw-reminders D5).
    static func stop(_ withdrawals: [ShellReminderWithdrawal]) {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            AlarmKitScheduler.stop(withdrawals)
        }
        #endif
    }
}

#if canImport(AlarmKit)
/// What an alarm carries: the reminder and its task, never the title.
@available(iOS 26.0, *)
struct ReminderAlarm: AlarmMetadata {
    var reminder: String
    var task: String
}

@available(iOS 26.0, *)
@MainActor
enum AlarmKitScheduler {
    /// The signatures of the armed alarms (`Alarms.signature`) by alarm id, in the app's own
    /// defaults; emptied with the alarms.
    private static let signaturesKey = "opentodo.alarms"

    static func authorization() -> Alarms.Authorization {
        switch AlarmManager.shared.authorizationState {
        case .authorized: return .authorized
        case .denied: return .denied
        case .notDetermined: return .notDetermined
        @unknown default: return .denied
        }
    }

    static func replace(_ candidates: [Reminders.Handed], interactive: Bool, force: Bool = false) async -> Set<String> {
        let manager = AlarmManager.shared
        var wanted = candidates
        if !candidates.isEmpty {
            switch Alarms.route(available: true, state: authorization(), interactive: interactive) {
            case .alarm: break
            case .notification: wanted = []
            case .ask:
                let state = try? await manager.requestAuthorization()
                if state != .authorized { wanted = [] }
            }
        }
        let stored = UserDefaults.standard.dictionary(forKey: signaturesKey) as? [String: String] ?? [:]
        let alarms = (try? manager.alarms) ?? []
        let ids = alarms.map(\.id)
        let current = Dictionary(alarms.map { ($0.id, Alarms.Armed(signature: stored[$0.id.uuidString], alerting: $0.state == .alerting)) },
                                 uniquingKeysWith: { a, _ in a })
        let plan = Alarms.changes(current: force ? current.mapValues { Alarms.Armed(signature: $0.signature) } : current,
                                  wanted: wanted, now: force ? .distantPast : Date())
        var signatures = stored.filter { key, _ in ids.contains { $0.uuidString == key } }
        for id in plan.cancel {
            try? manager.cancel(id: id)
            signatures[id.uuidString] = nil
        }
        var armed = Set(plan.kept)
        for reminder in plan.schedule {
            let id = Alarms.alarmID(reminder.id)
            do {
                _ = try await manager.schedule(id: id, configuration: configuration(reminder))
                signatures[id.uuidString] = Alarms.signature(reminder)
                armed.insert(reminder.id)
            } catch {
                armed.remove(reminder.id)
            }
        }
        UserDefaults.standard.set(signatures, forKey: signaturesKey)
        return armed
    }

    static func stop(_ withdrawals: [ShellReminderWithdrawal]) {
        let manager = AlarmManager.shared
        let stored = UserDefaults.standard.dictionary(forKey: signaturesKey) as? [String: String] ?? [:]
        let alarms = (try? manager.alarms) ?? []
        var ringing: [UUID: String] = [:]
        for alarm in alarms where alarm.state == .alerting { ringing[alarm.id] = stored[alarm.id.uuidString] }
        for id in Alarms.stops(ringing: ringing, withdrawals: withdrawals) { try? manager.stop(id: id) }
    }

    /// The alarm: the task's title or the generic text, Stop (the system's, design D6) and
    /// Snooze 10 min, which opens the app on the reminder's snooze address.
    private static func configuration(_ r: Reminders.Handed) -> AlarmManager.AlarmConfiguration<ReminderAlarm> {
        let title: LocalizedStringResource = r.title.map { LocalizedStringResource(stringLiteral: $0) } ?? "OpenTodo reminder"
        let alert = AlarmPresentation.Alert(
            title: title,
            stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.circle"),
            secondaryButton: AlarmButton(text: "Snooze 10 min", textColor: .white, systemImageName: "zzz"),
            secondaryButtonBehavior: .custom)
        let attributes = AlarmAttributes(presentation: AlarmPresentation(alert: alert),
                                         metadata: ReminderAlarm(reminder: r.id, task: r.taskId),
                                         tintColor: Color.accentColor)
        return AlarmManager.AlarmConfiguration(schedule: .fixed(Date(timeIntervalSince1970: r.fireAt / 1000)),
                                               attributes: attributes,
                                               secondaryIntent: SnoozeReminderIntent(reminder: r.id))
    }
}

/// An alarm's Snooze 10 min (design D6): opens the app at `/?reminder=<id>&action=snooze`, the
/// address of the notification's Snooze, so the web app moves the reminder through its own op.
@available(iOS 26.0, *)
struct SnoozeReminderIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Snooze 10 min"
    static let openAppWhenRun = true
    static let isDiscoverable = false

    @Parameter(title: "Reminder")
    var reminder: String

    init() {}

    init(reminder: String) {
        self.reminder = reminder
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        AppModel.shared.show(reminder: reminder, action: "snooze")
        return .result()
    }
}
#endif
