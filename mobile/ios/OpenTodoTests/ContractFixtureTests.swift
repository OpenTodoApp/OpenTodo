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
}
