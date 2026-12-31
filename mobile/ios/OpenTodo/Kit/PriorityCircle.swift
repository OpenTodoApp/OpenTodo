import SwiftUI

/// The completion check of a task row (native-kit D4), as the Android app's `PriorityCircle`:
/// a 24 pt ring in the priority's colour, filled faint with the on-accent mark when done,
/// popping as it fills, with the `success` haptic. The target is 48 pt wide and the row's
/// height; the press shows in a 32 pt circle. `label` is the web app's name for the action
/// ("Complete task", "Reopen task"); `onAsk` sends the intent. Reduce Motion fills without the pop.
struct PriorityCircle: View {
    let priority: Int
    let state: CheckState
    let label: String
    var enabled = true
    /// Closed as Won't do (wont-do D4): the done circle carries a short dash, not the tick (#4069).
    var wontDo = false
    let onAsk: (Check.Ask) -> Void

    @Environment(\.kit) private var kit
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown: CheckState?
    @State private var scale = 1.0

    private var current: CheckState { shown ?? state }

    var body: some View {
        Button(action: tap) {
            ZStack {
                if Check.filled(current) {
                    Circle().fill(kit.color(Check.fill))
                    if Check.dashed(current, wontDo: wontDo) {
                        DashMark().stroke(kit.color(Check.mark), style: StrokeStyle(lineWidth: 2, lineCap: .round))
                    } else {
                        CheckMark().stroke(kit.color(Check.mark), style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
                    }
                } else {
                    if kit.priorityFilled, let a = Check.ringFill(priority) { Circle().fill(kit.color(Check.ring(priority)).opacity(a)) }
                    Circle().inset(by: Check.ringWidth / 2).stroke(kit.color(Check.ring(priority)), lineWidth: Check.ringWidth)
                }
            }
            .frame(width: Check.circle, height: Check.circle)
            .scaleEffect(scale)
            .frame(maxHeight: .infinity)
            .frame(width: Check.targetWidth)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressCircle(color: kit.color("textStrong")))
        .disabled(!enabled || Check.tap(current) == nil)
        .accessibilityLabel(label)
        .onChange(of: state) { _ in shown = nil }
    }

    private func tap() {
        guard let t = Check.tap(current, enabled: enabled) else { return }
        let from = current
        shown = t.next
        if let h = t.haptic { Haptics.play(Haptics.kind(h)) }
        if Check.pops(from: from, to: t.next) && !reduceMotion { pop() }
        onAsk(t.ask)
    }

    /// `row-check-pop`: 0.8 to 1.15 at 60 % to 1, over the emphasis duration with the spring curve.
    private func pop() {
        let total = Double(Tokens.Duration.emphasis) / 1000
        let curve = Tokens.Ease.spring
        scale = Check.popFrom
        withAnimation(.timingCurve(curve.x1, curve.y1, curve.x2, curve.y2, duration: total * Check.popPeakAt)) { scale = Check.popPeak }
        DispatchQueue.main.asyncAfter(deadline: .now() + total * Check.popPeakAt) {
            withAnimation(.timingCurve(curve.x1, curve.y1, curve.x2, curve.y2, duration: total * (1 - Check.popPeakAt))) { scale = 1 }
        }
    }
}

/// A row's mark while its list selects (native-list-select), in the check's place: an empty ring,
/// or the accent filled with the on-accent mark when the row is ticked. The row's tap ticks it, so
/// the mark itself is not a control; VoiceOver hears the row as selected.
struct SelectMark: View {
    let ticked: Bool
    @Environment(\.kit) private var kit

    var body: some View {
        ZStack {
            if ticked {
                Circle().fill(kit.color("accent"))
                CheckMark().stroke(kit.color(Check.mark), style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
            } else {
                Circle().inset(by: Check.ringWidth / 2).stroke(kit.color("borderInput"), lineWidth: Check.ringWidth)
            }
        }
        .frame(width: Check.circle, height: Check.circle)
        .frame(maxHeight: .infinity)
        .frame(width: Check.targetWidth)
        .accessibilityHidden(true)
    }
}

extension Check {
    /// A done row closed as Won't do shows a dash, as the web row and Android (#4069); a pending tap keeps the tick.
    static func dashed(_ state: CheckState, wontDo: Bool) -> Bool { wontDo && state == .done }
}

/// Won't do's mark: a short level dash across the middle, as on Android.
private struct DashMark: Shape {
    func path(in rect: CGRect) -> Path {
        let s = min(rect.width, rect.height)
        var p = Path()
        p.move(to: CGPoint(x: rect.minX + s * 0.32, y: rect.midY))
        p.addLine(to: CGPoint(x: rect.minX + s * 0.68, y: rect.midY))
        return p
    }
}

/// The mark, in the same place as on Android.
private struct CheckMark: Shape {
    func path(in rect: CGRect) -> Path {
        let s = min(rect.width, rect.height)
        var p = Path()
        p.move(to: CGPoint(x: rect.minX + s * 0.3, y: rect.minY + s * 0.52))
        p.addLine(to: CGPoint(x: rect.minX + s * 0.44, y: rect.minY + s * 0.66))
        p.addLine(to: CGPoint(x: rect.minX + s * 0.71, y: rect.minY + s * 0.38))
        return p
    }
}

/// The pressed colour in a 32 pt circle around the glyph (touch-pressed-states), at Android's ripple strength.
private struct PressCircle: ButtonStyle {
    let color: Color

    func makeBody(configuration: Configuration) -> some View {
        configuration.label.background(
            Circle().fill(color.opacity(configuration.isPressed ? 0.1 : 0)).frame(width: Check.pressed, height: Check.pressed)
        )
    }
}
