import Foundation
import Security
import UIKit

/// Reminders on time through the push relay (ios-push-relay D7, D9): Apple's address of this
/// phone and the due token, handed to the web app, which registers both with the user's own
/// server. The app itself contacts Apple, and that server when it drops the token.
@MainActor
final class ApplePush {
    /// What the app does outside itself, replaced in the tests.
    struct System {
        var authorize: @MainActor () async -> Bool = { await Reminders.shared.authorize() }
        var authorized: @MainActor () async -> Bool = { await Reminders.shared.authorized() }
        var connect: @MainActor () -> Void = { UIApplication.shared.registerForRemoteNotifications() }
        var disconnect: @MainActor () -> Void = { UIApplication.shared.unregisterForRemoteNotifications() }
        var origin: @MainActor () -> String? = { Prefs.shared.serverOrigin }
        var load: () -> DueDelivery? = DueDelivery.load
        var save: (DueDelivery) -> Bool = { $0.save() }
        var remove: () -> Void = DueDelivery.remove
        var goodbye: (DueDelivery) -> Void = { DueReminders.goodbye($0) }
        /// How long Apple's address is waited for.
        var patience: TimeInterval = 10
    }

    nonisolated static let capability = "apple-push"
    static let shared = ApplePush(environment: installed)

    /// The push environment this build is signed for; nil without the entitlement, and in the simulator.
    nonisolated static let installed: ShellApplePushEnvironment? = {
        #if targetEnvironment(simulator)
        return nil
        #else
        let profile = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision")
        return environment(profile: profile.map { (try? Data(contentsOf: $0)) ?? Data() })
        #endif
    }()

    /// Reads the entitlement from the build's provisioning profile. The App Store takes the
    /// profile out of what it signs, and that build always has the entitlement.
    nonisolated static func environment(profile: Data?) -> ShellApplePushEnvironment? {
        guard let profile else { return .production }
        guard let start = profile.range(of: Data("<?xml".utf8)),
              let end = profile.range(of: Data("</plist>".utf8), in: start.lowerBound..<profile.endIndex),
              let plist = try? PropertyListSerialization.propertyList(from: profile[start.lowerBound..<end.upperBound], format: nil) as? [String: Any],
              let entitlements = plist["Entitlements"] as? [String: Any],
              let value = entitlements["aps-environment"] as? String else { return nil }
        return ShellApplePushEnvironment(rawValue: value)
    }

    private let environment: ShellApplePushEnvironment?
    private let system: System
    /// Apple's address of this phone, once iOS gave it to this run of the app.
    private var address: String?
    /// The Reminder sound as last followed, also from before delivery was turned on.
    private var silent: Bool?
    private var waiting: [UUID: CheckedContinuation<String?, Never>] = [:]

    init(environment: ShellApplePushEnvironment?, system: System = System()) {
        self.environment = environment
        self.system = system
    }

    /// The delivery that is on, for the server in use.
    private var delivery: DueDelivery? { system.load().flatMap { $0.origin == system.origin() ? $0 : nil } }

    /// At every start while delivery is on: Apple may have given the phone another address.
    func start() {
        guard environment != nil, delivery != nil else { return }
        system.connect()
    }

    func received(_ token: Data) {
        let hex = token.map { String(format: "%02x", $0) }.joined()
        address = hex
        answer(hex)
    }

    func refused() { answer(nil) }

    private func answer(_ address: String?) {
        let asked = waiting
        waiting = [:]
        for continuation in asked.values { continuation.resume(returning: address) }
    }

    private func currentAddress() async -> String? {
        let id = UUID()
        return await withCheckedContinuation { continuation in
            waiting[id] = continuation
            system.connect()
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: UInt64(system.patience * 1_000_000_000))
                self.waiting.removeValue(forKey: id)?.resume(returning: nil)
            }
        }
    }

    /// `applePushRegister`: asks for the permission, and hands over a new due token this once.
    func register() async -> String {
        guard let environment else { return Self.json(.unavailable) }
        guard await system.authorize() else { return Self.json(.denied) }
        guard let origin = system.origin(), let address = await currentAddress(), let token = Self.mint(),
              system.origin() == origin, system.save(DueDelivery(token: token, origin: origin, address: address, silent: silent ?? delivery?.silent ?? false))
        else { return Self.json(.failed) }
        return Self.json(ShellApplePushRegistration(token: address, environment: environment, dueToken: token))
    }

    /// `applePushRenew`: the address again, never the due token.
    func renew() async -> String {
        guard let environment else { return Self.json(.unavailable) }
        guard self.delivery != nil, let address = await currentAddress(), var held = self.delivery else { return Self.json(.failed) }
        if held.address != address {
            held.address = address
            guard system.save(held) else { return Self.json(.failed) }
        }
        return Self.json(ShellApplePushToken(token: address, environment: environment))
    }

    /// `applePushState`: asks nobody anything.
    func state() async -> String {
        let authorized = await system.authorized()
        let held = delivery
        return Self.json(ShellApplePushState(available: environment != nil, authorized: authorized, registered: held != nil,
                                             tokenChanged: held != nil && address != nil && address != held?.address))
    }

    /// `applePushForget`, and another server: the due token goes, and Apple stops delivering to this phone.
    /// The server the token was for drops the registration with it, also when the web app that
    /// made it is gone: another server, a session that ended.
    func forget() {
        if let held = system.load() { system.goodbye(held) }
        system.remove()
        address = nil
        guard environment != nil else { return }
        system.disconnect()
    }

    /// The account's Reminder sound, for the reminders that come through the relay.
    func follow(silent: Bool) {
        self.silent = silent
        guard environment != nil, var held = delivery, held.silent != silent else { return }
        held.silent = silent
        _ = system.save(held)
    }

    /// base64url of 32 random bytes.
    static func mint() -> String? {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { return nil }
        return Data(bytes).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }

    private static func json(_ error: ShellApplePushError) -> String { json(["error": error.rawValue]) }

    private static func json<T: Encodable>(_ value: T) -> String {
        guard let data = try? JSONEncoder().encode(value) else { return "{\"error\":\"failed\"}" }
        return String(decoding: data, as: UTF8.self)
    }
}

/// A background wake through the relay (`refresh`, ios-push-relay D9): the same hidden run as
/// the hourly refresh, so the schedule and the widgets follow a change made elsewhere. Best
/// effort: iOS may delay or drop it, and a reminder the phone misses comes as a `due` wake.
@MainActor
enum RemoteWake {
    /// iOS allows about 30 seconds from the push to the answer.
    nonisolated static let budget: TimeInterval = 25
    /// Less than this is not worth a run.
    nonisolated static let least: TimeInterval = 5

    nonisolated static func isRefresh(_ userInfo: [AnyHashable: Any]) -> Bool {
        ((userInfo["aps"] as? [String: Any])?["content-available"] as? NSNumber)?.intValue == 1
    }

    /// Runs the web app, after a run already going (which may have read the server before the
    /// change), all within `budget`.
    static func run(budget: TimeInterval = RemoteWake.budget, least: TimeInterval = RemoteWake.least, busy: () -> Bool,
                    start: (TimeInterval) async -> Bool) async -> UIBackgroundFetchResult {
        let end = Date().addingTimeInterval(budget)
        while busy() {
            guard end.timeIntervalSinceNow > least else { return .noData }
            try? await Task.sleep(nanoseconds: 300_000_000)
        }
        return await start(end.timeIntervalSinceNow) ? .newData : .failed
    }

    static func received(_ userInfo: [AnyHashable: Any]) async -> UIBackgroundFetchResult {
        // On screen, the web app hears of the change by itself.
        guard isRefresh(userInfo), UIApplication.shared.applicationState != .active,
              let origin = Prefs.shared.serverOrigin.flatMap(URL.init(string:)) else { return .noData }
        let hidden = HiddenRun.shared(for: origin)
        return await run(busy: { hidden.busy }, start: { await hidden.start(budget: $0) })
    }
}
