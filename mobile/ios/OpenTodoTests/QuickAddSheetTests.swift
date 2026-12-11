import SwiftUI
import UIKit
import XCTest
@testable import OpenTodo

/// The native quick-add sheet (native-quick-add-ios 1.2): photographs of the sheet with a line
/// that has chips, and of a tool's options over it, in light and dark at the default and the
/// largest accessibility text size, written beside the kit gallery's (mobile/ios/build/kit-gallery).
@MainActor
final class QuickAddSheetTests: XCTestCase {
    private final class NoStore: ThemeStore {
        func load() -> String? { nil }
        func save(_ json: String) {}
    }

    private let fixtures = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("contract/fixtures")

    /// A sheet over the Inbox with "Call Sam tomorrow 9 p1 #Home" and the web app's preview of it.
    private func surface(tool: ShellQuickAddToolId? = nil) throws -> QuickAddSurface {
        var sent: [[String: Any]] = []
        var n = 0
        let ch = SurfaceChannel { n += 1; return "m\(n)" }
        ch.connect { sent.append(try! JSONSerialization.jsonObject(with: Data($0.utf8)) as! [String: Any]) }
        let s = QuickAddSurface(later: { _, f in f() })
        s.attach(ch)
        s.open(route: "/")
        let text = "Call Sam tomorrow 9 p1 #Home"
        s.edit(text: text, caret: text.utf16.count)
        let f = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: fixtures.appendingPathComponent("quick-add-en.json"))) as? [String: Any])
        let data = try XCTUnwrap(f["data"] as? String)
        let id = try XCTUnwrap(sent.last { $0["kind"] as? String == "query" }?["id"] as? String)
        ch.receive(#"{"v":2,"id":"\#(id)","kind":"answer","data":\#(data)}"#)
        XCTAssertNotNil(s.preview)
        if let tool { s.openTool(try XCTUnwrap(s.preview?.tools.first { $0.id == tool })) }
        return s
    }

    private func host(_ s: QuickAddSurface, dark: Bool, size: DynamicTypeSize) -> (UIWindow, UIView) {
        let root = QuickAddSheet(surface: s)
            .environment(\.kit, KitValues(theme: KitTheme(store: NoStore()), systemDark: dark))
            .environment(\.colorScheme, dark ? .dark : .light)
            .environment(\.dynamicTypeSize, size)
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 390, height: 844))
        window.overrideUserInterfaceStyle = dark ? .dark : .light
        let controller = UIHostingController(rootView: root)
        controller.view.backgroundColor = dark ? .black : .white
        window.rootViewController = controller
        window.isHidden = false
        controller.view.layoutIfNeeded()
        RunLoop.main.run(until: Date().addingTimeInterval(0.4))
        return (window, controller.view)
    }

    func testTheFieldTintsTheSpansItWasGiven() throws {
        let s = try surface()
        let (window, view) = host(s, dark: false, size: .large)
        defer { window.isHidden = true }
        let field = try XCTUnwrap(Self.find(UITextView.self, in: view))
        XCTAssertEqual(field.text, "Call Sam tomorrow 9 p1 #Home")
        for span in s.spans {
            let tint = field.textStorage.attribute(.backgroundColor, at: span.start, effectiveRange: nil)
            XCTAssertNotNil(tint, "\(span.kind) is tinted")
        }
        XCTAssertNil(field.textStorage.attribute(.backgroundColor, at: 0, effectiveRange: nil), "the title is not")
    }

    func testQuickAddShots() throws {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("build/kit-gallery")
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let states: [(String, ShellQuickAddToolId?)] = [("quick-add", nil), ("quick-add-project", .project)]
        var written = 0
        for (name, tool) in states {
            for dark in [false, true] {
                for (sizeName, size) in [("large", DynamicTypeSize.large), ("accessibility3", .accessibility3)] {
                    let (window, view) = host(try surface(tool: tool), dark: dark, size: size)
                    let format = UIGraphicsImageRendererFormat()
                    format.scale = 2
                    let image = UIGraphicsImageRenderer(bounds: view.bounds, format: format).image { _ in
                        _ = view.drawHierarchy(in: view.bounds, afterScreenUpdates: true)
                    }
                    try XCTUnwrap(image.pngData(), name)
                        .write(to: dir.appendingPathComponent("\(name)-iphone-\(dark ? "dark" : "light")-\(sizeName).png"))
                    window.isHidden = true
                    written += 1
                }
            }
        }
        XCTAssertEqual(written, states.count * 4)
    }

    private static func find<T: UIView>(_ type: T.Type, in view: UIView) -> T? {
        if let v = view as? T { return v }
        for sub in view.subviews { if let v = find(type, in: sub) { return v } }
        return nil
    }
}
