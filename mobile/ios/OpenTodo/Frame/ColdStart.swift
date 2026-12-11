import Foundation
import UIKit

/// Where the cold start's server, app build, counts, route and day are kept (`Prefs`).
protocol ColdStartStore: AnyObject {
    var server: String? { get set }
    var build: String? { get set }
    var counts: String? { get set }
    var route: String? { get set }
    var day: String? { get set }
}

/// The cold start's picture (native-chrome-ios D6, the rules of native-chrome-android D5): the
/// last list screen the frame showed and its counts, kept when the app goes to the background
/// and drawn at the next launch until the live page has drawn. Only for the server and the app
/// build it was taken on (an update's first launch never shows the old build's page), and never
/// for an encrypted account, which may start locked: its pages leave no picture on the device.
/// The same rules as the Android app's `ColdStart`.
final class ColdStart {
    static let file = "frame-cold.jpg"
    /// The native Today's last view, kept with the picture (native-today-ios D4).
    static let viewFile = "frame-list.json"
    static let quality: CGFloat = 0.85

    private let dir: URL
    private let store: ColdStartStore
    private let build: String
    private let io: DispatchQueue

    init(dir: URL, store: ColdStartStore, build: String, io: DispatchQueue = DispatchQueue(label: "app.opentodo.frame.cold", qos: .utility)) {
        self.dir = dir
        self.store = store
        self.build = build
        self.io = io
    }

    /// The route of the screen pictured, if known.
    var route: String? { store.route }

    private var url: URL { dir.appendingPathComponent(Self.file) }
    private var viewURL: URL { dir.appendingPathComponent(Self.viewFile) }

    /// Keeps the native Today's last view under the picture's rules, written off the main thread;
    /// nil forgets it (the screen left was not the native Today).
    func keepView(_ json: Data?) {
        let url = viewURL
        let dir = self.dir
        io.async {
            guard let json else {
                try? FileManager.default.removeItem(at: url)
                return
            }
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            try? json.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        }
    }

    /// The view kept for `server` with the picture, if the screen left was the native Today.
    func loadView(server: String) -> Data? {
        guard store.server == server, store.build == build else { return nil }
        return try? Data(contentsOf: viewURL)
    }

    /// Keeps `jpeg` (a picture of the list at `route` of `server`) with its `counts`, written off
    /// the main thread; the store follows once the file is in place. A picture of Today carries
    /// its `day`: on another day it is not drawn.
    func keep(jpeg: Data, server: String, counts: ShellCounts, route: String?, day: String?) {
        guard let json = try? JSONEncoder().encode(counts), let text = String(data: json, encoding: .utf8) else { return }
        let url = self.url
        let dir = self.dir
        let build = self.build
        io.async { [store] in
            let written: Bool
            do {
                try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
                try jpeg.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
                written = true
            } catch {
                written = false
            }
            guard written else { return }
            DispatchQueue.main.async {
                store.server = server
                store.build = build
                store.counts = text
                store.route = route
                store.day = day
            }
        }
    }

    /// Keeps `picture` as a JPEG (see `keep(jpeg:…)`).
    func keep(_ picture: UIImage, server: String, counts: ShellCounts, route: String?, day: String?) {
        guard let jpeg = picture.jpegData(compressionQuality: Self.quality) else { return }
        keep(jpeg: jpeg, server: server, counts: counts, route: route, day: day)
    }

    /// The picture's bytes and counts kept for `server`, if any, and not a Today of a day before `today`.
    func loadData(server: String, today: String?) -> (Data, ShellCounts?)? {
        guard store.server == server, store.build == build else { return nil }
        if let today, let day = store.day, day != today { return nil }
        guard let data = try? Data(contentsOf: url) else { return nil }
        let counts = store.counts.flatMap { try? Contract.decode(ShellCounts.self, from: $0) }
        return (data, counts)
    }

    /// The picture and counts kept for `server` (see `loadData`).
    func load(server: String, today: String?) -> (UIImage, ShellCounts?)? {
        guard let kept = loadData(server: server, today: today), let image = UIImage(data: kept.0) else { return nil }
        return (image, kept.1)
    }

    /// A lock, a sign-out, another server: the picture goes.
    func forget() {
        store.server = nil
        store.build = nil
        store.counts = nil
        store.route = nil
        store.day = nil
        let urls = [url, viewURL]
        io.async { for u in urls { try? FileManager.default.removeItem(at: u) } }
    }

    /// Waits for the writes and deletes queued so far (for the tests).
    func flush() { io.sync {} }

    /// A picture may be kept of a list the frame drew, for an account neither locked nor encrypted.
    static func mayKeep(hosted: Bool, depth: Int?, counts: ShellCounts?) -> Bool {
        guard hosted, depth == 0, let counts else { return false }
        return !counts.locked && counts.encrypted != true
    }

    /// The local calendar day as the web app writes it (`YYYY-MM-DD`), for a picture of Today.
    static func day(_ date: Date = Date(), calendar: Calendar = .current) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
}
