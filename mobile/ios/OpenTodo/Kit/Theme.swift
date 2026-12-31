import Foundation

/// Where the last theme is kept between launches, so a cold start draws it before the engine is ready.
protocol ThemeStore: AnyObject {
    func load() -> String?
    func save(_ json: String)
}

/// The colours of one side (native-kit D2): the roles the web app sent, over the generated
/// OpenTodo table for any it left out. Values are RGBA.
struct Roles: Equatable {
    fileprivate let sent: [String: UInt32]
    fileprivate let table: [String: UInt32]

    /// The colour of `role` (`canvas`, `textStrong`, `accent`, ...); a name not in the table is a programming error.
    subscript(role: String) -> UInt32 {
        guard let v = sent[role] ?? table[role] else { preconditionFailure("not a role: \(role)") }
        return v
    }
}

/// The account's theme for the native surfaces: the last `theme` event, kept in the store, and
/// the side the surfaces draw. With no event yet, OpenTodo Light and Dark with the default shape.
/// The same behaviour as the Android app's `KitTheme`.
final class KitTheme {
    static let defaultRadius = ShellRadius(chip: Tokens.Radius.chip, control: Tokens.Radius.control, card: Tokens.Radius.card,
                                           surface: Tokens.Radius.surface, popover: Tokens.Radius.popover, phoneCard: Tokens.Radius.phoneCard)

    private let store: ThemeStore
    /// The last theme the web app sent, or nil before the first one on this device.
    private(set) var current: ShellTheme?
    private var listeners: [UUID: () -> Void] = [:]

    init(store: ThemeStore) {
        self.store = store
        current = store.load().flatMap { try? Contract.decode(ShellTheme.self, from: $0) }
    }

    /// Calls `fn` after each new theme, until the returned function is called.
    @discardableResult
    func onChange(_ fn: @escaping () -> Void) -> () -> Void {
        let key = UUID()
        listeners[key] = fn
        return { [weak self] in self?.listeners[key] = nil }
    }

    /// A `theme` event's data. A repeat of the current id or a wrong payload changes nothing; returns true on a change.
    @discardableResult
    func receive(_ data: ContractRaw?) -> Bool {
        guard let data, let t = try? data.decode(ShellTheme.self), t.id != current?.id,
              let json = try? String(decoding: JSONEncoder().encode(data), as: UTF8.self) else { return false }
        current = t
        store.save(json)
        for fn in listeners.values { fn() }
        return true
    }

    /// Whether the surfaces draw the dark side: the account's forced side, else the system's.
    func isDark(systemDark: Bool) -> Bool {
        switch current?.side {
        case .dark: return true
        case .light: return false
        case nil: return systemDark
        }
    }

    func roles(systemDark: Bool) -> Roles {
        let dark = isDark(systemDark: systemDark)
        let sent = (dark ? current?.dark : current?.light) ?? [:]
        return Roles(sent: sent.compactMapValues(Self.rgba), table: dark ? FallbackRoles.dark : FallbackRoles.light)
    }

    /// The widgets' colours (glow-and-widget-colours D2): each side's surface, accent and text on the
    /// accent. Nil without a theme, or when both sides are OpenTodo's own (within a rounding step of the
    /// table, as the app's probe reads them), so the widgets keep their own look.
    var widgetColours: WidgetColours.Pair? {
        guard let t = current else { return nil }
        func side(_ sent: ShellRoles, _ table: [String: UInt32]) -> WidgetColours.Side {
            let r = Roles(sent: sent.compactMapValues(Self.rgba), table: table)
            return WidgetColours.Side(surface: r["surface"] >> 8, accent: r["accent"] >> 8, onAccent: r["onAccent"] >> 8)
        }
        func near(_ a: WidgetColours.Side, _ b: WidgetColours.Side) -> Bool {
            func close(_ x: UInt32, _ y: UInt32) -> Bool {
                stride(from: 0, through: 16, by: 8).allSatisfy { abs(Int((x >> UInt32($0)) & 0xFF) - Int((y >> UInt32($0)) & 0xFF)) <= 3 }
            }
            return close(a.surface, b.surface) && close(a.accent, b.accent) && close(a.onAccent, b.onAccent)
        }
        let light = side(t.light, FallbackRoles.light), dark = side(t.dark, FallbackRoles.dark)
        if near(light, side([:], FallbackRoles.light)) && near(dark, side([:], FallbackRoles.dark)) { return nil }
        return WidgetColours.Pair(light: light, dark: dark)
    }

    var radius: ShellRadius { current?.radius ?? Self.defaultRadius }
    var density: ShellDensity { current?.density ?? .comfortable }
    var typeface: ShellTypeface { current?.typeface ?? .inter }
    /// The device's text size from Settings → Appearance, within 85 % to 200 % like the web app's; nil follows Dynamic Type.
    /// Priority circles is Filled (absent) or Outline (`priorityOutline`): P1 and P2's open rings are filled faint (#4109).
    var priorityFilled: Bool { current?.priorityOutline != true }

    var textScale: CGFloat? {
        guard let s = current?.textScale, s.isFinite, s > 0 else { return nil }
        return CGFloat(min(2, max(0.85, s)))
    }

    /// `#rrggbb` or `#rrggbbaa` as RGBA; nil for anything else.
    static func rgba(_ hex: String) -> UInt32? {
        guard hex.hasPrefix("#"), hex.count == 7 || hex.count == 9 else { return nil }
        let digits = hex.dropFirst()
        guard digits.allSatisfy(\.isHexDigit), let v = UInt32(digits, radix: 16) else { return nil }
        return hex.count == 7 ? v << 8 | 0xFF : v
    }
}

/// The theme kept in the app's defaults.
final class DefaultsThemeStore: ThemeStore {
    private let defaults: UserDefaults
    private let key = "shell.theme"

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    func load() -> String? { defaults.string(forKey: key) }
    func save(_ json: String) { defaults.set(json, forKey: key) }
}
