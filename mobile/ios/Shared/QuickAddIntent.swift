import AppIntents

/// Opens the app at quick add, empty (`/?add=`), like the widgets' add button. In the app and
/// in the widget extension: the Control Center button (apple-shortcuts D5) names the intent,
/// and iOS runs it in the app, which it opens.
struct OpenQuickAddIntent: AppIntent {
    static let title: LocalizedStringResource = "Open quick add"
    static let openAppWhenRun: Bool = true

    /// Set by the app when it starts; the extension has nothing to open.
    @MainActor static var open: () -> Void = {}

    @MainActor
    func perform() async throws -> some IntentResult {
        Self.open()
        return .result()
    }
}
