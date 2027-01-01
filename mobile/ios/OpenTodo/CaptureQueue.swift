import Foundation

/// The lines added with Siri, a Shortcut or the Apple Watch that wait for the web app to make them tasks
/// (OpenSpec change apple-shortcuts, D1). The shell only keeps them: the web app reads the
/// queue through the bridge (`readCaptures`), creates each task under the capture's id and
/// acknowledges it. The file can be used on a locked phone once it was unlocked after a
/// restart, so Siri works hands-free, and it stays out of the device's backups.
@MainActor
enum CaptureQueue {
    static let capability = "capture"
    static let fileName = "capture-queue.json"
    static let maxEntries = 50
    static let maxText = 500

    enum Added: Equatable {
        case added(id: String)
        /// `maxEntries` wait already; nothing is dropped to make room.
        case full
        /// The phone was not unlocked since it started: what waits cannot be read or added to.
        case unreadable
    }

    /// Adds a line, trimmed and cut at `maxText`. `id`: the capture's own UUID (a watch request's),
    /// so the same line sent twice waits once, and the web app makes one task of it even after
    /// the first was filed (the capture's id is the task's id).
    static func add(_ text: String, source: ShellCaptureSource, id: String? = nil, now: Date = Date()) -> Added {
        guard var list = load() else { return .unreadable }
        let id = id.flatMap { UUID(uuidString: $0) }.map { $0.uuidString.lowercased() } ?? UUID().uuidString.lowercased()
        if list.contains(where: { $0.id == id }) { return .added(id: id) }
        guard list.count < maxEntries else { return .full }
        let capture = ShellCapture(id: id, text: line(text),
                                   createdAt: Int(now.timeIntervalSince1970 * 1000), source: source)
        list.append(capture)
        return save(list) ? .added(id: capture.id) : .unreadable
    }

    /// The line as the queue keeps it: the contract counts UTF-16 units, as the web app does.
    nonisolated static func line(_ text: String) -> String {
        var line = String(text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(maxText))
        while line.utf16.count > maxText { line.removeLast() }
        return line
    }

    /// The answer of `readCaptures`: a JSON `ShellCaptures`, oldest first.
    static func json() -> String {
        guard let list = load(), let data = try? JSONEncoder().encode(list) else { return "[]" }
        return String(decoding: data, as: UTF8.self)
    }

    /// Whether the capture still waits. One that cannot be read is taken as waiting.
    static func waits(_ id: String) -> Bool {
        load()?.contains { $0.id == id } ?? true
    }

    /// `ackCaptures`: a JSON `ShellCaptureIds`. Ids that do not wait change nothing.
    static func acknowledge(_ json: String) {
        guard let ids = try? Contract.decode(ShellCaptureIds.self, from: json) else { return }
        remove(ids)
    }

    static func remove(_ ids: [String]) {
        guard let list = load() else { return }
        let gone = Set(ids)
        let left = list.filter { !gone.contains($0.id) }
        if left.count != list.count { _ = save(left) }
    }

    /// Sign-out, or another server: the lines belonged to that account.
    static func clear() { Store.remove(fileName) }

    /// Nil when the file is there and cannot be read, so it is never replaced by a shorter one.
    private static func load() -> [ShellCapture]? {
        let url = Store.url(fileName)
        guard FileManager.default.fileExists(atPath: url.path) else { return [] }
        guard let data = try? Data(contentsOf: url) else { return nil }
        return (try? JSONDecoder().decode([ShellCapture].self, from: data)) ?? []
    }

    private static func save(_ list: [ShellCapture]) -> Bool {
        guard !list.isEmpty else {
            clear()
            return true
        }
        var url = Store.url(fileName)
        do {
            try FileManager.default.createDirectory(at: Store.container, withIntermediateDirectories: true)
            try JSONEncoder().encode(list).write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } catch {
            return false
        }
        // Each write makes a new file, so the mark is set each time.
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? url.setResourceValues(values)
        return true
    }
}
