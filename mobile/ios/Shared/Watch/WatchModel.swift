import Foundation

// The Apple Watch companion's data (OpenSpec change watch-companion-ios). The phone forwards
// what the web app's `today` view drew, and the watch sends back what the person did: no task
// semantics on either side (umbrella D8: the watch never syncs, holds no key, calls no server).
// Compiled into the iPhone app and the watch app, so the phone's tests cover both halves.

/// One row of Today as the watch shows it: the title, the due words the web app wrote, the priority.
struct WatchRow: Codable, Equatable, Identifiable {
    var id: String
    var title: String
    var detail: String?
    var priority: Int
    var done: Bool
    /// The task's time today, "HH:mm", from the phone's widget publication (widget-ring-dial D5);
    /// absent from an older phone and for a task without a time.
    var time: String? = nil
}

/// What the phone hands the watch (D1): Today's rows, the count, and whether the account is
/// locked, in which case there are no rows, only the count.
struct WatchContext: Codable, Equatable {
    static let key = "today"

    var rows: [WatchRow]
    var count: Int
    var locked: Bool
    /// When the phone made it (ms since 1970).
    var at: Double

    /// The application-context dictionary WatchConnectivity carries.
    func dictionary() -> [String: Any] {
        guard let data = try? JSONEncoder().encode(self) else { return [:] }
        return [Self.key: data]
    }

    init(rows: [WatchRow], count: Int, locked: Bool, at: Double) {
        self.rows = rows
        self.count = count
        self.locked = locked
        self.at = at
    }

    init?(_ dictionary: [String: Any]) {
        guard let data = dictionary[Self.key] as? Data,
              let c = try? JSONDecoder().decode(WatchContext.self, from: data) else { return nil }
        self = c
    }

    /// The next open task for the complication (D4): none while locked.
    var next: WatchRow? { locked ? nil : rows.first { !$0.done } }

    /// The next task for the dial (widget-ring-dial D2): the first open one with a time not yet past, else `next`.
    func nextTask(now: Int) -> WatchRow? {
        guard !locked else { return nil }
        return DayDial.next(times: rows.map { DayDial.minutes($0.time) }, done: rows.map(\.done), now: now).map { rows[$0] }
    }

    /// Today's tasks with a time as the dial draws them (widget-ring-dial D4).
    func dots(now: Int) -> [DayDot] {
        guard !locked else { return [] }
        let next = nextTask(now: now)?.id
        return rows.compactMap { r in DayDial.minutes(r.time).map { DayDot(minutes: $0, done: r.done, next: r.id == next) } }
    }
}

/// What the watch asks the phone (D2, D3): each request carries an id, so a retried transfer is applied once.
struct WatchRequest: Codable, Equatable {
    static let key = "request"

    enum Kind: String, Codable {
        case complete
        case add
    }

    var id: String
    var kind: Kind
    var task: String?
    var text: String?

    static func complete(_ task: String, id: String = UUID().uuidString) -> WatchRequest {
        WatchRequest(id: id, kind: .complete, task: task)
    }

    static func add(_ text: String, id: String = UUID().uuidString) -> WatchRequest {
        WatchRequest(id: id, kind: .add, text: text)
    }

    func dictionary() -> [String: Any] {
        guard let data = try? JSONEncoder().encode(self) else { return [:] }
        return [Self.key: data]
    }

    init(id: String, kind: Kind, task: String? = nil, text: String? = nil) {
        self.id = id
        self.kind = kind
        self.task = task
        self.text = text
    }

    init?(_ dictionary: [String: Any]) {
        guard let data = dictionary[Self.key] as? Data,
              let r = try? JSONDecoder().decode(WatchRequest.self, from: data) else { return nil }
        self = r
    }
}

/// The watch's list (D2): the phone's last context with the rows the person completed on the
/// watch shown done at once, until a context leaves them out or shows them done.
struct WatchToday: Equatable {
    private(set) var context: WatchContext?
    private(set) var completed: Set<String> = []

    var rows: [WatchRow] {
        guard let context, !context.locked else { return [] }
        return context.rows.map { r in
            var r = r
            if completed.contains(r.id) { r.done = true }
            return r
        }
    }

    var count: Int {
        guard let context else { return 0 }
        return context.locked ? context.count : max(0, context.count - context.rows.filter { completed.contains($0.id) && !$0.done }.count)
    }

    var locked: Bool { context?.locked ?? false }

    /// A new context from the phone: a row it no longer lists, or lists as done, leaves the overlay.
    mutating func received(_ c: WatchContext) {
        if let old = context, c.at < old.at { return }
        context = c
        let open = Set(c.rows.filter { !$0.done }.map(\.id))
        completed = completed.intersection(open)
    }

    /// The person completed a row on the watch: shown done now, the request goes to the phone.
    mutating func complete(_ id: String) -> WatchRequest? {
        guard let context, !context.locked, context.rows.contains(where: { $0.id == id }), !completed.contains(id) else { return nil }
        completed.insert(id)
        return .complete(id)
    }
}
