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
