import Foundation
import WebKit

/// Which screen the shell shows and which server it talks to.
@MainActor
final class AppModel: ObservableObject {
    /// The one model the window shows; the home-screen shortcut needs to reach it too.
    static let shared = AppModel()

    /// The server origin the web app runs against; `nil` while the first-run screen is up.
    @Published private(set) var origin: URL?
    /// A path the web app should open once it is loaded (`/?task=…` from a notification).
    @Published var pendingPath: String?
    /// Temporary (store screenshots): script for the page from `opentodo://js?code=`.
    @Published var pendingJS: String?
    /// The home-screen shortcut's "Change server", which wipes data and therefore asks first.
    @Published var changeServerRequested = false

    private let prefs = Prefs.shared

    init() {
        #if DEBUG
        // The UI tests start from a clean install every run.
        if ProcessInfo.processInfo.arguments.contains("-OPENTODO_RESET") {
            prefs.serverOrigin = nil
            prefs.insecureLocalServer = false
            prefs.loadedOrigin = nil
        }
        // Temporary (store screenshots): a server given at launch skips the first-run screen.
        if let server = UserDefaults.standard.string(forKey: "OPENTODO_SERVER") {
            prefs.serverOrigin = server
            prefs.insecureLocalServer = true
            // Commands from the screenshot script: Documents/shot.txt, one of
            // "js:<script>", "open:<path>", "add:<text>"; read once and deleted.
            let file = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("shot.txt")
            Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in
                guard let text = try? String(contentsOf: file, encoding: .utf8) else { return }
                try? FileManager.default.removeItem(at: file)
                Task { @MainActor in
                    guard let self else { return }
                    if text.hasPrefix("js:") { self.pendingJS = String(text.dropFirst(3)) }
                    else if text.hasPrefix("open:") { self.pendingPath = String(text.dropFirst(5)).trimmingCharacters(in: .whitespacesAndNewlines) }
                    else if text.hasPrefix("add:") { self.show(add: String(text.dropFirst(4)).trimmingCharacters(in: .whitespacesAndNewlines)) }
                }
            }
        }
        #endif
        if let override = prefs.addressOverride, case let .ok(origin, _) = ServerAddress.parse(override), let url = URL(string: origin) {
            self.origin = url
        } else if let saved = prefs.serverOrigin {
            self.origin = URL(string: saved)
        }
    }

    func connect(_ origin: String) {
        prefs.serverOrigin = origin
        self.origin = URL(string: origin)
    }

    /// Back to the first-run screen, keeping the address to edit; the old server's
    /// storage, schedule, widget data, icon badge and biometric key go with it.
    func forgetServer() {
        webDataCleanup()
        Task { await Reminders.shared.clear() }
        WidgetPublication.clearCompletions()
        NotificationActions.clear()
        // No counts: the old server's icon badge goes too (ios-app-icon-badge D1).
        WidgetPublication.publish("{\"updatedAt\":0,\"locked\":false,\"count\":0,\"overdue\":0,\"tasks\":[],\"badge\":{\"counts\":{}}}")
        Reminders.showBadge()
        ShareInbox.clear()
        // The lines from Siri were for the old server's account (apple-shortcuts D1).
        CaptureQueue.clear()
        prefs.capturesRead = false
        // The due token was for the old server (ios-push-relay D7).
        ApplePush.shared.forget()
        BiometricKeyStore.forget()
        FocusLive.shared.clear()
        prefs.serverOrigin = nil
        prefs.systemBars = nil
        prefs.loadedOrigin = nil
        StatusBar.show(lightIcons: nil)
        // The http warning belonged to the old address; the next one is checked afresh.
        prefs.insecureLocalServer = false
        origin = nil
    }

    /// `opentodo://task/<id>`, `opentodo://reminder/<id>?action=done|snooze|dismiss`,
    /// `opentodo://focus[?action=pause|resume]` from the Focus Live Activity,
    /// `opentodo://share?files=1` from the share extension, `opentodo://add` and
    /// `opentodo://today` from the icon's quick actions, `opentodo://inbox` from the Inbox widget,
    /// `opentodo://project/<id>` and `opentodo://view/<id>` from the Project widget. Any app may open these, so the
    /// values are treated as data and never pasted into a path.
    func handle(url: URL) {
        // ios-app-banner: Safari's banner on a task's page hands over that page's address.
        if let id = Self.taskID(webLink: url, server: origin) {
            // A complete link's page (banner-complete-link D2): the web app asks, as in Safari.
            if Self.asksComplete(webLink: url) { show(completeLink: id) } else { show(task: id) }
            return
        }
        guard url.scheme?.lowercased() == "opentodo" else { return }
        let id = url.lastPathComponent
        let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        switch url.host?.lowercased() {
        #if DEBUG
        case "js":
            pendingJS = query.first { $0.name == "code" }?.value
        case "open":
            pendingPath = query.first { $0.name == "path" }?.value
        #endif
        case "task" where !id.isEmpty:
            show(task: id)
        case "reminder" where !id.isEmpty:
            show(reminder: id, action: query.first { $0.name == "action" }?.value)
        case "share":
            pendingPath = ShareInbox.read().map { ShareMap.path(title: $0.title, text: $0.text, url: $0.url, withFiles: !$0.files.isEmpty) } ?? "/share"
        case "add":
            // A List widget's + names its list (widget-list-choice D4); the web app checks the value.
            show(add: query.first { $0.name == "text" }?.value ?? "", list: query.first { $0.name == "list" }?.value)
        case "focus":
            // focus-live-activity D4: the Live Activity's tap, Pause and Resume.
            pendingPath = FocusLink.path(action: query.first { $0.name == "action" }?.value,
                                         token: query.first { $0.name == "token" }?.value, expected: FocusLink.token)
        case "stats":
            // The Completed widget opens Statistics, as on Android.
            pendingPath = "/stats"
        case "today":
            pendingPath = Self.path("/today", task: query)
        case "voice-note":
            // The icon's Voice note (notes-on-the-go): the notes page with the recording sheet up.
            pendingPath = "/notes?record=1"
        case "day" where WidgetPublication.isDay(id):
            // The Calendar widget's day (calendar-widget-titles), as on Android.
            pendingPath = Self.path("/day/" + id, task: query)
        case "upcoming":
            pendingPath = Self.path("/upcoming", task: query)
        case "inbox":
            // The Inbox widget opens the Inbox (inbox-widget D1).
            pendingPath = Self.path("/inbox", task: query)
        case "project" where !id.isEmpty:
            // The Project widget opens its project (ios-project-widget D1); the id is re-encoded as one segment.
            if let segment = WidgetPublication.segment(id) { pendingPath = Self.path("/project/" + segment, task: query) }
        case "view" where !id.isEmpty:
            // …or the saved view chosen in its place (widget-saved-view).
            if let segment = WidgetPublication.segment(id) { pendingPath = Self.path("/views/" + segment, task: query) }
        default:
            break
        }
    }

    /// The task id of `<server>/task/<id>`, the address Safari's Smart App Banner hands over
    /// (ios-app-banner D5): only on the configured server's scheme, host and port, never another
    /// host's, and nil for any other address.
    nonisolated static func taskID(webLink url: URL, server: URL?) -> String? {
        guard let server, let scheme = url.scheme?.lowercased(), scheme == "https" || scheme == "http",
              scheme == server.scheme?.lowercased(),
              let host = url.host?.lowercased(), host == server.host?.lowercased(),
              (url.port ?? (scheme == "https" ? 443 : 80)) == (server.port ?? (scheme == "https" ? 443 : 80))
        else { return nil }
        // The same paths as the server's and the worker's banner: no trailing slash, no "/" in the id.
        let parts = url.pathComponents
        guard !url.hasDirectoryPath, parts.count == 3, parts[1] == "task", !parts[2].isEmpty, !parts[2].contains("/") else { return nil }
        return parts[2]
    }

    /// Whether a handed-over task address carries `complete` (complete-link), with any value or none.
    nonisolated static func asksComplete(webLink url: URL) -> Bool {
        URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.contains { $0.name == "complete" } ?? false
    }

    /// The quick actions on the app icon (`UIApplicationShortcutItems` in project.yml): Add task
    /// and Today open the same addresses as the widgets, Voice note the notes page recording; Change server asks first, because the
    /// reset discards the web app's storage, and that can hold ops which have not synced yet.
    /// Without a server the first-run screen is already up, so Change server does nothing.
    /// `atLaunch`: the dialog waits for `windowReady()`, since StatusBar replaces the window's
    /// root after the first pass and a dialog presented before would go with the old root.
    @discardableResult
    func perform(shortcut type: String, atLaunch: Bool = false) -> Bool {
        switch type {
        case "add-task": handle(url: URL(string: "opentodo://add")!)
        case "today": handle(url: URL(string: "opentodo://today")!)
        case "voice-note": handle(url: URL(string: "opentodo://voice-note")!)
        case "change-server":
            guard origin != nil else { return false }
            if atLaunch { changeServerAtLaunch = true } else { changeServerRequested = true }
        default: return false
        }
        return true
    }

    /// Change server chosen to launch the app, asked once the window's root is final.
    private var changeServerAtLaunch = false

    /// Called once StatusBar has installed its root controller (StatusBarInstaller).
    func windowReady() {
        guard changeServerAtLaunch else { return }
        changeServerAtLaunch = false
        changeServerRequested = true
    }

    /// `/?task=<id>`: a reminder tap opens the task it belongs to. An empty id (the test
    /// notification carries one) only brings the app forward.
    func show(task id: String) {
        guard !id.isEmpty else { return }
        pendingPath = path([URLQueryItem(name: "task", value: id)])
    }

    /// `/task/<id>?complete`: the task's page asking Complete task, the web app's own question
    /// (complete-link D2); nothing completes until the person answers there.
    func show(completeLink id: String) {
        guard !id.isEmpty else { return }
        pendingPath = "/task/" + (id.addingPercentEncoding(withAllowedCharacters: Self.unreserved) ?? "") + "?complete"
    }

    /// `/?reminder=<id>&action=done|snooze|dismiss`: the web app's own reminder operations.
    /// `at`: the firing the notification showed, which a Done answers (#2183).
    func show(reminder id: String, action: String?, at: Int64? = nil) {
        guard let path = Self.reminderPath(id: id, action: action, at: at) else { return }
        pendingPath = path
    }

    /// The address of a reminder's action, as the fixture `actions.json` writes it; nil without an id.
    nonisolated static func reminderPath(id: String, action: String?, at: Int64? = nil) -> String? {
        guard !id.isEmpty else { return nil }
        var items = [URLQueryItem(name: "reminder", value: id)]
        if let action = action?.lowercased(), Notifications.actions.contains(action) {
            items.append(URLQueryItem(name: "action", value: action))
            if let at, at > 0 { items.append(URLQueryItem(name: "at", value: String(at))) }
        }
        return query(items)
    }

    /// `/?add=<text>`: quick capture from another app; `&list=<list>` from a List widget's +, whose
    /// list a new task goes to (widget-list-choice D4).
    func show(add text: String, list: String? = nil) {
        var items = [URLQueryItem(name: "add", value: text)]
        if let list, !list.isEmpty, list.count <= 208 { items.append(URLQueryItem(name: "list", value: list)) }
        pendingPath = path(items)
    }

    /// Values are percent-encoded to unreserved characters only, so a `+`, an `&` or a
    /// non-ASCII letter cannot turn into a separator or a space on the other side.
    private nonisolated static let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")

    /// The page at `list`, with the link's `task` open over it when it names one (a widget's row,
    /// task-back-returns D2): Back returns to the list.
    private static func path(_ list: String, task query: [URLQueryItem]) -> String {
        guard let id = query.first(where: { $0.name == "task" })?.value, let encoded = WidgetPublication.segment(id) else { return list }
        return list + "?task=" + encoded
    }

    private func path(_ items: [URLQueryItem]) -> String { Self.query(items) }

    private nonisolated static func query(_ items: [URLQueryItem]) -> String {
        let query = items.map { item in
            let value = (item.value ?? "").addingPercentEncoding(withAllowedCharacters: Self.unreserved) ?? ""
            return "\(item.name)=\(value)"
        }
        return "/?" + query.joined(separator: "&")
    }

    /// The app's own web storage: sessions, the cached web app and its IndexedDB.
    private func webDataCleanup() {
        let store = WKWebsiteDataStore.default()
        store.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast) {}
    }
}
