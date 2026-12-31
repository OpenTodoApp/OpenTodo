import Foundation
import UIKit
import WebKit

/// The system bars the web app asks for (theme-engine D8, native-shells "System bars
/// follow the app's theme"): `{"color":"#rrggbb","dark":true|false}`, pinned by the shared
/// bridge fixture system-bars.json. On iPhone the status bar is drawn over the page, so the
/// colour goes to the web view's background and under-page area (what shows before the
/// page draws, behind the bars and when the page is pulled past its end).
struct SystemBars: Equatable {
    static let changed = Notification.Name("app.opentodo.systemBars")
    let hex: String
    /// The icons on the colour must be light.
    let lightIcons: Bool

    /// The bars of a payload, or nil for a malformed one: the shell then keeps its bars.
    static func parse(_ json: String) -> SystemBars? {
        guard json.utf8.count <= 200, let bars = try? Contract.decode(ShellSystemBars.self, from: json) else { return nil }
        return SystemBars(hex: bars.color, lightIcons: bars.dark)
    }

    var color: UIColor {
        let v = Int(hex.dropFirst(), radix: 16) ?? 0
        return UIColor(red: CGFloat((v >> 16) & 0xff) / 255, green: CGFloat((v >> 8) & 0xff) / 255, blue: CGFloat(v & 0xff) / 255, alpha: 1)
    }
}

/// Haptic feedback through the bridge (shell-repairs D5, haptic-kinds D1, capability
/// `haptics`): WebKit has no `navigator.vibrate`, so the web app names a kind and the shell
/// plays the platform's own feedback. The kinds are pinned by the shared bridge fixture
/// haptics.json.
enum Haptics {
    enum Kind: String, CaseIterable {
        /// A light tap: a step of a drag, a lifted row.
        case tick
        /// A task was completed.
        case success
        /// Something needs attention.
        case warning
        /// Something failed (a failure toast).
        case error
        /// A switch flipped or a segment chosen.
        case selection
    }

    /// The kind of a handed-over name; a name this shell does not know plays `tick`, so a newer page never fails.
    static func kind(_ name: String) -> Kind { Kind(rawValue: name) ?? .tick }

    /// Only an iPhone has the engine; an iPad would show a switch that does nothing.
    @MainActor static var available: Bool { UIDevice.current.userInterfaceIdiom == .phone }

    @MainActor static func play(_ kind: Kind) {
        switch kind {
        case .tick: UIImpactFeedbackGenerator(style: .light).impactOccurred()
        case .success: UINotificationFeedbackGenerator().notificationOccurred(.success)
        case .warning: UINotificationFeedbackGenerator().notificationOccurred(.warning)
        case .error: UINotificationFeedbackGenerator().notificationOccurred(.error)
        case .selection: UISelectionFeedbackGenerator().selectionChanged()
        }
    }
}

/// A tap on the status bar reaches the page (status-bar-scroll-top D1, D2, capability
/// `scroll-top`): the page scrolls an inner element, so the web view's own scroll view has
/// nothing to scroll to the top. The shell runs `script` instead, and the page scrolls its
/// frontmost scroller. Pinned by the shared bridge fixture scroll-top.json.
enum ScrollTop {
    static let capability = "scroll-top"
    static let script = "window.dispatchEvent(new CustomEvent('opentodo:scroll-top'))"
}

/// Who answers a pull down (pull-to-sync D4, capability `pull-refresh`): the shell's own
/// refresh control, which reloads the page, until the page showing says it handles the
/// pull itself (the web app's pull to sync). A newer web app says so on every load; an
/// older one never does and keeps the reload. The call is pinned by the shared bridge
/// fixture pull.json.
/// The page's first frame with the app's own content is drawn (shell-reveal-on-paint D1,
/// capability `first-paint`): the visible app shows its web view without waiting for the
/// page's load. An older web app never says it; the load and the cap still show the page.
/// The call is pinned by the shared bridge fixture painted.json.
enum FirstPaint {
    static let painted = Notification.Name("app.opentodo.painted")
    static let capability = "first-paint"
    static let method = "painted"
}

struct PullRefresh: Equatable {
    static let handled = Notification.Name("app.opentodo.pullHandled")
    static let capability = "pull-refresh"
    static let method = "pullHandled"

    /// The page showing said it handles the pull.
    private(set) var pageHandles = false

    /// Whether the shell's own refresh control is on.
    var native: Bool { !pageHandles }

    /// The page called `pullHandled`.
    mutating func handledByPage() { pageHandles = true }

    /// Another page loaded (a reload, an older web app, a sign-in page): nothing is said yet.
    mutating func pageLoaded() { pageHandles = false }
}

/// What the bridge needs from the app: prompts, the biometric store, the system browser.
@MainActor
protocol BridgeActions: AnyObject {
    func bridgedScheduleReminders(_ json: String) async -> String
    func bridgedTestNotification() async -> Bool
    /// ios-withdraw-reminders D1: the reminders of completed tasks, whose shown notifications go.
    func bridgedWithdrawReminders(_ json: String)
    func bridgedPublishWidget(_ json: String)
    func bridgedBiometricStore(_ keyB64: String) async -> Bool
    func bridgedBiometricRead() async -> String?
    func bridgedBiometricForget()
    func bridgedOpenExternal(_ url: String)
    /// app-links D6: a link into another app the page's list allows (checked by the bridge).
    func bridgedOpenAppLink(_ url: String)
    func bridgedSetSystemBars(_ json: String)
    func bridgedHaptic(_ kind: String)
    func bridgedPlayCompletionSound()
    /// `json`: the run's result (`ShellRunResult`), empty when the web app gave none.
    func bridgedBackgroundDone(_ json: String)
    func bridgedPullHandled()
    func bridgedPainted()
    /// focus-live-activity D1: the whole Focus session; only the visible app shows it.
    func bridgedPublishFocus(_ json: String)
    /// apple-shortcuts D3: the lines from Siri that wait to become tasks, in either run.
    func bridgedReadCaptures() -> String
    func bridgedAckCaptures(_ json: String)
    func bridgedForgetCaptures()
    /// ios-push-relay D9: delivery through the push relay; each answers JSON (`ShellApplePush…`).
    func bridgedApplePushRegister() async -> String
    func bridgedApplePushRenew() async -> String
    func bridgedApplePushState() async -> String
    func bridgedApplePushForget()
}

/// The bridge, version 1 (native-shells D5): a document-start script that defines
/// `window.opentodoShell` on the configured origin only, and one message handler that
/// answers it. Every method is optional for the web app, and the shape is the Android
/// app's, so `web/src/lib/shell.ts` needs no change.
@MainActor
final class Bridge: NSObject, WKScriptMessageHandlerWithReply {
    static let version = 1
    static let handlerName = "opentodoNative"
    static let maxMessage = 2 * 1024 * 1024

    private let origin: URL
    /// Strong: the host holds nothing back, and the message handler outlives every call.
    private let actions: BridgeActions

    init(origin: URL, actions: BridgeActions) {
        self.origin = origin
        self.actions = actions
    }

    /// The capabilities this shell offers, in the contract's names. `share`: the shell has
    /// a screen (the background run has none, so it lists nothing a person would see or
    /// feel); `haptics`: the device can play them; `pull-refresh`: the visible app has a
    /// refresh control the page can take over (pull-to-sync D4); `first-paint`: the visible
    /// app hides its web view until the page has drawn (shell-reveal-on-paint D2); `focus`: the
    /// visible app shows the Focus session as a Live Activity (focus-live-activity). No `files`: WebKit
    /// downloads what the web app saves (shell-repairs D3). No `alarm-settings`: iOS has
    /// no exact-alarm permission. `background` (shell-reminders-on D4) is only ever
    /// listed without a screen: the run that can be told it is done. `badge`: the app sets its
    /// icon badge from the widgets' publication, in either run (ios-app-icon-badge D1).
    /// `surfaces` (bridge-contract D4): the version 2 channel, with `schema` in the page script;
    /// the visible app only. `frame` (native-chrome-ios D1): the native frame, on an iPhone with iOS 17.
    /// `list-reorder` (native-list-reorder): with the frame, a native list's drag sends the list's route with `reorder`;
    /// `list-move` (native-list-move): it carries a row into another section the view marks `across`.
    /// `list-select` (native-list-select): the list selects on the native screen and carries ticked rows together.
    /// `row-details` (native-row-details): with the frame, the native rows draw Detailed rows, their notes and every fact.
    /// `withdraw-reminders` (ios-withdraw-reminders D6): a completed task's shown reminders go, in either run.
    /// `capture` (apple-shortcuts D3): the web app files the lines added with Siri, in either run.
    /// `apple-push` (ios-push-relay D9): a build with the push entitlement, in either run; only the visible app registers.
    static func capabilities(biometric: Bool, share: Bool, haptics: Bool = true, surfaces: Bool = true, frame: Bool = false,
                             applePush: Bool = ApplePush.installed != nil) -> [String] {
        var caps = ["reminders", "widgets", "badge", Reminders.withdrawCapability, CaptureQueue.capability]
        if share { caps += ["share", "links", "obsidian-links", AppLink.capability, "system-bars", PullRefresh.capability, FirstPaint.capability, "completion-sound", ScrollTop.capability, "focus"] }
        if share && haptics { caps.append("haptics") }
        if !share { caps.append("background") }
        if biometric { caps.append("biometric") }
        if applePush { caps.append(ApplePush.capability) }
        if share && surfaces { caps.append("surfaces") }
        if share && surfaces && frame { caps += ["frame", "list-reorder", "list-move", "list-select", "row-details", "projects-native", "day-picker", "search", "board-native", "frame-drawer"] }
        return caps
    }

    /// What the background run lists: no screen, so no prompt of any kind.
    static var backgroundCapabilities: [String] { capabilities(biometric: false, share: false, haptics: false) }

    func install(into controller: WKUserContentController, app: String, capabilities: [String]) {
        controller.addScriptMessageHandler(self, contentWorld: .page, name: Self.handlerName)
        controller.addUserScript(WKUserScript(source: Self.script(origin: origin, app: app, capabilities: capabilities),
                                              injectionTime: .atDocumentStart,
                                              forMainFrameOnly: true))
    }

    nonisolated func userContentController(_ controller: WKUserContentController,
                                           didReceive message: WKScriptMessage,
                                           replyHandler: @escaping (Any?, String?) -> Void) {
        MainActor.assumeIsolated {
            let frameOrigin = message.frameInfo.securityOrigin
            guard message.name == Self.handlerName,
                  Self.accepts(scheme: frameOrigin.protocol, host: frameOrigin.host, port: frameOrigin.port,
                               mainFrame: message.frameInfo.isMainFrame, configured: origin),
                  let body = message.body as? [String: Any],
                  let method = body["m"] as? String
            else { return replyHandler(nil, "refused") }
            let args = (body["a"] as? [Any]) ?? []
            if let first = args.first as? String, first.utf8.count > Self.maxMessage { return replyHandler(nil, "too_large") }
            handle(method: method, args: args, reply: replyHandler)
        }
    }

    /// The origin decision of every message: answered only from the main frame of a page
    /// whose security origin (the parts WebKit reports) is the configured server's.
    /// Pinned by BridgeTests (OpenTodoTests/ShellDataTests.swift).
    nonisolated static func accepts(scheme: String, host: String, port: Int, mainFrame: Bool, configured: URL) -> Bool {
        mainFrame && !host.isEmpty && Origin.signature(scheme: scheme, host: host, port: port) == Origin.signature(configured)
    }

    private func handle(method: String, args: [Any], reply: @escaping (Any?, String?) -> Void) {
        let string = { (i: Int) -> String in (args.count > i ? args[i] as? String : nil) ?? "" }
        let answer = { (value: Any?) in MainActor.assumeIsolated { reply(value, nil) } }
        switch method {
        case "scheduleReminders":
            let json = string(0)
            Task { @MainActor in answer(await actions.bridgedScheduleReminders(json)) }
        case "testNotification":
            Task { @MainActor in answer(await actions.bridgedTestNotification()) }
        case "withdrawReminders":
            actions.bridgedWithdrawReminders(string(0))
            reply(nil, nil)
        case "publishWidget":
            actions.bridgedPublishWidget(string(0))
            reply(nil, nil)
        case "biometricStore":
            let key = string(0)
            Task { @MainActor in answer(await actions.bridgedBiometricStore(key)) }
        case "biometricRead":
            Task { @MainActor in answer(await actions.bridgedBiometricRead()) }
        case "biometricForget":
            actions.bridgedBiometricForget()
            reply(nil, nil)
        case "openExternal":
            let url = string(0)
            if Self.externalLink(url) { actions.bridgedOpenExternal(url) }
            reply(nil, nil)
        case "openAppLink":
            // app-links D6: only a scheme on the viewer's list the page passes, never a denied one.
            let url = string(0)
            if AppLink.allows(AppLink.list(string(1)), url) { actions.bridgedOpenAppLink(url) }
            reply(nil, nil)
        case "setSystemBars":
            actions.bridgedSetSystemBars(string(0))
            reply(nil, nil)
        case "haptic":
            actions.bridgedHaptic(string(0))
            reply(nil, nil)
        case "playCompletionSound":
            if args.isEmpty { actions.bridgedPlayCompletionSound() }
            reply(nil, nil)
        case "backgroundDone":
            actions.bridgedBackgroundDone(string(0))
        case PullRefresh.method:
            actions.bridgedPullHandled()
            reply(nil, nil)
        case FirstPaint.method:
            actions.bridgedPainted()
            reply(nil, nil)
        case "publishFocus":
            actions.bridgedPublishFocus(string(0))
            reply(nil, nil)
        case "readCaptures":
            reply(actions.bridgedReadCaptures(), nil)
        case "ackCaptures":
            actions.bridgedAckCaptures(string(0))
            reply(nil, nil)
        case "forgetCaptures":
            actions.bridgedForgetCaptures()
            reply(nil, nil)
        case "applePushRegister":
            Task { @MainActor in answer(await actions.bridgedApplePushRegister()) }
        case "applePushRenew":
            Task { @MainActor in answer(await actions.bridgedApplePushRenew()) }
        case "applePushState":
            Task { @MainActor in answer(await actions.bridgedApplePushState()) }
        case "applePushForget":
            actions.bridgedApplePushForget()
            reply(nil, nil)
        default:
            reply(nil, "unknown_method")
        }
    }

    static func safeExternal(_ url: String) -> Bool {
        guard let scheme = URLComponents(string: url)?.scheme?.lowercased() else { return false }
        return ["https", "http", "mailto", "tel"].contains(scheme)
    }

    /// What the bridge's openExternal hands to the system: `safeExternal`, or an Obsidian
    /// note link of the one accepted shape (obsidian-origin, capability `obsidian-links`).
    /// Navigation of the web view never opens an Obsidian link: only this method does.
    static func externalLink(_ url: String) -> Bool {
        safeExternal(url) || obsidianNote(url)
    }

    /// An Obsidian note link (obsidian-origin D2): `obsidian://open?` then exactly `vault`
    /// (1–255 characters) and `file` (1–1024, not starting with "/") once each, at most
    /// 2048 bytes. Every other Obsidian action can write or run something, and `path=`
    /// opens any file. The rule of internal/origin/obsidian.go and web/src/lib/taskOrigin.ts,
    /// pinned by the bridge fixture external-links.json.
    static func obsidianNote(_ url: String) -> Bool {
        let prefix = "obsidian://open?"
        guard url.hasPrefix(prefix), url.utf8.count <= 2048 else { return false }
        let parts = url.utf8.dropFirst(prefix.utf8.count).split(separator: UInt8(ascii: "&"), omittingEmptySubsequences: false)
        guard parts.count == 2 else { return false }
        var seen = Set<[UInt8]>()
        for part in parts {
            guard let eq = part.firstIndex(of: UInt8(ascii: "=")) else { return false }
            let name = Array(part[part.startIndex..<eq])
            guard seen.insert(name).inserted, let value = obsidianValue(Array(part[part.index(after: eq)...])) else { return false }
            let n = value.unicodeScalars.count
            switch String(decoding: name, as: UTF8.self) {
            case "vault": if n < 1 || n > 255 { return false }
            case "file": if n < 1 || n > 1024 || value.hasPrefix("/") { return false }
            default: return false
            }
        }
        return true
    }

    private static let obsidianValueBytes = Set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~!$'()*,;:@/%".utf8)

    /// Percent-decodes one value: only the allowed characters, well-formed escapes, valid UTF-8, no control characters.
    private static func obsidianValue(_ raw: [UInt8]) -> String? {
        var bytes: [UInt8] = []
        var i = 0
        while i < raw.count {
            let c = raw[i]
            guard obsidianValueBytes.contains(c) else { return nil }
            if c == UInt8(ascii: "%") {
                guard i + 2 < raw.count, let hi = hexDigit(raw[i + 1]), let lo = hexDigit(raw[i + 2]) else { return nil }
                bytes.append(hi << 4 | lo)
                i += 3
            } else {
                bytes.append(c)
                i += 1
            }
        }
        guard let text = String(bytes: bytes, encoding: .utf8) else { return nil }
        for s in text.unicodeScalars where s.value < 0x20 || (0x7f...0x9f).contains(s.value) { return nil }
        return text
    }

    private static func hexDigit(_ c: UInt8) -> UInt8? {
        switch c {
        case 48...57: return c - 48
        case 65...70: return c - 55
        case 97...102: return c - 87
        default: return nil
        }
    }

    /// The page side. The origin guard is repeated here because user scripts reach every
    /// page the web view opens; the message handler checks the origin again.
    static func script(origin: URL, app: String, capabilities: [String]) -> String {
        // Escaped as JavaScript literals, so a host or an app name cannot break out of its literal.
        let pageOrigin = JSON.jsString(Origin.pageOrigin(origin))
        let appLiteral = JSON.jsString(app)
        let caps = JSON.jsArray(capabilities)
        return """
        (function () {
          if (location.origin !== \(pageOrigin)) return;
          var h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.\(handlerName);
          if (!h || window.opentodoShell) return;
          function call(m, a) { return h.postMessage({ m: m, a: a || [] }) }
          window.opentodoShell = Object.freeze({
            bridge: \(version), platform: 'ios', app: \(appLiteral),\(capabilities.contains("surfaces") ? " schema: \(Contract.version)," : "")
            capabilities: Object.freeze(\(caps)),
            scheduleReminders: function (json) { return call('scheduleReminders', [String(json)]) },
            testNotification: function () { return call('testNotification') },
            withdrawReminders: function (json) { call('withdrawReminders', [String(json)]) },
            publishWidget: function (json) { call('publishWidget', [String(json)]) },
            biometricStore: function (key) { return call('biometricStore', [String(key)]) },
            biometricRead: function () { return call('biometricRead') },
            biometricForget: function () { call('biometricForget') },
            openExternal: function (url) { call('openExternal', [String(url)]) },
            openAppLink: function (url, schemes) { call('openAppLink', [String(url), String(schemes)]) },
            setSystemBars: function (json) { call('setSystemBars', [String(json)]) },
            haptic: function (kind) { call('haptic', [String(kind)]) },
            playCompletionSound: function () { call('playCompletionSound', []).catch(function () {}) },
            backgroundDone: function (json) { call('backgroundDone', json == null ? [] : [String(json)]) },
            pullHandled: function () { call('pullHandled') },
            painted: function () { call('painted') },
            publishFocus: function (json) { call('publishFocus', [String(json)]) },
            readCaptures: function () { return call('readCaptures') },
            ackCaptures: function (json) { call('ackCaptures', [String(json)]) },
            forgetCaptures: function () { call('forgetCaptures') },
            applePushRegister: function () { return call('applePushRegister') },
            applePushRenew: function () { return call('applePushRenew') },
            applePushState: function () { return call('applePushState') },
            applePushForget: function () { call('applePushForget') }
          });
        })();
        """
    }
}
