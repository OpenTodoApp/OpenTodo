import Foundation
#if canImport(WebKit)
import WebKit
#endif

/// The version 2 channel, the shell's side (bridge-contract D4 to D7): native surfaces ask the
/// web app for views, subscribe to them, send intents and exchange events, as JSON envelopes
/// read with the generated contract types. No task semantics here: the web app computes every
/// view and applies every intent. The same behaviour as the Android app's `SurfaceChannel`.
///
/// One thread (the main thread): `receive` takes the page's messages, `connect` the way to
/// send to the page. Messages sent before the page has spoken wait, at most `maxQueued`. When
/// the page says `ready` (a reload, another sign-in) the open subscriptions are sent again, so
/// a surface keeps its view across reloads.
final class SurfaceChannel {
    static let maxMessage = 512 * 1024
    static let maxSubscriptions = 16
    static let maxQueued = 64

    /// The end of a query or an intent.
    enum Answer: Equatable {
        case data(ContractRaw?)
        /// A failure; `code` is nil for one this build does not know.
        case failed(ShellChannelErrorCode?, String?)
    }

    private final class Sub {
        let name: String
        let args: ContractRaw?
        let onValue: (ContractRaw) -> Void
        let onFailed: (Answer) -> Void
        var seq = -1
        init(name: String, args: ContractRaw?, onValue: @escaping (ContractRaw) -> Void, onFailed: @escaping (Answer) -> Void) {
            self.name = name; self.args = args; self.onValue = onValue; self.onFailed = onFailed
        }
    }

    private let newId: () -> String
    private var send: ((String) -> Void)?
    /// Messages waiting for the page, with the id of a query's or an intent's answer.
    private var queued: [(answer: String?, json: String)] = []
    private var pending: [String: (Answer) -> Void] = [:]
    /// Queries and intents the page has, whose answers have not come yet.
    private var asked: Set<String> = []
    private var subs: [String: Sub] = [:]
    private var order: [String] = []
    private var listeners: [String: [(ContractRaw?) -> Void]] = [:]
    /// Messages dropped so far, by reason (D4: logged locally, shown in Diagnostics).
    private(set) var dropped: [String: Int] = [:]

    init(newId: @escaping () -> String = { UUID().uuidString.lowercased() }) {
        self.newId = newId
    }

    /// Subscriptions open now.
    var subscriptions: Int { subs.count }
    /// Whether the page has spoken since the web view loaded it.
    var connected: Bool { send != nil }

    /// The way to the page; sends what waited.
    func connect(_ to: @escaping (String) -> Void) {
        send = to
        let waiting = queued
        queued = []
        for m in waiting {
            if let id = m.answer { asked.insert(id) }
            to(m.json)
        }
    }

    /// The page went away (a new document, or its process ended); messages wait for the next one.
    /// What the old page was asked will never be answered: each ends as failed, so a pull to
    /// refresh stops spinning and a row hidden for its intent comes back, instead of waiting forever.
    func disconnect() {
        send = nil
        let unanswered = asked
        asked = []
        for id in unanswered { pending.removeValue(forKey: id)?(.failed(nil, "page gone")) }
    }

    /// A one-off read of view `name`.
    func query(_ name: String, args: ContractRaw? = nil, done: @escaping (Answer) -> Void) {
        let id = newId()
        pending[id] = done
        post(ShellChannelMessage(id: id, kind: .query, name: name, args: args))
    }

    /// Subscribes to view `name`: `onValue` gets its first value and every later one. Returns
    /// the subscription's id, or nil over `maxSubscriptions`.
    @discardableResult
    func subscribe(_ name: String, args: ContractRaw? = nil, onFailed: @escaping (Answer) -> Void = { _ in }, onValue: @escaping (ContractRaw) -> Void) -> String? {
        guard subs.count < Self.maxSubscriptions else { return nil }
        let id = newId()
        subs[id] = Sub(name: name, args: args, onValue: onValue, onFailed: onFailed)
        order.append(id)
        post(ShellChannelMessage(id: id, kind: .subscribe, name: name, args: args))
        return id
    }

    func unsubscribe(_ id: String) {
        guard subs.removeValue(forKey: id) != nil else { return }
        order.removeAll { $0 == id }
        post(ShellChannelMessage(id: id, kind: .unsubscribe))
    }

    /// Sends intent `name`; `done` gets the web app's answer (applied, queued or why not).
    func intent(_ name: String, args: ContractRaw? = nil, done: @escaping (Answer) -> Void) {
        let id = newId()
        pending[id] = done
        post(ShellChannelMessage(id: id, kind: .intent, name: name, args: args))
    }

    /// Sends one of the shell's events (`visible`, `hidden`, `memory-low`, `frame` with its `data`).
    func event(_ name: String, data: ContractRaw? = nil) {
        precondition(Contract.shellEvents.contains(name), "not a shell event: \(name)")
        post(ShellChannelMessage(id: newId(), kind: .event, name: name, data: data))
    }

    /// Listens for one of the page's events.
    func on(_ name: String, _ fn: @escaping (ContractRaw?) -> Void) {
        listeners[name, default: []].append(fn)
    }

    /// A message from the page.
    func receive(_ json: String) {
        guard json.utf8.count <= Self.maxMessage else { return drop("size") }
        let m: ShellChannelMessage
        do {
            m = try Contract.decode(ShellChannelMessage.self, from: json)
        } catch let ContractError.invalid(at) where at.hasSuffix(".v") {
            return drop("version")
        } catch {
            return drop("invalid")
        }
        switch m.kind {
        case .answer:
            answer(m)
        case .push:
            guard let sub = subs[m.id] else { return drop("unknown-id") }
            guard let seq = m.seq, let data = m.data else { return drop("invalid") }
            // A push older than what the surface has, or a repeat, changes nothing.
            guard seq > sub.seq else { return drop("stale") }
            sub.seq = seq
            sub.onValue(data)
        case .event:
            guard let name = m.name else { return drop("invalid") }
            // An event this build does not know is ignored (D7).
            guard Contract.pageEvents.contains(name) else { return }
            if name == "ready" { resubscribe() }
            listeners[name]?.forEach { $0(m.data) }
        default:
            // The page sends answers, pushes and events only.
            drop("kind")
        }
    }

    private func answer(_ m: ShellChannelMessage) {
        if let done = pending.removeValue(forKey: m.id) {
            asked.remove(m.id)
            done(m.error.map { .failed($0.code, $0.message) } ?? .data(m.data))
            return
        }
        guard let sub = subs[m.id] else { return drop("unknown-id") }
        if let error = m.error {
            subs.removeValue(forKey: m.id)
            order.removeAll { $0 == m.id }
            sub.onFailed(.failed(error.code, error.message))
            return
        }
        guard let data = m.data else { return drop("invalid") }
        sub.seq = m.seq ?? 0
        sub.onValue(data)
    }

    /// The page is new: it knows none of the subscriptions, so each is sent again.
    private func resubscribe() {
        for id in order {
            guard let sub = subs[id] else { continue }
            sub.seq = -1
            post(ShellChannelMessage(id: id, kind: .subscribe, name: sub.name, args: sub.args))
        }
    }

    private func post(_ m: ShellChannelMessage) {
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        guard let data = try? encoder.encode(m), let json = String(data: data, encoding: .utf8) else { return drop("invalid") }
        let answer = m.kind == .query || m.kind == .intent ? m.id : nil
        guard data.count <= Self.maxMessage else {
            if let answer { pending.removeValue(forKey: answer)?(.failed(nil, "too large")) }
            return drop("size")
        }
        if let send {
            if let answer { asked.insert(answer) }
            return send(json)
        }
        if queued.count >= Self.maxQueued {
            // The oldest message goes; a query or an intent among them is told so.
            if let gone = queued.removeFirst().answer { pending.removeValue(forKey: gone)?(.failed(nil, "queue full")) }
            drop("queue")
        }
        queued.append((answer, json))
    }

    private func drop(_ reason: String) {
        dropped[reason, default: 0] += 1
    }
}

#if canImport(WebKit)
/// The page's channel port on iOS (D4): `opentodoChannel` takes the page's messages from the
/// configured origin's main frame, and `callAsyncJavaScript` in the page world hands the
/// shell's to `window.__opentodoChannel.receive`.
@MainActor
final class ChannelPort: NSObject, WKScriptMessageHandler {
    static let handlerName = "opentodoChannel"

    let channel = SurfaceChannel()
    private let origin: URL
    weak var webView: WKWebView?

    init(origin: URL) {
        self.origin = origin
    }

    func install(into controller: WKUserContentController) {
        controller.add(self, contentWorld: .page, name: Self.handlerName)
    }

    /// A new document: what the shell sends waits until it speaks.
    func pageChanged() {
        channel.disconnect()
    }

    nonisolated func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        MainActor.assumeIsolated {
            let frameOrigin = message.frameInfo.securityOrigin
            guard message.name == Self.handlerName,
                  Bridge.accepts(scheme: frameOrigin.protocol, host: frameOrigin.host, port: frameOrigin.port,
                                 mainFrame: message.frameInfo.isMainFrame, configured: origin),
                  let json = message.body as? String
            else { return }
            if !channel.connected {
                channel.connect { [weak self] json in
                    self?.webView?.callAsyncJavaScript("window.__opentodoChannel && window.__opentodoChannel.receive(m)",
                                                       arguments: ["m": json], in: nil, in: .page, completionHandler: nil)
                }
            }
            channel.receive(json)
        }
    }
}
#endif
