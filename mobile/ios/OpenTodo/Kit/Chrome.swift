#if canImport(UIKit)
import SwiftUI
import UIKit

/// Plays one of the haptic kinds (`tick`, `success`, `warning`, `error`, `selection`) as the shell already maps them.
@MainActor
func playHaptic(_ kind: String) {
    Haptics.play(Haptics.kind(kind))
}

/// The light at the top of a phone list (phone-modern-look D3, glow-and-widget-colours D1): two soft
/// washes behind the title, the accent at the start and info at the end. It rises from the canvas
/// under the status bar (`Gestures.Header.glowMask`) and fades out before the rows.
struct PageGlow: View {
    /// A list's own colour (a project's, a label's) for the first wash; the accent when nil.
    var hue: Color?
    @Environment(\.kit) private var kit

    var body: some View {
        Canvas { context, size in
            func wash(_ color: Color, _ alpha: Double, _ cx: Double, _ cy: Double, _ rx: Double, _ ry: Double) {
                let center = CGPoint(x: size.width * cx, y: size.height * cy)
                let radius = size.width * rx
                var c = context
                // An ellipse: a circle of the horizontal radius, scaled down vertically to the vertical one.
                c.translateBy(x: center.x, y: center.y)
                c.scaleBy(x: 1, y: (size.height * ry) / radius)
                let gradient = Gradient(stops: [.init(color: color.opacity(alpha), location: 0), .init(color: color.opacity(0), location: 0.7)])
                c.fill(Path(ellipseIn: CGRect(x: -radius, y: -radius, width: radius * 2, height: radius * 2)),
                       with: .radialGradient(gradient, center: .zero, startRadius: 0, endRadius: radius))
            }
            wash(hue ?? kit.color("accent"), Gestures.Header.glowAccent, 0.14, 0.39, 0.75, 0.41)
            wash(kit.color("info"), Gestures.Header.glowInfo, 0.92, 0.43, 0.6, 0.36)
        }
        .frame(height: Gestures.Header.glowHeight)
        .mask {
            let m = Gestures.Header.glowMask
            LinearGradient(stops: [
                .init(color: .clear, location: 0), .init(color: .clear, location: m[0]),
                .init(color: .black, location: m[1]), .init(color: .black, location: m[2]),
                .init(color: .clear, location: m[3]),
            ], startPoint: .top, endPoint: .bottom)
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// A page's large title with its lead line (`PhonePageHeader`): the display size, 4 pt inside the
/// 16 pt gutter. A screen frosts `PageHeader` once it has scrolled past it (`Gestures.Header.barShown`).
struct PageTitle: View {
    let title: String
    var lead: String?
    /// A project's colour, as a dot before the title.
    var mark: Color?
    @Environment(\.kit) private var kit

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(alignment: .top, spacing: 10) {
                // On the first line's middle, however many lines the title takes:
                // a blank line of the title's type gives that line's height.
                if let mark {
                    Text(" ").kitFont(Tokens.TypeScale.display, relativeTo: .largeTitle).hidden()
                        .frame(width: 12)
                        .overlay(Circle().fill(mark).frame(width: 12, height: 12))
                        .accessibilityHidden(true)
                }
                Text(title).kitFont(Tokens.TypeScale.display, relativeTo: .largeTitle).foregroundColor(kit.color("textStrong"))
                    .accessibilityAddTraits(.isHeader)
            }
            if let lead { Text(lead).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("muted")) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.leading, Tokens.Space.pageGutter + 4).padding(.trailing, Tokens.Space.pageGutter)
        .padding(.top, 4).padding(.bottom, 16)
    }
}

/// The phone's page bar (`PhoneHeader`): clear over the accent light at the top; once the large
/// title has scrolled away (`shown`), frosted (the canvas at 85 % over the system blur) with a
/// hairline and the title in the middle, fading in over the ui duration.
struct PageHeader<Leading: View, Trailing: View>: View {
    let title: String
    let shown: Bool
    @ViewBuilder var leading: () -> Leading
    @ViewBuilder var trailing: () -> Trailing
    @Environment(\.kit) private var kit
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let t = shown ? 1.0 : 0.0
        HStack(spacing: 0) {
            leading()
            Text(title).kitFont(Tokens.TypeScale.title, relativeTo: .headline).foregroundColor(kit.color("textStrong"))
                .lineLimit(1).frame(maxWidth: .infinity).opacity(t).accessibilityHidden(!shown)
            trailing()
        }
        .padding(.horizontal, 8)
        .frame(minHeight: 48)
        .background(
            ZStack(alignment: .bottom) {
                Rectangle().fill(.ultraThinMaterial).opacity(t)
                kit.color("canvas").opacity(0.85 * t)
                kit.color("borderSoft").frame(height: 1 / UIScreen.main.scale).opacity(t)
            }
            .ignoresSafeArea(edges: .top)
        )
        .animation(reduceMotion ? nil : .timingCurve(Tokens.Ease.calm.x1, Tokens.Ease.calm.y1, Tokens.Ease.calm.x2, Tokens.Ease.calm.y2, duration: Double(Tokens.Duration.ui) / 1000), value: shown)
    }
}

extension PageHeader where Leading == EmptyView, Trailing == EmptyView {
    init(title: String, shown: Bool) {
        self.init(title: title, shown: shown, leading: { EmptyView() }, trailing: { EmptyView() })
    }
}

/// A bottom sheet (`sheet-drag-dismiss`): the surface with the popover radius on top of a scrim, a
/// handle, and the content above the keyboard. Dragged down from the handle or the header it
/// follows the finger and closes past 80 pt or on a flick, else springs back; under Reduce Motion
/// it does not follow and closes on the same release. A sheet that is not `dismissible` has no
/// handle and does not move. `onDismiss` is the same close as a tap on the scrim. With
/// `dialogWidth` (an iPad, native-tablet-ios D5) it is a centred dialog that wide instead, rounded
/// on all corners, near the top of the window: no handle and no drag.
struct Sheet<Header: View, Content: View>: View {
    let onDismiss: () -> Void
    var dismissible = true
    var dialogWidth: Double? = nil
    @ViewBuilder var header: () -> Header
    @ViewBuilder var content: () -> Content
    @Environment(\.kit) private var kit
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var offset = 0.0
    @State private var lastMove = Date()

    var body: some View {
        if let dialogWidth { dialog(dialogWidth) } else { sheet }
    }

    /// The dialog's top, as a share of the window's height: its body is in the top third.
    static var dialogTop: Double { 0.15 }

    private func dialog(_ width: Double) -> some View {
        GeometryReader { g in
            ZStack(alignment: .top) {
                kit.color("scrim").ignoresSafeArea()
                    .onTapGesture { if dismissible { onDismiss() } }
                    .accessibilityAddTraits(.isButton)
                    // A tap on the scrim closes: VoiceOver reads it as Dismiss, and hides it when it does not close.
                    .accessibilityLabel(Text(String(localized: "Dismiss")))
                    .accessibilityHidden(!dismissible)
                VStack(spacing: 0) {
                    header().padding(.horizontal, 16)
                    content()
                }
                .padding(.top, 8)
                .frame(maxWidth: width)
                .background(RoundedRectangle(cornerRadius: Tokens.Radius.popover).fill(kit.color("surface")))
                .clipShape(RoundedRectangle(cornerRadius: Tokens.Radius.popover))
                .overlay(RoundedRectangle(cornerRadius: Tokens.Radius.popover).stroke(kit.color("border"), lineWidth: 1))
                .shadow(color: .black.opacity(kit.dark ? 0.5 : 0.16), radius: 24, x: 0, y: 8)
                .padding(.horizontal, 16)
                .padding(.top, g.size.height * Self.dialogTop)
            }
        }
    }

    private var sheet: some View {
        ZStack(alignment: .bottom) {
            kit.color("scrim").ignoresSafeArea()
                .onTapGesture { if dismissible { onDismiss() } }
                .accessibilityAddTraits(.isButton)
                // A tap on the scrim closes: VoiceOver reads it as Dismiss, and hides it when it does not close.
                .accessibilityLabel(Text(String(localized: "Dismiss")))
                .accessibilityHidden(!dismissible)
            VStack(spacing: 0) {
                VStack(spacing: 0) {
                    if dismissible {
                        Capsule().fill(kit.color("borderInput")).frame(width: 36, height: 4).padding(.top, 8).padding(.bottom, 4)
                            .accessibilityHidden(true)
                    }
                    // The header keeps the sheet's 16 pt inset, so a title lines up with the rows below it.
                    header().padding(.horizontal, 16)
                }
                .frame(maxWidth: .infinity)
                .contentShape(Rectangle())
                .gesture(drag)
                content()
            }
            .background(
                UnevenRoundedTop(radius: Tokens.Radius.popover).fill(kit.color("surface")).ignoresSafeArea(edges: .bottom)
            )
            .offset(y: offset)
        }
    }

    private var drag: some Gesture {
        DragGesture(minimumDistance: 8)
            .onChanged { v in
                guard dismissible else { return }
                lastMove = Date()
                if !reduceMotion { offset = Gestures.Sheet.offset(v.translation.height) }
            }
            .onEnded { v in
                guard dismissible else { return }
                let dy = v.translation.height
                // The predicted end tells the speed of the release, in points per millisecond.
                let speed = max(0, v.predictedEndTranslation.height - dy) / 250
                let rested = Date().timeIntervalSince(lastMove) * 1000
                if Gestures.Sheet.closes(dy: dy, speed: speed, restedMs: rested) {
                    onDismiss()
                } else {
                    let c = Tokens.Ease.spring
                    withAnimation(.timingCurve(c.x1, c.y1, c.x2, c.y2, duration: Double(Tokens.Duration.emphasis) / 1000)) { offset = 0 }
                }
            }
    }
}

/// A rectangle rounded on its top corners only (iOS 16 has no UnevenRoundedRectangle).
private struct UnevenRoundedTop: Shape {
    let radius: Double

    func path(in rect: CGRect) -> Path {
        Path(UIBezierPath(roundedRect: rect, byRoundingCorners: [.topLeft, .topRight], cornerRadii: CGSize(width: radius, height: radius)).cgPath)
    }
}

extension View {
    /// Pull down to sync (`pull-to-sync`): the system's refresh control, which iPhone users know,
    /// with the web's rules: one sync per pull, the mark stays until `sync` settles and VoiceOver
    /// hears it; nothing reloads, and the list keeps its state and scroll.
    func pullToSync(_ sync: @escaping () async -> Void) -> some View {
        refreshable { await sync() }
    }
}
#endif
