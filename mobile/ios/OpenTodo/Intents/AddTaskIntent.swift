import AppIntents
import Foundation
import UIKit

// "Add a task" with Siri, Shortcuts and the Action Button (OpenSpec change apple-shortcuts,
// D1, D2), without opening the app or unlocking the phone. The line goes to the capture queue
// and a hidden run of the web app makes it a task; the answer says which of the two happened.

struct AddTaskIntent: AppIntent {
    static let title: LocalizedStringResource = "Add task"

    @Parameter(title: "Task", requestValueDialog: "What do you want to add?")
    var text: String

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        guard !CaptureQueue.line(text).isEmpty else { throw $text.needsValueError("What do you want to add?") }
        let said = try await CaptureFiling.add(text)
        return .result(dialog: IntentDialog(LocalizedStringResource(stringLiteral: said)))
    }
}

/// Why a line was not kept, in the person's words.
enum CaptureError: Error, CustomLocalizedStringResourceConvertible {
    case full
    case phoneLocked

    var localizedStringResource: LocalizedStringResource {
        switch self {
        case .full: return "Too many tasks are waiting. Open OpenTodo, then try again."
        case .phoneLocked: return "Unlock your device once, then try again."
        }
    }
}

/// Queues a line and waits a moment for the web app to file it.
@MainActor
enum CaptureFiling {
    /// Siri gives up on an intent after about ten seconds.
    nonisolated static let patience: TimeInterval = 8

    /// Starts a hidden run of the web app; false while another one is going. Tests replace it.
    static var run: () -> Bool = { start() }

    /// What Siri says: added, or saved until the app runs (or is unlocked). Throws when nothing was kept.
    static func add(_ text: String, patience: TimeInterval = CaptureFiling.patience, poll: TimeInterval = 0.2) async throws -> String {
        guard Prefs.shared.serverOrigin != nil else { throw TaskIntentError.unavailable }
        let id: String
        switch CaptureQueue.add(text, source: .siri) {
        case .added(let new): id = new
        case .full: throw CaptureError.full
        case .unreadable: throw CaptureError.phoneLocked
        }
        let end = Date().addingTimeInterval(patience)
        var started = false
        while Date() < end {
            // A run that was going when the line came may have read the queue already: another follows it.
            if !started { started = run() }
            try? await Task.sleep(nanoseconds: UInt64(poll * 1_000_000_000))
            if !CaptureQueue.waits(id) { return String(localized: "Added to OpenTodo.") }
        }
        // A server older than this app never reads the queue: the line would wait for ever, so it is
        // given back. Known from the first page that asked for the captures.
        guard Prefs.shared.capturesRead else {
            CaptureQueue.remove([id])
            throw TaskIntentError.unavailable
        }
        return WidgetPublication.load()?.locked == true
            ? String(localized: "Saved on this device. OpenTodo adds it once you unlock it.")
            : String(localized: "Saved on this device. OpenTodo adds it the next time you open it.")
    }

    /// The run goes on after Siri answered, so the task also reaches the server.
    private static func start() -> Bool {
        guard let origin = Prefs.shared.serverOrigin.flatMap(URL.init(string:)) else { return false }
        let run = HiddenRun.shared(for: origin)
        guard !run.busy else { return false }
        let background = WidgetCompletions.BackgroundTask()
        background.id = UIApplication.shared.beginBackgroundTask(withName: "capture") {
            // UIKit calls the expiration handler on the main thread.
            MainActor.assumeIsolated {
                run.stop()
                background.end()
            }
        }
        Task { @MainActor in
            _ = await run.start(budget: BackgroundRefresh.budget)
            background.end()
        }
        return true
    }
}
