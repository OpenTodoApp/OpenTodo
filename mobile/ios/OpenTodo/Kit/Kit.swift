import SwiftUI

/// What a kit view reads (native-kit D6, the SwiftUI side of Android's `KitValues`): the side's
/// colours, the shape, the density and the face.
struct KitValues {
    let roles: Roles
    let dark: Bool
    let radius: ShellRadius
    let density: ShellDensity
    let typeface: ShellTypeface

    init(theme: KitTheme, systemDark: Bool) {
        roles = theme.roles(systemDark: systemDark)
        dark = theme.isDark(systemDark: systemDark)
        radius = theme.radius
        density = theme.density
        typeface = theme.typeface
    }

    /// The colour of a role (`canvas`, `textStrong`, `accent`, ...).
    func color(_ role: String) -> Color { Color(rgba: roles[role]) }

    /// A step of the type scale in the theme's face, scaled with Dynamic Type like `style`.
    func font(_ step: TypeStep, relativeTo style: Font.TextStyle = .body) -> Font {
        let weight = Self.weight(step.weight)
        switch typeface {
        case .inter: return .custom(Self.inter, size: step.size, relativeTo: style).weight(weight)
        case .system: return .system(size: step.size, weight: weight)
        case .serif: return .system(size: step.size, weight: weight, design: .serif)
        case .mono: return .system(size: step.size, weight: weight, design: .monospaced)
        }
    }

    /// The bundled variable Inter's PostScript name (Kit/Fonts/Inter.ttf, UIAppFonts).
    static let inter = "InterVariable"

    /// The nearest system weight: SwiftUI has no 650, which draws as semibold.
    static func weight(_ w: Int) -> Font.Weight {
        switch w {
        case ..<350: return .light
        case ..<450: return .regular
        case ..<550: return .medium
        case ..<675: return .semibold
        case ..<750: return .bold
        default: return .heavy
        }
    }
}

extension Color {
    /// A colour from the tables' RGBA.
    init(rgba: UInt32) {
        self.init(.sRGB, red: Double(rgba >> 24 & 0xFF) / 255, green: Double(rgba >> 16 & 0xFF) / 255,
                  blue: Double(rgba >> 8 & 0xFF) / 255, opacity: Double(rgba & 0xFF) / 255)
    }
}

/// The current theme as SwiftUI state: it follows each new `theme` event.
@MainActor
final class KitModel: ObservableObject {
    let theme: KitTheme
    @Published private(set) var id: String?
    private var off: (() -> Void)?

    init(theme: KitTheme) {
        self.theme = theme
        id = theme.current?.id
        off = theme.onChange { [weak self] in
            MainActor.assumeIsolated { self?.id = self?.theme.current?.id }
        }
    }

    deinit { off?() }
}

/// No theme kept: what a view outside `ProvideKit` (a preview, a test) draws, OpenTodo Light.
private final class NoThemeStore: ThemeStore {
    func load() -> String? { nil }
    func save(_ json: String) {}
}

private struct KitKey: EnvironmentKey {
    static let defaultValue = KitValues(theme: KitTheme(store: NoThemeStore()), systemDark: false)
}

extension EnvironmentValues {
    /// The kit's values inside `ProvideKit`; OpenTodo Light outside it.
    var kit: KitValues {
        get { self[KitKey.self] }
        set { self[KitKey.self] = newValue }
    }
}

/// Gives `content` the account's theme, following each new `theme` event and the system's side.
struct ProvideKit<Content: View>: View {
    @ObservedObject var model: KitModel
    @Environment(\.colorScheme) private var scheme
    @ViewBuilder let content: () -> Content

    var body: some View {
        let values = KitValues(theme: model.theme, systemDark: scheme == .dark)
        content()
            .environment(\.kit, values)
            .environment(\.colorScheme, values.dark ? .dark : .light)
    }
}
