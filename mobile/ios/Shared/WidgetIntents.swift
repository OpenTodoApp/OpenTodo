import AppIntents

/// The completion circle's action (ios-widget-complete D1, D2): hides the row and queues the
/// tick for the web app, which completes the task as its own op; never written here.
///
/// In the app and in the widget extension (widget-tick-now D1). As a Live Activity intent, iOS
/// performs it in the app's process, launching the app in the background, so `apply` (set by the
/// app at launch) hands the tick to a hidden run of the web app at once. In the extension `apply`
/// stays empty and the tick waits for the app, as before.
@available(iOS 17.0, *)
struct CompleteTaskIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Complete task"
    static let isDiscoverable = false

    @Parameter(title: "Task")
    var taskID: String

    /// Set by the app when it starts (`WidgetCompletions.applyNow`); awaited, so iOS keeps the
    /// app running until the run ends.
    @MainActor static var apply: () async -> Void = {}

    init() {}

    init(taskID: String) {
        self.taskID = taskID
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        if WidgetPublication.complete(taskID: taskID) { await Self.apply() }
        return .result()
    }
}

/// The Next task widget's Tomorrow (iphone-widgets-glance D3): hides the row and queues the move
/// for the web app beside the ticks, which moves the task as the app's own Tomorrow does; the
/// same Live Activity intent path as the circle, so it runs at once when iOS starts the app.
@available(iOS 17.0, *)
struct TomorrowTaskIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Move task to tomorrow"
    static let isDiscoverable = false

    @Parameter(title: "Task")
    var taskID: String

    init() {}

    init(taskID: String) {
        self.taskID = taskID
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        // The ticks' run takes the whole queue, Tomorrow included.
        if WidgetPublication.tomorrow(taskID: taskID) { await CompleteTaskIntent.apply() }
        return .result()
    }
}

/// The switch at the top of the Today list widget (iphone-widgets-glance D2): Today or Upcoming,
/// kept in the App Group, drawn without opening the app.
@available(iOS 17.0, *)
struct ShowTodayListIntent: AppIntent {
    static let title: LocalizedStringResource = "Show list"
    static let isDiscoverable = false

    @Parameter(title: "Upcoming")
    var upcoming: Bool

    init() {}

    init(upcoming: Bool) {
        self.upcoming = upcoming
    }

    func perform() async throws -> some IntentResult {
        WidgetPublication.setTodayListShowsUpcoming(upcoming)
        return .result()
    }
}

/// A tap on a ring of the Habits widget (iphone-habits-widget D2): marks the habit tapped and queues
/// its check-in beside the ticks, on the same Live Activity intent path, so it is recorded at once.
@available(iOS 17.0, *)
struct LogHabitIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Check in a habit"
    static let isDiscoverable = false

    @Parameter(title: "Habit")
    var habitID: String

    init() {}

    init(habitID: String) {
        self.habitID = habitID
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        if WidgetPublication.logHabit(id: habitID) { await CompleteTaskIntent.apply() }
        return .result()
    }
}
