import UserNotifications
import XCTest
@testable import OpenTodo

/// ios-push-relay D7, D9: turning delivery through the relay on and off, against a stand-in for
/// iOS and the Keychain. The answers are the shapes the shared fixture apple-push-bridge.json pins.
@MainActor
final class ApplePushTests: XCTestCase {
    private final class Phone {
        var held: DueDelivery?
        var allowed = true
        var origin: String? = "https://todo.example.com"
        var connected = 0
        var disconnected = 0
        var goodbyes: [DueDelivery] = []
        var onConnect: (() -> Void)?
    }

    private let phone = Phone()

    private func push(_ environment: ShellApplePushEnvironment? = .production) -> ApplePush {
        let phone = phone
        var system = ApplePush.System()
        system.authorize = { phone.allowed }
        system.authorized = { phone.allowed }
        system.connect = { phone.connected += 1; phone.onConnect?() }
        system.disconnect = { phone.disconnected += 1 }
        system.origin = { phone.origin }
        system.load = { phone.held }
        system.save = { phone.held = $0; return true }
        system.remove = { phone.held = nil }
        system.goodbye = { phone.goodbyes.append($0) }
        system.patience = 0.2
        return ApplePush(environment: environment, system: system)
    }

    private func fixture() throws -> [String: Any] {
        let url = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("contract/fixtures/apple-push-bridge.json")
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    }

    private func keys(_ json: String) throws -> Set<String> { Set(try XCTUnwrap(JSON.object(json)).keys) }

    func testRegisteringHandsOverTheAddressAndANewDueToken() async throws {
        let push = push()
        phone.onConnect = { push.received(Data([0x0a, 0x1b, 0xff])) }
        let json = await push.register()
        let answer = try Contract.decode(ShellApplePushRegistration.self, from: json)
        XCTAssertEqual(answer.token, "0a1bff")
        XCTAssertEqual(answer.environment, .production)
        XCTAssertEqual(phone.held, DueDelivery(token: answer.dueToken, origin: "https://todo.example.com", address: "0a1bff"))
        XCTAssertEqual(try keys(json), Set(try XCTUnwrap(try fixture()["registration"] as? [String: Any]).keys))
        let again = try Contract.decode(ShellApplePushRegistration.self, from: await push.register())
        XCTAssertNotEqual(again.dueToken, answer.dueToken)
    }

    func testWhyItCouldNotBeTurnedOn() async throws {
        let unavailable = await push(nil).register()
        XCTAssertEqual(unavailable, #"{"error":"unavailable"}"#)
        XCTAssertEqual(phone.connected, 0)
        let silent = await push().register()
        XCTAssertEqual(silent, #"{"error":"failed"}"#, "Apple never answered")
        let refusing = push()
        phone.onConnect = { refusing.refused() }
        let refused = await refusing.register()
        XCTAssertEqual(refused, #"{"error":"failed"}"#)
        phone.allowed = false
        let denied = await push().register()
        XCTAssertEqual(denied, #"{"error":"denied"}"#)
        XCTAssertNil(phone.held)
    }

    /// The due token is handed over once: a renewal carries the address only, and keeps the token.
    func testARenewalNeverCarriesTheDueToken() async throws {
        phone.held = DueDelivery(token: "kept", origin: "https://todo.example.com", address: "aa")
        let push = push(.development)
        phone.onConnect = { push.received(Data([0xbb])) }
        let json = await push.renew()
        XCTAssertEqual(try keys(json), Set(try XCTUnwrap(try fixture()["renewal"] as? [String: Any]).keys))
        XCTAssertFalse(json.contains("kept"))
        XCTAssertEqual(try Contract.decode(ShellApplePushToken.self, from: json), ShellApplePushToken(token: "bb", environment: .development))
        XCTAssertEqual(phone.held, DueDelivery(token: "kept", origin: "https://todo.example.com", address: "bb"))
        phone.held = nil
        let nothing = await push.renew()
        XCTAssertEqual(nothing, #"{"error":"failed"}"#)
    }

    func testTheStateSaysWhenAppleChangedTheAddress() async throws {
        func state(_ push: ApplePush) async throws -> ShellApplePushState { try Contract.decode(ShellApplePushState.self, from: await push.state()) }
        let push = push()
        var now = try await state(push)
        XCTAssertEqual(now, ShellApplePushState(available: true, authorized: true, registered: false, tokenChanged: false))
        push.start()
        XCTAssertEqual(phone.connected, 0, "nothing is asked of Apple while delivery is off")
        phone.held = DueDelivery(token: "t", origin: "https://todo.example.com", address: "aa")
        phone.onConnect = { push.received(Data([0xaa])) }
        push.start()
        now = try await state(push)
        XCTAssertEqual(now, ShellApplePushState(available: true, authorized: true, registered: true, tokenChanged: false))
        push.received(Data([0xbb]))
        now = try await state(push)
        XCTAssertTrue(now.tokenChanged)
        // A token made for another server is not this one's.
        phone.origin = "https://other.example.com"
        now = try await state(push)
        XCTAssertFalse(now.registered)
        now = try await state(self.push(nil))
        XCTAssertFalse(now.available)
    }

    func testForgettingDeletesTheDueToken() {
        phone.held = DueDelivery(token: "t", origin: "https://todo.example.com", address: "aa")
        // Also one whose server was just left: that server is the one told.
        phone.origin = nil
        push().forget()
        XCTAssertNil(phone.held)
        XCTAssertEqual(phone.disconnected, 1)
        XCTAssertEqual(phone.goodbyes.map(\.token), ["t"])
        push().forget()
        XCTAssertEqual(phone.goodbyes.count, 1, "nothing to say without a token")
    }

    func testTheReminderSoundIsFollowed() {
        phone.held = DueDelivery(token: "t", origin: "https://todo.example.com", address: "aa")
        push().follow(silent: true)
        XCTAssertEqual(phone.held?.silent, true)
        XCTAssertNil(DueReminders.content([], silent: true).sound)
        XCTAssertNotNil(DueReminders.content([]).sound)
    }

    /// The sound set before delivery was turned on, and kept over a new registration.
    func testTheReminderSoundOutlivesARegistration() async {
        let push = push()
        push.follow(silent: true)
        phone.onConnect = { push.received(Data([0xaa])) }
        _ = await push.register()
        XCTAssertEqual(phone.held?.silent, true)
    }

    func testADueTokenIs32RandomBytesInBase64url() throws {
        let token = try XCTUnwrap(ApplePush.mint())
        XCTAssertEqual(token.count, 43)
        XCTAssertNotNil(token.range(of: "^[A-Za-z0-9_-]{43}$", options: .regularExpression))
        XCTAssertNotEqual(token, ApplePush.mint())
    }

    /// Only a build signed with the entitlement offers it.
    func testTheEntitlementIsReadFromTheProfile() throws {
        func profile(_ entitlements: String) -> Data {
            Data([0x30, 0x82]) + Data(#"<?xml version="1.0"?><plist version="1.0"><dict><key>Entitlements</key><dict>\#(entitlements)</dict></dict></plist>"#.utf8) + Data([0x00, 0xff])
        }
        XCTAssertEqual(ApplePush.environment(profile: profile("<key>aps-environment</key><string>development</string>")), .development)
        XCTAssertEqual(ApplePush.environment(profile: profile("<key>aps-environment</key><string>production</string>")), .production)
        XCTAssertNil(ApplePush.environment(profile: profile("")))
        XCTAssertNil(ApplePush.environment(profile: Data()))
        XCTAssertEqual(ApplePush.environment(profile: nil), .production, "the App Store's own signature carries no profile")
    }

    func testTheBridgeOffersIt() throws {
        for share in [true, false] {
            XCTAssertTrue(Bridge.capabilities(biometric: false, share: share, applePush: true).contains(ApplePush.capability))
            XCTAssertFalse(Bridge.capabilities(biometric: false, share: share, applePush: false).contains(ApplePush.capability))
        }
        let fixture = try fixture()
        XCTAssertEqual(fixture["capability"] as? String, ApplePush.capability)
        let script = Bridge.script(origin: try XCTUnwrap(URL(string: "https://todo.example.com")), app: "1.0.0", capabilities: [])
        for method in try XCTUnwrap(fixture["methods"] as? [String]) { XCTAssertTrue(script.contains("call('\(method)')"), method) }
    }

    func testABackgroundRunDoesNotRegister() async {
        let answer = await BridgeHost(interactive: false).bridgedApplePushRegister()
        XCTAssertEqual(answer, #"{"error":"unavailable"}"#)
    }

    // MARK: the background wake

    func testOnlyARefreshIsABackgroundWake() {
        XCTAssertTrue(RemoteWake.isRefresh(["aps": ["content-available": 1], "v": 1]))
        XCTAssertFalse(RemoteWake.isRefresh(["aps": ["mutable-content": 1]]))
        XCTAssertFalse(RemoteWake.isRefresh([:]))
    }

    func testAWakeEndsWithItsRun() async {
        var given: TimeInterval = 0
        let done = await RemoteWake.run(busy: { false }, start: { given = $0; return true })
        XCTAssertEqual(done, .newData)
        XCTAssertLessThanOrEqual(given, 25)
        XCTAssertGreaterThan(given, 20)
        let timedOut = await RemoteWake.run(busy: { false }, start: { _ in false })
        XCTAssertEqual(timedOut, .failed)
    }

    func testAWakeFollowsTheRunAlreadyGoingWithinItsBudget() async {
        var looks = 0
        let after = await RemoteWake.run(busy: { looks += 1; return looks < 3 }, start: { _ in true })
        XCTAssertEqual(after, .newData)
        let never = await RemoteWake.run(budget: 0.5, least: 0.1, busy: { true }, start: { _ in XCTFail("replaced a run"); return true })
        XCTAssertEqual(never, .noData)
    }
}

/// ios-push-relay D9: what the notification extension asks the server, and what it shows.
final class NotifyTests: XCTestCase {
    private let delivery = DueDelivery(token: "secret", origin: "https://todo.example.com", address: "aa")

    /// The server, answered from here.
    private final class Stub: URLProtocol {
        static var answer: (status: Int, headers: [String: String], body: String)?
        static var seen: [URLRequest] = []
        override class func canInit(with request: URLRequest) -> Bool { true }
        override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
        override func stopLoading() {}
        override func startLoading() {
            Self.seen.append(request)
            // No answer: a server that never replies.
            guard let answer = Self.answer, let url = request.url,
                  let response = HTTPURLResponse(url: url, statusCode: answer.status, httpVersion: "HTTP/1.1", headerFields: answer.headers) else { return }
            if let to = answer.headers["Location"].flatMap(URL.init(string:)) {
                client?.urlProtocol(self, wasRedirectedTo: URLRequest(url: to), redirectResponse: response)
            }
            client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: Data(answer.body.utf8))
            client?.urlProtocolDidFinishLoading(self)
        }
    }

    private func fetch(_ status: Int, _ body: String, headers: [String: String] = ["Content-Type": "application/json"]) async -> [DueReminders.Reminder] {
        Stub.answer = (status, headers, body)
        return await fetch()
    }

    private func fetch(timeout: TimeInterval = 5) async -> [DueReminders.Reminder] {
        Stub.seen = []
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [Stub.self]
        return await DueReminders.fetch(delivery, configuration: configuration, timeout: timeout)
    }

    func testTheServerIsAskedWithTheDueToken() async {
        let due = await fetch(200, #"{"reminders":[{"id":"r1","taskId":"t1","fireAt":1000,"title":"Water the plants"}]}"#)
        XCTAssertEqual(due, [DueReminders.Reminder(id: "r1", taskId: "t1", fireAt: 1000, title: "Water the plants")])
        XCTAssertEqual(Stub.seen.map { $0.url?.absoluteString }, ["https://todo.example.com/api/v1/push/apple/due"])
        XCTAssertEqual(Stub.seen.first?.value(forHTTPHeaderField: "Authorization"), "Bearer secret")
        XCTAssertEqual(DueReminders.timeout, 8)
    }

    func testAnythingButTheRemindersIsNothing() async {
        let cases = [
            await fetch(401, #"{"error":"unauthorized"}"#),
            await fetch(200, "<html>Sign in</html>", headers: ["Content-Type": "text/html"]),
            await fetch(200, #"{"reminders":[{"id":"","taskId":"t1","fireAt":1000}]}"#),
            await fetch(200, #"{"reminders":[{"id":"r1","taskId":"t1","fireAt":1e300}]}"#),
        ]
        for due in cases { XCTAssertEqual(due, []) }
        XCTAssertEqual(DueReminders.parse(Data(repeating: 0x20, count: DueReminders.maxAnswer + 1)), [])
    }

    /// Dropping the token takes the registration away on its own server.
    func testTheServerIsToldWhenTheTokenGoes() async throws {
        Stub.answer = (204, [:], "")
        Stub.seen = []
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [Stub.self]
        DueReminders.goodbye(delivery, configuration: configuration)
        for _ in 0..<50 where Stub.seen.isEmpty { try await Task.sleep(nanoseconds: 50_000_000) }
        XCTAssertEqual(Stub.seen.map(\.httpMethod), ["DELETE"])
        XCTAssertEqual(Stub.seen.first?.url?.absoluteString, "https://todo.example.com/api/v1/push/apple/due")
        XCTAssertEqual(Stub.seen.first?.value(forHTTPHeaderField: "Authorization"), "Bearer secret")
    }

    /// The token goes to the server and nowhere a login wall sends it.
    func testALoginWallsRedirectIsNotFollowed() async {
        let due = await fetch(302, "", headers: ["Location": "https://login.example.com/"])
        XCTAssertEqual(due, [])
        XCTAssertFalse(Stub.seen.contains { $0.url?.host == "login.example.com" })
    }

    func testAServerThatDoesNotAnswerIsGivenUp() async {
        Stub.answer = nil
        let due = await fetch(timeout: 0.5)
        XCTAssertEqual(due, [])
    }

    func testOneReminderIsShownAsOneScheduledOnThePhone() {
        let content = DueReminders.content([.init(id: "r1", taskId: "t1", fireAt: 1000, title: "Water the plants")])
        XCTAssertEqual(content.title, "Water the plants")
        XCTAssertEqual(content.categoryIdentifier, Reminders.categoryIdentifier)
        XCTAssertEqual(content.userInfo["reminder"] as? String, "r1")
        XCTAssertEqual(content.userInfo["task"] as? String, "t1")
        XCTAssertEqual((content.userInfo["at"] as? NSNumber)?.int64Value, 1000)
    }

    /// An encrypted account, or titles left out: the server sends none.
    func testWithoutATitleTheTextIsGeneric() {
        let content = DueReminders.content([.init(id: "r1", taskId: "t1", fireAt: 1000)])
        XCTAssertEqual(content.title, DueReminders.generic().title)
        XCTAssertFalse(content.body.isEmpty)
        XCTAssertNotEqual(content.body, "PUSH_DUE_BODY", "translated")
        XCTAssertEqual(content.userInfo["reminder"] as? String, "r1")
    }

    func testNothingKnownIsGenericAndHasNoButtons() {
        let content = DueReminders.content([])
        XCTAssertEqual(content.categoryIdentifier, "")
        XCTAssertTrue(content.userInfo.isEmpty)
        XCTAssertFalse(content.title.isEmpty)
    }

    func testSeveralRemindersAreCountedAndOpenToday() {
        let content = DueReminders.content([.init(id: "r1", taskId: "t1", fireAt: 1000, title: "One"), .init(id: "r2", taskId: "t2", fireAt: 1000)])
        XCTAssertTrue(content.body.contains("2"))
        XCTAssertEqual(content.categoryIdentifier, "")
        XCTAssertNotNil(content.userInfo["due"])
        XCTAssertEqual(Notifications.route(reminder: nil, task: nil, action: UNNotificationDefaultActionIdentifier, several: true), .today)
    }

    func testAReminderAlreadyShownIsLeftOut() {
        let a = DueReminders.Reminder(id: "a", taskId: "t", fireAt: 1_000_000), b = DueReminders.Reminder(id: "b", taskId: "t", fireAt: 1_120_000)
        let shown = DueReminders.Shown(identifier: "apple", reminders: ["opentodo.reminder.a"], date: Date(timeIntervalSince1970: 1001))
        XCTAssertEqual(DueReminders.fresh([a, b], shown: [shown]), [b])
        XCTAssertEqual(DueReminders.fresh([a], shown: [shown]), [a], "iOS shows something for each push")
        // One that counts several shows each of them.
        let both = DueReminders.content([a, b])
        let group = DueReminders.reminders(of: UNNotificationRequest(identifier: "apple", content: both, trigger: nil))
        XCTAssertEqual(group, ["opentodo.reminder.a", "opentodo.reminder.b"])
        // It also knows which firing, so a reminder moved to a later time still rings.
        XCTAssertEqual(DueReminders.firings(of: UNNotificationRequest(identifier: "apple", content: both, trigger: nil)),
                       ["opentodo.reminder.a": 1_000_000, "opentodo.reminder.b": 1_120_000])
        XCTAssertEqual(DueReminders.firings(of: UNNotificationRequest(identifier: "apple", content: DueReminders.content([a]), trigger: nil)), ["opentodo.reminder.a": 1_000_000])
        let c = DueReminders.Reminder(id: "c", taskId: "t", fireAt: 1_120_000)
        XCTAssertEqual(DueReminders.fresh([a, b, c], shown: [.init(identifier: "apple", reminders: group, date: Date(timeIntervalSince1970: 1100))]), [c])
        // An earlier firing of the same reminder is another one.
        let before = DueReminders.Shown(identifier: "apple", reminders: ["opentodo.reminder.a"], date: Date(timeIntervalSince1970: 100))
        XCTAssertEqual(DueReminders.fresh([a, b], shown: [before]), [a, b])
    }

    /// A pushed reminder is known by what it carries, so it is withdrawn and never doubled.
    func testAPushedReminderIsKnownByItsId() {
        let content = DueReminders.content([.init(id: "r1", taskId: "t1", fireAt: 1000)])
        XCTAssertEqual(DueReminders.reminders(of: UNNotificationRequest(identifier: "D1B5-apple", content: content, trigger: nil)), ["opentodo.reminder.r1"])
        XCTAssertEqual(DueReminders.reminders(of: UNNotificationRequest(identifier: "opentodo.reminder.r2", content: content, trigger: nil)), ["opentodo.reminder.r2"])
        XCTAssertEqual(DueReminders.reminders(of: UNNotificationRequest(identifier: "other", content: UNNotificationContent(), trigger: nil)), [])
    }

    /// encrypted-reminder-titles D7: the server sends an encrypted account's reminder without a
    /// title, and the phone's own notification, which the pushed one replaces, has it.
    func testAPushedReminderKeepsThePhonesOwnTitle() {
        func own(_ title: String?, due: String = "Today 14:00", task: String = "t1", at: Int64 = 1_000_000) -> UNNotificationRequest {
            let content = UNMutableNotificationContent()
            content.title = title ?? "OpenTodo reminder"
            content.body = title == nil ? "" : due
            content.userInfo = ["reminder": "r1", "task": task, "at": at]
            if title != nil { content.userInfo[DueReminders.titledKey] = true }
            return UNNotificationRequest(identifier: "opentodo.reminder.r1", content: content, trigger: nil)
        }
        let pushed = DueReminders.Reminder(id: "r1", taskId: "t1", fireAt: 1_000_000)
        func text(pending: [UNNotificationRequest] = [], shown: [UNNotificationRequest] = [], _ due: DueReminders.Reminder? = nil) -> [String] {
            let content = DueReminders.content(DueReminders.named([due ?? pushed], pending: pending, shown: shown))
            return [content.title, content.body]
        }
        let generic = [DueReminders.generic().title, DueReminders.generic().body]

        XCTAssertEqual(text(pending: [own("Call the plumber")]), ["Call the plumber", "Today 14:00"], "still waiting on the phone")
        XCTAssertEqual(text(shown: [own("Call the plumber")]), ["Call the plumber", "Today 14:00"], "already shown, and shown again")
        XCTAssertEqual(text(), generic, "the phone does not know it yet")
        XCTAssertEqual(text(pending: [own(nil)]), generic, "titles are off on the phone")
        XCTAssertEqual(text(pending: [own("Call the plumber", task: "t2")]), generic, "another task's")
        // The one waiting says what holds now: titles were turned off after the first was shown.
        XCTAssertEqual(text(pending: [own(nil)], shown: [own("Call the plumber")]), generic)
        // Another firing: its due text is of another time, and one shown then says nothing of now.
        XCTAssertEqual(text(pending: [own("Call the plumber", at: 9_000_000)]), ["Call the plumber", ""])
        XCTAssertEqual(text(shown: [own("Call the plumber", at: 1)]), generic)
        // The server's own title wins.
        XCTAssertEqual(text(pending: [own("Old name")], .init(id: "r1", taskId: "t1", fireAt: 1_000_000, title: "New name")), ["New name", ""])
        // What was pushed with the title keeps it when iOS has to show it once more.
        let first = DueReminders.content(DueReminders.named([pushed], pending: [own("Call the plumber")], shown: []))
        let again = UNNotificationRequest(identifier: "D1B5-apple", content: first, trigger: nil)
        XCTAssertEqual(text(shown: [again]), ["Call the plumber", "Today 14:00"])
    }

    /// The answer is read as before: `due` is the phone's own, never the server's.
    func testTheServersAnswerCarriesNoDueText() {
        let answer = DueReminders.parse(Data("{\"reminders\":[{\"id\":\"r1\",\"taskId\":\"t1\",\"fireAt\":1000,\"due\":7}]}".utf8))
        XCTAssertEqual(answer, [.init(id: "r1", taskId: "t1", fireAt: 1000)])
    }

    /// The extension is in the app, with its server access and no data collection.
    func testTheExtensionShips() throws {
        let appex = try XCTUnwrap(Bundle.main.builtInPlugInsURL).appendingPathComponent("OpenTodoNotify.appex")
        let bundle = try XCTUnwrap(Bundle(url: appex))
        let point = (bundle.infoDictionary?["NSExtension"] as? [String: Any])?["NSExtensionPointIdentifier"] as? String
        XCTAssertEqual(point, "com.apple.usernotifications.service")
        XCTAssertTrue(FileManager.default.fileExists(atPath: appex.appendingPathComponent("PrivacyInfo.xcprivacy").path))
    }

    // MARK: Notices other than reminders (iphone-notices)

    func testANoticeShowsWhoDidWhatAndOpensItsTask() {
        let answer = DueNotices.parse(Data(#"{"notices":[{"type":"assigned","taskId":"t1","actorName":"Kim","title":"Call the bank","at":1}],"more":0}"#.utf8))
        let content = DueNotices.content(answer)
        XCTAssertTrue(content.title.contains("Kim"))
        XCTAssertEqual(content.body, "Call the bank")
        XCTAssertEqual(content.userInfo["task"] as? String, "t1")
        XCTAssertNil(content.userInfo["reminder"], "no reminder buttons")
    }

    func testSeveralNoticesSayHowManyMore() {
        let answer = DueNotices.Answer(notices: [.init(type: "mentioned", taskId: "t1", actorName: "Kim"), .init(type: "unblocked", taskId: "t2")], more: 3)
        let content = DueNotices.content(answer)
        XCTAssertTrue(content.body.contains("4"))
    }

    func testANoticeWithoutTitlesOrAnswerIsGeneric() {
        XCTAssertEqual(DueNotices.content(DueNotices.parse(Data("<html>".utf8))).title, DueNotices.generic().title)
        XCTAssertNotEqual(DueNotices.generic().body, "PUSH_NOTICE_BODY", "translated")
        let bare = DueNotices.content(.init(notices: [.init(type: "assigned", taskId: "t1")]))
        XCTAssertFalse(bare.title.isEmpty)
        XCTAssertEqual(bare.body, "")
    }

    func testTheNoticesAddressIsTheServersOwn() {
        let delivery = DueDelivery(token: "tok", origin: "https://todo.example.com", address: "ab")
        XCTAssertEqual(DueNotices.request(delivery)?.url?.absoluteString, "https://todo.example.com/api/v1/push/apple/notices")
        XCTAssertEqual(DueNotices.request(delivery)?.value(forHTTPHeaderField: "Authorization"), "Bearer tok")
    }
}
