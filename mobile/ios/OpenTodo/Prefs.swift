import Foundation

/// What the shell remembers between launches. Only the server address is stored here;
/// sessions, tasks and settings live in the web app's own storage on the server.
@MainActor
final class Prefs {
    static let shared = Prefs()

    private let defaults = UserDefaults.standard
    private static let serverKey = "server.origin"

    var serverOrigin: String? {
        get { defaults.string(forKey: Self.serverKey) }
        set {
            if let newValue { defaults.set(newValue, forKey: Self.serverKey) } else { defaults.removeObject(forKey: Self.serverKey) }
        }
    }

    /// The last system bars the web app asked for (theme-engine D8), applied at the next launch before the page draws.
    var systemBars: String? {
        get { defaults.string(forKey: "shell.systemBars") }
        set {
            if let newValue { defaults.set(newValue, forKey: "shell.systemBars") } else { defaults.removeObject(forKey: "shell.systemBars") }
        }
    }

    /// The origin whose page last finished loading: the web view's cache holds a copy of its app (#2297).
    var loadedOrigin: String? {
        get { defaults.string(forKey: "shell.loadedOrigin") }
        set {
            if let newValue { defaults.set(newValue, forKey: "shell.loadedOrigin") } else { defaults.removeObject(forKey: "shell.loadedOrigin") }
        }
    }

    /// True when the server is plain http on this device or the local network (accepted with a warning).
    var insecureLocalServer: Bool {
        get { defaults.bool(forKey: "server.insecure") }
        set { defaults.set(newValue, forKey: "server.insecure") }
    }

    /// A debug build only: `-OPENTODO_SERVER http://…` as a launch argument (which also
    /// arrives through `UserDefaults`), used to open a server without typing it.
    var addressOverride: String? {
        #if DEBUG
        return defaults.string(forKey: "OPENTODO_SERVER") ?? ProcessInfo.processInfo.environment["OPENTODO_SERVER"]
        #else
        return nil
        #endif
    }
}
