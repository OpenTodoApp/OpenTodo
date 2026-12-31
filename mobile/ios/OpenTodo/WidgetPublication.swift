import Foundation
#if canImport(WidgetKit)
import WidgetKit
#endif

/// The Today list the widget draws (ios-shell design D8). The web app publishes it; the
/// shell stores it where the widget extension can read it and relays the timeline reload.
/// The widget itself never requests anything.
enum WidgetPublication {
    static let fileName = "widget.json"
    static let kind = "TodayWidget"
    /// The Today list widget (today-list-widget D1), drawn from the same publication.
    static let todayListKind = "TodayListWidget"
    /// The Completed widget (completed-widget D1), drawn from the same publication.
    static let completedKind = "CompletedWidget"
    /// The Inbox widget (inbox-widget D1), drawn from the same publication.
    static let inboxKind = "InboxWidget"
    /// The Project widget (ios-project-widget D1), drawn from the same publication.
    static let projectKind = "ProjectWidget"
    /// The Calendar widget (calendar-widget-titles).
    static let calendarKind = "CalendarWidget"
    /// The Next task widget (iphone-widgets-glance D2), drawn from the same publication.
    static let nextKind = "NextTaskWidget"
    static let habitsKind = "HabitsWidget"

    struct Task: Decodable, Equatable {
        let id: String
        let title: String?
        let time: String?
        let priority: Int
        let overdue: Bool
        /// The task's due date, the occurrence a tick names (android-upcoming-calendar-widgets D6).
        var due: String? = nil
        /// The task's deadline, `YYYY-MM-DD` (widget-rows-like-app D1); absent from an older web app.
        var deadline: String? = nil
        /// Its subtasks, done of all; nil without any (widget-rows-like-app D1).
        var subtasks: Subtasks? = nil
        /// The day an Upcoming row is listed under, `YYYY-MM-DD` (widget-list-choice D2); nil elsewhere.
        var date: String? = nil
        /// The task's project and its colour as `0xRRGGBB` (iphone-widgets-glance D1); nil for the
        /// Inbox, for a project without a colour the widget can draw, and from an older web app.
        var project: String? = nil
        var projectColor: UInt32? = nil

        /// Priorities run 1 (highest) to 4, which means "no priority"; only 1-3 get a flag.
        var flagged: Bool { (1...3).contains(priority) }

        /// The task over the widget's `list`, or nil for an id that cannot be a link.
        func link(in list: URL?) -> URL? { WidgetPublication.taskLink(id, in: list) }
    }

    /// A row's subtasks: `done` of `total`, as the app's row counts them (widget-rows-like-app D1).
    struct Subtasks: Decodable, Equatable {
        let done: Int
        let total: Int

        /// Nil unless `total` is positive and `done` within it.
        static func valid(_ s: Subtasks?) -> Subtasks? {
            guard let s, s.total > 0, (0...s.total).contains(s.done) else { return nil }
            return s
        }
    }

    /// Unreserved characters only, so a slash, a space or a `?` in an id stays inside the
    /// one path segment instead of adding a segment or a query of its own.
    private static let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")

    /// `opentodo://today?task=<id>`: the task's page over the widget's list, where Back returns
    /// (task-back-returns D2). The id comes from the server's data, so it is percent-encoded
    /// rather than trusted to be URL-safe.
    static func taskLink(_ id: String, in list: URL?) -> URL? {
        guard let encoded = segment(id), let list, var components = URLComponents(url: list, resolvingAgainstBaseURL: false) else { return nil }
        components.percentEncodedQuery = "task=" + encoded
        return components.url
    }

    /// What a tap on the Today and the Inbox widget opens.
    static let todayLink = URL(string: "opentodo://today")
    static let inboxLink = URL(string: "opentodo://inbox")
    static let upcomingLink = URL(string: "opentodo://upcoming")

    /// The List widget's own lists (widget-list-choice D1), beside the projects and saved views.
    static let todayChoice = "list:today"
    static let upcomingChoice = "list:upcoming"
    static let inboxChoice = "list:inbox"

    /// What the List widget's + opens (widget-list-choice D4): quick add, with the list a new task
    /// goes to for Today, Upcoming, the Inbox and a project; a saved view gives no list.
    static func addLink(_ choice: String?) -> URL? {
        var components = URLComponents()
        components.scheme = "opentodo"
        components.host = "add"
        let list: String?
        switch choice ?? todayChoice {
        case todayChoice: list = "today"
        case upcomingChoice: list = "upcoming"
        case inboxChoice: list = "inbox"
        case let id where id.hasPrefix(viewPrefix) || id.hasPrefix("list:"): list = nil
        case let id: list = "project:" + id
        }
        if let list { components.queryItems = [URLQueryItem(name: "list", value: list)] }
        return components.url
    }

    /// The Upcoming list (widget-list-choice D2, android-upcoming-calendar-widgets D1): Upcoming after
    /// today in day order, at most 50, each row under its `date`; `count` is the whole list. Projected
    /// occurrences of a repeating task are left out. Locked: the count and no rows.
    struct Upcoming: Decodable, Equatable {
        let count: Int
        let tasks: [Task]

        init(count: Int, tasks: [Task]) {
            self.count = count
            self.tasks = tasks
        }

        private enum CodingKeys: String, CodingKey { case count, tasks }
        private struct Row: Decodable {
            let id: String
            let title: String?
            let date: String
            let time: String?
            let due: String?
            let priority: Int?
            let deadline: String?
            let subtasks: Subtasks?
            let projected: Bool?
            let project: String?
            let projectColor: String?

            private enum CodingKeys: String, CodingKey { case id, title, date, time, due, priority, deadline, subtasks, projected, project, projectColor }

            /// The details are read leniently: one that cannot be read is left out, not the row.
            init(from decoder: Decoder) throws {
                let c = try decoder.container(keyedBy: CodingKeys.self)
                id = try c.decode(String.self, forKey: .id)
                date = try c.decode(String.self, forKey: .date)
                title = try? c.decodeIfPresent(String.self, forKey: .title)
                time = try? c.decodeIfPresent(String.self, forKey: .time)
                due = try? c.decodeIfPresent(String.self, forKey: .due)
                priority = try? c.decodeIfPresent(Int.self, forKey: .priority)
                deadline = try? c.decodeIfPresent(String.self, forKey: .deadline)
                subtasks = try? c.decodeIfPresent(Subtasks.self, forKey: .subtasks)
                projected = try? c.decodeIfPresent(Bool.self, forKey: .projected)
                project = try? c.decodeIfPresent(String.self, forKey: .project)
                projectColor = try? c.decodeIfPresent(String.self, forKey: .projectColor)
            }
        }

        private struct LenientRow: Decodable {
            let row: Row?
            init(from decoder: Decoder) throws { row = try? Row(from: decoder) }
        }

        /// Never throws: a malformed `upcoming` reads as an empty one.
        init(from decoder: Decoder) throws {
            guard let c = try? decoder.container(keyedBy: CodingKeys.self) else {
                count = 0
                tasks = []
                return
            }
            let rows = ((try? c.decodeIfPresent([LenientRow].self, forKey: .tasks)) ?? []).compactMap(\.row)
                .filter { !$0.id.isEmpty && $0.projected != true && WidgetPublication.isDay($0.date) }.prefix(50)
            tasks = rows.map {
                Task(id: $0.id, title: $0.title, time: $0.time.flatMap { WidgetPublication.isTime($0) ? $0 : nil }, priority: $0.priority ?? 4, overdue: false,
                     due: $0.due.flatMap { WidgetPublication.isDay($0) ? $0 : nil },
                     deadline: $0.deadline.flatMap { WidgetPublication.isDay($0) ? $0 : nil }, subtasks: Subtasks.valid($0.subtasks), date: $0.date,
                     project: $0.project.map { String($0.prefix(100)) }, projectColor: WidgetPublication.colour($0.projectColor))
            }
            count = max(tasks.count, (try? c.decodeIfPresent(Int.self, forKey: .count)) ?? tasks.count)
        }
    }

    /// The Inbox widget's list (inbox-widget D1): the app's Inbox in its order, title and
    /// priority only, at most 50; `count` is the whole list. Locked: the count and no rows.
    struct Inbox: Decodable, Equatable {
        let count: Int
        let tasks: [Task]

        init(count: Int, tasks: [Task]) {
            self.count = count
            self.tasks = tasks
        }

        private enum CodingKeys: String, CodingKey { case count, tasks }
        private struct Row: Decodable {
            let id: String
            let title: String?
            let priority: Int?
            let deadline: String?
            let subtasks: Subtasks?

            private enum CodingKeys: String, CodingKey { case id, title, priority, deadline, subtasks }

            /// The details are read leniently: one that cannot be read is left out, not the row.
            init(from decoder: Decoder) throws {
                let c = try decoder.container(keyedBy: CodingKeys.self)
                id = try c.decode(String.self, forKey: .id)
                title = try c.decodeIfPresent(String.self, forKey: .title)
                priority = try c.decodeIfPresent(Int.self, forKey: .priority)
                deadline = try? c.decodeIfPresent(String.self, forKey: .deadline)
                subtasks = try? c.decodeIfPresent(Subtasks.self, forKey: .subtasks)
            }
        }

        /// A row that cannot be read is left out, not a reason to drop the whole list.
        private struct LenientRow: Decodable {
            let row: Row?
            init(from decoder: Decoder) throws { row = try? Row(from: decoder) }
        }

        /// A row is a Today row without a time, never overdue, so the widget draws it the same way.
        /// Never throws: a malformed `inbox` reads as an empty one, so the Today and Completed
        /// widgets still read the rest of the publication.
        init(from decoder: Decoder) throws {
            guard let c = try? decoder.container(keyedBy: CodingKeys.self) else {
                count = 0
                tasks = []
                return
            }
            count = max(0, (try? c.decodeIfPresent(Int.self, forKey: .count)) ?? 0)
            tasks = ((try? c.decodeIfPresent([LenientRow].self, forKey: .tasks)) ?? []).compactMap(\.row).filter { !$0.id.isEmpty }.map {
                Task(id: $0.id, title: $0.title, time: nil, priority: $0.priority ?? 4, overdue: false,
                     deadline: $0.deadline.flatMap { WidgetPublication.isDay($0) ? $0 : nil }, subtasks: Subtasks.valid($0.subtasks))
            }
        }
    }

    /// One list the Project widget shows (ios-project-widget D1): a project, or a saved view
    /// (widget-saved-view), with its name, its open count and its first rows in its own order.
    /// Locked: the id and the count, no name and no rows.
    struct TaskList: Decodable, Equatable {
        let id: String
        let name: String?
        let count: Int
        let tasks: [Task]

        init(id: String, name: String?, count: Int, tasks: [Task]) {
            self.id = id
            self.name = name
            self.count = count
            self.tasks = tasks
        }

        private enum CodingKeys: String, CodingKey { case id, name, count, tasks }
        private struct Row: Decodable {
            let id: String
            let title: String?
            let priority: Int?
            let due: String?
            let time: String?
            let deadline: String?
            let subtasks: Subtasks?

            private enum CodingKeys: String, CodingKey { case id, title, priority, due, time, deadline, subtasks }

            /// The details are read leniently: one that cannot be read is left out, not the row.
            init(from decoder: Decoder) throws {
                let c = try decoder.container(keyedBy: CodingKeys.self)
                id = try c.decode(String.self, forKey: .id)
                title = try? c.decodeIfPresent(String.self, forKey: .title)
                priority = try? c.decodeIfPresent(Int.self, forKey: .priority)
                due = try? c.decodeIfPresent(String.self, forKey: .due)
                time = try? c.decodeIfPresent(String.self, forKey: .time)
                deadline = try? c.decodeIfPresent(String.self, forKey: .deadline)
                subtasks = try? c.decodeIfPresent(Subtasks.self, forKey: .subtasks)
            }
        }

        private struct LenientRow: Decodable {
            let row: Row?
            init(from decoder: Decoder) throws { row = try? Row(from: decoder) }
        }

        /// Throws only without an id, so the list is left out, not the publication. A row is drawn
        /// as a Today row: its time, its due date (the occurrence a tick names), never overdue.
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            id = try c.decode(String.self, forKey: .id)
            guard !id.isEmpty else { throw DecodingError.dataCorruptedError(forKey: .id, in: c, debugDescription: "empty id") }
            name = (try? c.decodeIfPresent(String.self, forKey: .name)).map { String($0.prefix(100)) }
            let rows = ((try? c.decodeIfPresent([LenientRow].self, forKey: .tasks)) ?? []).compactMap(\.row).filter { !$0.id.isEmpty }.prefix(TaskList.maxRows)
            tasks = rows.map {
                Task(id: $0.id, title: $0.title, time: $0.time.flatMap { WidgetPublication.isTime($0) ? $0 : nil }, priority: $0.priority ?? 4, overdue: false,
                     due: $0.due.flatMap { WidgetPublication.isDay($0) ? $0 : nil },
                     deadline: $0.deadline.flatMap { WidgetPublication.isDay($0) ? $0 : nil }, subtasks: Subtasks.valid($0.subtasks))
            }
            count = max(tasks.count, (try? c.decodeIfPresent(Int.self, forKey: .count)) ?? tasks.count)
        }

        /// At most 50 lists of at most 20 rows (shellPublish.ts PROJECT_MAX, PROJECT_ROWS).
        static let maxLists = 50
        static let maxRows = 20
    }

    /// A list of lists that never throws: one that cannot be read is left out, a value that is
    /// not a list reads as none, so the other widgets still read the rest of the publication.
    struct TaskLists: Decodable, Equatable {
        let items: [TaskList]

        init(_ items: [TaskList]) { self.items = items }

        private struct Lenient: Decodable {
            let list: TaskList?
            init(from decoder: Decoder) throws { list = try? TaskList(from: decoder) }
        }

        init(from decoder: Decoder) throws {
            let all = (try? decoder.singleValueContainer().decode([Lenient].self)) ?? []
            items = Array(all.compactMap(\.list).prefix(TaskList.maxLists))
        }
    }

    /// A saved view's id in the Project widget's choice, as on Android (WidgetModel.VIEW_PREFIX).
    static let viewPrefix = "view:"

    /// `HH:MM` in ASCII digits and nothing after.
    static func isTime(_ s: String) -> Bool {
        s.range(of: #"\A[0-9]{2}:[0-9]{2}\z"#, options: .regularExpression) != nil
    }

    /// One path segment, percent-encoded: a slash or a `?` in an id stays inside it.
    static func segment(_ id: String) -> String? {
        guard !id.isEmpty else { return nil }
        return id.addingPercentEncoding(withAllowedCharacters: unreserved)
    }

    /// What a tap on the Project widget opens: `opentodo://project/<id>`, or `opentodo://view/<id>`
    /// for a saved view chosen in its place (widget-saved-view).
    static func listLink(_ choice: String) -> URL? {
        let isView = choice.hasPrefix(viewPrefix)
        guard let encoded = segment(isView ? String(choice.dropFirst(viewPrefix.count)) : choice) else { return nil }
        var components = URLComponents()
        components.scheme = "opentodo"
        components.host = isView ? "view" : "project"
        components.percentEncodedPath = "/" + encoded
        return components.url
    }

    /// A timed event of today from a calendar connected to OpenTodo (iphone-widget-events D1), for the day widget.
    struct Event: Decodable, Equatable {
        let title: String
        let start: String
        let end: String
        var color: UInt32? = nil

        private enum CodingKeys: String, CodingKey { case title, start, end, color }

        init(title: String, start: String, end: String, color: UInt32? = nil) {
            self.title = title
            self.start = start
            self.end = end
            self.color = color
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            title = String(try c.decode(String.self, forKey: .title).prefix(200))
            start = try c.decode(String.self, forKey: .start)
            end = try c.decode(String.self, forKey: .end)
            color = WidgetPublication.colour((try? c.decodeIfPresent(String.self, forKey: .color)) ?? nil)
        }
    }

    /// The Habits widget (iphone-habits-widget D1): today's habits in the Habits screen's order, how
    /// many of today's due ones are kept, and this week from `weekStart`. Locked: the counts, no rows.
    /// Read leniently: a habit that cannot be read is left out, never the others.
    struct Habits: Decodable, Equatable {
        let kept: Int
        let due: Int
        let weekStart: String?
        let rows: [Habit]

        init(kept: Int, due: Int, weekStart: String? = nil, rows: [Habit] = []) {
            self.kept = kept
            self.due = due
            self.weekStart = weekStart
            self.rows = rows
        }

        private enum CodingKeys: String, CodingKey { case kept, due, weekStart, rows }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            kept = max(0, (try? c.decode(Int.self, forKey: .kept)) ?? 0)
            due = max(0, (try? c.decode(Int.self, forKey: .due)) ?? 0)
            weekStart = (try? c.decodeIfPresent(String.self, forKey: .weekStart)).flatMap { WidgetPublication.isDay($0) ? $0 : nil }
            rows = Array(((try? c.decodeIfPresent([Tolerant<Habit>].self, forKey: .rows)) ?? []).compactMap(\.value).prefix(20))
        }
    }

    /// A habit's day as the widget draws it: no failure state, a missed day is `none`.
    enum HabitDay: String, Decodable, Equatable {
        case done, partial, open, rest
        /// Not scheduled, or still to come (`none`).
        case empty = "none"
    }

    struct Habit: Decodable, Equatable, Identifiable {
        let id: String
        let title: String
        var color: UInt32? = nil
        var today: HabitDay
        var amount: Double? = nil
        var goal: Double? = nil
        var step: Double? = nil
        var week: [HabitDay] = []

        private enum CodingKeys: String, CodingKey { case id, title, color, today, amount, goal, step, week }

        init(id: String, title: String, color: UInt32? = nil, today: HabitDay, amount: Double? = nil, goal: Double? = nil, step: Double? = nil, week: [HabitDay] = []) {
            self.id = id
            self.title = title
            self.color = color
            self.today = today
            self.amount = amount
            self.goal = goal
            self.step = step
            self.week = week
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            id = try c.decode(String.self, forKey: .id)
            title = String(try c.decode(String.self, forKey: .title).prefix(200))
            // A state a newer web app adds reads as nothing asked.
            today = (try? c.decode(HabitDay.self, forKey: .today)) ?? HabitDay.empty
            color = WidgetPublication.colour((try? c.decodeIfPresent(String.self, forKey: .color)) ?? nil)
            amount = (try? c.decodeIfPresent(Double.self, forKey: .amount)) ?? nil
            goal = ((try? c.decodeIfPresent(Double.self, forKey: .goal)) ?? nil).flatMap { $0 > 0 ? $0 : nil }
            step = ((try? c.decodeIfPresent(Double.self, forKey: .step)) ?? nil).flatMap { $0 > 0 ? $0 : nil }
            week = Array(((try? c.decodeIfPresent([Tolerant<HabitDay>].self, forKey: .week)) ?? []).map { $0.value ?? HabitDay.empty }.prefix(7))
        }

        /// Today as drawn, with a tap still on its way to the app: a check-in done, or one step more.
        func shown(tapped: Bool) -> (day: HabitDay, fraction: Double) {
            if let goal {
                let done = min(goal, (amount ?? 0) + (tapped ? (step ?? 1) : 0))
                return (done >= goal ? .done : done > 0 ? .partial : today == .rest ? .rest : .open, done / goal)
            }
            if tapped || today == .done { return (.done, 1) }
            return (today, today == .partial ? 0.5 : 0)
        }

        /// Whether a tap can still log something today.
        var loggable: Bool { today == .open || today == .partial }
    }

    /// The app icon badge (ios-app-icon-badge D1): the count of each of the next days, `YYYY-MM-DD`,
    /// for the device's Count setting; no counts for Off or a sign-out. A count only, never task content.
    struct Badge: Decodable, Equatable {
        let counts: [String: Int]

        init(counts: [String: Int]) { self.counts = counts }

        private enum CodingKeys: String, CodingKey { case counts }

        /// `counts` must be there and be numbers, or the badge is not read at all (and left as it is);
        /// a key that is not a day is left out and a negative count reads as zero.
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            let raw = try c.decode([String: Int].self, forKey: .counts)
            counts = raw.filter { WidgetPublication.isDay($0.key) }.mapValues { max(0, $0) }
        }

        /// What the icon shows (ios-app-icon-badge D2): nil leaves it as it is (no count for `today`), 0 clears it.
        func count(today: String) -> Int? {
            if counts.isEmpty { return 0 }
            return counts[today]
        }
    }

    /// The Calendar widget's month (calendar-widget-titles D1, D3), as Android's CalendarModel:
    /// open tasks per day, the first titles of each day of this month and the next, and the tasks
    /// completed on each day up to today. Read leniently: an unreadable part is left out, never the
    /// whole publication. Locked: counts only.
    struct Month: Decodable, Equatable {
        struct Item: Equatable {
            let id: String
            let title: String
            /// The project's colour, `0xRRGGBB`, when it has one.
            let color: UInt32?
            let done: Bool
        }

        /// 0 = Sunday, as the web app's week start.
        var weekStart = 1
        /// Whether a tap opens the day (`/day/<date>`) rather than Upcoming.
        var dayView = false
        var days: [String: Int] = [:]
        var items: [String: [Item]] = [:]
        var done: [String: Int] = [:]

        private static let maxDays = 93

        init(weekStart: Int = 1, dayView: Bool = false, days: [String: Int] = [:], items: [String: [Item]] = [:], done: [String: Int] = [:]) {
            self.weekStart = weekStart
            self.dayView = dayView
            self.days = days
            self.items = items
            self.done = done
        }

        private enum Keys: String, CodingKey { case weekStart, dayView, days, items, done }
        private struct Row: Decodable {
            let id: String?
            let title: String?
            let color: String?
            let done: Bool?
        }

        init(from decoder: Decoder) throws {
            guard let c = try? decoder.container(keyedBy: Keys.self) else { return }
            if let w = try? c.decode(Int.self, forKey: .weekStart), (0...6).contains(w) { weekStart = w }
            dayView = (try? c.decode(Bool.self, forKey: .dayView)) ?? false
            days = Self.counts((try? c.decode([String: Int].self, forKey: .days)) ?? [:])
            done = Self.counts((try? c.decode([String: Int].self, forKey: .done)) ?? [:])
            let rows = (try? c.decode([String: [Tolerant<Row>]].self, forKey: .items)) ?? [:]
            for key in rows.keys.sorted() where WidgetPublication.isDay(key) && items.count < Self.maxDays {
                let list = (rows[key] ?? []).compactMap(\.value).prefix(3).compactMap { row -> Item? in
                    guard let id = row.id, !id.isEmpty, let title = row.title, !title.isEmpty else { return nil }
                    return Item(id: id, title: title, color: Self.colour(row.color), done: row.done == true)
                }
                if !list.isEmpty { items[key] = Array(list) }
            }
        }

        private static func counts(_ raw: [String: Int]) -> [String: Int] {
            raw.filter { WidgetPublication.isDay($0.key) && $0.value > 0 }
        }

        /// `#RRGGBB` as `0xRRGGBB`; nil for anything else.
        static func colour(_ hex: String?) -> UInt32? {
            guard let hex, hex.count == 7, hex.hasPrefix("#") else { return nil }
            return UInt32(hex.dropFirst(), radix: 16)
        }

        /// What a day's cell lists (calendar-widget-titles D3): at most `max` titles, completed ones
        /// only with `showDone`, and how many more the day holds ("+N").
        func cell(_ day: String, max: Int, showDone: Bool) -> (shown: [Item], more: Int) {
            let all = (items[day] ?? []).filter { showDone || !$0.done }
            let total = (days[day] ?? 0) + (showDone ? done[day] ?? 0 : 0)
            let shown = Array(all.prefix(Swift.max(0, max)))
            return (shown, Swift.max(0, total - shown.count))
        }
    }

    /// A value that decodes to nil instead of failing its array.
    struct Tolerant<T: Decodable>: Decodable {
        let value: T?
        init(from decoder: Decoder) throws { value = try? T(from: decoder) }
    }

    /// What a tap on a Calendar day opens: the day, or Upcoming when the day view is off; with
    /// `task`, that task over it.
    static func dayLink(_ day: String, dayView: Bool, task: String? = nil) -> URL? {
        let list = dayView && isDay(day) ? URL(string: "opentodo://day/" + day) : URL(string: "opentodo://upcoming")
        guard let task else { return list }
        return taskLink(task, in: list)
    }

    struct Publication: Decodable, Equatable {
        let updatedAt: Double
        let locked: Bool
        let count: Int
        let overdue: Int
        let tasks: [Task]
        /// What the web app applies from the widget (android-widget-list D3): `complete`, and
        /// `complete-on` when a tick may name its occurrence. Absent from an older web app.
        var actions: [String]? = nil
        /// The Inbox widget's list (inbox-widget D1); absent from an older web app.
        var inbox: Inbox? = nil
        /// The app's logical today and the minutes after midnight its day starts (android-upcoming-calendar-widgets D7).
        var today: String? = nil
        var dayStart: Int? = nil
        /// The account shows deadlines as dates, not as the countdown (deadline-dates D1, widget-rows-like-app D2).
        var deadlineDates: Bool? = nil
        /// The app icon badge (ios-app-icon-badge D1); absent from an older web app, which leaves the badge alone.
        var badge: Badge? = nil
        /// The Project widget's projects and saved views (ios-project-widget D1, widget-saved-view); absent from an older web app.
        var projects: TaskLists? = nil
        var views: TaskLists? = nil
        /// The Calendar widget's days (calendar-widget-titles D1); absent from an older web app.
        var calendar: Month? = nil
        /// Upcoming after today, for the List widget (widget-list-choice D2); absent from an older web app.
        var upcoming: Upcoming? = nil
        /// Today's habits, for the Habits widget (iphone-habits-widget D1); absent with Habits off or from an older web app.
        var habits: Habits? = nil
        /// Today's timed events, for the day widget (iphone-widget-events D1); absent while Today hides them.
        var events: [Event]? = nil

        /// The list a Project widget chose: a project's id, or a saved view's prefixed with `view:`;
        /// nil when none is chosen or the publication no longer lists it.
        func list(_ choice: String?) -> TaskList? {
            guard let choice, !choice.isEmpty else { return nil }
            if choice.hasPrefix(WidgetPublication.viewPrefix) {
                let id = String(choice.dropFirst(WidgetPublication.viewPrefix.count))
                return views?.items.first { $0.id == id }
            }
            return projects?.items.first { $0.id == choice }
        }

        /// What the widget's settings offer: the projects, then the saved views, each with its name; none while locked.
        var pickable: [(choice: String, name: String, isView: Bool)] {
            guard !locked else { return [] }
            let p = (projects?.items ?? []).compactMap { l in l.name.map { (choice: l.id, name: $0, isView: false) } }
            let v = (views?.items ?? []).compactMap { l in l.name.map { (choice: WidgetPublication.viewPrefix + l.id, name: $0, isView: true) } }
            return p + v
        }

        /// Every row any widget lists, for a tick and its pruning.
        var allRows: [Task] {
            tasks + (inbox?.tasks ?? []) + (upcoming?.tasks ?? []) + (projects?.items ?? []).flatMap(\.tasks) + (views?.items ?? []).flatMap(\.tasks)
        }

        /// A list's rows and count once the `hidden` ticks are left out; none while locked.
        func visibleRows(_ list: TaskList, hidden: Set<String>) -> [Task] { locked ? [] : list.tasks.filter { !hidden.contains($0.id) } }
        func visibleCount(_ list: TaskList, hidden: Set<String>) -> Int { max(0, list.count - list.tasks.filter { hidden.contains($0.id) }.count) }

        /// The number for the app icon at `now` (ios-app-icon-badge D2): the count of the app's logical
        /// today; nil, leaving the badge as it is, without a badge or without a count for that day.
        func badgeCount(now: Date = Date(), calendar: Calendar = .current) -> Int? {
            badge?.count(today: logicalToday(now: now, calendar: calendar))
        }

        /// The app's logical today at `now`, `YYYY-MM-DD`, as Android's WidgetModel.logicalToday: the
        /// phone's date `dayStart` minutes earlier; without one the published `today`, else the phone's date.
        func logicalToday(now: Date = Date(), calendar: Calendar = .current) -> String {
            if let dayStart, (0..<(24 * 60)).contains(dayStart) {
                return WidgetPublication.day(now.addingTimeInterval(-Double(dayStart) * 60), calendar: calendar)
            }
            if let today, WidgetPublication.isDay(today) { return today }
            return WidgetPublication.day(now, calendar: calendar)
        }

        /// When the app's next day begins after `now`: the next `dayStart` minutes past a midnight
        /// (Android's CalendarWidget.nextDayStart).
        func nextDayStart(after now: Date, calendar: Calendar = .current) -> Date? {
            let minutes = dayStart.flatMap { (0..<(24 * 60)).contains($0) ? $0 : nil } ?? 0
            guard let start = calendar.date(byAdding: .minute, value: minutes, to: calendar.startOfDay(for: now)) else { return nil }
            return start > now ? start : calendar.date(byAdding: .day, value: 1, to: start)
        }

        /// The completion circle (ios-widget-complete D1): a web app that applies `?complete=`, and an unlocked account.
        var canComplete: Bool { !locked && (actions ?? []).contains("complete") }
        var canCompleteOn: Bool { canComplete && (actions ?? []).contains("complete-on") }
        /// The Next task widget's Tomorrow (iphone-widgets-glance D3): the web app moves a task to tomorrow at `/?tomorrow=<id>`.
        var canTomorrow: Bool { canComplete && (actions ?? []).contains("tomorrow") }

        /// What a run sends for a tick on `task`: `<id>@<due>` when the web app reads it, so an
        /// occurrence is completed once (Android's WidgetModel.completion).
        func completion(_ task: Task) -> String {
            if canCompleteOn, let due = task.due, WidgetPublication.isDay(due) { return "\(task.id)@\(due)" }
            return task.id
        }

        /// The rows still shown once the `hidden` ticks are left out; none while locked.
        func visibleTasks(hidden: Set<String>) -> [Task] { locked ? [] : tasks.filter { !hidden.contains($0.id) } }

        /// The header's counts: the published ones less the rows hidden as completed.
        func visibleCount(hidden: Set<String>) -> Int { max(0, count - tasks.filter { hidden.contains($0.id) }.count) }
        func visibleOverdue(hidden: Set<String>) -> Int { max(0, overdue - tasks.filter { $0.overdue && hidden.contains($0.id) }.count) }

        /// The Inbox rows still shown, and its count, once the `hidden` ticks are left out (inbox-widget D1).
        func visibleInbox(hidden: Set<String>) -> [Task] { locked ? [] : (inbox?.tasks ?? []).filter { !hidden.contains($0.id) } }
        func visibleInboxCount(hidden: Set<String>) -> Int { max(0, (inbox?.count ?? 0) - (inbox?.tasks ?? []).filter { hidden.contains($0.id) }.count) }

        /// The Upcoming rows still shown, and its count, once the `hidden` ticks are left out (widget-list-choice D2).
        func visibleUpcoming(hidden: Set<String>) -> [Task] { locked ? [] : (upcoming?.tasks ?? []).filter { !hidden.contains($0.id) } }
        func visibleUpcomingCount(hidden: Set<String>) -> Int { max(0, (upcoming?.count ?? 0) - (upcoming?.tasks ?? []).filter { hidden.contains($0.id) }.count) }
    }

    @discardableResult
    static func publish(_ json: String) -> Bool {
        guard let data = json.data(using: .utf8),
              let publication = try? JSONDecoder().decode(Publication.self, from: data) else { return false }
        Store.write(data, fileName)
        // android-widget-list D2: a tick the publication confirms (the row is gone) is done.
        savePending(Pending.prune(loadPending(), published: publication, now: Date().timeIntervalSince1970 * 1000))
        reload()
        return publication.count >= 0
    }

    /// `date`'s day in `calendar`, `YYYY-MM-DD`.
    static func day(_ date: Date, calendar: Calendar) -> String {
        let d = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", d.year ?? 0, d.month ?? 0, d.day ?? 0)
    }

    /// Days from `today` to `deadline` (deadlines D2), negative once it has passed; nil when either is not a day.
    static func deadlineDays(_ deadline: String, today: String) -> Int? {
        var utc = Calendar(identifier: .gregorian)
        utc.timeZone = TimeZone(identifier: "UTC")!
        func date(_ s: String) -> Date? {
            guard isDay(s) else { return nil }
            let p = s.split(separator: "-").compactMap { Int($0) }
            let c = DateComponents(year: p[0], month: p[1], day: p[2])
            // Rejects a day the month does not have (2026-02-30), as Android's LocalDate.parse does.
            guard c.isValidDate(in: utc) else { return nil }
            return utc.date(from: c)
        }
        guard let from = date(today), let to = date(deadline) else { return nil }
        return utc.dateComponents([.day], from: from, to: to).day
    }

    /// Whether a deadline shows as late, as the app's row tones it: on or after its day, or the task planned after it.
    static func deadlineLate(days: Int, deadline: String, due: String?) -> Bool {
        days <= 0 || (due.map { $0 > deadline } ?? false)
    }

    /// `YYYY-MM-DD` in ASCII digits and nothing after, as Kotlin's Regex.matches on Android.
    static func isDay(_ s: String) -> Bool {
        s.range(of: #"\A[0-9]{4}-[0-9]{2}-[0-9]{2}\z"#, options: .regularExpression) != nil
    }

    // MARK: Completing from the Today widget (ios-widget-complete D2, D3)

    static let pendingFileName = "widget-pending.json"
    static let queueFileName = "widget-queue.json"
    /// The web app applies at most 50 ids from one address (shellActions.ts).
    static let maxQueued = 50

    /// The ticks no publication has confirmed yet, `{id: ms}`: Android's WidgetPending for the
    /// Today list. A row is hidden while its tick is queued, and for `hideFor` after the run
    /// that took it, so a completion that never applied shows the task again. Pure for tests.
    enum Pending {
        static let hideFor: Double = 30 * 60 * 1000

        static func parse(_ data: Data?) -> [String: Double] {
            guard let data, let o = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return [:] }
            return o.compactMapValues { ($0 as? NSNumber)?.doubleValue }.filter { $0.value > 0 }
        }

        /// The ids ticked less than `hideFor` ago, and every id still in the queue.
        static func hidden(_ pending: [String: Double], queued: [String], now: Double) -> Set<String> {
            Set(pending.filter { now - $0.value >= 0 && now - $0.value < hideFor }.keys).union(queued.map(WidgetPublication.taskID))
        }

        /// After a publication: only the ticks it still lists and that are not too old.
        static func prune(_ pending: [String: Double], published: Publication?, now: Double) -> [String: Double] {
            let listed = Set((published?.allRows ?? []).map(\.id))
            return pending.filter { listed.contains($0.key) && now - $0.value >= 0 && now - $0.value < hideFor }
        }

        /// The earliest moment a hidden row comes back by itself, for the widget's timeline.
        static func nextReturn(_ pending: [String: Double], queued: [String], now: Double) -> Double? {
            let waiting = Set(queued.map(WidgetPublication.taskID))
            return pending.filter { !waiting.contains($0.key) && $0.value + hideFor > now }.map { $0.value + hideFor }.min()
        }
    }

    /// The task of a queued completion: `a@2026-10-23` is the task `a`; `tomorrow:a` too.
    static func taskID(_ completion: String) -> String {
        if completion.hasPrefix(tomorrowPrefix) { return String(completion.dropFirst(tomorrowPrefix.count)) }
        if let at = completion.lastIndex(of: "@"), isDay(String(completion[completion.index(after: at)...])) {
            return String(completion[..<at])
        }
        return completion
    }

    static func loadPending() -> [String: Double] { Pending.parse(Store.read(pendingFileName)) }

    static func savePending(_ pending: [String: Double]) {
        if pending.isEmpty { return Store.remove(pendingFileName) }
        if let data = try? JSONSerialization.data(withJSONObject: pending) { Store.write(data, pendingFileName) }
    }

    static func loadQueue() -> [String] {
        guard let data = Store.read(queueFileName), let list = (try? JSONSerialization.jsonObject(with: data)) as? [Any] else { return [] }
        return list.compactMap { $0 as? String }
    }

    private static func saveQueue(_ queue: [String]) {
        if queue.isEmpty { return Store.remove(queueFileName) }
        if let data = try? JSONSerialization.data(withJSONObject: queue) { Store.write(data, queueFileName) }
    }

    /// The rows the widget hides at `now`.
    static func hidden(now: Date = Date()) -> Set<String> {
        Pending.hidden(loadPending(), queued: loadQueue(), now: now.timeIntervalSince1970 * 1000)
    }

    /// When a hidden row comes back by itself, nil when none does.
    static func nextReturn(after now: Date = Date()) -> Date? {
        Pending.nextReturn(loadPending(), queued: loadQueue(), now: now.timeIntervalSince1970 * 1000)
            .map { Date(timeIntervalSince1970: $0 / 1000) }
    }

    /// A tap on a habit's ring (iphone-habits-widget D2): marks it tapped now and queues its id beside
    /// the ticks, which the web app reads as the habit's check-in for today (one step of an amount).
    /// False, with nothing changed, when the stored publication cannot complete or does not list it.
    @discardableResult
    static func logHabit(id: String, now: Date = Date()) -> Bool {
        guard let publication = load(), publication.canComplete,
              let habit = publication.habits?.rows.first(where: { $0.id == id }), habit.loggable else { return false }
        var pending = loadPending()
        pending[id] = now.timeIntervalSince1970 * 1000
        savePending(pending)
        var queue = loadQueue()
        if !queue.contains(id) && queue.count < maxQueued { queue.append(id) }
        saveQueue(queue)
        reload()
        return true
    }

    /// The circle's tap (Today or Inbox): hide the row now and queue the completion for the web app, which
    /// applies it as its own op the next time the app runs; never written here. False, with
    /// nothing changed, when the stored publication cannot complete or does not list the task.
    @discardableResult
    static func complete(taskID id: String, now: Date = Date()) -> Bool {
        guard let publication = load(), publication.canComplete,
              let task = publication.allRows.first(where: { $0.id == id }) else { return false }
        var pending = loadPending()
        pending[id] = now.timeIntervalSince1970 * 1000
        savePending(pending)
        var queue = loadQueue()
        let completion = publication.completion(task)
        if !queue.contains(completion) && queue.count < maxQueued { queue.append(completion) }
        saveQueue(queue)
        reload()
        return true
    }

    /// A queued Tomorrow (iphone-widgets-glance D3) is `tomorrow:<id>` in the same queue as the ticks.
    static let tomorrowPrefix = "tomorrow:"

    /// The Next task widget's Tomorrow: hides the row now and queues the move for the web app, as a
    /// tick is queued; false, with nothing changed, when the web app cannot move it or does not list it.
    @discardableResult
    static func tomorrow(taskID id: String, now: Date = Date()) -> Bool {
        guard let publication = load(), publication.canTomorrow,
              publication.allRows.contains(where: { $0.id == id }) else { return false }
        var pending = loadPending()
        pending[id] = now.timeIntervalSince1970 * 1000
        savePending(pending)
        var queue = loadQueue()
        let entry = tomorrowPrefix + id
        if !queue.contains(entry) && queue.count < maxQueued { queue.append(entry) }
        saveQueue(queue)
        reload()
        return true
    }

    /// The address one hidden run completes every queued task at (shared fixture
    /// bridge/actions.json `completePaths`), emptying the queue so each is sent once; nil when
    /// nothing is queued. The 30 minutes of the rows it hid start now (ios-widget-complete D3).
    static func takeCompletePath(now: Date = Date()) -> String? {
        let queue = loadQueue()
        guard !queue.isEmpty else { return nil }
        Store.remove(queueFileName)
        var pending = loadPending()
        let at = now.timeIntervalSince1970 * 1000
        // Every tick taken, also one a publication pruned while it waited: still listed then.
        for completion in queue { pending[taskID(completion)] = at }
        savePending(pending)
        return completePath(queue)
    }

    /// Java's URLEncoder, as the Android app writes it: letters, digits and `.-*_` stay, a space is `+`.
    private static let formSafe = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.-*_ ")

    static func completePath(_ completions: [String]) -> String {
        "/?" + completions.map { entry in
            let tomorrow = entry.hasPrefix(tomorrowPrefix)
            let value = tomorrow ? String(entry.dropFirst(tomorrowPrefix.count)) : entry
            return (tomorrow ? "tomorrow=" : "complete=") + (value.addingPercentEncoding(withAllowedCharacters: formSafe) ?? "").replacingOccurrences(of: " ", with: "+")
        }
        .joined(separator: "&")
    }

    /// `#RRGGBB` as `0xRRGGBB`, nil for anything else (iphone-widgets-glance D1).
    static func colour(_ hex: String?) -> UInt32? {
        guard let hex, hex.count == 7, hex.hasPrefix("#") else { return nil }
        let digits = hex.dropFirst()
        guard digits.allSatisfy(\.isHexDigit) else { return nil }
        return UInt32(digits, radix: 16)
    }

    // MARK: The Today list widget's list (iphone-widgets-glance D2)

    static let todayListModeFileName = "widget-today-list-mode"

    /// Whether the Today list widgets show Upcoming instead of Today: the switch at their top.
    static func todayListShowsUpcoming() -> Bool {
        Store.read(todayListModeFileName).flatMap { String(data: $0, encoding: .utf8) } == "upcoming"
    }

    static func setTodayListShowsUpcoming(_ upcoming: Bool) {
        if upcoming { Store.write(Data("upcoming".utf8), todayListModeFileName) } else { Store.remove(todayListModeFileName) }
        #if canImport(WidgetKit)
        WidgetCenter.shared.reloadTimelines(ofKind: todayListKind)
        #endif
    }

    /// The old server's ticks go with its widget data.
    static func clearCompletions() {
        Store.remove(pendingFileName)
        Store.remove(queueFileName)
    }

    static func load() -> Publication? {
        guard let data = Store.read(fileName) else { return nil }
        return try? JSONDecoder().decode(Publication.self, from: data)
    }

    /// What the Completed widget shows (completed-widget D1, D2), built from the last publication
    /// only: today's completions and, while the account is readable, the last 7 days. A locked
    /// account publishes today's count alone, so no days. The rule of Android's CompletedModel,
    /// pinned by the shared fixtures widget-completed.json and widget-completed-locked.json.
    struct Completed: Equatable {
        struct Day: Equatable {
            let day: String
            let done: Int
        }

        let updatedAt: Double
        let locked: Bool
        let today: Int
        let days: [Day]

        static let dayCount = 7

        /// Nil when nothing was published yet, or by a web app that publishes no completions.
        static func parse(_ data: Data?) -> Completed? {
            guard let data, let o = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                  let c = o["completed"] as? [String: Any] else { return nil }
            let locked = o["locked"] as? Bool ?? false
            var days: [Day] = []
            if !locked, let list = c["days"] as? [Any] {
                for item in list {
                    guard let d = item as? [String: Any], let day = d["day"] as? String, isDay(day) else { continue }
                    days.append(Day(day: day, done: max(0, (d["done"] as? NSNumber)?.intValue ?? 0)))
                }
            }
            return Completed(updatedAt: (o["updatedAt"] as? NSNumber)?.doubleValue ?? 0, locked: locked,
                             today: max(0, (c["today"] as? NSNumber)?.intValue ?? 0), days: Array(days.suffix(dayCount)))
        }

        private static func isDay(_ s: String) -> Bool { WidgetPublication.isDay(s) }

        /// A bar's height out of 100: the day's count over the busiest day's; a day with any completion keeps a sliver.
        static func barLevel(done: Int, max: Int) -> Int {
            guard max > 0, done > 0 else { return 0 }
            return Swift.min(100, Swift.max(6, done * 100 / max))
        }

        /// The day's weekday as one letter in `locale` (S, M… in English; L for lunedì).
        static func weekdayLetter(_ day: String, locale: Locale = .current) -> String {
            var calendar = Calendar(identifier: .gregorian)
            calendar.timeZone = TimeZone(identifier: "UTC")!
            calendar.locale = locale
            let parser = DateFormatter()
            parser.calendar = calendar
            parser.locale = Locale(identifier: "en_US_POSIX")
            parser.timeZone = calendar.timeZone
            parser.dateFormat = "yyyy-MM-dd"
            guard let date = parser.date(from: day) else { return "" }
            return calendar.veryShortStandaloneWeekdaySymbols[calendar.component(.weekday, from: date) - 1]
        }
    }

    static func loadCompleted() -> Completed? { Completed.parse(Store.read(fileName)) }

    static func reload() {
        #if canImport(WidgetKit)
        WidgetCenter.shared.reloadTimelines(ofKind: kind)
        WidgetCenter.shared.reloadTimelines(ofKind: todayListKind)
        WidgetCenter.shared.reloadTimelines(ofKind: completedKind)
        WidgetCenter.shared.reloadTimelines(ofKind: inboxKind)
        WidgetCenter.shared.reloadTimelines(ofKind: projectKind)
        WidgetCenter.shared.reloadTimelines(ofKind: calendarKind)
        WidgetCenter.shared.reloadTimelines(ofKind: nextKind)
        WidgetCenter.shared.reloadTimelines(ofKind: habitsKind)
        #endif
    }
}

/// The publication: the fields an older shell read stay as strict as before; the ones added for the
/// rows (widget-rows-like-app D2) are read leniently, so a wrong type leaves that one out, never the
/// whole publication.
extension WidgetPublication.Publication {
    private enum CodingKeys: String, CodingKey { case updatedAt, locked, count, overdue, tasks, actions, inbox, today, dayStart, deadlineDates, badge, projects, views, calendar, upcoming, habits, events }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.init(updatedAt: try c.decode(Double.self, forKey: .updatedAt),
                  locked: try c.decode(Bool.self, forKey: .locked),
                  count: try c.decode(Int.self, forKey: .count),
                  overdue: try c.decode(Int.self, forKey: .overdue),
                  tasks: try c.decode([WidgetPublication.Task].self, forKey: .tasks),
                  actions: try c.decodeIfPresent([String].self, forKey: .actions),
                  inbox: try c.decodeIfPresent(WidgetPublication.Inbox.self, forKey: .inbox),
                  today: try? c.decodeIfPresent(String.self, forKey: .today),
                  dayStart: try? c.decodeIfPresent(Int.self, forKey: .dayStart),
                  deadlineDates: try? c.decodeIfPresent(Bool.self, forKey: .deadlineDates),
                  // A badge that cannot be read is left out, never the publication (ios-app-icon-badge D1).
                  badge: try? c.decodeIfPresent(WidgetPublication.Badge.self, forKey: .badge),
                  // The Project widget's lists never cost the publication (ios-project-widget D1).
                  projects: try? c.decodeIfPresent(WidgetPublication.TaskLists.self, forKey: .projects),
                  views: try? c.decodeIfPresent(WidgetPublication.TaskLists.self, forKey: .views),
                  // The Calendar widget's days never cost the publication (calendar-widget-titles D1).
                  calendar: try? c.decodeIfPresent(WidgetPublication.Month.self, forKey: .calendar),
                  // Upcoming never costs the publication (widget-list-choice D2).
                  upcoming: try? c.decodeIfPresent(WidgetPublication.Upcoming.self, forKey: .upcoming),
                  // Habits never cost the publication (iphone-habits-widget D1).
                  habits: try? c.decodeIfPresent(WidgetPublication.Habits.self, forKey: .habits),
                  // Events never cost the publication, and one that cannot be read is left out (iphone-widget-events D1).
                  events: (try? c.decodeIfPresent([WidgetPublication.Tolerant<WidgetPublication.Event>].self, forKey: .events))?.compactMap(\.value))
    }
}

/// A Today row: the fields an older shell read stay as strict as before; the details
/// (widget-rows-like-app D1) are read leniently, so one that cannot be read is left out
/// and never costs the publication.
extension WidgetPublication.Task {
    private enum CodingKeys: String, CodingKey { case id, title, time, priority, overdue, due, deadline, subtasks, project, projectColor }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.init(id: try c.decode(String.self, forKey: .id),
                  title: try c.decodeIfPresent(String.self, forKey: .title),
                  time: try c.decodeIfPresent(String.self, forKey: .time),
                  priority: try c.decode(Int.self, forKey: .priority),
                  overdue: try c.decode(Bool.self, forKey: .overdue),
                  due: try c.decodeIfPresent(String.self, forKey: .due),
                  deadline: (try? c.decodeIfPresent(String.self, forKey: .deadline)).flatMap { WidgetPublication.isDay($0) ? $0 : nil },
                  subtasks: WidgetPublication.Subtasks.valid(try? c.decodeIfPresent(WidgetPublication.Subtasks.self, forKey: .subtasks)),
                  // The project beside the details (iphone-widgets-glance D1), read leniently too.
                  project: (try? c.decodeIfPresent(String.self, forKey: .project)).map { String($0.prefix(100)) },
                  projectColor: WidgetPublication.colour((try? c.decodeIfPresent(String.self, forKey: .projectColor)) ?? nil))
    }
}

/// The account's theme on the widgets (glow-and-widget-colours D2): each side's surface, accent and
/// the text on the accent, as RGB. The app keeps them where the widget reads them when its theme
/// changes, and removes them for OpenTodo's own theme, so the widgets then keep their own look.
enum WidgetColours {
    static let fileName = "widget-colours.json"

    struct Side: Equatable {
        let surface: UInt32
        let accent: UInt32
        let onAccent: UInt32
    }

    struct Pair: Equatable {
        let light: Side
        let dark: Side
    }

    static func encode(_ pair: Pair) -> Data? {
        func side(_ s: Side) -> [String: UInt32] { ["surface": s.surface, "accent": s.accent, "onAccent": s.onAccent] }
        return try? JSONSerialization.data(withJSONObject: ["light": side(pair.light), "dark": side(pair.dark)])
    }

    static func parse(_ data: Data?) -> Pair? {
        guard let data, let o = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return nil }
        func side(_ key: String) -> Side? {
            guard let s = o[key] as? [String: Any], let surface = (s["surface"] as? NSNumber)?.uint32Value,
                  let accent = (s["accent"] as? NSNumber)?.uint32Value, let on = (s["onAccent"] as? NSNumber)?.uint32Value else { return nil }
            return Side(surface: surface & 0xFFFFFF, accent: accent & 0xFFFFFF, onAccent: on & 0xFFFFFF)
        }
        guard let light = side("light"), let dark = side("dark") else { return nil }
        return Pair(light: light, dark: dark)
    }

    /// Keeps the colours for the widget (nil removes them) and redraws the widgets when they changed.
    static func save(_ pair: Pair?) {
        guard pair != load() else { return }
        if let pair, let data = encode(pair) { Store.write(data, fileName) } else { Store.remove(fileName) }
        WidgetPublication.reload()
    }

    static func load() -> Pair? { parse(Store.read(fileName)) }
}
