import Foundation
import UIKit
import UserNotifications

/// What a reminder's actions and taps do (ios-shell design D3). A local notification cannot
/// change anything by itself: the web app owns every op. A tap opens the shell on the task;
/// Done, Snooze and Dismiss go to the web app at a path it already understands, in a hidden run
/// while the app is not in front (ios-notification-actions-background D2), so nothing opens.
@MainActor
final class Notifications: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Notifications()

    /// Where a response leads. Pure, so the routing is testable without a delivered notification.
    enum Route: Equatable {
        case task(String)
        case reminder(String, action: String)
        /// The Focus session-end notification (focus-live-activity D3): the Focus screen.
        case focus
        /// Several reminders in one notification (ios-push-relay D9): the Today screen.
        case today
        /// Only bring the app forward: the test notification, or nothing usable in it.
        case app
    }

    /// The reminder id the test notification carries (`Reminders.test()`); it names no reminder.
    nonisolated static let testReminder = "test"

    /// The notification's buttons, in the order shown; each is also the `action` of the
    /// address the web app reads (`web/src/lib/shellActions.ts`, bridge fixture actions.json).
    nonisolated static let actions = ["done", "snooze", "dismiss"]

    nonisolated static func route(reminder: String?, task: String?, action: String, focus: Bool = false, several: Bool = false) -> Route {
        if focus { return .focus }
        if several { return .today }
        let task = task.flatMap { $0.isEmpty ? nil : $0 }
        guard let reminder, !reminder.isEmpty, reminder != testReminder else {
            return task.map(Route.task) ?? .app
        }
        switch action {
        case UNNotificationDefaultActionIdentifier: return task.map(Route.task) ?? .app
        default: return actions.contains(action) ? .reminder(reminder, action: action) : .app
        }
    }

    /// Set before launch finishes so a tap that started the app is not dropped.
    func start() {
        UNUserNotificationCenter.current().delegate = self
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter,
                                            didReceive response: UNNotificationResponse) async {
        let info = response.notification.request.content.userInfo
        let route = Self.route(reminder: info["reminder"] as? String, task: info["task"] as? String,
                               action: response.actionIdentifier, focus: info["focus"] != nil, several: info["due"] != nil)
        let at = (info["at"] as? NSNumber)?.int64Value
        await respond(route, at: at)
    }

    /// iOS keeps the app running until this returns, so an action waits for its run.
    private func respond(_ route: Route, at: Int64?) async {
        switch route {
        case let .task(id): AppModel.shared.show(task: id)
        case let .reminder(id, action):
            // In front: the app on screen performs it, as before (D2).
            if UIApplication.shared.applicationState == .active {
                AppModel.shared.show(reminder: id, action: action, at: at)
            } else if let path = AppModel.reminderPath(id: id, action: action, at: at) {
                NotificationActions.add(path)
                await NotificationActions.runNow()
            }
        case .focus: AppModel.shared.pendingPath = FocusLink.path(action: nil)
        case .today: AppModel.shared.pendingPath = "/today"
        case .app: break
        }
    }

    /// A reminder that fires while the app is open is still shown: the person asked for it.
    /// The Focus session's end is not: the web app on screen shows and sounds it itself.
    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter,
                                            willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        notification.request.identifier == FocusLive.notificationId ? [] : [.banner, .sound]
    }
}

/// Done, Snooze and Dismiss waiting for the web app (ios-notification-actions-background D3): each
/// stays here until a hidden run's web app says it stored it. A run that did not is counted; after
/// `attempts` of them the next opening hands the action to the app on screen, as before this change.
@MainActor
enum NotificationActions {
    static let fileName = "notification-actions.json"
    static let maxQueued = 50
    /// Hidden runs of one action, the first included, before the app on screen takes it (Android's ACTION_ATTEMPTS).
    static let attempts = 5

    struct Pending: Codable, Equatable {
        let path: String
        var runs: Int
    }

    /// Keeps an action's address; the same address waiting already is not added twice.
    static func add(_ path: String) {
        var list = load()
        guard !list.contains(where: { $0.path == path }), list.count < maxQueued else { return }
        list.append(Pending(path: path, runs: 0))
        save(list)
    }

    /// The oldest action a hidden run may still try, taken out until `settle` says how it went.
    static func take() -> Pending? {
        var list = load()
        guard let index = list.firstIndex(where: { $0.runs < attempts }) else { return nil }
        let pending = list.remove(at: index)
        save(list)
        return pending
    }

    /// After its run: gone when stored, otherwise back in the queue with one more run counted.
    static func settle(_ pending: Pending, stored: Bool) {
        guard !stored else { return }
        var list = load()
        guard !list.contains(where: { $0.path == pending.path }), list.count < maxQueued else { return }
        list.insert(Pending(path: pending.path, runs: pending.runs + 1), at: 0)
        save(list)
    }

    /// The oldest action hidden runs gave up on, taken out for the app on screen.
    static func takeForApp() -> String? {
        var list = load()
        guard let index = list.firstIndex(where: { $0.runs >= attempts }) else { return nil }
        let pending = list.remove(at: index)
        save(list)
        return pending.path
    }

    /// The app became active: one action given up on goes to the app on screen, the rest to hidden runs.
    static func apply() {
        if let path = takeForApp() { AppModel.shared.pendingPath = path }
        Task { @MainActor in await runNow() }
    }

    /// Every action waiting, one hidden run each, under extra time, as a widget's tick
    /// (WidgetCompletions.applyNow): a run going is waited for, never replaced. Stops at the first
    /// action not stored, which waits for the next run (the refresh, the next opening).
    static func runNow() async {
        guard load().contains(where: { $0.runs < attempts }),
              let origin = Prefs.shared.serverOrigin.flatMap(URL.init(string:)) else { return }
        let run = HiddenRun.shared(for: origin)
        let background = WidgetCompletions.BackgroundTask()
        background.id = UIApplication.shared.beginBackgroundTask(withName: "notification-action") {
            MainActor.assumeIsolated {
                run.stop()
                background.end()
            }
        }
        defer { background.end() }
        while true {
            let end = Date().addingTimeInterval(BackgroundRefresh.budget)
            while run.busy && Date() < end { try? await Task.sleep(nanoseconds: 300_000_000) }
            guard !run.busy, let pending = take() else { return }
            let stored = await run.store(budget: BackgroundRefresh.budget, path: pending.path)
            settle(pending, stored: stored)
            if !stored { return }
        }
    }

    /// Another server: the actions belonged to that account.
    static func clear() { Store.remove(fileName) }

    static func load() -> [Pending] {
        guard let data = Store.read(fileName) else { return [] }
        return (try? JSONDecoder().decode([Pending].self, from: data)) ?? []
    }

    private static func save(_ list: [Pending]) {
        guard !list.isEmpty else { return clear() }
        guard let data = try? JSONEncoder().encode(list) else { return }
        var url = Store.url(fileName)
        try? FileManager.default.createDirectory(at: Store.container, withIntermediateDirectories: true)
        try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? url.setResourceValues(values)
    }
}
