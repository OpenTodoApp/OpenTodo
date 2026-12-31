import CoreText
import SwiftUI

/// What a kit view reads (native-kit D6, the SwiftUI side of Android's `KitValues`): the side's
/// colours, the shape, the density and the face.
struct KitValues {
    let roles: Roles
    let dark: Bool
    let radius: ShellRadius
    let density: ShellDensity
    let typeface: ShellTypeface
    /// The text size this device picked in Settings → Appearance, over Dynamic Type; nil follows Dynamic Type.
    let textScale: CGFloat?
    /// Priority circles is Filled: the P1 and P2 open rings over a faint fill of their colour (#4109).
    var priorityFilled = true

    init(theme: KitTheme, systemDark: Bool) {
        roles = theme.roles(systemDark: systemDark)
        dark = theme.isDark(systemDark: systemDark)
        radius = theme.radius
        density = theme.density
        typeface = theme.typeface
        textScale = theme.textScale
        priorityFilled = theme.priorityFilled
    }

    /// The Dynamic Type size nearest [textScale] (by the body's 17 pt), for system type and the
    /// layouts that change with the size; nil follows the system's.
    var typeSize: DynamicTypeSize? { textScale.map(Self.typeSize) }

    static func typeSize(_ scale: CGFloat) -> DynamicTypeSize {
        let body = 17 * scale
        let steps: [(CGFloat, DynamicTypeSize)] = [(17, .large), (19, .xLarge), (21, .xxLarge), (23, .xxxLarge), (28, .accessibility1)]
        return steps.min { abs($0.0 - body) < abs($1.0 - body) }!.1
    }

    /// The colour of a role (`canvas`, `textStrong`, `accent`, ...).
    func color(_ role: String) -> Color { Color(rgba: roles[role]) }

    /// A step of the type scale in the theme's face at [scale] (Dynamic Type's factor, which
    /// `kitFont` reads), at [weight] when given instead of the step's own. Inter is set on its
    /// weight axis, so every weight the web app uses draws as itself (650 included); `.weight()`
    /// on a custom face would round to a few of them. [tabular] keeps digits the same width.
    func font(_ step: TypeStep, weight: Int? = nil, scale: CGFloat = 1, tabular: Bool = false) -> Font {
        let w = weight ?? step.weight
        let size = step.size * scale
        switch typeface {
        case .inter: return Font(Self.inter(size: size, weight: w, tabular: tabular))
        case .system: return Self.digits(.system(size: size, weight: Self.weight(w)), tabular)
        case .serif: return Self.digits(.system(size: size, weight: Self.weight(w), design: .serif), tabular)
        case .mono: return .system(size: size, weight: Self.weight(w), design: .monospaced)
        }
    }

    /// The bundled variable Inter's PostScript name (Kit/Fonts/Inter.ttf, UIAppFonts).
    static let inter = "InterVariable"

    /// Inter at [size] points with its `wght` axis at [weight].
    static func inter(size: CGFloat, weight: Int, tabular: Bool = false) -> CTFont {
        var attributes: [CFString: Any] = [
            kCTFontNameAttribute: inter,
            kCTFontVariationAttribute: [0x7767_6874 as UInt32: weight] as [UInt32: Int] as CFDictionary, // 'wght'
        ]
        if tabular {
            attributes[kCTFontFeatureSettingsAttribute] = [[kCTFontOpenTypeFeatureTag: "tnum", kCTFontOpenTypeFeatureValue: 1]] as CFArray
        }
        return CTFontCreateWithFontDescriptor(CTFontDescriptorCreateWithAttributes(attributes as CFDictionary), size, nil)
    }

    private static func digits(_ font: Font, _ tabular: Bool) -> Font { tabular ? font.monospacedDigit() : font }

    /// Rendered markdown's strong and emphasised runs in the theme's face at [step]: SwiftUI's
    /// bold and italic traits do not reach Inter set on its weight axis, so a strong run takes 600
    /// and an emphasised one a slant (Inter here has no italic).
    func emphasis(_ text: AttributedString, _ step: TypeStep, scale: CGFloat) -> AttributedString {
        var out = text
        for run in text.runs {
            guard let intent = run.inlinePresentationIntent, !intent.contains(.code) else { continue }
            let strong = intent.contains(.stronglyEmphasized), slant = intent.contains(.emphasized)
            guard strong || slant else { continue }
            let w = strong ? max(600, step.weight) : step.weight
            if typeface == .inter {
                var skew = CGAffineTransform(a: 1, b: 0, c: slant ? 0.2 : 0, d: 1, tx: 0, ty: 0)
                let plain = Self.inter(size: step.size * scale, weight: w)
                out[run.range].font = Font(CTFontCreateCopyWithAttributes(plain, step.size * scale, &skew, nil))
            } else {
                let f = font(step, weight: w, scale: scale)
                out[run.range].font = slant ? f.italic() : f
            }
        }
        return out
    }

    /// The nearest system weight, for the system faces: SwiftUI has no 650, which draws as semibold.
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

/// Sets a step of the kit's type scale, scaled with Dynamic Type like [style] (`kitFont`), or by
/// the app's own text size when this device picked one, like the web app's root font size.
private struct KitFont: ViewModifier {
    @Environment(\.kit) private var kit
    @ScaledMetric private var scaled: CGFloat
    let step: TypeStep
    let weight: Int?
    let tabular: Bool

    init(step: TypeStep, weight: Int?, tabular: Bool, style: Font.TextStyle) {
        self.step = step
        self.weight = weight
        self.tabular = tabular
        _scaled = ScaledMetric(wrappedValue: 100, relativeTo: style)
    }

    func body(content: Content) -> some View {
        content.font(kit.font(step, weight: weight, scale: kit.textScale ?? scaled / 100, tabular: tabular))
    }
}

extension View {
    /// A step of the kit's type scale in the theme's face, at [weight] when given (500 for a
    /// medium label), growing with Dynamic Type like [style].
    func kitFont(_ step: TypeStep, weight: Int? = nil, tabular: Bool = false, relativeTo style: Font.TextStyle = .body) -> some View {
        modifier(KitFont(step: step, weight: weight, tabular: tabular, style: style))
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
    @Environment(\.dynamicTypeSize) private var systemSize
    @ViewBuilder let content: () -> Content

    var body: some View {
        let values = KitValues(theme: model.theme, systemDark: scheme == .dark)
        content()
            .environment(\.kit, values)
            .environment(\.colorScheme, values.dark ? .dark : .light)
            .environment(\.dynamicTypeSize, values.typeSize ?? systemSize)
    }
}
