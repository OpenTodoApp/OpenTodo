import Foundation

/// The native quick-add sheet's state and its way to the web app (native-quick-add D1 to D5, the
/// Android `QuickAddSurface` in Swift; native-quick-add-ios D1). The line is the person's and
/// never waits; the web app reads it on each edit (the `quick-add` view, asked at most every
/// `throttle`) and answers with the tint, the chips and the tools' options, each saying what to
/// put where. Adding is the `quick-add` intent. Nothing here knows what a token means.
///
/// Offsets are UTF-16 code units, as the web app counts them.
@MainActor
final class QuickAddSurface: ObservableObject {
    static let viewName = "quick-add"
    static let intentName = "quick-add"
    /// The web app reads the line at most this often while the person types.
    static let throttle: TimeInterval = 0.03

    @Published private(set) var shown = false
    /// The list the sheet was opened over: its defaults and its project go to the web app.
    private(set) var route = "/"
    /// The section whose "+" opened the sheet: each task added goes in it.
    private(set) var section: String?
    @Published private(set) var text = ""
    /// The caret, in UTF-16 code units.
    private(set) var caret = 0
    /// The parts of the line the person kept as words, where they stand in the line now.
    private(set) var dismissed: [ShellQuickAddRange] = []
    /// The last preview drawn, and the line it was for.
    @Published private(set) var preview: ShellQuickAddPreview?
    private var previewText = ""
    /// The preview's tint as the line stands now: the edits since it came move it with the words.
    @Published private(set) var spans: [ShellQuickAddSpan] = []
    /// The tool whose options are open over the sheet.
    @Published private(set) var tool: ShellQuickAddTool?
    @Published private(set) var toast: ListToast?
    /// Bumped when the line is set from outside the field (a tool, a date, a send): the field takes the text and caret.
    @Published private(set) var serial = 0

    /// Whether the line is kept when the sheet closes; false for an encrypted account (D5).
    var keepDraft = true
    /// Called when the sheet opens or closes, so the frame shows its layer and hides its bar.
    var changed: () -> Void = {}
    /// The web sheet is wanted instead: a locked account, or a web app without the view.
    var fallback: () -> Void = {}

    private let later: (TimeInterval, @escaping () -> Void) -> Void
    private let now: () -> TimeInterval
    private var channel: SurfaceChannel?
    private var asked = 0
    private var drawn = 0
    private var lastAsk = -Double.greatestFiniteMagnitude
    private var waiting = false
    private var toasts = 0

    init(later: @escaping (TimeInterval, @escaping () -> Void) -> Void = { s, f in DispatchQueue.main.asyncAfter(deadline: .now() + s, execute: f) },
         now: @escaping () -> TimeInterval = { ProcessInfo.processInfo.systemUptime }) {
        self.later = later
        self.now = now
    }

    func attach(_ ch: SurfaceChannel?) {
        if ch === channel { return }
        channel = ch
        preview = nil
        spans = []
    }

    /// Opens over `route` (for `section`, from its "+"), with the line kept from last time, and asks for its preview.
    func open(route: String, section: String? = nil) {
        self.route = route
        self.section = section
        shown = true
        changed()
        ask()
    }

    func close() {
        guard shown else { return }
        shown = false
        tool = nil
        toast = nil
        if !keepDraft { clear() }
        changed()
    }

    /// A lock or a sign-out: the line goes, and the sheet with it.
    func forget() {
        clear()
        close()
    }

    /// The words, the dates and the tools before the first open: the sheet draws them at once.
    func warm() {
        if preview == nil { ask() }
    }

    /// The field changed: the dismissed parts and the tint move with the words, and the web app reads the new line.
    func edit(text new: String, caret: Int) {
        let before = text
        self.caret = caret
        guard new != before else { return }
        text = new
        dismissed = Self.remap(dismissed, from: before, to: new)
        let moved = Self.remap(spans, from: before, to: new)
        if moved != spans { spans = moved }
        schedule()
    }

    /// The caret moved without an edit (it goes with the next query).
    func moved(caret: Int) { self.caret = caret }

    private func schedule() {
        guard !waiting else { return }
        waiting = true
        later(max(0, lastAsk + Self.throttle - now())) { [weak self] in
            guard let self else { return }
            self.waiting = false
            self.ask()
        }
    }

    private func currentLine() -> ShellQuickAddLine {
        ShellQuickAddLine(text: text, caret: caret, route: route, dismissed: dismissed.isEmpty ? nil : dismissed, section: section)
    }

    private func ask() {
        guard let ch = channel, let args = try? ContractRaw(encoding: currentLine()) else { return }
        lastAsk = now()
        asked += 1
        let id = asked
        let asking = text
        ch.query(Self.viewName, args: args) { [weak self] a in self?.answered(id, asking, a) }
    }

    private func answered(_ id: Int, _ asked: String, _ a: SurfaceChannel.Answer) {
        // An answer to an older line than the one drawn is dropped.
        guard id >= drawn else { return }
        switch a {
        case .data(let d):
            guard let p = try? d?.decode(ShellQuickAddPreview.self) else { return }
            drawn = id
            if p.locked { return giveWay() }
            previewText = asked
            // The same answer again (a caret move, a word typed after the last chip) draws nothing.
            if p != preview { preview = p }
            let moved = Self.remap(p.spans, from: asked, to: text)
            if moved != spans { spans = moved }
        case .failed:
            // No view on this web app (an older server): the web sheet does it all.
            if preview == nil { giveWay() }
        }
    }

    private func giveWay() {
        guard shown else { return }
        close()
        fallback()
    }

    /// The chip's parts stay words: the next preview leaves them in the title.
    func dismiss(_ chip: ShellQuickAddChip) {
        let kept = Self.remap(chip.spans, from: previewText, to: text)
        guard !kept.isEmpty else { return }
        for k in kept where !dismissed.contains(k) { dismissed.append(k) }
        spans = spans.filter { s in !kept.contains { $0.start == s.start && $0.end == s.end } }
        ask()
    }

    func openTool(_ t: ShellQuickAddTool) { tool = t }

    func closeTool() { tool = nil }

    /// An option: its token in place of the tool's range, or the whole line it gives.
    func pick(_ o: ShellQuickAddOption) {
        if let t = tool, let insert = o.insert {
            let u = Array(text.utf16)
            let at = t.range.flatMap { Self.remap([$0], from: previewText, to: text).first }
                ?? ShellQuickAddRange(start: u.count, end: u.count)
            let start = min(max(at.start, 0), u.count)
            let end = min(max(at.end, start), u.count)
            let ins = Array(insert.utf16)
            set(Self.string(Array(u[..<start]) + ins + Array(u[end...])), caret: start + ins.count)
        }
        if let l = o.line { set(l, caret: o.caret ?? l.utf16.count) }
        tool = nil
    }

    /// A dashed date: the line with its words.
    func date(_ o: ShellQuickAddOption) { pick(o) }

    private func set(_ new: String, caret: Int) {
        edit(text: new, caret: min(max(caret, 0), new.utf16.count))
        serial += 1
    }

    private func clear() {
        text = ""
        caret = 0
        dismissed = []
        spans = []
        serial += 1
    }

    var canSend: Bool { !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    /// Adds the line (or each pasted line); the field empties at once and gets the line back if the add fails.
    func send() {
        guard let ch = channel, canSend else { return }
        let line = currentLine()
        let kept = (text, caret, dismissed)
        let lines = text.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        clear()
        ask()
        guard let args = try? ContractRaw(encoding: ShellQuickAdd(line: line, lines: lines.count > 1 ? lines : nil, open: nil)) else { return }
        ch.intent(Self.intentName, args: args) { [weak self] a in
            guard let self else { return }
            switch a {
            case .data(let d):
                guard let r = try? d?.decode(ShellIntentResult.self), let message = r.message, !message.isEmpty else { return }
                self.toasts += 1
                self.toast = ListToast(message: message, undo: r.undo, serial: self.toasts)
            case .failed(let code, _):
                if self.text.isEmpty {
                    self.text = kept.0
                    self.caret = kept.1
                    self.dismissed = kept.2
                    self.serial += 1
                    self.ask()
                }
                if code == .locked { self.giveWay() }
            }
        }
    }

    /// More options: the web sheet opens with the line for notes, voice and files.
    func more() {
        guard let ch = channel else { return }
        let line = currentLine()
        clear()
        close()
        guard let args = try? ContractRaw(encoding: ShellQuickAdd(line: line, lines: nil, open: true)) else { return }
        ch.intent(Self.intentName, args: args) { _ in }
    }

    func undo(_ t: ListToast) {
        guard let ch = channel else { return }
        if let token = t.undo { Undo.send(ch, token: token) }
        if toast?.serial == t.serial { toast = nil }
    }

    func toastGone(_ t: ListToast) {
        if toast?.serial == t.serial { toast = nil }
    }

    // MARK: - Moving ranges with an edit

    /// `ranges` of `from`, where they stand in `to`: before the edit they stay, after it they
    /// move by its length, and one the edit touched is gone.
    static func remap(_ ranges: [ShellQuickAddRange], from: String, to: String) -> [ShellQuickAddRange] {
        moved(ranges, from, to, { ($0.start, $0.end) }) { r, s, e in var r = r; r.start = s; r.end = e; return r }
    }

    static func remap(_ spans: [ShellQuickAddSpan], from: String, to: String) -> [ShellQuickAddSpan] {
        moved(spans, from, to, { ($0.start, $0.end) }) { r, s, e in var r = r; r.start = s; r.end = e; return r }
    }

    private static func moved<T>(_ items: [T], _ from: String, _ to: String, _ bounds: (T) -> (Int, Int), _ at: (T, Int, Int) -> T) -> [T] {
        let a = Array(from.utf16), b = Array(to.utf16)
        if a == b { return items.filter { bounds($0).1 <= b.count } }
        let shorter = min(a.count, b.count)
        var p = 0
        while p < shorter && a[p] == b[p] { p += 1 }
        var s = 0
        while s < shorter - p && a[a.count - 1 - s] == b[b.count - 1 - s] { s += 1 }
        let oldEnd = a.count - s
        let delta = b.count - a.count
        return items.compactMap {
            let (start, end) = bounds($0)
            if end <= p { return $0 }
            if start >= oldEnd { return at($0, start + delta, end + delta) }
            return nil
        }
    }

    private static func string(_ u: [UInt16]) -> String { String(decoding: u, as: UTF16.self) }
}
