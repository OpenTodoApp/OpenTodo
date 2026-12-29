import XCTest
@testable import OpenTodo

/// The generated contract types (bridge-contract D2) decode every payload of the shared
/// fixtures (mobile/contract/fixtures), and refuse the payloads the fixtures list as refused.
final class ContractFixtureTests: XCTestCase {
    private let dir = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("contract/fixtures")

    private func fixture(_ name: String) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: dir.appendingPathComponent(name))) as? [String: Any], name)
    }

    private func decode(_ method: String, _ json: String) throws {
        switch method {
        case "scheduleReminders": _ = try Contract.decode(ShellReminderSchedule.self, from: json)
        case "withdrawReminders": _ = try Contract.decode(ShellReminderWithdrawals.self, from: json)
        case "publishWidget": _ = try Contract.decode(ShellWidgetData.self, from: json)
        case "scheduleGeofences": _ = try Contract.decode(ShellGeofencePayload.self, from: json)
        case "publishFocus": _ = try Contract.decode(ShellFocus.self, from: json)
        case "setSystemBars": _ = try Contract.decode(ShellSystemBars.self, from: json)
        case "quickAddNotification": _ = try Contract.decode(ShellQuickAddRequest.self, from: json)
        case "saveFile": _ = try Contract.decode(ShellFileChunk.self, from: json)
        default: XCTFail("no contract type for \(method)")
        }
    }

    func testEveryFixturePayloadDecodes() throws {
        var seen = 0
        let names = try FileManager.default.contentsOfDirectory(atPath: dir.path).filter { $0.hasSuffix(".json") }.sorted()
        for name in names {
            let f = try fixture(name)
            guard let method = f["method"] as? String else { continue }
            if let payload = f["payload"] as? String {
                XCTAssertNoThrow(try decode(method, payload), name); seen += 1
            }
            if method == "setSystemBars", let handed = f["handed"] as? [[String: Any]] {
                for h in handed { XCTAssertNoThrow(try decode(method, h["payload"] as? String ?? ""), name); seen += 1 }
            }
            if method == "saveFile" || method == "quickAddNotification", let calls = f["calls"] as? [Any] {
                for c in calls {
                    let json = (c as? String) ?? ((c as? [String: Any])?["json"] as? String) ?? ""
                    XCTAssertNoThrow(try decode(method, json), name); seen += 1
                }
            }
        }
        XCTAssertGreaterThan(seen, 30)
    }

    func testRefusedPayloadsThrow() throws {
        for name in ["system-bars.json", "save-file.json"] {
            let f = try fixture(name)
            let method = try XCTUnwrap(f["method"] as? String)
            for p in try XCTUnwrap(f["refused"] as? [String]) {
                XCTAssertThrowsError(try decode(method, p), "\(name): \(p)")
            }
        }
    }

    func testUnknownFieldsAreIgnoredAndWrongValuesRefused() throws {
        let bars = try Contract.decode(ShellSystemBars.self, from: ##"{"color":"#047857","dark":true,"later":1}"##)
        XCTAssertEqual(bars, ShellSystemBars(color: "#047857", dark: true))
        XCTAssertThrowsError(try Contract.decode(ShellFocus.self, from: #"{"v":1,"state":"sleeping"}"#))
        XCTAssertThrowsError(try Contract.decode(ShellFocus.self, from: #"{"v":2,"state":"none"}"#))
        XCTAssertEqual(ShellHaptic(rawValue: "success"), .success)
        // The additive rule: a value added by a newer web app reads as absent in an optional
        // field and is dropped from an array; only a required field refuses it.
        XCTAssertNil(try Contract.decode(ShellFocus.self, from: #"{"v":1,"state":"paused","mode":"zen"}"#).mode)
        let w = try Contract.decode(ShellWidgetData.self, from: #"{"updatedAt":1,"locked":false,"count":0,"overdue":0,"tasks":[],"actions":["complete","later"]}"#)
        XCTAssertEqual(w.actions, [.complete])
    }

    func testCountsViewsReadAsTheShellShowsThem() throws {
        for name in try FileManager.default.contentsOfDirectory(atPath: dir.path).filter({ $0.hasPrefix("counts-") }).sorted() {
            let f = try fixture(name)
            let c = try Contract.decode(ShellCounts.self, from: try XCTUnwrap(f["data"] as? String))
            let want = try XCTUnwrap(f["expect"] as? [String: Any])
            XCTAssertEqual(c.inbox, want["inbox"] as? Int, name)
            XCTAssertEqual(c.today, want["today"] as? Int, name)
            XCTAssertEqual(c.locked, want["locked"] as? Bool, name)
            XCTAssertEqual(c.encrypted ?? false, want["encrypted"] as? Bool, name)
            let next = want["next"] as? [String: Any]
            XCTAssertEqual(c.nextTimedToday?.id, next?["id"] as? String, name)
            XCTAssertEqual(c.nextTimedToday?.time, next?["time"] as? String, name)
            XCTAssertEqual(c.nextTimedToday?.title, next?["title"] as? String, name)
            XCTAssertEqual(c.tabs?.map(\.rawValue), want["tabs"] as? [String], name)
        }
    }

    /// native-kit 1.2: the theme events read as sent; OpenTodo's own roles are the generated fallback table.
    func testThemeEventsReadAsSent() throws {
        for name in try FileManager.default.contentsOfDirectory(atPath: dir.path).filter({ $0.hasPrefix("theme-") }).sorted() {
            let f = try fixture(name)
            let t = try Contract.decode(ShellTheme.self, from: try XCTUnwrap(f["data"] as? String))
            let want = try XCTUnwrap(f["expect"] as? [String: Any])
            XCTAssertEqual(t.side?.rawValue, want["side"] as? String, name)
            XCTAssertEqual(t.density.rawValue, want["density"] as? String, name)
            XCTAssertEqual(t.typeface.rawValue, want["typeface"] as? String, name)
            XCTAssertEqual(t.listSize, want["listSize"] as? Int, name)
            XCTAssertEqual(t.radius.card, (want["radius"] as? [String: Any])?["card"] as? Double, name)
            XCTAssertEqual(t.light.count, want["roles"] as? Int, name)
            for (side, roles) in [("light", t.light), ("dark", t.dark)] {
                for (k, v) in try XCTUnwrap(want[side] as? [String: String]) { XCTAssertEqual(roles[k], v, "\(name) \(side) \(k)") }
            }
        }
        let def = try Contract.decode(ShellTheme.self, from: try XCTUnwrap(try fixture("theme-default.json")["data"] as? String))
        let hex = { (rgba: UInt32) -> String in
            let rgb = String(format: "#%06x", rgba >> 8)
            return rgba & 0xFF == 0xFF ? rgb : rgb + String(format: "%02x", rgba & 0xFF)
        }
        XCTAssertEqual(def.light, FallbackRoles.light.mapValues(hex))
        XCTAssertEqual(def.dark, FallbackRoles.dark.mapValues(hex))
    }

    func testChannelMessagesReadAndRefusedOnesThrow() throws {
        let messages = try fixture("channel-messages.json")
        XCTAssertEqual(messages["version"] as? Int, Contract.version)
        for item in try XCTUnwrap(messages["messages"] as? [[String: Any]]) {
            let raw = try XCTUnwrap(item["message"] as? String)
            let m = try Contract.decode(ShellChannelMessage.self, from: raw)
            switch m.kind {
            case .answer where m.error == nil && m.id.hasPrefix("i-"): _ = try XCTUnwrap(m.data).decode(ShellIntentResult.self)
            case .push: _ = try XCTUnwrap(m.data).decode(ShellCounts.self)
            case .answer where m.error == nil: _ = try XCTUnwrap(m.data).decode(ShellCounts.self)
            case .event where m.name == "navigated":
                // A pushed page carries its depth and step; an older page sends neither.
                let n = try XCTUnwrap(m.data).decode(ShellNavigated.self)
                XCTAssertEqual(n.step, n.route == "/today" ? nil : .push, raw)
                XCTAssertEqual(n.depth, n.route == "/today" ? nil : 2, raw)
            case .event where m.name == "frame": XCTAssertEqual(try XCTUnwrap(m.data).decode(ShellFrame.self).insetBottom, 64)
            case .event where m.name == "chrome":
                let c = try XCTUnwrap(m.data).decode(ShellChrome.self)
                XCTAssertTrue(c.shown && c.minimised && !c.add)
            case .event where m.name == "frame-setting": XCTAssertFalse(try XCTUnwrap(m.data).decode(ShellFrameSetting.self).on)
            case .intent:
                XCTAssertTrue(Contract.intents.contains(m.name ?? ""), raw)
                if m.name == "tab" { let t = try XCTUnwrap(m.args).decode(ShellTabPress.self); XCTAssertEqual(t.tab, .inbox); XCTAssertEqual(t.hold, true) }
                if m.name == "navigate" { XCTAssertEqual(try XCTUnwrap(m.args).decode(ShellNavigate.self).route, "/upcoming") }
                if m.name == "item" { XCTAssertEqual(try XCTUnwrap(m.args).decode(ShellBarPress.self).id, "view:v1") }
            case .event: XCTAssertTrue(Contract.pageEvents.union(Contract.shellEvents).contains(m.name ?? ""), raw)
            default: break
            }
            if m.id == "q-3" { XCTAssertNotNil(m.error); XCTAssertNil(m.error?.code) }
        }
        for r in try XCTUnwrap(try fixture("channel-refused.json")["refused"] as? [[String: Any]]) {
            XCTAssertThrowsError(try Contract.decode(ShellChannelMessage.self, from: try XCTUnwrap(r["message"] as? String)), r["why"] as? String ?? "")
        }
    }
}
