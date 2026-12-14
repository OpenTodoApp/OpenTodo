import SwiftUI
import UIKit

/// The status bar icons (shell-repairs D7, native-shells "System bars follow the app's
/// theme"): light on a bar colour that needs light icons, dark otherwise, whatever the
/// phone's appearance is. Only `preferredStatusBarStyle` is used: a colour scheme
/// override would also change `prefers-color-scheme` inside the web view, and a theme
/// that follows the system would flip.
@MainActor
enum StatusBar {
    /// The style of a choice; without one (no bars handed over yet) the system decides.
    nonisolated static func style(lightIcons: Bool?) -> UIStatusBarStyle {
        switch lightIcons {
        case .some(true): return .lightContent
        case .some(false): return .darkContent
        case .none: return .default
        }
    }

    /// The style of the remembered bars (`Prefs.systemBars`); a malformed or missing value is no choice.
    nonisolated static func style(stored json: String?) -> UIStatusBarStyle {
        style(lightIcons: json.flatMap { SystemBars.parse($0) }?.lightIcons)
    }

    /// What the root controller answers. Starts from the remembered bars, so the icons are
    /// right at launch, before the page draws.
    private(set) static var current: UIStatusBarStyle = style(stored: Prefs.shared.systemBars)
    private static weak var controller: StatusBarController?

    /// A new choice: the bridge handed bars over, or the server was forgotten (`nil`).
    static func show(lightIcons: Bool?) {
        current = style(lightIcons: lightIcons)
        controller?.setNeedsStatusBarAppearanceUpdate()
    }

    /// Puts the window's root controller inside one that answers the status bar style.
    /// SwiftUI's own root keeps everything it does (scenes, `onOpenURL`, dialogs); it only
    /// stops being asked for the style. Safe to call again for the same window.
    static func install(in window: UIWindow?) {
        guard let window, let root = window.rootViewController, !(root is StatusBarController) else { return }
        let wrapper = StatusBarController(content: root)
        window.rootViewController = wrapper
        controller = wrapper
        wrapper.setNeedsStatusBarAppearanceUpdate()
    }
}

/// Where iOS places the vertical side rail (iPhone Duo outer display / landscape), or `.none`.
enum VerticalBarEdge: String, Equatable {
    case none, leading, trailing
}

/// Measured vertical bar edge and top/bottom clearances (avoiding the camera and vertical status bar).
struct VerticalBarLayout: Equatable {
    let edge: VerticalBarEdge
    let topClearance: CGFloat
    let bottomClearance: CGFloat

    static let none = VerticalBarLayout(edge: .none, topClearance: 0, bottomClearance: 0)

    /// Resolves vertical rail geometry from bounds, safe-area insets, active occlusions, and status bar frame.
    static func resolve(bounds: CGRect, safeArea: UIEdgeInsets, edge: VerticalBarEdge,
                        occlusions: [CGRect], statusBarFrame: CGRect = .zero) -> VerticalBarLayout {
        let stripWidth: CGFloat
        let railX: CGFloat
        switch edge {
        case .leading where safeArea.left > 0:
            stripWidth = safeArea.left
            railX = 0
        case .trailing where safeArea.right > 0:
            stripWidth = safeArea.right
            railX = bounds.width - stripWidth
        default:
            return .none
        }
        guard bounds.width > 0, bounds.height > 0, stripWidth > 0 else { return .none }
        let railRect = CGRect(x: railX, y: 0, width: stripWidth, height: bounds.height)
        let pad: CGFloat = 8
        var topClear = max(safeArea.top, 0) + pad
        var bottomClear = max(safeArea.bottom, 0) + pad
        for rect in occlusions + [statusBarFrame] where !rect.isNull && !rect.isEmpty && railRect.intersects(rect) {
            if rect.midY <= bounds.midY {
                topClear = max(topClear, rect.maxY + pad)
            } else {
                bottomClear = max(bottomClear, bounds.height - rect.minY + pad)
            }
        }
        return VerticalBarLayout(edge: edge, topClearance: topClear, bottomClearance: bottomClear)
    }

    /// Measures the active vertical rail for `view` on iOS 27.1+ (returns `.none` everywhere else).
    @MainActor
    static func measure(in view: UIView) -> VerticalBarLayout {
        #if compiler(>=6.4)
        if #available(iOS 27.1, *) {
            let edge: VerticalBarEdge
            switch view.traitCollection.verticalBarEdge {
            case .leading: edge = .leading
            case .trailing: edge = .trailing
            default: return .none
            }
            let insets = view.window?.safeAreaInsets ?? view.safeAreaInsets
            let occlusions = view.reservedRegions(kind: .occlusion).filter(\.isActive).map(\.frame)
            var statusFrame = CGRect.zero
            if let window = view.window, let sb = window.windowScene?.statusBarManager, !sb.isStatusBarHidden {
                statusFrame = window.convert(sb.statusBarFrame, to: view)
            }
            return resolve(bounds: view.bounds, safeArea: insets, edge: edge,
                           occlusions: occlusions, statusBarFrame: statusFrame)
        }
        #endif
        return .none
    }
}

/// The window's root: SwiftUI's hosting controller as its only child, and the status bar style.
final class StatusBarController: UIViewController {
    private let content: UIViewController
    private var unfoldedInnerDisplay = false

    init(content: UIViewController) {
        self.content = content
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not used")
    }

    /// Unfolded iPhone Duo inner display (`669×951` / `951×669`, `min >= 600 pt`): disable the
    /// vertical bar so the status bar stays horizontal at the top and the 2-column workspace fills
    /// 100% edge-to-edge without an empty side strip. Compact/outer displays keep `.automatic`.
    static func prefersHorizontalBars(for size: CGSize) -> Bool {
        size.width > 0 && size.height > 0 && min(size.width, size.height) >= NavStack<UIImage>.phoneMaxWidth
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        unfoldedInnerDisplay = Self.prefersHorizontalBars(for: view.bounds.size)
        addChild(content)
        content.view.frame = view.bounds
        content.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(content.view)
        content.didMove(toParent: self)
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let unfolded = Self.prefersHorizontalBars(for: view.bounds.size)
        guard unfolded != unfoldedInnerDisplay else { return }
        unfoldedInnerDisplay = unfolded
        #if compiler(>=6.4)
        if #available(iOS 27.1, *) {
            setNeedsUpdateOfVerticalBarConfiguration()
        }
        #endif
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { StatusBar.current }
    // The style is this controller's; everything else stays the content's.
    override var childForStatusBarStyle: UIViewController? { nil }
    override var childForStatusBarHidden: UIViewController? { content }
    override var childForHomeIndicatorAutoHidden: UIViewController? { content }
    override var childForScreenEdgesDeferringSystemGestures: UIViewController? { content }

    #if compiler(>=6.4)
    @available(iOS 27.1, *)
    override var preferredVerticalBarBehavior: UIVerticalBarBehavior {
        unfoldedInnerDisplay ? .disabled : .automatic
    }
    #endif
}

/// An empty view behind the app's content that finds the window SwiftUI made and has
/// `StatusBar` take its root. SwiftUI's app lifecycle offers no other way to the root
/// controller without replacing the window it manages.
struct StatusBarInstaller: UIViewRepresentable {
    func makeUIView(context: Context) -> UIView { Probe() }
    func updateUIView(_ uiView: UIView, context: Context) {}

    private final class Probe: UIView {
        override init(frame: CGRect) {
            super.init(frame: frame)
            isUserInteractionEnabled = false
            isAccessibilityElement = false
        }

        @available(*, unavailable)
        required init?(coder: NSCoder) {
            fatalError("init(coder:) is not used")
        }

        override func didMoveToWindow() {
            super.didMoveToWindow()
            guard window != nil else { return }
            // After this pass: the root is not replaced while the view tree is being built.
            Task { @MainActor [weak self] in
                StatusBar.install(in: self?.window)
                AppModel.shared.windowReady()
            }
        }
    }
}
