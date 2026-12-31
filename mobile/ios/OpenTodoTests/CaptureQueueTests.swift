import XCTest
@testable import OpenTodo

/// apple-shortcuts D1–D3: the queue of the lines added with Siri, its bridge methods, and what
/// Siri answers.
@MainActor
final class CaptureQueueTests: XCTestCase {
    private var server: String?
    private var read = false

    override func setUp() async throws {
        try await super.setUp()
        server = Prefs.shared.serverOrigin
        read = Prefs.shared.capturesRead
        CaptureQueue.clear()
        Prefs.shared.serverOrigin = "https://todo.example.com"
        Prefs.shared.capturesRead = true
        publish(locked: false)
    }

    override func tearDown() async throws {
        CaptureQueue.clear()
        CaptureFiling.run = { false }
        Prefs.shared.serverOrigin = server
        Prefs.shared.capturesRead = read
        try await super.tearDown()
    }

    private func publish(locked: Bool) {
        WidgetPublication.publish(#"{"updatedAt":1,"locked":\#(locked),"count":0,"overdue":0,"tasks":[]}"#)
    }

    private func waiting() throws -> [ShellCapture] { try Contract.decode(ShellCaptures.self, from: CaptureQueue.json()) }

    private func fixture() throws -> [String: Any] {
        let url = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("contract/fixtures/capture-queue.json")
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    }

    func testALineIsTrimmedCutAndKeptInOrder() throws {
        let at = Date(timeIntervalSince1970: 1_800_000_000)
        guard case .added(let first) = CaptureQueue.add("  Buy milk\n", source: .siri, now: at) else { return XCTFail("not added") }
        _ = CaptureQueue.add(String(repeating: "😀", count: 400), source: .shortcut)
        let list = try waiting()
        XCTAssertEqual(list.first, ShellCapture(id: first, text: "Buy milk", createdAt: 1_800_000_000_000, source: .siri))
        XCTAssertNotNil(UUID(uuidString: first))
        XCTAssertEqual(first, first.lowercased())
        XCTAssertEqual(list.last?.text.utf16.count, 500)
        XCTAssertEqual(list.last?.source, .shortcut)
    }

    func testAFullQueueKeepsWhatWaits() throws {
        for i in 0..<CaptureQueue.maxEntries { _ = CaptureQueue.add("T\(i)", source: .siri) }
        XCTAssertEqual(CaptureQueue.add("One more", source: .siri), .full)
        let list = try waiting()
        XCTAssertEqual(list.count, 50)
        XCTAssertEqual(list.map(\.text).first, "T0")
        XCTAssertEqual(list.map(\.text).last, "T49")
    }

    /// Readable on a locked phone once it was unlocked after a restart, and not in a backup.
    func testTheFileStaysOnThisDevice() throws {
        _ = CaptureQueue.add("Buy milk", source: .siri)
        let url = Store.url(CaptureQueue.fileName)
        XCTAssertEqual(try url.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup, true)
        // The simulator does not report the protection; a device must not hold it stricter or looser.
        if let protection = try FileManager.default.attributesOfItem(atPath: url.path)[.protectionKey] as? FileProtectionType {
            XCTAssertEqual(protection, .completeUntilFirstUserAuthentication)
        }
    }

    func testTheSharedFixtureReadsAndIsAcknowledged() throws {
        let f = try fixture()
        let limits = try XCTUnwrap(f["limits"] as? [String: Int])
        XCTAssertEqual(limits["entries"], CaptureQueue.maxEntries)
        XCTAssertEqual(limits["text"], CaptureQueue.maxText)
        let json = try XCTUnwrap(f["queue"] as? String)
        XCTAssertEqual(try Contract.decode(ShellCaptures.self, from: json).count, 3)
        Store.write(Data(json.utf8), CaptureQueue.fileName)
        CaptureQueue.acknowledge(#"["unknown"]"#)
        CaptureQueue.acknowledge("not json")
        XCTAssertEqual(try waiting().count, 3)
        CaptureQueue.acknowledge(try XCTUnwrap(f["ack"] as? String))
        XCTAssertEqual(try waiting().map(\.id), f["left"] as? [String])
    }

    func testALineKeptUnderItsOwnIdWaitsOnce() throws {
        let id = "6F9619FF-8B86-D011-B42D-00C04FC964FF"
        XCTAssertEqual(CaptureQueue.add("Buy milk", source: .shortcut, id: id), .added(id: id.lowercased()))
        XCTAssertEqual(CaptureQueue.add("Buy milk", source: .shortcut, id: id), .added(id: id.lowercased()))
        XCTAssertEqual(try waiting().map(\.id), [id.lowercased()])
        // An id that is no UUID gets one of its own.
        guard case .added(let other) = CaptureQueue.add("Call Anna", source: .shortcut, id: "w1") else { return XCTFail("not added") }
        XCTAssertNotNil(UUID(uuidString: other))
    }

    func testTheBridgeReadsAcknowledgesAndForgets() throws {
        Prefs.shared.capturesRead = false
        let host = BridgeHost(interactive: false)
        guard case .added(let id) = CaptureQueue.add("Buy milk", source: .siri) else { return XCTFail("not added") }
        _ = CaptureQueue.add("Call Anna", source: .siri)
        XCTAssertEqual(try Contract.decode(ShellCaptures.self, from: host.bridgedReadCaptures()).map(\.text), ["Buy milk", "Call Anna"])
        XCTAssertTrue(Prefs.shared.capturesRead)
        host.bridgedAckCaptures("[\"\(id)\"]")
        XCTAssertEqual(try waiting().map(\.text), ["Call Anna"])
        host.bridgedForgetCaptures()
        XCTAssertEqual(CaptureQueue.json(), "[]")

        let script = Bridge.script(origin: URL(string: "https://todo.example.com")!, app: "1", capabilities: Bridge.backgroundCapabilities)
        for method in ["readCaptures", "ackCaptures", "forgetCaptures"] { XCTAssertTrue(script.contains("call('\(method)'"), method) }
    }

    func testAnotherServerNeverGetsTheLines() {
        _ = CaptureQueue.add("Buy milk", source: .siri)
        AppModel().forgetServer()
        XCTAssertEqual(CaptureQueue.json(), "[]")
        XCTAssertFalse(Prefs.shared.capturesRead)
    }

    // MARK: What Siri says (D2)

    func testAddedOnceTheWebAppFiledIt() async throws {
        CaptureFiling.run = {
            Task { @MainActor in CaptureQueue.clear() }
            return true
        }
        let said = try await CaptureFiling.add("Buy milk", patience: 60, poll: 0.01)
        XCTAssertEqual(said, String(localized: "Added to OpenTodo."))
    }

    /// A run already going may be past reading the queue, so another one is started once it can be.
    func testARunIsStartedOnceTheOneGoingEnds() async throws {
        var asked = 0
        CaptureFiling.run = {
            asked += 1
            guard asked == 3 else { return false }
            CaptureQueue.clear()
            return true
        }
        _ = try await CaptureFiling.add("Buy milk", patience: 60, poll: 0.01)
        XCTAssertEqual(asked, 3)
    }

    func testSavedForLaterWithoutAnAnswer() async throws {
        CaptureFiling.run = { true }
        let later = try await CaptureFiling.add("Buy milk", patience: 0.05, poll: 0.01)
        XCTAssertEqual(later, String(localized: "Saved on this device. OpenTodo adds it the next time you open it."))
        publish(locked: true)
        let locked = try await CaptureFiling.add("Call Anna", patience: 0.05, poll: 0.01)
        XCTAssertEqual(locked, String(localized: "Saved on this device. OpenTodo adds it once you unlock it."))
        XCTAssertEqual(try waiting().map(\.text), ["Buy milk", "Call Anna"])
    }

    /// A server older than the app never reads the queue: nothing is promised and nothing kept.
    func testAnOlderServerKeepsNothing() async throws {
        Prefs.shared.capturesRead = false
        CaptureFiling.run = { true }
        do {
            _ = try await CaptureFiling.add("Buy milk", patience: 0.05, poll: 0.01)
            XCTFail("promised a task nobody files")
        } catch TaskIntentError.unavailable {}
        XCTAssertEqual(CaptureQueue.json(), "[]")
    }

    func testAFullQueueAndNoServerSaySo() async throws {
        CaptureFiling.run = { XCTFail("nothing to run for"); return true }
        for i in 0..<CaptureQueue.maxEntries { _ = CaptureQueue.add("T\(i)", source: .siri) }
        do {
            _ = try await CaptureFiling.add("One more", patience: 0.05, poll: 0.01)
            XCTFail("a full queue took a line")
        } catch CaptureError.full {}
        CaptureQueue.clear()
        Prefs.shared.serverOrigin = nil
        do {
            _ = try await CaptureFiling.add("Buy milk", patience: 0.05, poll: 0.01)
            XCTFail("kept a line for no server")
        } catch TaskIntentError.unavailable {}
        XCTAssertEqual(CaptureQueue.json(), "[]")
    }
}
