import Foundation
import Security
import UserNotifications

/// What the notification extension needs to ask the server which reminders are due
/// (ios-push-relay D7, D9): one Keychain item, so the token never goes to another server.
struct DueDelivery: Codable, Equatable {
    /// base64url of 32 random bytes; the server keeps only its hash.
    let token: String
    /// The server the token was made for.
    let origin: String
    /// Apple's address of this phone, in hex, as last handed to the web app.
    var address: String
    /// The account's Reminder sound is off (reminder-sound D3), as the last hand-over said.
    var silent = false

    private static let service = "app.opentodo.due"
    private static let account = "due-delivery"

    /// The App Group doubles as the Keychain access group, so the app and its extension share the item.
    private static var item: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecAttrAccessGroup as String: Store.appGroup,
        ]
    }

    static func load() -> DueDelivery? {
        var query = item
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var found: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess, let data = found as? Data else { return nil }
        return try? JSONDecoder().decode(DueDelivery.self, from: data)
    }

    /// Readable on a locked phone (a reminder comes there too), on this device only and never in a backup.
    func save() -> Bool {
        guard let data = try? JSONEncoder().encode(self) else { return false }
        let values: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        let updated = SecItemUpdate(Self.item as CFDictionary, values as CFDictionary)
        guard updated == errSecItemNotFound else { return updated == errSecSuccess }
        return SecItemAdd(Self.item.merging(values) { $1 } as CFDictionary, nil) == errSecSuccess
    }

    static func remove() { SecItemDelete(item as CFDictionary) }
}

/// The reminders due now, asked of the user's own server with the due token, and the
/// notification they become (ios-push-relay D9). The push itself only says "look": nothing
/// in it, a link least of all, reaches the notification.
enum DueReminders {
    static let identifierPrefix = "opentodo.reminder."
    static let categoryIdentifier = "opentodo.reminder"
    /// In `userInfo` of a notification that names its task: its title is not the generic text.
    static let titledKey = "titled"
    static let timeout: TimeInterval = 8
    static let maxAnswer = 64 * 1024
    /// The last time a date can hold in the web app (ms); anything later is no reminder.
    static let latest: Double = 8_640_000_000_000_000
    /// A notification shown this close to a reminder's time, or later, was that firing.
    static let sameFiring: TimeInterval = 60

    struct Reminder: Decodable, Equatable {
        let id: String
        let taskId: String
        /// Unix milliseconds.
        let fireAt: Double
        var title: String?
        /// The due as text, from the phone's own notification (`named`); the server sends none.
        var due: String? = nil

        private enum CodingKeys: String, CodingKey { case id, taskId, fireAt, title }
    }

    /// A notification already on the phone, by the reminder it shows.
    struct Shown: Equatable {
        /// The system's name of it: a pushed one has Apple's.
        let identifier: String
        /// `opentodo.reminder.<id>` of each reminder it shows.
        let reminders: Set<String>
        let date: Date
        /// The time (ms) of each reminder's firing, for those the relay brought.
        var firings: [String: Int64] = [:]
    }

    static func request(_ delivery: DueDelivery) -> URLRequest? {
        guard let origin = URL(string: delivery.origin), let scheme = origin.scheme?.lowercased(), ["https", "http"].contains(scheme),
              let url = URL(string: "/api/v1/push/apple/due", relativeTo: origin)?.absoluteURL else { return nil }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
        request.setValue("Bearer \(delivery.token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        return request
    }

    /// Tells the server to drop the registration the token belongs to. Nobody waits for the
    /// answer: from an offline phone it is lost, and the registration ends when Apple refuses it or its handle expires.
    static func goodbye(_ delivery: DueDelivery, configuration: URLSessionConfiguration = .ephemeral) {
        guard var request = request(delivery) else { return }
        request.httpMethod = "DELETE"
        let session = session(configuration, timeout: timeout)
        session.dataTask(with: request).resume()
        session.finishTasksAndInvalidate()
    }

    private static func session(_ configuration: URLSessionConfiguration, timeout: TimeInterval) -> URLSession {
        configuration.timeoutIntervalForRequest = timeout
        configuration.timeoutIntervalForResource = timeout
        configuration.httpShouldSetCookies = false
        configuration.waitsForConnectivity = false
        return URLSession(configuration: configuration, delegate: NoRedirects(), delegateQueue: nil)
    }

    /// The due reminders, or none when the server cannot be reached in time or answers anything
    /// else: an unknown token, a login wall's page or its redirect, which is never followed.
    static func fetch(_ delivery: DueDelivery, configuration: URLSessionConfiguration = .ephemeral, timeout: TimeInterval = DueReminders.timeout) async -> [Reminder] {
        guard let request = request(delivery) else { return [] }
        let session = session(configuration, timeout: timeout)
        defer { session.finishTasksAndInvalidate() }
        guard let (data, response) = try? await session.data(for: request), (response as? HTTPURLResponse)?.statusCode == 200 else { return [] }
        return parse(data)
    }

    static func parse(_ data: Data) -> [Reminder] {
        struct Answer: Decodable { let reminders: [Reminder] }
        guard data.count <= maxAnswer, let answer = try? JSONDecoder().decode(Answer.self, from: data) else { return [] }
        return answer.reminders.filter { (1...100).contains($0.id.count) && (1...100).contains($0.taskId.count) && (0...latest).contains($0.fireAt) }
    }

    private final class NoRedirects: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest) async -> URLRequest? { nil }
    }

    /// The reminders a wake is about: those the phone has not shown for this firing, or all of
    /// them when it has shown every one (iOS shows something for each push).
    static func fresh(_ due: [Reminder], shown: [Shown]) -> [Reminder] {
        let left = due.filter { reminder in
            !shown.contains { $0.reminders.contains(identifierPrefix + reminder.id) && $0.date.timeIntervalSince1970 >= reminder.fireAt / 1000 - sameFiring }
        }
        return left.isEmpty ? due : left
    }

    /// The server sends no title for an encrypted account, or with task titles off. The phone's own
    /// notification of the same reminder has one only while the person allows it there
    /// (encrypted-reminder-titles D7), and the pushed one takes its place, so it takes its words
    /// too. One still waiting says what holds now; one already shown speaks for its own firing only.
    static func named(_ due: [Reminder], pending: [UNNotificationRequest], shown: [UNNotificationRequest]) -> [Reminder] {
        due.map { reminder in
            guard reminder.title?.isEmpty != false else { return reminder }
            func own(_ request: UNNotificationRequest) -> Bool {
                reminders(of: request) == [identifierPrefix + reminder.id] && request.content.userInfo["task"] as? String == reminder.taskId
            }
            func thisFiring(_ request: UNNotificationRequest) -> Bool {
                (request.content.userInfo["at"] as? NSNumber)?.int64Value == Int64(reminder.fireAt)
            }
            guard let request = pending.first(where: own) ?? shown.first(where: { own($0) && thisFiring($0) }),
                  request.content.userInfo[titledKey] as? Bool == true else { return reminder }
            var named = reminder
            named.title = request.content.title
            // The due text was written for one firing ("Today 14:00").
            if thisFiring(request) { named.due = request.content.body }
            return named
        }
    }

    /// The generic text: what shows when nothing is known, on a phone that cannot reach the server.
    static func generic(silent: Bool = false) -> UNMutableNotificationContent {
        let content = UNMutableNotificationContent()
        content.title = String(localized: "OpenTodo reminder")
        content.body = String(localized: "PUSH_DUE_BODY")
        content.sound = silent ? nil : .default
        return content
    }

    /// The notification for what is due: one reminder with its title and buttons, as one
    /// scheduled on the phone; for several, how many, and a tap opens Today.
    static func content(_ due: [Reminder], silent: Bool = false) -> UNMutableNotificationContent {
        let content = generic(silent: silent)
        guard let first = due.first else { return content }
        guard due.count == 1 else {
            content.body = String(localized: "Reminders due: \(due.count)")
            content.userInfo = ["due": due.map(\.id), "times": due.map { Int64($0.fireAt) }]
            return content
        }
        content.categoryIdentifier = categoryIdentifier
        content.userInfo = ["reminder": first.id, "task": first.taskId, "at": Int64(first.fireAt)]
        if let title = first.title, !title.isEmpty {
            content.title = String(title.prefix(200))
            content.body = first.due ?? ""
            content.userInfo[titledKey] = true
        }
        return content
    }

    /// Which reminders a request shows: its own identifier, or for a pushed one, which Apple names, those it carries.
    static func reminders(of request: UNNotificationRequest) -> Set<String> {
        let carried = request.content.userInfo
        if request.identifier.hasPrefix(identifierPrefix) { return [request.identifier] }
        if let id = carried["reminder"] as? String { return [identifierPrefix + id] }
        return Set((carried["due"] as? [String] ?? []).map { identifierPrefix + $0 })
    }

    static func shown(_ notification: UNNotification) -> Shown {
        Shown(identifier: notification.request.identifier, reminders: reminders(of: notification.request), date: notification.date,
              firings: firings(of: notification.request))
    }

    /// Which firing of each reminder a pushed request shows.
    static func firings(of request: UNNotificationRequest) -> [String: Int64] {
        let carried = request.content.userInfo
        guard !request.identifier.hasPrefix(identifierPrefix) else { return [:] }
        if let id = carried["reminder"] as? String, let at = carried["at"] as? NSNumber { return [identifierPrefix + id: at.int64Value] }
        guard let ids = carried["due"] as? [String], let times = carried["times"] as? [NSNumber] else { return [:] }
        return Dictionary(zip(ids.map { identifierPrefix + $0 }, times.map(\.int64Value)), uniquingKeysWith: { a, _ in a })
    }

    /// Takes the phone's own notifications for these reminders away, so each shows once.
    /// One that counts several goes only when all of them are here.
    static func withdrawLocal(_ due: [Reminder], shown: [Shown], center: UNUserNotificationCenter = .current()) async {
        let ids = Set(due.map { identifierPrefix + $0.id })
        guard !ids.isEmpty else { return }
        center.removePendingNotificationRequests(withIdentifiers: Array(ids))
        center.removeDeliveredNotifications(withIdentifiers: shown.filter { !$0.reminders.isEmpty && $0.reminders.isSubset(of: ids) }.map(\.identifier))
        // Both removals run in the background; a question behind them says they are done.
        _ = await center.pendingNotificationRequests()
        _ = await center.deliveredNotifications()
    }
}
