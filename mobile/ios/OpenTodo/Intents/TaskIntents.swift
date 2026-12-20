import AppIntents
import Foundation

// Siri and Shortcuts that act on existing tasks (OpenSpec change app-intents-engine): Complete,
// Reschedule and Find. Each asks the web app's engine in a run with no screen (TaskEngine,
// design D1) and only words the answer; no Swift code reads or writes task data. The titles
// and answers are in Shared/Localizable.xcstrings, the phrases in <lang>.lproj/AppShortcuts.strings.

/// A task as the `find` query gave it (D2): its id, title, project and due day.
struct TaskEntity: AppEntity, Identifiable {
    static var typeDisplayRepresentation: TypeDisplayRepresentation { TypeDisplayRepresentation(name: "Task") }
    static var defaultQuery: TaskEntityQuery { TaskEntityQuery() }

    var id: String
    var title: String
    var project: String?
    var due: String?

    init(_ task: ShellFoundTask) {
        id = task.id
        title = task.title
        project = task.project
        due = task.due
    }

    init(id: String, title: String) {
        self.id = id
        self.title = title
    }

    var displayRepresentation: DisplayRepresentation {
        if let project {
            return DisplayRepresentation(title: "\(title)", subtitle: "\(project)")
        }
        return DisplayRepresentation(title: "\(title)")
    }
}

/// Siri's disambiguation lists at most five matches (D2).
struct TaskEntityQuery: EntityStringQuery {
    static let maxMatches = 5

    func entities(for identifiers: [String]) async throws -> [TaskEntity] {
        await MainActor.run { identifiers.map { FoundTasks.entity($0) } }
    }

    func entities(matching string: String) async throws -> [TaskEntity] {
        try await TaskIntents.find(ShellFindQuery(text: string), max: Self.maxMatches)
    }

    /// Today's tasks, offered before the person says a word.
    func suggestedEntities() async throws -> [TaskEntity] {
        try await TaskIntents.find(ShellFindQuery(due: TaskEngine.day(Date())), max: Self.maxMatches)
    }
}

/// The titles of the tasks the last answers named, so an entity Siri already picked shows its
/// title again. Memory only, never written.
@MainActor
enum FoundTasks {
    private static var titles: [String: String] = [:]

    static func remember(_ tasks: [ShellFoundTask]) {
        if titles.count > 200 { titles = [:] }
        for t in tasks { titles[t.id] = t.title }
    }

    static func entity(_ id: String) -> TaskEntity {
        TaskEntity(id: id, title: titles[id] ?? String(localized: "Task"))
    }
}

/// Why an intent changed nothing, in the person's words.
enum TaskIntentError: Error, CustomLocalizedStringResourceConvertible {
    case locked
    case notFound
    case unavailable

    var localizedStringResource: LocalizedStringResource {
        switch self {
        case .locked: return "Unlock OpenTodo first."
        case .notFound: return "That task is gone."
        case .unavailable: return "OpenTodo didn’t answer. Open it and try again."
        }
    }
}

@MainActor
enum TaskIntents {
    /// The engine the intents ask; tests replace it.
    static var engine: () -> TaskEngine = { IntentRun.engine() }

    /// The tasks a query finds, at most `max`, or the reason there are none to give.
    static func find(_ query: ShellFindQuery, max: Int = 20) async throws -> [TaskEntity] {
        switch await engine().find(query) {
        case .found(let tasks):
            FoundTasks.remember(tasks)
            return tasks.prefix(max).map(TaskEntity.init)
        case .locked: throw TaskIntentError.locked
        default: throw TaskIntentError.unavailable
        }
    }

    /// Sends a `task` intent and words its answer, or throws why nothing changed.
    static func run(_ intent: ShellTaskIntent, said: String) async throws -> String {
        switch await engine().run(intent) {
        case .done: return said
        case .locked: throw TaskIntentError.locked
        case .notFound: throw TaskIntentError.notFound
        default: throw TaskIntentError.unavailable
        }
    }

    /// The answer of Find tasks: up to five titles, or that nothing matches.
    static func summary(_ tasks: [TaskEntity]) -> String {
        guard !tasks.isEmpty else { return String(localized: "No open task matches.") }
        return ListFormatter.localizedString(byJoining: tasks.prefix(TaskEntityQuery.maxMatches).map(\.title))
    }
}

/// Completes a task, as its row's circle does, with the web app's Undo in the app.
struct CompleteTaskByNameIntent: AppIntent {
    static let title: LocalizedStringResource = "Complete a task"

    @Parameter(title: "Task")
    var task: TaskEntity

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let said = try await TaskIntents.run(ShellTaskIntent(action: "complete", ids: [task.id]),
                                             said: String(localized: "Completed \(task.title)."))
        return .result(dialog: IntentDialog(LocalizedStringResource(stringLiteral: said)))
    }
}

/// Moves a task to another day, as the row's date sheet does.
struct RescheduleTaskIntent: AppIntent {
    static let title: LocalizedStringResource = "Reschedule a task"

    @Parameter(title: "Task")
    var task: TaskEntity

    @Parameter(title: "Date")
    var date: Date

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let day = date.formatted(date: .abbreviated, time: .omitted)
        let said = try await TaskIntents.run(ShellTaskIntent(action: "reschedule", ids: [task.id], date: TaskEngine.day(date)),
                                             said: String(localized: "Moved \(task.title) to \(day)."))
        return .result(dialog: IntentDialog(LocalizedStringResource(stringLiteral: said)))
    }
}

/// Finds open tasks by words, project and day; returns them for a Shortcut and reads them out.
struct FindTasksIntent: AppIntent {
    static let title: LocalizedStringResource = "Find tasks"

    @Parameter(title: "Words")
    var text: String?

    @Parameter(title: "Project")
    var project: String?

    @Parameter(title: "Due")
    var due: Date?

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<[TaskEntity]> & ProvidesDialog {
        let query = ShellFindQuery(text: text.map { String($0.prefix(200)) }, project: project.map { String($0.prefix(200)) },
                                   due: due.map { TaskEngine.day($0) })
        let tasks = try await TaskIntents.find(query)
        return .result(value: tasks, dialog: IntentDialog(LocalizedStringResource(stringLiteral: TaskIntents.summary(tasks))))
    }
}
