import Foundation
import UserNotifications

/// Notices other than reminders (OpenSpec change iphone-notices): a task assigned, a
/// mention, a task ready to start, activity on a task page, a status change, a routine's
/// notice, a shared project's changes. The push only says "a notice"; the notification
/// extension asks the user's own server what happened, with the due token, and shows the
/// newest. Nothing in the push, a link least of all, reaches the notification.
enum DueNotices {
    static let categoryIdentifier = "opentodo.notice"
    static let maxAnswer = 64 * 1024

    struct Notice: Decodable, Equatable {
        let type: String
        var taskId: String?
        var projectId: String?
        var actorName: String?
        var completed: Bool?
        var runId: String?
        var count: Int?
        var taskIds: [String]?
        var title: String?
        var text: String?
        var titles: [String]?
    }

    struct Answer: Decodable, Equatable {
        let notices: [Notice]
        var more: Int = 0

        enum CodingKeys: CodingKey { case notices, more }

        init(notices: [Notice], more: Int = 0) {
            self.notices = notices
            self.more = more
        }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            notices = try c.decode([Notice].self, forKey: .notices)
            more = max(0, try c.decodeIfPresent(Int.self, forKey: .more) ?? 0)
        }
    }

    static func request(_ delivery: DueDelivery) -> URLRequest? {
        guard var request = DueReminders.request(delivery), let url = request.url,
              let notices = URL(string: "/api/v1/push/apple/notices", relativeTo: url)?.absoluteURL else { return nil }
        request.url = notices
        return request
    }

    /// The waiting notices, or none when the server cannot be reached in time or answers
    /// anything else; a redirect is never followed.
    static func fetch(_ delivery: DueDelivery, configuration: URLSessionConfiguration = .ephemeral,
                      timeout: TimeInterval = DueReminders.timeout) async -> Answer {
        guard let request = request(delivery) else { return Answer(notices: []) }
        configuration.timeoutIntervalForRequest = timeout
        configuration.timeoutIntervalForResource = timeout
        configuration.httpShouldSetCookies = false
        configuration.waitsForConnectivity = false
        let session = URLSession(configuration: configuration, delegate: NoRedirects(), delegateQueue: nil)
        defer { session.finishTasksAndInvalidate() }
        guard let (data, response) = try? await session.data(for: request), (response as? HTTPURLResponse)?.statusCode == 200 else {
            return Answer(notices: [])
        }
        return parse(data)
    }

    static func parse(_ data: Data) -> Answer {
        guard data.count <= maxAnswer, let answer = try? JSONDecoder().decode(Answer.self, from: data) else { return Answer(notices: []) }
        let known = answer.notices.filter { n in
            (1...32).contains(n.type.count) && (n.taskId ?? "").count <= 100 && (n.projectId ?? "").count <= 100
        }
        return Answer(notices: known, more: answer.more)
    }

    private final class NoRedirects: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest) async -> URLRequest? { nil }
    }

    /// What shows when nothing could be fetched.
    static func generic(silent: Bool = false) -> UNMutableNotificationContent {
        let content = UNMutableNotificationContent()
        content.title = "OpenTodo"
        content.body = String(localized: "PUSH_NOTICE_BODY")
        content.sound = silent ? nil : .default
        return content
    }

    /// The newest notice as the browser shows it: who did what as the title, the task's title
    /// (a routine's name and text, a project's changed tasks) as the body; "and N more" when
    /// several came. A tap opens its task.
    static func content(_ answer: Answer, silent: Bool = false) -> UNMutableNotificationContent {
        let content = generic(silent: silent)
        guard let first = answer.notices.first else { return content }
        let name = clip(first.actorName).isEmpty ? String(localized: "Someone") : clip(first.actorName)
        let title = clip(first.title)
        switch first.type {
        case "assigned":
            content.title = String(localized: "\(name) assigned you a task")
            content.body = title
        case "status":
            content.title = first.completed == true ? String(localized: "\(name) completed a task") : String(localized: "\(name) reopened a task")
            content.body = title
        case "changes":
            content.title = title.isEmpty ? String(localized: "A shared project changed") : title
            let titles = (first.titles ?? []).map { clip($0) }.filter { !$0.isEmpty }
            let rest = max(0, (first.count ?? titles.count) - titles.count)
            content.body = titles.isEmpty ? String(localized: "\(name) changed this project")
                : "\(name): \(titles.joined(separator: ", "))" + (rest > 0 ? " +\(rest)" : "")
        default:
            let kind = label(first.type)
            let actor = clip(first.actorName)
            content.title = actor.isEmpty || first.type == "routine" ? kind : "\(kind) · \(actor)"
            content.body = first.type == "routine" ? [title, clip(first.text)].filter { !$0.isEmpty }.joined(separator: ": ") : title
        }
        let others = answer.notices.count - 1 + answer.more
        if others > 0 {
            let more = String(localized: "And \(others) more")
            content.body = content.body.isEmpty ? more : content.body + "\n" + more
        }
        content.threadIdentifier = categoryIdentifier
        if let task = first.taskId ?? first.taskIds?.first, !task.isEmpty {
            content.userInfo = ["task": task]
        }
        return content
    }

    private static func label(_ type: String) -> String {
        switch type {
        case "mentioned": String(localized: "Mentions")
        case "unblocked": String(localized: "Ready to start")
        case "page": String(localized: "Task page replies")
        case "routine": String(localized: "Routine notices")
        default: "OpenTodo"
        }
    }

    /// One line of at most 200 characters.
    private static func clip(_ s: String?) -> String {
        String((s ?? "").split(whereSeparator: \.isNewline).joined(separator: " ").prefix(200))
    }
}
