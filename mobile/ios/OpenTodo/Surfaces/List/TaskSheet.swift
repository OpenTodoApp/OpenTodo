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
        open(s.route)
    }
}

#if canImport(UIKit)
import SwiftUI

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
                VStack(alignment: .leading, spacing: 0) {
                    when(s)
                    Divider().overlay(kit.color("borderSoft")).padding(.vertical, 8)
                    ForEach(s.rows, id: \.id) { r in row(r) }
                    Button { commit(); surface.details() } label: {
                        HStack {
                            Text(s.words.details).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("accentText"))
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundColor(kit.color("faint"))
                        }
                        .frame(minHeight: Tokens.Size.hitTarget)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .padding(.horizontal, 20)
                }
                .padding(.bottom, 12)
            }
            .onChange(of: s.id) { _ in title = nil; calendar = false }
            .onChange(of: s.title) { _ in if !focused { title = nil } }
        }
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
                    .accessibilityAddTraits(.isHeader)
            } else {
                TextField(s.words.title, text: Binding(get: { title ?? s.title }, set: { title = $0 }), axis: .vertical)
                    .kitFont(Tokens.TypeScale.h2).foregroundColor(kit.color("textStrong"))
                    .lineLimit(1...4)
                    .focused($focused)
                    .submitLabel(.done)
                    .onSubmit { commit() }
                    .accessibilityLabel(s.words.title)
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
        let line = HStack(spacing: 10) {
            Text(r.label).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("muted"))
            Spacer(minLength: 8)
            if let hue = ListLook.hue(r.color) { Circle().fill(hue).frame(width: 10, height: 10) }
            Text(r.value).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("textStrong")).lineLimit(1)
            if r.action != nil || r.choices != nil {
                Image(systemName: r.choices != nil ? "chevron.up.chevron.down" : "chevron.right")
                    .font(.system(size: 12, weight: .semibold)).foregroundColor(kit.color("faint"))
            }
        }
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

#endif
