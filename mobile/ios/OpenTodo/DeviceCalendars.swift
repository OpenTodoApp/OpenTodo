import EventKit
import Foundation
import UIKit

/// Calendars from this iPhone (device-calendars D5, native-shells "Device calendars for the web
/// app"): the shell reads what EventKit gives and hands it to the page, which chooses, drops
/// the details of a busy-only calendar and uploads. The shell keeps no copy, calls no server and
/// asks for access only when the page asks with `requestAccess`, from a run with a screen.
@MainActor
enum DeviceCalendars {
    static let capability = "device-calendars"
    static let method = "readDeviceCalendars"
    static let changedEvent = "device-calendars-changed"
    /// The schema's limits: at most this many occurrences are handed over, earliest first.
    static let maxOccurrences = 10_000
    static let maxCalendars = 200

    private static let store = EKEventStore()

    /// Answers `readDeviceCalendars`: the JSON of a `ShellDeviceCalendars`. A malformed request
    /// answers no access and nothing else, so a newer page never breaks the shell.
    static func read(_ json: String, interactive: Bool) async -> String {
        guard let request = try? Contract.decode(ShellDeviceCalendarsRequest.self, from: json) else {
            return encode(ShellDeviceCalendars(access: .notDetermined, storeId: "", calendars: [], occurrences: []))
        }
        var status = access(EKEventStore.authorizationStatus(for: .event))
        if status == .notDetermined, request.requestAccess, interactive {
            status = await askForAccess() ? .full : access(EKEventStore.authorizationStatus(for: .event))
        }
        guard status == .full else {
            return encode(ShellDeviceCalendars(access: status, storeId: "", calendars: [], occurrences: []))
        }
        let calendars = store.calendars(for: .event)
        let listed = calendars.prefix(maxCalendars).map { cal in
            ShellDeviceCalendar(id: cal.calendarIdentifier, title: String(cal.title.prefix(1000)),
                                color: hex(cal.cgColor), account: String((cal.source?.title ?? "").prefix(1000)))
        }
        let asked = Set(request.calendarIds)
        let chosen = calendars.filter { asked.contains($0.calendarIdentifier) }
        var occurrences: [ShellDeviceOccurrence] = []
        if !chosen.isEmpty, let range = window(from: request.from, to: request.to) {
            let predicate = store.predicateForEvents(withStart: range.start, end: range.end, calendars: chosen)
            occurrences = store.events(matching: predicate)
                .sorted { $0.startDate < $1.startDate }
                .prefix(maxOccurrences)
                .map { occurrence(EventFields($0), in: .current) }
        }
        // The calendar database's id: unlike the web app's op-log device, it survives a sign-out.
        let storeId = String(store.eventStoreIdentifier.prefix(200))
        return encode(ShellDeviceCalendars(access: status, storeId: storeId, calendars: Array(listed), occurrences: occurrences))
    }

    /// iOS 17 split full and write-only access; before it, one prompt gives full access.
    private static func askForAccess() async -> Bool {
        if #available(iOS 17.0, *) {
            return (try? await store.requestFullAccessToEvents()) ?? false
        }
        return (try? await store.requestAccess(to: .event)) ?? false
    }

    /// The contract's name for an EventKit status. `.authorized` is full access before iOS 17.
    nonisolated static func access(_ status: EKAuthorizationStatus) -> ShellCalendarAccess {
        switch status {
        case .notDetermined: return .notDetermined
        case .restricted: return .restricted
        case .denied: return .denied
        case .writeOnly: return .writeOnly
        case .fullAccess: return .full
        case .authorized: return .full // iOS 16: the only grant there is reads and writes
        @unknown default: return .denied
        }
    }

    /// The days asked for, as instants of the device's calendar: `to` is inclusive.
    nonisolated static func window(from: String, to: String, calendar: Calendar = .current) -> (start: Date, end: Date)? {
        let f = DateFormatter()
        f.calendar = calendar
        f.timeZone = calendar.timeZone
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        guard let start = f.date(from: from), let last = f.date(from: to), last >= start,
              let end = calendar.date(byAdding: .day, value: 1, to: last) else { return nil }
        return (start, end)
    }

    private static func encode(_ value: ShellDeviceCalendars) -> String {
        guard let data = try? JSONEncoder().encode(value) else { return #"{"access":"denied","storeId":"","calendars":[],"occurrences":[]}"# }
        return String(decoding: data, as: UTF8.self)
    }

    /// `#rrggbb` of a calendar's colour, grey when it has none the page can read.
    nonisolated static func hex(_ color: CGColor?) -> String {
        guard let color, let rgb = color.converted(to: CGColorSpace(name: CGColorSpace.sRGB)!, intent: .defaultIntent, options: nil),
              let c = rgb.components, c.count >= 3 else { return "#8e8e93" }
        let byte = { (v: CGFloat) in Int((min(max(v, 0), 1) * 255).rounded()) }
        return String(format: "#%02x%02x%02x", byte(c[0]), byte(c[1]), byte(c[2]))
    }

    /// What the mapping reads of an event, so tests need no event store.
    struct EventFields {
        var calendarId: String
        var uid: String
        var title: String
        var location: String
        var start: Date
        var end: Date
        /// The occurrence's original start: a moved occurrence keeps its identity.
        var occurrence: Date
        var allDay: Bool
        /// nil for a floating event.
        var timeZone: TimeZone?
        var free: Bool
    }

    /// One occurrence as the contract carries it (D5): `uid` is the event's id outside this
    /// device when it has one, `instance` its original start in UTC, zoned times in the event's
    /// own zone, floating ones as wall clocks without a zone, and an all-day end exclusive.
    nonisolated static func occurrence(_ e: EventFields, in calendar: Calendar) -> ShellDeviceOccurrence {
        let utc = ISO8601DateFormatter()
        utc.formatOptions = [.withInternetDateTime]
        let start: ShellDeviceWhen
        let end: ShellDeviceWhen
        if e.allDay {
            start = ShellDeviceWhen(date: day(e.start, calendar))
            // EventKit ends an all-day event at the last second of its last day; the contract
            // ends it at the start of the next, and never before the start's next day.
            let lastDay = calendar.startOfDay(for: max(e.end, e.start))
            end = ShellDeviceWhen(date: day(calendar.date(byAdding: .day, value: 1, to: lastDay) ?? lastDay, calendar))
        } else {
            var wall = calendar
            if let zone = e.timeZone { wall.timeZone = zone }
            let tz = e.timeZone.map { $0.identifier }
            start = ShellDeviceWhen(date: day(e.start, wall), time: clock(e.start, wall), tz: tz)
            end = ShellDeviceWhen(date: day(e.end, wall), time: clock(e.end, wall), tz: tz)
        }
        return ShellDeviceOccurrence(calendarId: e.calendarId, uid: String(e.uid.prefix(1024)), instance: utc.string(from: e.occurrence),
                                     title: e.title.isEmpty ? nil : String(e.title.prefix(1000)),
                                     location: e.location.isEmpty ? nil : String(e.location.prefix(1000)),
                                     start: start, end: end, allDay: e.allDay, free: e.free)
    }

    private nonisolated static func day(_ date: Date, _ calendar: Calendar) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    private nonisolated static func clock(_ date: Date, _ calendar: Calendar) -> String {
        let c = calendar.dateComponents([.hour, .minute], from: date)
        return String(format: "%02d:%02d", c.hour ?? 0, c.minute ?? 0)
    }

    /// Tells `onChange` that a calendar changed, at most once per `debounce` seconds, while it is kept.
    @MainActor
    final class Watcher {
        static let debounce: TimeInterval = 5
        // Read in deinit, which is not isolated; only the main actor writes them.
        nonisolated(unsafe) private var observer: NSObjectProtocol?
        nonisolated(unsafe) private var pending: Task<Void, Never>?

        init(onChange: @escaping @MainActor () -> Void) {
            observer = NotificationCenter.default.addObserver(forName: .EKEventStoreChanged, object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated {
                    guard let self, self.pending == nil else { return }
                    self.pending = Task { @MainActor [weak self] in
                        try? await Task.sleep(nanoseconds: UInt64(Self.debounce * 1_000_000_000))
                        self?.pending = nil
                        onChange()
                    }
                }
            }
        }

        deinit {
            if let observer { NotificationCenter.default.removeObserver(observer) }
            pending?.cancel()
        }
    }
}

extension DeviceCalendars.EventFields {
    init(_ event: EKEvent) {
        self.init(calendarId: event.calendar?.calendarIdentifier ?? "",
                  uid: event.calendarItemExternalIdentifier ?? event.eventIdentifier ?? event.calendarItemIdentifier,
                  title: event.title ?? "", location: event.location ?? "",
                  start: event.startDate, end: event.endDate, occurrence: event.occurrenceDate ?? event.startDate,
                  allDay: event.isAllDay, timeZone: event.isAllDay ? nil : event.timeZone,
                  free: event.availability == .free)
    }
}
