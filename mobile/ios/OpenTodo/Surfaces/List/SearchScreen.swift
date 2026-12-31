import Foundation

/// The iPhone's native search (native-search D1, D3): a field, and the web app's `search` view for
/// what is typed, asked again a moment after the last key. Its rows are a native list's: their
/// intents go to the web app as the list's do, and their toast offers Undo. It decides nothing
/// about tasks. A web app without the view sends Search to the page, as before.
@MainActor
final class SearchSurface: ObservableObject {
    static let viewName = "search"
    /// How long after the last key the view is asked again.
    static let pause: TimeInterval = 0.15

    @Published private(set) var results: ShellSearchResults?
    @Published private(set) var shown = false
    @Published private(set) var toast: ListToast?
    /// The text in the field.
    @Published var text = "" { didSet { if text != oldValue { typed() } } }
    /// The web app answered the view once in this run, or never refused it: false sends Search to the page.
    private(set) var supported = true

    /// Called when the screen opens or closes, so the frame shows its layer and hides its bar.
    var changed: () -> Void = {}
    /// A tap on a task: its quick sheet over the search (the frame's), else false for its page.
    var sheetWanted: (ShellRowView) -> Bool = { _ in false }
    /// Search and commands: the web command bar with the text.
    var commandsWanted: (String) -> Void = { _ in }

    private let later: (TimeInterval, @escaping () -> Void) -> Void
    private var channel: SurfaceChannel?
    private var sub: String?
    private var serial = 0

    init(later: @escaping (TimeInterval, @escaping () -> Void) -> Void = { t, fn in
        DispatchQueue.main.asyncAfter(deadline: .now() + t, execute: fn)
    }) {
        self.later = later
    }

    /// A screen drawn as it is, with no channel: the snapshot tests.
    convenience init(showing results: ShellSearchResults, text: String) {
        self.init()
        self.results = results
        self.text = text
        self.shown = true
    }

    func attach(_ ch: SurfaceChannel?) {
        if ch === channel { return }
        close()
        channel = ch
    }

    /// Opens the screen with an empty field; false when the page's search is wanted instead.
    @discardableResult
    func open() -> Bool {
        guard supported, channel != nil else { return false }
        text = ""
        results = nil
        shown = true
        changed()
        ask()
        return true
    }

    /// Closes the screen; the view is no longer followed.
    func close() {
        serial += 1
        if let sub { channel?.unsubscribe(sub) }
        sub = nil
        toast = nil
        guard shown else { return }
        shown = false
        changed()
    }

    private func typed() {
        guard shown else { return }
        serial += 1
        let mine = serial
        later(Self.pause) { [weak self] in
            guard let self, self.serial == mine else { return }
            self.ask()
        }
    }

    /// Follows the view for the text in the field now.
    private func ask() {
        guard let ch = channel, let args = try? ContractRaw(encoding: ShellSearchQuery(text: text)) else { return }
        if let sub { ch.unsubscribe(sub) }
        serial += 1
        let mine = serial
        sub = ch.subscribe(Self.viewName, args: args, onFailed: { [weak self] a in
            guard let self, self.serial == mine else { return }
            self.sub = nil
            // A web app from before native search: Search goes to the page from now on.
            if case .failed(let code, _) = a, code == .invalid || code == nil {
                self.supported = false
                let text = self.text
                self.close()
                self.commandsWanted(text)
            }
        }) { [weak self] d in
            guard let self, self.serial == mine, let r = try? d.decode(ShellSearchResults.self) else { return }
            self.results = r
        }
    }

    /// A tap on a task row: its quick sheet, else its page.
    func openRow(_ r: ShellRowView) {
        if sheetWanted(r) { return }
        open(r.route)
    }

    /// A project, a label or a task's page: the screen closes and the frame opens the route.
    func open(_ route: String) {
        guard let ch = channel, let args = try? ContractRaw(encoding: ShellNavigate(route: route)) else { return }
        close()
        ch.intent("navigate", args: args) { _ in }
    }

    /// Search and commands: the web command bar with what is typed.
    func commands() {
        let t = text
        close()
        commandsWanted(t)
    }

    /// A row's action (its circle, its menu): the intent as a native list sends it.
    func act(_ a: ShellRowAction) { send(a.task) }

    func send(_ task: ShellTaskIntent) {
        guard let ch = channel, let args = try? ContractRaw(encoding: task) else { return }
        ch.intent(ListSurface.task, args: args) { [weak self] a in
            guard let self, case .data(let d) = a, let r = try? d?.decode(ShellIntentResult.self),
                  let message = r.message, !message.isEmpty else { return }
            self.toast = ListToast(message: message, undo: r.undo, serial: (self.toast?.serial ?? 0) + 1)
        }
    }

    func undo(_ t: ListToast) {
        if let ch = channel, let token = t.undo { Undo.send(ch, token: token) }
        if toast?.serial == t.serial { toast = nil }
    }

    func toastGone(_ t: ListToast) {
        if toast?.serial == t.serial { toast = nil }
    }
}

#if canImport(UIKit)
import SwiftUI

/// The screen itself: the field with Cancel at the top, the tasks as a native list's rows, then
/// the projects and labels, then Search and commands. Every word comes from the view.
struct SearchScreen: View {
    @ObservedObject var surface: SearchSurface
    @Environment(\.kit) private var kit
    @FocusState private var focused: Bool

    var body: some View {
        if surface.shown {
            VStack(spacing: 0) {
                field
                list
            }
            .background(kit.color("canvas").ignoresSafeArea())
            .overlay(alignment: .bottom) {
                if let t = surface.toast {
                    UndoToast(message: t.message, undoLabel: surface.results?.words.undo ?? "", onUndo: { surface.undo(t) }, onGone: { surface.toastGone(t) })
                        .id(t.serial)
                        .frame(maxWidth: 480)
                        .padding(.horizontal, 16).padding(.bottom, 24)
                }
            }
            .onAppear { focused = true }
            .transition(.opacity)
        }
    }

    private var words: ShellSearchWords? { surface.results?.words }

    private var field: some View {
        HStack(spacing: 8) {
            HStack(spacing: 6) {
                Image(systemName: "magnifyingglass").foregroundColor(kit.color("muted")).accessibilityHidden(true)
                TextField("", text: $surface.text, prompt: Text(words?.field ?? "").foregroundColor(kit.color("faint")))
                    .kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("text"))
                    .focused($focused)
                    .submitLabel(.search)
                    .autocorrectionDisabled()
                    .accessibilityIdentifier("search-field")
            }
            .padding(.horizontal, 12)
            .frame(minHeight: Tokens.Size.hitTarget)
            .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(kit.color("sunken")))
            Button { surface.close() } label: {
                Text(words?.cancel ?? "").kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("accentText"))
                    .frame(minHeight: Tokens.Size.hitTarget)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("search-cancel")
        }
        .padding(.horizontal, Tokens.Space.pageGutter)
        .padding(.vertical, 8)
    }

    private var list: some View {
        let r = surface.results
        let tasks = r?.tasks ?? []
        let places = r?.places ?? []
        let typed = !surface.text.trimmingCharacters(in: .whitespaces).isEmpty
        return List {
            ForEach(Array(tasks.enumerated()), id: \.element.id) { i, row in
                taskRow(row, first: i == 0, last: i == tasks.count - 1)
            }
            if !places.isEmpty {
                if !tasks.isEmpty { gap }
                Section {
                    ForEach(Array(places.enumerated()), id: \.element.route) { i, p in
                        placeRow(p, first: i == 0, last: i == places.count - 1)
                    }
                }
            }
            if typed, let r, r.locked != true {
                if tasks.isEmpty && places.isEmpty {
                    Text(r.words.none).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("muted"))
                        .frame(maxWidth: .infinity, alignment: .center).padding(.vertical, 24)
                        .listRowBackground(Color.clear).listRowSeparator(.hidden)
                }
                if !tasks.isEmpty || !places.isEmpty { gap }
                Button { surface.commands() } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "command").foregroundColor(kit.color("muted")).accessibilityHidden(true)
                        Text(r.words.more).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("accentText"))
                        Spacer(minLength: 0)
                        Chevron()
                    }
                    .frame(minHeight: Tokens.Size.hitTarget).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("search-commands")
                .listRowInsets(EdgeInsets(top: 0, leading: Tokens.Space.pageGutter + 16, bottom: 0, trailing: Tokens.Space.pageGutter + 16))
                .listRowSeparator(.hidden)
                .listRowBackground(RowCard(first: true, last: true, indent: 0, selected: false).padding(.horizontal, Tokens.Space.pageGutter))
            }
        }
        .listStyle(.plain)
        .environment(\.defaultMinListRowHeight, 0)
        .scrollContentBackground(.hidden)
        .scrollDismissesKeyboard(.immediately)
    }

    /// The room between two cards.
    private var gap: some View {
        Color.clear.frame(height: 12)
            .listRowInsets(EdgeInsets()).listRowBackground(Color.clear).listRowSeparator(.hidden)
            .accessibilityHidden(true)
    }

    private func taskRow(_ r: ShellRowView, first: Bool, last: Bool) -> some View {
        let complete = r.actions.first { $0.id == "complete" }
        return TaskRow(
            row: ListLook.rowModel(r),
            onCheck: { ask in
                let id = ask == .complete ? "complete" : "reopen"
                if let a = r.actions.first(where: { $0.id == id }) ?? complete { surface.act(a) }
            },
            onOpen: { focused = false; surface.openRow(r) },
            onAction: { id in if let a = r.actions.first(where: { $0.id == id }) { surface.act(a) } }
        )
        .listRowInsets(EdgeInsets(top: 0, leading: Tokens.Space.pageGutter, bottom: 0, trailing: Tokens.Space.pageGutter))
        .listRowSeparator(.hidden)
        .listRowBackground(RowCard(first: first, last: last, indent: 0, selected: false).padding(.horizontal, Tokens.Space.pageGutter))
        .contextMenu {
            ForEach(r.actions, id: \.id) { a in
                Button(role: a.destructive == true ? .destructive : nil) { surface.act(a) } label: { Text(a.label) }
            }
        }
    }

    private func placeRow(_ p: ShellSearchPlace, first: Bool, last: Bool) -> some View {
        Button { surface.open(p.route) } label: {
            HStack(spacing: 12) {
                Group {
                    if p.kind == .label {
                        Image(systemName: "tag").font(.system(size: 14)).foregroundColor(ListLook.hue(p.color) ?? kit.color("muted"))
                    } else {
                        Circle().fill(ListLook.hue(p.color) ?? kit.color("muted")).frame(width: 10, height: 10)
                    }
                }
                .frame(width: 24)
                .accessibilityHidden(true)
                Text(p.name).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("text")).lineLimit(2)
                Spacer(minLength: 0)
                Chevron()
            }
            .frame(minHeight: Tokens.Size.hitTarget).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .listRowInsets(EdgeInsets(top: 0, leading: Tokens.Space.pageGutter + 16, bottom: 0, trailing: Tokens.Space.pageGutter + 16))
        .listRowSeparator(.hidden)
        .listRowBackground(RowCard(first: first, last: last, indent: 0, selected: false).padding(.horizontal, Tokens.Space.pageGutter))
    }
}
#endif
