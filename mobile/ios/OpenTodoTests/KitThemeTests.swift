import XCTest
@testable import OpenTodo

/// The kit's theme (native-kit task 1.4) over the shared fixtures: it keeps the web app's
/// roles, persists the last theme, picks the side and falls back to the generated table.
/// The same cases as the Android app's `KitThemeTest`.
final class KitThemeTests: XCTestCase {
    private final class Memory: ThemeStore {
        var json: String?
        var saves = 0
        init(_ json: String? = nil) { self.json = json }
        func load() -> String? { json }
        func save(_ json: String) { self.json = json; saves += 1 }
    }

    private let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("../../contract/fixtures").standardized

    private func event(_ name: String) throws -> ContractRaw {
        let f = try JSONSerialization.jsonObject(with: Data(contentsOf: dir.appendingPathComponent(name))) as? [String: Any]
        let data = try XCTUnwrap(f?["data"] as? String)
        return try JSONDecoder().decode(ContractRaw.self, from: Data(data.utf8))
    }

    private func role(_ raw: ContractRaw, _ side: String, _ name: String) -> UInt32? {
        guard case .object(let o) = raw, case .object(let s)? = o[side], case .string(let v)? = s[name] else { return nil }
        return KitTheme.rgba(v)
    }

    func testBeforeAnyThemeTheSurfacesDrawOpenTodo() {
        let t = KitTheme(store: Memory())
        XCTAssertNil(t.current)
        XCTAssertEqual(t.roles(systemDark: false)["accent"], FallbackRoles.light["accent"])
        XCTAssertEqual(t.roles(systemDark: true)["canvas"], FallbackRoles.dark["canvas"])
        XCTAssertEqual(t.radius, KitTheme.defaultRadius)
        XCTAssertEqual(t.density, .comfortable)
        XCTAssertEqual(t.typeface, .inter)
    }

    func testTheDefaultThemeEqualsTheTableOnBothSides() throws {
        let t = KitTheme(store: Memory())
        XCTAssertTrue(t.receive(try event("theme-default.json")))
        for (dark, table) in [(false, FallbackRoles.light), (true, FallbackRoles.dark)] {
            let roles = t.roles(systemDark: dark)
            for (k, v) in table { XCTAssertEqual(roles[k], v, k) }
        }
    }

    func testAPaletteThemesItsSidesAndKeepsTheSystemsChoice() throws {
        let t = KitTheme(store: Memory())
        let sent = try event("theme-palette.json")
        t.receive(sent)
        XCTAssertEqual(t.roles(systemDark: false)["canvas"], role(sent, "light", "canvas"))
        XCTAssertEqual(t.roles(systemDark: true)["canvas"], role(sent, "dark", "canvas"))
        XCTAssertFalse(t.isDark(systemDark: false))
        XCTAssertTrue(t.isDark(systemDark: true))
    }

    func testAUserThemeForcesItsSideAndSetsShapeAndType() throws {
        let t = KitTheme(store: Memory())
        let sent = try event("theme-user.json")
        t.receive(sent)
        XCTAssertTrue(t.isDark(systemDark: false))
        XCTAssertEqual(t.roles(systemDark: false)["accent"], role(sent, "dark", "accent"))
        XCTAssertEqual(t.radius.card, 4)
        XCTAssertEqual(t.density, .compact)
        XCTAssertEqual(t.typeface, .serif)
        XCTAssertEqual(t.textScale, 1.5)
        XCTAssertEqual(KitValues(theme: t, systemDark: false).typeSize, .xxxLarge)
    }

    /// #4109: Priority circles is Filled unless the theme says Outline, as on Android.
    func testPriorityCirclesAreFilledUnlessTheThemeSaysOutline() throws {
        let t = KitTheme(store: Memory())
        XCTAssertTrue(t.priorityFilled)
        t.receive(try event("theme-default.json"))
        XCTAssertTrue(KitValues(theme: t, systemDark: false).priorityFilled)
        guard case .object(var o) = try event("theme-default.json") else { return XCTFail("not an object") }
        o["id"] = .string("outline")
        o["priorityOutline"] = .bool(true)
        XCTAssertTrue(t.receive(.object(o)))
        XCTAssertFalse(KitValues(theme: t, systemDark: false).priorityFilled)
        XCTAssertEqual([1, 2, 3, 4].map(Check.ringFill), [0.55, 0.25, nil, nil])
    }

    func testWithoutATextSizeDynamicTypeStays() throws {
        let t = KitTheme(store: Memory())
        XCTAssertNil(t.textScale)
        t.receive(try event("theme-default.json"))
        XCTAssertNil(t.textScale)
        XCTAssertNil(KitValues(theme: t, systemDark: false).typeSize)
    }

    func testEachTextSizeHasItsNearestDynamicTypeSize() {
        XCTAssertEqual(KitValues.typeSize(1.125), .xLarge)
        XCTAssertEqual(KitValues.typeSize(1.25), .xxLarge)
        XCTAssertEqual(KitValues.typeSize(1.5), .xxxLarge)
    }

    func testTheLastThemeIsKeptAndARepeatChangesNothing() throws {
        let store = Memory()
        let t = KitTheme(store: store)
        var changes = 0
        let off = t.onChange { changes += 1 }
        let sent = try event("theme-user.json")
        XCTAssertTrue(t.receive(sent))
        XCTAssertFalse(t.receive(sent))
        XCTAssertEqual(changes, 1)
        XCTAssertEqual(store.saves, 1)
        off()
        XCTAssertTrue(t.receive(try event("theme-palette.json")))
        XCTAssertEqual(changes, 1)
        XCTAssertEqual(store.saves, 2)
        t.receive(sent)
        // The next cold start draws it before the page is ready.
        let next = KitTheme(store: Memory(store.json))
        XCTAssertEqual(next.current, t.current)
        XCTAssertTrue(next.isDark(systemDark: false))
    }

    func testAMissingRoleFallsBackAndAWrongPayloadIsIgnored() throws {
        let t = KitTheme(store: Memory())
        guard case .object(var o) = try event("theme-palette.json"), case .object(var light)? = o["light"] else { return XCTFail("fixture") }
        light["accent"] = nil
        o["light"] = .object(light)
        t.receive(.object(o))
        XCTAssertEqual(t.roles(systemDark: false)["accent"], FallbackRoles.light["accent"])
        let id = t.current?.id
        XCTAssertFalse(t.receive(.object(["id": .string("x")])))
        XCTAssertFalse(t.receive(nil))
        XCTAssertEqual(t.current?.id, id)
        // A stored theme this build cannot read is no theme.
        XCTAssertNil(KitTheme(store: Memory("{\"id\":1}")).current)
    }

    func testHexReadsAsRgba() {
        XCTAssertEqual(KitTheme.rgba("#047857"), 0x047857FF)
        XCTAssertEqual(KitTheme.rgba("#00000080"), 0x00000080)
        XCTAssertNil(KitTheme.rgba("047857"))
        XCTAssertNil(KitTheme.rgba("#04785"))
        XCTAssertNil(KitTheme.rgba("#zzzzzz"))
        XCTAssertNil(KitTheme.rgba("#+12345"))
    }

    // glow-and-widget-colours D2: the widgets wear the account's theme, the same cases as the Android app's `WidgetLookTest`.

    func testOpenTodosOwnThemeLeavesTheWidgetsTheirOwnLook() throws {
        let t = KitTheme(store: Memory())
        XCTAssertNil(t.widgetColours)
        t.receive(try event("theme-default.json"))
        XCTAssertNil(t.widgetColours)
    }

    func testAThemeOfItsOwnColoursTheWidgetsOnBothSides() throws {
        let t = KitTheme(store: Memory())
        let raw = try event("theme-palette.json")
        t.receive(raw)
        let c = try XCTUnwrap(t.widgetColours)
        XCTAssertEqual(c.light.surface, try XCTUnwrap(role(raw, "light", "surface")) >> 8)
        XCTAssertEqual(c.dark.accent, try XCTUnwrap(role(raw, "dark", "accent")) >> 8)
        XCTAssertEqual(WidgetColours.parse(WidgetColours.encode(c)), c)
    }

    func testOneSideOfItsOwnIsEnoughForTheWidgets() throws {
        let t = KitTheme(store: Memory())
        t.receive(try event("theme-user.json"))
        XCTAssertNotNil(t.widgetColours)
    }
}
