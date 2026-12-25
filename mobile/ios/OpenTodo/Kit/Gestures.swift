import Foundation

/// The phone's gesture rules, with the web app's numbers (native-kit D4), shared by the kit's
/// components and tested on their own. The same as the Android app's `Gestures`.
enum Gestures {
    /// A bottom sheet dragged away (web-app "A bottom sheet is dragged away", `sheetDrag.ts`).
    enum Sheet {
        /// Released further down than this (pt), the sheet closes.
        static let closeDistance = 80.0
        /// A flick: at least this fast (pt per ms) at release, after at least `flickDistance`.
        static let flickSpeed = 0.5
        static let flickDistance = 24.0
        /// A finger that rested this long (ms) before lifting did not flick.
        static let restMs = 100.0

        /// The sheet's offset for a drag: it follows down and never goes above its place.
        static func offset(_ dy: Double) -> Double { max(0, dy) }

        /// Whether a release closes the sheet: past the distance, or a downward flick.
        static func closes(dy: Double, speed: Double, restedMs: Double) -> Bool {
            dy > closeDistance || (restedMs < restMs && speed > flickSpeed && dy > flickDistance)
        }
    }

    /// Pull down to sync (app-shell "Pull down to sync on a touch device", `pullToSync.ts`).
    enum Pull {
        /// Downward finger travel (pt) that takes the gesture.
        static let lock = 12.0
        /// Sideways travel that leaves the move to the row swipes.
        static let lockX = 12.0
        /// The mark moves this much per point of finger travel.
        static let resistance = 0.5
        /// Mark travel from which a release syncs (the row swipes' reveal distance).
        static let threshold = 64.0
        /// The mark never travels further.
        static let max = 96.0

        enum Lock: Equatable { case pull, leave }

        /// Whether the move so far is a pull, someone else's, or undecided (nil).
        static func lock(dx: Double, dy: Double) -> Lock? {
            if abs(dx) >= lockX { return .leave }
            if dy < lock { return nil }
            return dy >= 2 * abs(dx) ? .pull : .leave
        }

        /// The mark's travel for a finger travel: damped, never negative, clamped.
        static func offset(_ dy: Double) -> Double { Swift.max(0, Swift.min(max, dy * resistance)) }

        static func fires(_ offset: Double) -> Bool { offset >= threshold }
    }

    /// The page header (phone-ui "The look of the phone lists").
    enum Header {
        /// The bar is frosted and shows the title once the large title has scrolled away.
        static func barShown(scrolled: Double, largeTitleBottom: Double) -> Bool { scrolled >= largeTitleBottom }

        /// The accent light behind the title: two washes, the accent at 20 % and info at 12 %, 352 pt tall.
        static let glowHeight = 352.0
        static let glowAccent = 0.20
        static let glowInfo = 0.12

        /// Where the light shows, as fractions of its height (glow-and-widget-colours D1): nothing under the
        /// status bar, rising to full by the title, full to the middle, gone at the bottom. So its top edge
        /// is the canvas and no line shows where the status bar ends.
        static let glowMask: [Double] = [0.10, 0.33, 0.60, 1]
    }
}
