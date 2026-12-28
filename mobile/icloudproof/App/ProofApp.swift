import SwiftUI
import UIKit
import WebKit

/// The iCloud proof: the OpenTodo iPhone app, unchanged, on a server that runs inside it.
@main
struct ProofApp: App {
    @UIApplicationDelegateAdaptor(ProofDelegate.self) private var delegate
    @StateObject private var boot = Boot.shared

    var body: some Scene {
        WindowGroup {
            switch boot.state {
            case .starting: ProgressView()
            case let .failed(why): Text(why).padding()
            case .ready: ReadyView()
            }
        }
    }
}

private struct ReadyView: View {
    @StateObject private var model = AppModel.shared
    @ObservedObject private var report = SyncReport.shared
    @State private var showing = false

    var body: some View {
        RootView()
            .environmentObject(model)
            .background(StatusBarInstaller())
            .onOpenURL { model.handle(url: $0) }
            .overlay(alignment: .topTrailing) {
                Button { showing = true } label: {
                    Label(report.lastSync.map { $0.formatted(date: .omitted, time: .shortened) } ?? "iCloud",
                          systemImage: report.stopped == nil ? "icloud" : "exclamationmark.icloud")
                        .font(.caption2).padding(6).background(.thinMaterial, in: Capsule())
                }
                .padding(.trailing, 8)
                .accessibilityIdentifier("proof-status")
            }
            .sheet(isPresented: $showing) { StatusView() }
    }
}

/// The numbers to compare between two phones: the same print means the same data.
private struct StatusView: View {
    @ObservedObject private var report = SyncReport.shared
    @State private var status: Server.Status?
    @State private var busy = false

    var body: some View {
        NavigationStack {
            List {
                if let why = report.stopped { Text(why).foregroundStyle(.red) }
                if let status {
                    LabeledContent("Print", value: status.print).monospaced()
                    LabeledContent("Records", value: String(status.records))
                    LabeledContent("Waiting to send", value: String(status.waiting))
                    if status.unknown > 0 { LabeledContent("From a newer version", value: String(status.unknown)) }
                    ForEach(status.refused.sorted { $0.key < $1.key }, id: \.key) { LabeledContent("Refused: \($0.key)", value: String($0.value)) }
                }
                Section("Log") {
                    ForEach(report.lines) { line in
                        LabeledContent(line.text, value: line.at.formatted(date: .omitted, time: .standard)).font(.caption)
                    }
                }
            }
            .navigationTitle("iCloud")
            .toolbar {
                Button("Sync now") {
                    busy = true
                    Task {
                        await CloudSync.shared.syncNow()
                        await load()
                        busy = false
                    }
                }.disabled(busy)
            }
        }
        .task {
            while !Task.isCancelled {
                await load()
                try? await Task.sleep(for: .seconds(2))
            }
        }
    }

    private func load() async {
        status = await Task.detached { try? Server.status() }.value
    }
}

/// Starts the server before anything reads the server address, then signs the web view in.
@MainActor
final class Boot: ObservableObject {
    enum State { case starting, ready, failed(String) }

    static let shared = Boot()
    @Published private(set) var state = State.starting

    func start() {
        Task {
            do {
                let version = Version.app
                let secret = try await Task.detached { try Server.start(version: version) }.value
                guard let cookie = HTTPCookie(properties: [
                    .name: "opentodo_session", .value: secret, .domain: "localhost", .path: "/",
                    .expires: Date().addingTimeInterval(80 * 24 * 60 * 60), HTTPCookiePropertyKey("HttpOnly"): "TRUE",
                ]) else { throw Server.Failure(message: "no session cookie") }
                await WKWebsiteDataStore.default().httpCookieStore.setCookie(cookie)
                AppModel.shared.connect(Server.origin)
                state = .ready
                #if DEBUG
                PageReport.start()
                #endif
                await CloudSync.shared.start()
            } catch { state = .failed(error.localizedDescription) }
        }
    }
}

/// The app's own delegate, with the server started first and brought back after a pause.
@MainActor
final class ProofDelegate: NSObject, UIApplicationDelegate {
    private let app = AppDelegate()
    private var watchers: [NSObjectProtocol] = []

    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        Boot.shared.start()
        // CKSyncEngine hears of another phone's changes through silent pushes.
        application.registerForRemoteNotifications()
        watchers.append(NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { _ in
            Task.detached {
                do { try Server.listen() } catch { await SyncReport.shared.add("Server: \(error.localizedDescription)") }
                await CloudSync.shared.syncNow()
            }
        })
        return app.application(application, didFinishLaunchingWithOptions: options)
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        app.applicationDidEnterBackground(application)
        // The last edits leave before iOS suspends the app.
        var id = UIBackgroundTaskIdentifier.invalid
        id = application.beginBackgroundTask { application.endBackgroundTask(id) }
        Task {
            // The web app's own exchange with the server inside comes first.
            try? await Task.sleep(for: .seconds(1))
            await CloudSync.shared.syncNow()
            application.endBackgroundTask(id)
        }
    }
}

#if DEBUG
/// Writes what the web page is doing to stderr, for the build that runs with nobody watching.
@MainActor
private enum PageReport {
    static func start() {
        Task {
            for _ in 0..<12 {
                try? await Task.sleep(for: .seconds(10))
                await write()
            }
        }
    }

    private static func write() async {
        let windows = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows)
        guard let web = windows.lazy.compactMap({ find($0) }).first else { return say("no web view") }
        let script = """
        JSON.stringify({ready: document.readyState, title: document.title, text: (document.body?.innerText ?? '').slice(0, 300),
          root: document.getElementById('root')?.innerHTML.length, scripts: [...document.scripts].map(s => s.src).slice(0, 5),
          files: performance.getEntriesByType('resource').map(e => e.name.split('/').pop() + ' ' + e.responseStatus + ' ' + Math.round(e.duration)).slice(-12)})
        """
        let page = (try? await web.evaluateJavaScript(script)) as? String
        say("url \(web.url?.absoluteString ?? "none") loading \(web.isLoading) progress \(web.estimatedProgress) alpha \(web.alpha) frame \(web.frame) page \(page ?? "no answer")")
    }

    private static func find(_ view: UIView) -> WKWebView? {
        if let web = view as? WKWebView { return web }
        return view.subviews.lazy.compactMap { find($0) }.first
    }

    private static func say(_ line: String) {
        FileHandle.standardError.write(Data("page: \(line)\n".utf8))
    }
}
#endif
