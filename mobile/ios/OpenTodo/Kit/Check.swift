import Foundation

/// The completion check (native-kit D4, `PriorityCircle`): the phone row's check as the web
/// app draws it (`PhoneRow`). The same model as the Android app's `Check`.
enum CheckState: CaseIterable {
    /// Not done: a ring in the priority's colour.
    case open
    /// Tapped, waiting for the engine: drawn done; another tap does nothing.
    case pending
    /// Done: filled, with the mark.
    case done
}

enum Check {
    /// What a tap asks the engine for; the engine decides, the shell only sends the intent.
    enum Ask: Equatable { case complete, reopen }

    /// A tap's outcome: the state drawn at once, the haptic kind to play, and what to ask.
    struct Tap: Equatable {
        let next: CheckState
        let haptic: String?
        let ask: Ask
    }

    /// A tap on the check; nil when it does nothing (pending, or a task the person may not change).
    static func tap(_ state: CheckState, enabled: Bool = true) -> Tap? {
        guard enabled else { return nil }
        switch state {
        case .open: return Tap(next: .pending, haptic: "success", ask: .complete)
        case .done: return Tap(next: .open, haptic: nil, ask: .reopen)
        case .pending: return nil
        }
    }

    /// With Priority circles Filled, how much of the ring's colour fills an open P1 or P2 circle
    /// (as the web rows and Android, #4109); nil leaves the ring empty.
    static func ringFill(_ priority: Int) -> Double? {
        switch priority {
        case 1: return 0.55
        case 2: return 0.25
        default: return nil
        }
    }

    /// The ring's role: P1 to P3 in their colours, P4 (and anything else) neutral.
    static func ring(_ priority: Int) -> String {
        switch priority {
        case 1: return "p1"
        case 2: return "p2"
        case 3: return "p3"
        default: return "borderInput"
        }
    }

    /// The fill's role and the mark's: done is the faint fill with the on-accent mark.
    static let fill = "faint"
    static let mark = "onAccent"

    static func filled(_ state: CheckState) -> Bool { state != .open }

    /// Whether going from `from` to `to` pops (`row-check-pop`): only when the check fills.
    static func pops(from: CheckState, to: CheckState) -> Bool { !filled(from) && filled(to) }

    /// The pop's keyframes: the scale at the start, at `popPeakAt` of the time and at the end, over Tokens.Duration.emphasis.
    static let popFrom = 0.8
    static let popPeak = 1.15
    static let popPeakAt = 0.6

    /// The check's sizes in points: the circle, its ring, the pressed circle and the target's width (the row is its height).
    static let circle: Double = 24
    static let ringWidth: Double = 2
    static let pressed: Double = 32
    static let targetWidth: Double = 48
}
