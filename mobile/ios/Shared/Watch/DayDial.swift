import SwiftUI
#if canImport(WidgetKit)
import WidgetKit
#endif

// The day as a ring and as a dial (OpenSpec change widget-ring-dial). The ring (D1) is what is
// done today out of done plus open; the dial (D4) puts each of today's tasks with a time on a
// 12-hour face. Pure numbers and plain shapes, shared by the iPhone widgets, the Lock Screen
// widgets and the watch complication; no task semantics: the web app decided what is today.

/// One of today's tasks as the dial and the line of the day draw it.
struct DayDot: Equatable {
    /// Minutes after midnight.
    let minutes: Int
    let done: Bool
    let next: Bool
}

enum DayDial {
    /// "HH:mm" as the web app writes a time → minutes after midnight; nil for anything else.
    static func minutes(_ time: String?) -> Int? {
        guard let time else { return nil }
        let parts = time.split(separator: ":")
        guard parts.count == 2, parts[0].count <= 2, parts[1].count == 2,
              let h = Int(parts[0]), let m = Int(parts[1]), (0..<24).contains(h), (0..<60).contains(m) else { return nil }
        return h * 60 + m
    }

    /// Minutes after midnight of `date` in `calendar`.
    static func minutes(of date: Date, calendar: Calendar = .current) -> Int {
        let c = calendar.dateComponents([.hour, .minute], from: date)
        return (c.hour ?? 0) * 60 + (c.minute ?? 0)
    }

    /// The next task (D2): the first open one with a time not yet past, else the first open one.
    static func next(times: [Int?], done: [Bool], now: Int) -> Int? {
        let open = times.indices.filter { !done[$0] }
        return open.first { (times[$0] ?? -1) >= now } ?? open.first
    }

    /// The ring's share (D1): done out of done plus open; a day with nothing left is a closed ring.
    static func fraction(done: Int, open: Int) -> Double {
        let d = max(0, done), o = max(0, open)
        return d + o == 0 ? 1 : Double(d) / Double(d + o)
    }

    /// A point on the 12-hour face, in a unit square: 12 o'clock at the top, `radius` from the centre.
    static func point(minutes: Double, radius: Double) -> CGPoint {
        let angle = (minutes / 60).truncatingRemainder(dividingBy: 12) / 12 * 2 * .pi
        return CGPoint(x: 0.5 + radius * sin(angle), y: 0.5 - radius * cos(angle))
    }

    /// Where a time sits on the line of the day, 07:00 to 22:00, clamped.
    static func line(minutes: Int) -> Double {
        min(1, max(0, Double(minutes - 7 * 60) / Double(15 * 60)))
    }

    /// The minutes from `now` to `minutes`, nil when it is past.
    static func until(_ minutes: Int?, now: Int) -> Int? {
        guard let minutes, minutes >= now else { return nil }
        return minutes - now
    }

    /// The round complication's countdown (watch-countdown-add D1): only within the hour, with the
    /// share of the hour already gone, so the ring closes as the task nears.
    static func countdown(_ wait: Int) -> (minutes: Int, fraction: Double)? {
        guard wait >= 0, wait < 60 else { return nil }
        return (wait, max(0.02, 1 - Double(wait) / 60))
    }

    /// "in 19 min", "in 1 h 5 min".
    static func inWords(_ wait: Int) -> String {
        wait < 60 ? String(localized: "in \(wait) min") : String(localized: "in \(wait / 60) h \(wait % 60) min")
    }
}

/// The ring (D1): a track and the share done in the tint, with its words inside.
struct DayRing<Label: View>: View {
    let fraction: Double
    var lineWidth: CGFloat = 10
    @ViewBuilder var label: () -> Label

    var body: some View {
        ZStack {
            Circle().stroke(.primary.opacity(0.12), lineWidth: lineWidth)
            Circle().trim(from: 0, to: max(0.001, min(1, fraction)))
                .stroke(.tint, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .widgetAccentableIfAvailable()
            label()
        }
        .padding(lineWidth / 2)
    }
}

/// The dial (D4): ticks, a dot per task with a time, the arc from now to the next one and the hands.
struct DayDialView: View {
    let dots: [DayDot]
    let now: Int
    var ticks = true

    var body: some View {
        GeometryReader { geo in
            let s = min(geo.size.width, geo.size.height)
            let at = { (p: CGPoint) in CGPoint(x: p.x * s, y: p.y * s) }
            ZStack {
                if ticks {
                    Path { path in
                        for hour in 0..<12 {
                            path.move(to: at(DayDial.point(minutes: Double(hour * 60), radius: 0.46)))
                            path.addLine(to: at(DayDial.point(minutes: Double(hour * 60), radius: hour % 3 == 0 ? 0.39 : 0.42)))
                        }
                    }
                    .stroke(.secondary, style: StrokeStyle(lineWidth: max(1, s * 0.012), lineCap: .round))
                }
                if let next = dots.first(where: \.next), next.minutes >= now, next.minutes - now < 12 * 60 {
                    Path { path in
                        let start = Angle.degrees(Double(now) / 720 * 360 - 90)
                        let end = Angle.degrees(Double(next.minutes) / 720 * 360 - 90)
                        path.addArc(center: CGPoint(x: s / 2, y: s / 2), radius: s * 0.33, startAngle: start, endAngle: end, clockwise: false)
                    }
                    .stroke(.tint.opacity(0.55), style: StrokeStyle(lineWidth: s * 0.06, lineCap: .round))
                    .widgetAccentableIfAvailable()
                }
                ForEach(Array(dots.enumerated()), id: \.offset) { _, dot in
                    let p = at(DayDial.point(minutes: Double(dot.minutes), radius: 0.33))
                    let r = s * (dot.next ? 0.055 : 0.038)
                    Group {
                        if dot.done || dot.next {
                            Circle().fill(dot.done ? AnyShapeStyle(.secondary) : AnyShapeStyle(.tint))
                        } else {
                            Circle().strokeBorder(.tint, lineWidth: max(1, s * 0.016))
                        }
                    }
                    .frame(width: r * 2, height: r * 2)
                    .position(p)
                    .widgetAccentableIfAvailable(!dot.done)
                }
                Path { path in
                    let c = CGPoint(x: s / 2, y: s / 2)
                    path.move(to: c)
                    path.addLine(to: at(DayDial.point(minutes: Double(now), radius: 0.2)))
                }
                .stroke(.primary, style: StrokeStyle(lineWidth: s * 0.035, lineCap: .round))
                Path { path in
                    let c = CGPoint(x: s / 2, y: s / 2)
                    path.move(to: c)
                    // The minute hand goes round once an hour: minutes × 12 on the 12-hour scale.
                    path.addLine(to: at(DayDial.point(minutes: Double(now % 60) * 12, radius: 0.3)))
                }
                .stroke(.primary, style: StrokeStyle(lineWidth: s * 0.02, lineCap: .round))
            }
            .frame(width: s, height: s)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .accessibilityHidden(true)
    }
}

/// The line of the day (D4): 07:00 to 22:00 with the dots and a mark at now.
struct DayLineView: View {
    let dots: [DayDot]
    let now: Int

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            ZStack(alignment: .leading) {
                Capsule().fill(.primary.opacity(0.25)).frame(height: 2)
                ForEach(Array(dots.enumerated()), id: \.offset) { _, dot in
                    Group {
                        if dot.done || dot.next { Circle().fill(.tint) } else { Circle().strokeBorder(.tint, lineWidth: 1.5) }
                    }
                    .frame(width: 8, height: 8)
                    .offset(x: w * DayDial.line(minutes: dot.minutes) - 4)
                    .widgetAccentableIfAvailable()
                }
                Capsule().fill(.primary).frame(width: 2, height: 12).offset(x: w * DayDial.line(minutes: now) - 1)
            }
            .frame(height: 12)
        }
        .frame(height: 12)
        .accessibilityHidden(true)
    }
}

extension View {
    /// The accented group in a tinted Lock Screen or watch face (iOS 16 and watchOS 9 have it).
    @ViewBuilder
    func widgetAccentableIfAvailable(_ on: Bool = true) -> some View {
        #if canImport(WidgetKit)
        self.widgetAccentable(on)
        #else
        self
        #endif
    }
}

/// The Calma accent (calm-mobile D7): emerald on Luce, the brighter emerald on Notte and on the watch.
enum CalmaAccent {
    static let light: UInt32 = 0x157A5C
    static let dark: UInt32 = 0x41D69A

    static var color: Color {
        #if os(iOS)
        Color(UIColor { $0.userInterfaceStyle == .dark ? rgb(dark) : rgb(light) })
        #else
        Color(red: Double((dark >> 16) & 0xFF) / 255, green: Double((dark >> 8) & 0xFF) / 255, blue: Double(dark & 0xFF) / 255)
        #endif
    }

    /// Text on the accent: white on Luce, the night green on Notte.
    static var on: Color {
        #if os(iOS)
        Color(UIColor { $0.userInterfaceStyle == .dark ? rgb(0x05261A) : rgb(0xFFFFFF) })
        #else
        Color(red: 5 / 255, green: 38 / 255, blue: 26 / 255)
        #endif
    }

    #if os(iOS)
    private static func rgb(_ hex: UInt32) -> UIColor {
        UIColor(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
    #endif
}
