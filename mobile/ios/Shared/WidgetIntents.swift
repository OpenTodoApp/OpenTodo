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
