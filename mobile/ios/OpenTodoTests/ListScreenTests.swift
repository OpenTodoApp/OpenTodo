import SwiftUI
import UIKit
import XCTest
@testable import OpenTodo

/// The native Today's screen (native-today-ios 1.2, 3.1): a row carries the view's words to
/// VoiceOver, 200 rows draw within their budget, and photographs of Today in light and dark at
/// the default and the largest accessibility text size, written beside the kit gallery's
/// (mobile/ios/build/kit-gallery, uploaded by the CI `ios` job). The screen is a system list,
/// which `ImageRenderer` does not draw: it is put in a window and its layer drawn.
@MainActor
final class ListScreenTests: XCTestCase {
    private final class NoStore: ThemeStore {
        func load() -> String? { nil }
        func save(_ json: String) {}
    }

    private let fixtures = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("contract/fixtures")

    private func raw(_ name: String) throws -> ContractRaw {
        let f = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: fixtures.appendingPathComponent(name))) as? [String: Any], name)
        return try Contract.decode(ContractRaw.self, from: try XCTUnwrap(f["data"] as? String))
    }

    private func surface(_ name: String, opened: [String] = [], words: ((String) -> String)? = nil) throws -> ListSurface {
        let s = ListSurface()
        s.received(try words.map { try retitled(name, $0) } ?? raw(name))
        for id in opened { s.toggle(id, folded: true, open: false) }
        return s
    }

    /// The fixture with every title, name and section heading passed through `words`: long German
    /// compounds, Arabic, the hard cases of a translation.
    private func retitled(_ name: String, _ words: @escaping (String) -> String) throws -> ContractRaw {
        let f = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: fixtures.appendingPathComponent(name))) as? [String: Any], name)
        let data = try XCTUnwrap((f["data"] as? String)?.data(using: .utf8))
        func walk(_ o: Any) -> Any {
            if let d = o as? [String: Any] {
                var out: [String: Any] = [:]
                for (k, v) in d { out[k] = ["title", "name", "detail"].contains(k) ? (v as? String).map(words) ?? walk(v) : walk(v) }
                return out
            }
            if let a = o as? [Any] { return a.map(walk) }
            return o
        }
        let changed = walk(try JSONSerialization.jsonObject(with: data))
        let text = try XCTUnwrap(String(data: try JSONSerialization.data(withJSONObject: changed), encoding: .utf8))
        return try Contract.decode(ContractRaw.self, from: text)
    }

    /// The screen in a window of an iPhone's size, laid out and drawn.
    private func host(_ s: ListSurface, dark: Bool = false, size: DynamicTypeSize = .large, rtl: Bool = false) -> (UIWindow, UIView) {
        let theme = KitTheme(store: NoStore())
        let root = ListScreen(surface: s, bottom: FrameBar.room)
            .environment(\.kit, KitValues(theme: theme, systemDark: dark))
            .environment(\.colorScheme, dark ? .dark : .light)
            .environment(\.dynamicTypeSize, size)
            .environment(\.layoutDirection, rtl ? .rightToLeft : .leftToRight)
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 390, height: 844))
        window.overrideUserInterfaceStyle = dark ? .dark : .light
        let controller = UIHostingController(rootView: root)
        window.rootViewController = controller
        window.isHidden = false
        controller.view.setNeedsLayout()
        controller.view.layoutIfNeeded()
        RunLoop.main.run(until: Date().addingTimeInterval(0.3))
        return (window, controller.view)
    }

    func testSwipeDefaultsDisabledSidesAndMissingPrimary() throws {
        let s = try surface("today-seeded.json")
        var row = try XCTUnwrap(s.view?.sections[1].rows[0])
        XCTAssertEqual(RowSwipes(row, leading: true).actions.first?.id, "complete")
        XCTAssertEqual(RowSwipes(row, leading: false).actions.first?.id, "schedule")
        row.swipeRight = ShellSwipeSide(more: [])
        XCTAssertTrue(RowSwipes(row, leading: true).actions.isEmpty)
        let trash = ShellSwipeAction(id: "delete", label: "Trash", action: "delete", destructive: true)
        row.swipeLeft = ShellSwipeSide(primary: trash, more: [])
        XCTAssertFalse(RowSwipes(row, leading: false).allowsFullSwipe)
        XCTAssertEqual(RowSwipes(row, leading: false).actions.first?.id, "delete")
        row.swipeLeft = ShellSwipeSide(more: [trash])
        XCTAssertFalse(RowSwipes(row, leading: false).allowsFullSwipe)
        row.swipeLeft?.primary = ShellSwipeAction(id: "labels", label: "Choose labels", action: "sheet", sheet: .labels)
        let side = RowSwipes(row, leading: false)
        XCTAssertTrue(side.allowsFullSwipe)
        XCTAssertEqual(side.actions.map(\.id), ["labels", "delete"])
        XCTAssertEqual(side.actions.first?.task.ids, [row.id])
        XCTAssertEqual(side.actions.first?.task.sheet, .labels)
    }

    func testARowCarriesTheViewsWordsAndActions() throws {
        let s = try surface("today-seeded.json")
        let call = try XCTUnwrap(s.view?.sections[1].rows[0])
        let model = ListLook.rowModel(call)
        XCTAssertEqual(model.accessibleName, call.a11y)
        XCTAssertEqual(model.checkLabel, call.actions.first { $0.id == "complete" }?.label)
        XCTAssertEqual(model.actions.map(\.id), call.actions.map(\.id))
        XCTAssertEqual(model.facts.map(\.text), call.facts.map(\.text))
        XCTAssertEqual(model.readOnly, call.contextual == true)
        XCTAssertEqual(ListLook.more(try XCTUnwrap(s.view?.words), 50), s.view?.words.more.replacingOccurrences(of: "{count}", with: "50"))
    }

    /// Search sits in the header of the tab bar's three lists only (#3793), as on the web phone's bar.
    func testSearchIsInTheHeaderOfTheThreeLists() {
        for route in ["/", "/today", "/upcoming"] { XCTAssertTrue(ListScreen.headerSearch.contains(FrameUi.tabOf(route)), route) }
        for route in ["/project/p1", "/label/l1", "/anytime"] { XCTAssertFalse(ListScreen.headerSearch.contains(FrameUi.tabOf(route)), route) }
    }

    /// Show full task titles (full-task-titles): the rows the view marks let their title wrap.
    func testShowFullTaskTitlesLetsTheTitleWrap() throws {
        let rows = try XCTUnwrap(try surface("list-detailed.json").view?.sections.flatMap(\.rows))
        XCTAssertEqual(rows.map { ListLook.rowModel($0).fullTitle }, [true, true])
        let plain = try XCTUnwrap(try surface("list-inbox.json").view?.sections.flatMap(\.rows))
        XCTAssertFalse(plain.contains { ListLook.rowModel($0).fullTitle })
    }

    /// Earlier's card and Today's, one after the other, keep apart; a heading already parts them.
    func testTwoGroupsCardsKeepApart() throws {
        let s = try surface("today-seeded.json")
        XCTAssertEqual(ListScreen.apart(ListModel.blocks(s.items)), ["rows:today"])
    }

    func testAHueIsReadFromItsHex() {
        XCTAssertNotNil(ListLook.hue("#64748b"))
        XCTAssertNil(ListLook.hue(nil))
        XCTAssertNil(ListLook.hue("64748b"))
        XCTAssertNil(ListLook.hue("#zzzzzz"))
    }

    /// 3.1: a Today of 200 rows (Earlier opened) is on screen within its budget.
    func testTwoHundredRows() throws {
        let s = try surface("today-paged.json", opened: ["earlier"])
        XCTAssertEqual(s.items.filter { if case .row = $0 { return true } else { return false } }.count, 200)
        let start = CACurrentMediaTime()
        let (window, view) = host(s)
        let first = CACurrentMediaTime() - start - 0.3
        XCTAssertLessThan(first, 1.0, "first layout of 200 rows took \(first) s")
        measure(metrics: [XCTClockMetric()]) {
            view.setNeedsLayout()
            view.layoutIfNeeded()
        }
        window.isHidden = true
    }

    func testTodayShots() throws {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("build/kit-gallery")
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let states: [(String, String, [String])] = [
            ("today", "today-seeded.json", []),
            ("today-empty", "today-empty.json", []),
            ("today-earlier", "today-paged.json", ["earlier"]),
            ("list-inbox", "list-inbox.json", []),
            ("list-upcoming", "list-upcoming.json", []),
            ("list-project", "list-project.json", []),
            ("list-detailed", "list-detailed.json", []),
            ("list-board", "list-board-native.json", []),
            ("list-projects", "list-projects.json", []),
        ]
        var written = 0
        for (name, fixture, opened) in states {
            for dark in [false, true] {
                for (sizeName, size) in [("large", DynamicTypeSize.large), ("accessibility3", .accessibility3)] {
                    let (window, view) = host(try surface(fixture, opened: opened), dark: dark, size: size)
                    let format = UIGraphicsImageRendererFormat()
                    format.scale = 2
                    let image = UIGraphicsImageRenderer(bounds: view.bounds, format: format).image { _ in
                        _ = view.drawHierarchy(in: view.bounds, afterScreenUpdates: true)
                    }
                    let png = try XCTUnwrap(image.pngData(), name)
                    try png.write(to: dir.appendingPathComponent("\(name)-iphone-\(dark ? "dark" : "light")-\(sizeName).png"))
                    window.isHidden = true
                    written += 1
                }
            }
        }
        XCTAssertEqual(written, states.count * 4)
    }

    /// The hard cases of a translation, photographed beside the others: long German compounds at
    /// the largest text size, and Arabic laid out right to left.
    func testTranslationShots() throws {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("build/kit-gallery")
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let german: (String) -> String = { "Grundstücksverkehrsgenehmigungszuständigkeit " + $0 }
        let arabic: (String) -> String = { _ in "احصل على ثلاثة عروض أسعار للمطبخ" }
        let cases: [(String, (String) -> String, Bool, DynamicTypeSize)] = [
            ("de", german, false, .accessibility3),
            ("ar", arabic, true, .large),
        ]
        var written = 0
        for name in ["today-seeded.json", "list-project.json", "list-projects.json", "list-board-native.json"] {
            guard FileManager.default.fileExists(atPath: fixtures.appendingPathComponent(name).path) else { continue }
            for (lang, words, rtl, size) in cases {
                let (window, view) = host(try surface(name, words: words), size: size, rtl: rtl)
                let format = UIGraphicsImageRendererFormat()
                format.scale = 2
                let image = UIGraphicsImageRenderer(bounds: view.bounds, format: format).image { _ in
                    _ = view.drawHierarchy(in: view.bounds, afterScreenUpdates: true)
                }
                let png = try XCTUnwrap(image.pngData(), name)
                let base = name.replacingOccurrences(of: ".json", with: "")
                try png.write(to: dir.appendingPathComponent("\(base)-iphone-\(lang).png"))
                window.isHidden = true
                written += 1
            }
        }
        XCTAssertGreaterThan(written, 0)
    }
}
