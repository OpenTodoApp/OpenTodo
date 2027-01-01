import Foundation

/// The quick sheet for one task over a native list on a phone (native-task-sheet D1 to D3): it
/// follows the web app's `task-sheet` view while open and sends each pick back as the `task`
/// intent the view prepared, through the list it was opened from, so the list's toast and Undo
/// say what changed. It decides nothing about tasks. A web app without the view, a gone task or a
/// locked account opens the task's page instead.
@MainActor
final class TaskSheetSurface: ObservableObject {
    static let viewName = "task-sheet"
    /// How long the sheet waits for its first view before the task's page opens instead.
    static let wait: TimeInterval = 1.5

    @Published private(set) var sheet: ShellTaskSheet?
    /// Whether the sheet is on screen: from the view's first value until it closes.
    var shown: Bool { sheet != nil }
    /// The web app answered the view once in this run, or refused it: false sends taps to the page.
    private(set) var supported = true

    /// Called when the sheet opens or closes, so the frame shows its layer and hides its bar.
    var changed: () -> Void = {}

    private let later: (TimeInterval, @escaping () -> Void) -> Void
    private var channel: SurfaceChannel?
    private var sub: String?
    private var serial = 0
    /// The list the sheet was opened from: its intents and its pages.
    private var send: (ShellTaskIntent) -> Void = { _ in }
    private var openRoute: (String) -> Void = { _ in }
    private var route = ""

    init(later: @escaping (TimeInterval, @escaping () -> Void) -> Void = { t, fn in
        DispatchQueue.main.asyncAfter(deadline: .now() + t, execute: fn)
    }) {
        self.later = later
    }

    /// A sheet drawn as it is, with no channel: the kit gallery's photographs.
    convenience init(showing sheet: ShellTaskSheet) {
        self.init()
        self.sheet = sheet
    }

    func attach(_ ch: SurfaceChannel?) {
        if ch === channel { return }
        close()
        channel = ch
    }

    /// Opens the sheet for task `id` (whose page is `route`); `send` and `open` are the list's.
    /// Returns false when the page is wanted at once (the web app has no such view).
    @discardableResult
    func open(id: String, route: String, send: @escaping (ShellTaskIntent) -> Void, open: @escaping (String) -> Void) -> Bool {
        guard supported, let ch = channel, let args = try? ContractRaw(encoding: ShellTaskRef(id: id)) else { return false }
        close()
        self.send = send
        self.openRoute = open
        self.route = route
        serial += 1
        let mine = serial
        sub = ch.subscribe(Self.viewName, args: args, onFailed: { [weak self] a in
            guard let self, self.serial == mine else { return }
            self.sub = nil
            // A web app from before the sheet: every tap opens the page from now on.
            if case .failed(let code, _) = a, code == .invalid || code == nil { self.supported = false }
            self.fallBack()
        }) { [weak self] d in
            guard let self, self.serial == mine, let s = try? d.decode(ShellTaskSheet.self) else { return }
            let opening = self.sheet == nil
            self.sheet = s
            if opening { self.changed() }
        }
        if sub == nil { return false }
        // A page that does not answer in time: its own page instead.
        later(Self.wait) { [weak self] in
            guard let self, self.serial == mine, self.sub != nil, self.sheet == nil else { return }
            self.fallBack()
        }
        return true
    }

    private func fallBack() {
        let route = self.route
        let open = openRoute
        close()
        open(route)
    }

    /// Closes the sheet; the view is no longer followed.
    func close() {
        serial += 1
        if let sub { channel?.unsubscribe(sub) }
        sub = nil
        guard sheet != nil else { return }
        sheet = nil
        changed()
    }

    /// A pick: a date, a priority. One that opens a web sheet (Choose…, the project) closes this one first.
    func act(_ a: ShellRowAction) {
        if a.task.action == "sheet" { close() }
        send(a.task)
    }

    /// The title as edited: sent when it changed and is not empty.
    func rename(_ title: String) {
        guard let s = sheet, s.readOnly != true, !s.done else { return }
        let t = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty, t != s.title else { return }
        send(ShellTaskIntent(action: "rename", ids: [s.id], title: t))
    }

    /// A day tapped in the sheet's calendar (native-day-picker D2): the view's `reschedule` with
    /// that day, YYYY-MM-DD. The sheet stays open, as for the picks.
    func pick(day: String) {
        guard let s = sheet, var t = s.dayPicker?.task else { return }
        t.date = day
        send(t)
    }

    /// Open details: the task's page, as a tap opened it before.
    func details() {
        guard let s = sheet else { return }
        let open = openRoute
        close()
        if let pageWanted, pageWanted(s.id, s.route, open) { return }
        open(s.route)
    }

    /// The native task page (native-task-page D3), when the frame has one: true when it opens.
    var pageWanted: ((_ id: String, _ route: String, _ open: @escaping (String) -> Void) -> Bool)?
}

/// The native task page on a phone (native-task-page D1 to D3), opened by Open details: it follows
/// the web app's `task-page` view while open and sends each change as the `task` intent the view
/// prepared, with its own toast and Undo. A part the page does not draw opens the web task page.
/// It decides nothing about tasks. A web app without the view opens the web page instead.
@MainActor
final class TaskPageSurface: ObservableObject {
    static let viewName = "task-page"
    static let task = "task"
    /// How long Open details waits for the page before the web page opens instead.
    static let wait: TimeInterval = 1.5

    @Published private(set) var page: ShellTaskPage?
    @Published private(set) var toast: ListToast?
    var shown: Bool { page != nil }
    /// The web app answered the view once in this run, or refused it: false opens the web page.
    private(set) var supported = true
    /// Called when the page opens or closes, so the frame shows its layer and hides its bar.
    var changed: () -> Void = {}

    private let later: (TimeInterval, @escaping () -> Void) -> Void
    private var channel: SurfaceChannel?
    private var sub: String?
    private var serial = 0
    private var toasts = 0
    private var openRoute: (String) -> Void = { _ in }
    private var route = ""

    init(later: @escaping (TimeInterval, @escaping () -> Void) -> Void = { t, fn in
        DispatchQueue.main.asyncAfter(deadline: .now() + t, execute: fn)
    }) {
        self.later = later
    }

    /// A page drawn as it is, with no channel: the kit gallery's photographs.
    convenience init(showing page: ShellTaskPage) {
        self.init()
        self.page = page
    }

    func attach(_ ch: SurfaceChannel?) {
        if ch === channel { return }
        close()
        channel = ch
    }

    /// Opens the page of task `id` (whose web page is `route`); `open` opens a route in the web app.
    /// Returns false when the web page is wanted at once.
    @discardableResult
    func open(id: String, route: String, open: @escaping (String) -> Void) -> Bool {
        guard supported, let ch = channel, let args = try? ContractRaw(encoding: ShellTaskRef(id: id)) else { return false }
        close()
        openRoute = open
        self.route = route
        serial += 1
        let mine = serial
        sub = ch.subscribe(Self.viewName, args: args, onFailed: { [weak self] a in
            guard let self, self.serial == mine else { return }
            self.sub = nil
            if case .failed(let code, _) = a, code == .invalid || code == nil { self.supported = false }
            // Shown already (the task was deleted, the account locked): the page just closes.
            if self.page != nil { self.close() } else { self.fallBack() }
        }) { [weak self] d in
            guard let self, self.serial == mine, let p = try? d.decode(ShellTaskPage.self) else { return }
            let opening = self.page == nil
            self.page = p
            if opening { self.changed() }
        }
        if sub == nil { return false }
        later(Self.wait) { [weak self] in
            guard let self, self.serial == mine, self.sub != nil, self.page == nil else { return }
            self.fallBack()
        }
        return true
    }

    private func fallBack() {
        let route = self.route
        let open = openRoute
        close()
        open(route)
    }

    /// Back: the page closes; the list it was opened over is there.
    func close() {
        serial += 1
        if let sub { channel?.unsubscribe(sub) }
        sub = nil
        toast = nil
        guard page != nil else { return }
        page = nil
        changed()
    }

    /// A change the view prepared. One that opens a web sheet or page closes this one first, so the
    /// web app's sheet or page is what shows.
    func send(_ task: ShellTaskIntent) {
        guard let ch = channel, let args = try? ContractRaw(encoding: task) else { return }
        if task.action == "sheet" || task.action == "page" { close() }
        ch.intent(Self.task, args: args) { [weak self] a in
            guard let self, self.page != nil, case .data(let d) = a, let r = try? d?.decode(ShellIntentResult.self),
                  let message = r.message, !message.isEmpty else { return }
            self.toasts += 1
            self.toast = ListToast(message: message, undo: r.undo, serial: self.toasts)
        }
    }

    func act(_ a: ShellRowAction) { send(a.task) }

    /// The task's own circle.
    func toggleDone() {
        guard let p = page, p.readOnly != true else { return }
        send(ShellTaskIntent(action: p.done ? "reopen" : "complete", ids: [p.id]))
    }

    /// The title as edited: sent when it changed and is not empty.
    func rename(_ title: String) {
        guard let p = page, editable else { return }
        let t = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty, t != p.title else { return }
        send(ShellTaskIntent(action: "rename", ids: [p.id], title: t))
    }

    /// The notes as edited, when they are plain text and changed.
    func notes(_ text: String) {
        guard let p = page, editable, p.notesNative, text != p.notes else { return }
        send(ShellTaskIntent(action: "notes", ids: [p.id], notes: text))
    }

    /// Notes the page cannot edit as plain text: the web task page.
    func notesOnWeb() {
        guard let p = page else { return }
        send(ShellTaskIntent(action: "page", ids: [], route: p.route))
    }

    func addSubtask(_ title: String) {
        guard let p = page, editable else { return }
        let t = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return }
        send(ShellTaskIntent(action: "add-subtask", ids: [p.id], title: t))
    }

    /// A subtask's own page: the web page of the subtask.
    func openSubtask(_ s: ShellTaskSubtask) {
        send(ShellTaskIntent(action: "page", ids: [], route: s.route))
    }

    func undo(_ t: ListToast) {
        if let ch = channel, let token = t.undo { Undo.send(ch, token: token) }
        if toast?.serial == t.serial { toast = nil }
    }

    func toastGone(_ t: ListToast) {
        if toast?.serial == t.serial { toast = nil }
    }

    /// Whether the page offers changes: not for a task that is done or read-only.
    var editable: Bool { page.map { $0.readOnly != true && !$0.done } ?? false }
}

/// The direction of text people wrote, from its first letter, as the web app's `.user-text`
/// (`unicode-bidi: plaintext`): an English title on an Arabic page reads and aligns left to right.
/// nil when it has no letter yet (an empty field), which keeps the page's direction.
enum UserText {
    static func rightToLeft(_ text: String) -> Bool? {
        for scalar in text.unicodeScalars where scalar.properties.isAlphabetic {
            switch scalar.value {
            case 0x0590...0x08FF, 0xFB1D...0xFDFF, 0xFE70...0xFEFF, 0x10800...0x10FFF, 0x1E800...0x1EFFF: return true
            default: return false
            }
        }
        return nil
    }
}

/// The task page's notes as read, out of the editor: inline markdown only (bold, italics, code,
/// links), with lists and headings left as written. Only http and https links stay links.
enum NotesText {
    static func rendered(_ source: String) -> AttributedString {
        let options = AttributedString.MarkdownParsingOptions(
            interpretedSyntax: .inlineOnlyPreservingWhitespace, failurePolicy: .returnPartiallyParsedIfPossible)
        var text = (try? AttributedString(markdown: source, options: options)) ?? AttributedString(source)
        let other = text.runs.compactMap { run -> Range<AttributedString.Index>? in
            guard let link = run.link else { return nil }
            return ["http", "https"].contains(link.scheme?.lowercased() ?? "") ? nil : run.range
        }
        for range in other { text[range].link = nil }
        return text
    }
}

#if canImport(UIKit)
import SwiftUI

extension View {
    /// Lays out text people wrote in its own direction (`UserText`), the page's when it has none.
    func userTextDirection(_ text: String) -> some View { modifier(UserTextDirection(text: text)) }
}

private struct UserTextDirection: ViewModifier {
    let text: String
    @Environment(\.layoutDirection) private var page

    func body(content: Content) -> some View {
        content.environment(\.layoutDirection, UserText.rightToLeft(text).map { $0 ? .rightToLeft : .leftToRight } ?? page)
    }
}

/// The sheet itself (the prototype's "Foglio rapido"): the title to edit, When with its day picks
/// and Choose…, the project and the priority, and Open details. Every word comes from the view.
struct TaskSheetView: View {
    @ObservedObject var surface: TaskSheetSurface
    /// Drawn for a still picture (the kit gallery): plain views in place of the field, the
    /// scrolling chips and the menu, which an image renderer cannot draw.
    var still = false
    @Environment(\.kit) private var kit
    /// The title as typed; nil shows the view's.
    @State private var title: String?
    @FocusState private var focused: Bool
    /// Choose… opened the calendar in the sheet (native-day-picker D3).
    @State private var calendar = false

    var body: some View {
        if let s = surface.sheet {
            Sheet(onDismiss: { commit(); surface.close() }, header: { header(s) }) {
                // Taller than the screen (the largest text, a short screen): the rows scroll rather
                // than being squeezed over each other.
                if still { fields(s) } else {
                    ViewThatFits(in: .vertical) {
                        fields(s)
                        ScrollView { fields(s) }
                    }
                    // A scroll view and a colour reach into the safe area beside them: on iPhone
                    // Duo's outer display the day picks and the rule ran under the system's strip.
                    .clipped()
                }
            }
            .onChange(of: s.id) { _ in title = nil; calendar = false }
            .onChange(of: s.title) { _ in if !focused { title = nil } }
        }
    }

    /// When, the rows and Open details.
    private func fields(_ s: ShellTaskSheet) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            when(s)
            Divider().overlay(kit.color("borderSoft")).padding(.vertical, 8)
            ForEach(s.rows, id: \.id) { r in row(r) }
            Button { commit(); surface.details() } label: {
                HStack {
                    Text(s.words.details).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("accentText"))
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.forward").font(.system(size: 13, weight: .semibold)).foregroundColor(kit.color("faint"))
                }
                .frame(minHeight: Tokens.Size.hitTarget)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .padding(.horizontal, 20)
        }
        .padding(.bottom, 12)
    }

    private func commit() {
        if focused { focused = false }
        if let title { surface.rename(title) }
    }

    @ViewBuilder
    private func header(_ s: ShellTaskSheet) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            if s.readOnly == true || s.done || still {
                Text(s.title).kitFont(Tokens.TypeScale.h2).foregroundColor(kit.color(s.done ? "muted" : "textStrong"))
                    .strikethrough(s.done)
                    .lineLimit(4)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .userTextDirection(s.title)
                    .accessibilityAddTraits(.isHeader)
            } else {
                SizedField(text: title ?? s.title, step: Tokens.TypeScale.h2, lines: 4) {
                    TextField(s.words.title, text: Binding(get: { title ?? s.title }, set: { title = $0 }), axis: .vertical)
                        .kitFont(Tokens.TypeScale.h2).foregroundColor(kit.color("textStrong"))
                        .lineLimit(4)
                        .focused($focused)
                        .submitLabel(.done)
                        .onSubmit { commit() }
                        .accessibilityLabel(s.words.title)
                }
                .userTextDirection(title ?? s.title)
                if focused {
                    KitTextButton(label: s.words.done) { commit() }
                }
            }
        }
        .padding(.vertical, 8)
    }

    /// When: its words on the sheet's margin, the day picks in a row that scrolls to the edges.
    private func when(_ s: ShellTaskSheet) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(s.words.when).kitFont(Tokens.TypeScale.meta).foregroundColor(kit.color("muted"))
                Spacer(minLength: 0)
                Text(s.when).kitFont(Tokens.TypeScale.meta).foregroundColor(kit.color("text"))
            }
            .padding(.horizontal, 20)
            .accessibilityElement(children: .combine)
            if still {
                // Two to a line: a still picture has no scroll.
                let all = s.picks + (s.choose.map { [$0] } ?? [])
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(Array(stride(from: 0, to: all.count, by: 2)), id: \.self) { i in
                        HStack(spacing: 8) { ForEach(all[i..<min(i + 2, all.count)], id: \.id) { p in chip(p) } }
                    }
                }
                .padding(.horizontal, 20)
            } else if !s.picks.isEmpty || s.choose != nil {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(s.picks, id: \.id) { p in chip(p) }
                        if let c = s.choose {
                            if s.dayPicker != nil {
                                chip(c, on: calendar) { withAnimation(.easeOut(duration: 0.2)) { calendar.toggle() } }
                            } else {
                                chip(c)
                            }
                        }
                    }
                    .padding(.horizontal, 20)
                }
                if calendar, let d = s.dayPicker {
                    DayCalendar(picker: d, onPick: { playHaptic("tick"); surface.pick(day: $0) }, onMore: { commit(); surface.act(d.more) })
                        .padding(.horizontal, 12)
                        .transition(.opacity)
                }
            }
        }
    }

    private func chip(_ a: ShellRowAction, on: Bool? = nil, tap: (() -> Void)? = nil) -> some View {
        let on = on ?? (a.selected == true)
        return Button { playHaptic("tick"); if let tap { tap() } else { surface.act(a) } } label: {
            HStack(spacing: 6) {
                if let symbol = Self.symbols[a.icon ?? ""] {
                    Image(systemName: symbol).font(.system(size: 13)).foregroundColor(kit.color(on ? "onAccent" : "muted"))
                }
                Text(a.label).kitFont(Tokens.TypeScale.body).foregroundColor(kit.color(on ? "onAccent" : "textStrong")).lineLimit(1)
            }
            .padding(.horizontal, 12)
            .frame(minHeight: 36)
            .background(Capsule().fill(kit.color(on ? "accent" : "raised")))
            .overlay(Capsule().stroke(kit.color(on ? "accent" : "border"), lineWidth: 1))
            .frame(minHeight: Tokens.Size.hitTarget)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    @ViewBuilder
    private func row(_ r: ShellTaskSheetRow) -> some View {
        let line = LabelValueLine(label: {
            Text(r.label).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("muted"))
        }, value: {
            if let hue = ListLook.hue(r.color) { Circle().fill(hue).frame(width: 10, height: 10) }
            Text(r.value).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("textStrong")).lineLimit(1)
        }, chevron: r.choices != nil ? "chevron.up.chevron.down" : r.action != nil ? "chevron.forward" : nil)
        .padding(.horizontal, 20)
        .frame(minHeight: Tokens.Size.hitTarget)
        .contentShape(Rectangle())
        if let choices = r.choices, !choices.isEmpty, !still {
            Menu {
                ForEach(choices, id: \.id) { c in
                    Button { surface.act(c) } label: {
                        if c.selected == true { Label(c.label, systemImage: "checkmark") } else { Text(c.label) }
                    }
                }
            } label: { line }
            .buttonStyle(.plain)
        } else if let a = r.action, !still {
            Button { commit(); surface.act(a) } label: { line }.buttonStyle(.plain)
        } else {
            line.accessibilityElement(children: .combine)
        }
    }

    /// The SF Symbols for the view's Lucide icon names.
    static let symbols: [String: String] = [
        "calendar-check": "calendar", "sunrise": "sunrise", "calendar-range": "calendar.badge.clock",
        "calendar-x": "calendar.badge.minus", "calendar-days": "calendar.badge.plus", "flag": "flag",
    ]
}
/// The quick sheet's month calendar (native-day-picker D1 to D3): the task's day marked, the week
/// from the person's first day, a tapped day handed back as YYYY-MM-DD, and More options for the
/// web date sheet. It decides no date: the day goes to the web app as the view's `reschedule`.
struct DayCalendar: View {
    let picker: ShellDayPicker
    let onPick: (String) -> Void
    let onMore: () -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        let cal = Self.calendar(weekStart: picker.weekStart)
        VStack(alignment: .leading, spacing: 0) {
            DatePicker(picker.label, selection: Binding(
                get: { picker.day.flatMap { Self.date($0, in: cal) } ?? Date() },
                set: { onPick(Self.day($0, in: cal)) }
            ), displayedComponents: .date)
            .datePickerStyle(.graphical)
            .labelsHidden()
            .tint(kit.color("accent"))
            .environment(\.calendar, cal)
            .accessibilityLabel(picker.label)
            // As Open details: the accent's text colour, which keeps its contrast in dark.
            Button(action: onMore) {
                Text(picker.more.label).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("accentText"))
                    .frame(minHeight: Tokens.Size.hitTarget)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .padding(.horizontal, 8)
        }
    }

    /// The person's calendar with the web app's first day of the week (0 Sunday to 6 Saturday).
    static func calendar(weekStart: Int) -> Calendar {
        var c = Calendar(identifier: .gregorian)
        c.locale = .current
        c.timeZone = .current
        if (0...6).contains(weekStart) { c.firstWeekday = weekStart + 1 }
        return c
    }

    /// Noon of the day YYYY-MM-DD, so no time zone moves it to another day.
    static func date(_ day: String, in cal: Calendar) -> Date? {
        let p = day.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return nil }
        return cal.date(from: DateComponents(year: p[0], month: p[1], day: p[2], hour: 12))
    }

    static func day(_ date: Date, in cal: Calendar) -> String {
        let c = cal.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
}


/// The native task page (the prototype's "A · Pagina intera"): Back and the menu, the circle and
/// the title, the notes, When with its picks, Reminders and Repeat, Project, Priority and Labels,
/// the subtasks with their circles and a field to add one, then the rows that open the web page.
struct TaskPageView: View {
    @ObservedObject var surface: TaskPageSurface
    @Environment(\.kit) private var kit
    @State private var title: String?
    @State private var notes: String?
    @State private var newSubtask = ""
    @FocusState private var field: Field?
    /// Dynamic Type's factor for the notes as read, as `kitFont` reads it.
    @ScaledMetric(relativeTo: .body) private var scaled: CGFloat = 100

    enum Field: Hashable { case title, notes, subtask }

    var body: some View {
        if let p = surface.page {
            VStack(spacing: 0) {
                header(p)
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        top(p)
                        notesPart(p)
                        when(p)
                        group(p.words.schedule, p.schedule)
                        group(p.words.details, p.details)
                        if !p.labels.isEmpty { labels(p) }
                        subtasks(p)
                        group(nil, p.more)
                    }
                    .padding(.horizontal, Tokens.Space.pageGutter)
                    .padding(.bottom, 96)
                }
                .scrollDismissesKeyboard(.interactively)
            }
            .background(kit.color("canvas").ignoresSafeArea())
            .overlay(alignment: .bottom) {
                if let t = surface.toast {
                    UndoToast(message: t.message, undoLabel: p.words.undo, onUndo: { surface.undo(t) }, onGone: { surface.toastGone(t) })
                        .id(t.serial)
                        .frame(maxWidth: 480)
                        .padding(.horizontal, 16).padding(.bottom, 24)
                }
            }
            .onChange(of: p.id) { _ in title = nil; notes = nil; newSubtask = "" }
            .onChange(of: p.title) { _ in if field != .title { title = nil } }
            .onChange(of: p.notes) { _ in if field != .notes { notes = nil } }
            .onChange(of: field) { old in commit(leaving: old) }
            .transition(.move(edge: .trailing))
        }
    }

    private func commit(leaving: Field?) {
        switch leaving {
        case .title: if let title { surface.rename(title) }
        case .notes: if let notes { surface.notes(notes) }
        default: break
        }
    }

    private func back() {
        let was = field
        field = nil
        commit(leaving: was)
        surface.close()
    }

    private func header(_ p: ShellTaskPage) -> some View {
        PageHeader(title: "", shown: false, leading: {
            Button(action: back) {
                HStack(spacing: 4) {
                    Image(systemName: "chevron.backward").font(.system(size: 17, weight: .semibold))
                    Text(p.words.back).kitFont(Tokens.TypeScale.prose)
                }
                .foregroundColor(kit.color("accentText"))
                .frame(minHeight: Tokens.Size.hitTarget).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("task-page-back")
        }, trailing: {
            if field != nil {
                KitTextButton(label: p.words.done) { let was = field; field = nil; commit(leaving: was) }
            }
            if !p.menu.isEmpty {
                ActionsMenu(actions: p.menu, onPick: { surface.act($0) }) {
                    Image(systemName: "ellipsis").font(.system(size: 17)).foregroundColor(kit.color("muted"))
                        .frame(width: Tokens.Size.hitTarget, height: Tokens.Size.hitTarget).contentShape(Rectangle())
                }
                .accessibilityLabel(p.words.menu)
            }
        })
    }

    private func top(_ p: ShellTaskPage) -> some View {
        HStack(alignment: .top, spacing: 4) {
            PriorityCircle(priority: p.priority ?? 4, state: p.done ? .done : .open,
                           label: p.done ? p.words.reopen : p.words.complete,
                           enabled: p.readOnly != true) { _ in surface.toggleDone() }
                .frame(height: 36)
            if surface.editable {
                SizedField(text: title ?? p.title, step: Tokens.TypeScale.h1, lines: 6) {
                    TextField(p.words.title, text: Binding(get: { title ?? p.title }, set: { title = $0 }), axis: .vertical)
                        .kitFont(Tokens.TypeScale.h1).foregroundColor(kit.color("textStrong"))
                        .lineLimit(6)
                        .focused($field, equals: .title)
                        .accessibilityLabel(p.words.title)
                }
                .userTextDirection(title ?? p.title)
            } else {
                Text(p.title).kitFont(Tokens.TypeScale.h1).foregroundColor(kit.color(p.done ? "muted" : "textStrong"))
                    .strikethrough(p.done)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .userTextDirection(p.title)
                    .accessibilityAddTraits(.isHeader)
            }
        }
        .padding(.top, 4)
    }

    private func shownNotes(_ source: String) -> AttributedString {
        kit.emphasis(NotesText.rendered(source), Tokens.TypeScale.prose, scale: kit.textScale ?? scaled / 100)
    }

    @ViewBuilder
    private func notesPart(_ p: ShellTaskPage) -> some View {
        if surface.editable && p.notesNative {
            let source = notes ?? p.notes
            // Out of the editor the notes read rendered; a tap anywhere on them, a link included,
            // goes into the editor with the source.
            let reading = field != .notes && !source.isEmpty
            let shown = shownNotes(source)
            // Sized by what shows: the notes as read, or the source in the editor.
            ZStack(alignment: .topLeading) {
                SizedField(text: reading ? String(shown.characters) : source, step: Tokens.TypeScale.prose, minHeight: 66) {
                    TextField("", text: Binding(get: { notes ?? p.notes }, set: { notes = $0 }),
                              prompt: Text(p.words.notes).foregroundColor(kit.color("faint")), axis: .vertical)
                        .kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("text"))
                        .focused($field, equals: .notes)
                        .accessibilityLabel(p.words.notes)
                        .opacity(reading ? 0 : 1)
                        .allowsHitTesting(!reading)
                        .accessibilityHidden(reading)
                }
                if reading { Text(shown).kitFont(Tokens.TypeScale.prose).hidden() }
            }
            .overlay(alignment: .topLeading) {
                if reading {
                    Text(shown).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("text")).tint(kit.color("accentText"))
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                        .contentShape(Rectangle())
                        .onTapGesture { field = .notes }
                        .environment(\.openURL, OpenURLAction { _ in field = .notes; return .handled })
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(p.words.notes)
                        .accessibilityValue(Text(shown))
                        .accessibilityAddTraits(.isButton)
                        .accessibilityAction { field = .notes }
                        .accessibilityIdentifier("task-notes")
                }
            }
            .userTextDirection(source)
            .padding(.vertical, 8)
        } else if !p.notes.isEmpty {
            Button { surface.notesOnWeb() } label: {
                Text(shownNotes(p.notes)).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("text"))
                    .tint(kit.color("accentText"))
                    .lineLimit(8).multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .buttonStyle(.plain)
            .userTextDirection(p.notes)
            .environment(\.openURL, OpenURLAction { _ in surface.notesOnWeb(); return .handled })
            .accessibilityLabel(p.words.notes)
        }
    }

    @ViewBuilder
    private func when(_ p: ShellTaskPage) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(p.words.when).kitFont(Tokens.TypeScale.meta).foregroundColor(kit.color("muted"))
                Spacer(minLength: 0)
                Text(p.when).kitFont(Tokens.TypeScale.meta).foregroundColor(kit.color("text"))
            }
            .accessibilityElement(children: .combine)
            if !p.picks.isEmpty || p.choose != nil {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(p.picks, id: \.id) { a in chip(a) }
                        if let c = p.choose { chip(c) }
                    }
                }
            }
        }
    }

    private func chip(_ a: ShellRowAction) -> some View {
        let on = a.selected == true
        return Button { playHaptic("tick"); surface.act(a) } label: {
            HStack(spacing: 6) {
                if let symbol = TaskSheetView.symbols[a.icon ?? ""] {
                    Image(systemName: symbol).font(.system(size: 13)).foregroundColor(kit.color(on ? "onAccent" : "muted"))
                }
                Text(a.label).kitFont(Tokens.TypeScale.body).foregroundColor(kit.color(on ? "onAccent" : "textStrong")).lineLimit(1)
            }
            .padding(.horizontal, 12)
            .frame(minHeight: 36)
            .background(Capsule().fill(kit.color(on ? "accent" : "raised")))
            .overlay(Capsule().stroke(kit.color(on ? "accent" : "border"), lineWidth: 1))
            .frame(minHeight: Tokens.Size.hitTarget)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    /// A card of rows under its heading (nil: no heading).
    @ViewBuilder
    private func group(_ heading: String?, _ rows: [ShellTaskSheetRow]) -> some View {
        if !rows.isEmpty {
            VStack(alignment: .leading, spacing: 6) {
                if let heading { Text(heading).kitFont(Tokens.TypeScale.h3).foregroundColor(kit.color("muted")).accessibilityAddTraits(.isHeader) }
                VStack(spacing: 0) {
                    ForEach(Array(rows.enumerated()), id: \.element.id) { i, r in
                        if i > 0 { Divider().overlay(kit.color("borderSoft")).padding(.leading, 14) }
                        row(r)
                    }
                }
                .background(RoundedRectangle(cornerRadius: Tokens.Radius.surface).fill(kit.color("surface")))
                .overlay(RoundedRectangle(cornerRadius: Tokens.Radius.surface).stroke(kit.color("borderSoft"), lineWidth: 1))
            }
        }
    }

    @ViewBuilder
    private func row(_ r: ShellTaskSheetRow) -> some View {
        let line = LabelValueLine(label: {
            Text(r.label).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("textStrong"))
        }, value: {
            if let hue = ListLook.hue(r.color) { Circle().fill(hue).frame(width: 10, height: 10) }
            Text(r.value).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("muted")).lineLimit(1)
        }, chevron: r.choices != nil ? "chevron.up.chevron.down" : r.action != nil ? "chevron.forward" : nil)
        .padding(.horizontal, 14)
        .frame(minHeight: Tokens.Size.hitTarget)
        .contentShape(Rectangle())
        if let choices = r.choices, !choices.isEmpty {
            Menu {
                ForEach(choices, id: \.id) { c in
                    Button { surface.act(c) } label: {
                        if c.selected == true { Label(c.label, systemImage: "checkmark") } else { Text(c.label) }
                    }
                }
            } label: { line }
            .buttonStyle(.plain)
        } else if let a = r.action {
            Button { surface.act(a) } label: { line }.buttonStyle(.plain)
        } else {
            line.accessibilityElement(children: .combine)
        }
    }

    private func labels(_ p: ShellTaskPage) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(p.labels, id: \.name) { l in
                    HStack(spacing: 4) {
                        Circle().fill(ListLook.hue(l.color) ?? kit.color("faint")).frame(width: 8, height: 8)
                        Text(l.name).kitFont(Tokens.TypeScale.body).foregroundColor(kit.color("text"))
                    }
                    .padding(.horizontal, 10).frame(minHeight: 28)
                    .background(Capsule().fill(kit.color("raised")))
                }
            }
        }
    }

    private func subtasks(_ p: ShellTaskPage) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(p.words.subtasks).kitFont(Tokens.TypeScale.h3).foregroundColor(kit.color("muted")).accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                if let progress = p.words.progress { Text(progress).kitFont(Tokens.TypeScale.meta).foregroundColor(kit.color("muted")) }
            }
            VStack(spacing: 0) {
                ForEach(p.subtasks, id: \.id) { s in
                    HStack(spacing: 0) {
                        PriorityCircle(priority: 4, state: s.done ? .done : .open,
                                       label: s.done ? p.words.reopen : p.words.complete,
                                       enabled: s.toggle != nil) { _ in if let t = s.toggle { surface.send(t) } }
                        Button { surface.openSubtask(s) } label: {
                            Text(s.title).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color(s.done ? "muted" : "textStrong"))
                                .strikethrough(s.done).lineLimit(2)
                                .frame(maxWidth: .infinity, minHeight: Tokens.Size.hitTarget, alignment: .leading)
                                .userTextDirection(s.title)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(.trailing, 14)
                }
                if surface.editable {
                    HStack(spacing: 10) {
                        Image(systemName: "plus").font(.system(size: 15)).foregroundColor(kit.color("muted")).frame(width: 48)
                        TextField(p.words.addSubtask, text: $newSubtask)
                            .kitFont(Tokens.TypeScale.prose)
                            .focused($field, equals: .subtask)
                            .submitLabel(.done)
                            .onSubmit { surface.addSubtask(newSubtask); newSubtask = "" }
                    }
                    .frame(minHeight: Tokens.Size.hitTarget)
                }
            }
            .background(RoundedRectangle(cornerRadius: Tokens.Radius.surface).fill(kit.color("surface")))
            .overlay(RoundedRectangle(cornerRadius: Tokens.Radius.surface).stroke(kit.color("borderSoft"), lineWidth: 1))
        }
    }
}

/// A multi-line field sized by its text, never by the room a layout offers (rented-Mac defect tour,
/// #9 and #14): an `axis: .vertical` field took every line it could while the quick sheet grew or a
/// row's menu was open, which left a blank band under the title and moved the task page. A hidden
/// copy of the text gives the height; the field draws over it.
struct SizedField<Field: View>: View {
    let text: String
    let step: TypeStep
    var lines: Int?
    var minHeight: CGFloat = 0
    @ViewBuilder let field: () -> Field

    var body: some View {
        // A trailing line break still takes its line, as it does in the field.
        Text(text.isEmpty || text.hasSuffix("\n") ? text + " " : text)
            .kitFont(step)
            .lineLimit(lines)
            .frame(maxWidth: .infinity, minHeight: minHeight, alignment: .topLeading)
            .hidden()
            .overlay(alignment: .topLeading) { field() }
    }
}
#endif

/// A row's label and its value: side by side, the value at the trailing edge; at the accessibility
/// text sizes the label above its value, so neither breaks inside a word ("Remind / er").
struct LabelValueLine<Label: View, Value: View>: View {
    @ViewBuilder let label: () -> Label
    @ViewBuilder let value: () -> Value
    let chevron: String?
    @Environment(\.dynamicTypeSize) private var size
    @Environment(\.kit) private var kit

    var body: some View {
        if size.isAccessibilitySize {
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    label()
                    HStack(spacing: 10) { value() }
                }
                Spacer(minLength: 0)
                mark
            }
            .padding(.vertical, 6)
        } else {
            HStack(spacing: 10) {
                label()
                Spacer(minLength: 8)
                value()
                mark
            }
        }
    }

    @ViewBuilder private var mark: some View {
        if let chevron {
            Image(systemName: chevron).font(.system(size: 12, weight: .semibold)).foregroundColor(kit.color("faint"))
        }
    }
}
