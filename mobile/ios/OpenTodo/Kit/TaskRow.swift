import Foundation

/// A fact on the row's second line: a time, a project, a date (`PhoneRowFact`). `tone` is
/// `danger` or `accent`; `mark` a role drawn as a dot before it (a project's colour).
struct RowFact: Equatable {
    let id: String
    let text: String
    var tone: String?
    var mark: String?
}

/// An action the row offers to VoiceOver (and later to swipes and its menu): the web app's id and label.
struct RowAction: Equatable {
    let id: String
    let label: String
}

/// A task row as the web app hands it over (native-kit D4): its words, its check, its facts and
/// its accessible name all come from the view. The kit decides only how they look. The same as
/// the Android app's `RowModel`.
struct RowModel: Equatable, Identifiable {
    let id: String
    let title: String
    let priority: Int
    var done = false
    /// Closed as Won't do (wont-do D4): faint like done, without the strike.
    var wontDo = false
    /// A step waiting in sequence (project-flow-modes D6): the title muted, its first fact "After <step>".
    var waiting = false
    var facts: [RowFact] = []
    /// The name VoiceOver reads for the row, as the web app words it; the title when nil.
    var accessibleName: String?
    /// The check's action name ("Complete task", "Reopen task").
    let checkLabel: String
    var actions: [RowAction] = []
    /// The person may not change the task: the check is off.
    var readOnly = false
    /// The list's rows are Detailed (native-row-details D2): every fact, over more lines.
    var detailed = false
    /// Show full task titles is on (full-task-titles): the title takes as many lines as it needs.
    var fullTitle = false
    /// The plain-text start of the task's notes, under the title in a Detailed row.
    var notes: String?
}

enum RowLook {
    /// The row shows at most this many facts (`MAX_ROW_FACTS`).
    static let maxFacts = 4

    static func facts(_ row: RowModel) -> [RowFact] { Array(row.facts.prefix(maxFacts)) }

    /// The facts' lines: one line of at most four, or in a Detailed row every fact, four to a line.
    static func factLines(_ row: RowModel) -> [[RowFact]] {
        guard row.detailed else { let f = facts(row); return f.isEmpty ? [] : [f] }
        return stride(from: 0, to: row.facts.count, by: maxFacts).map { Array(row.facts[$0..<min($0 + maxFacts, row.facts.count)]) }
    }

    /// The title's role: faint and struck through when done, muted while it waits in sequence, strong otherwise.
    static func titleRole(_ row: RowModel) -> String { row.done ? "faint" : row.waiting ? "muted" : "textStrong" }

    /// A fact's role by its tone.
    static func factRole(_ fact: RowFact) -> String {
        switch fact.tone {
        case "danger": return "danger"
        case "accent": return "accent"
        default: return "muted"
        }
    }

    /// The row's minimum height by density (phone-row-density): 48, or 44 in compact.
    static func minHeight(_ density: ShellDensity) -> Double {
        density == .compact ? Tokens.Size.phoneRowCompact : Tokens.Size.phoneRow
    }

    static func check(_ row: RowModel, pending: Bool = false) -> CheckState {
        pending ? .pending : row.done ? .done : .open
    }
}

#if canImport(UIKit)
import SwiftUI

/// The phone's task row (`PhoneRow`): the check in a 48 pt target, the title on up to two lines
/// and one quiet line of at most four facts; a Detailed row (native-row-details) adds two lines of
/// its notes and shows every fact, four to a line. A tap opens the task; the press shows the `selected`
/// fill (inside a scroll view SwiftUI holds it back until the touch is not a scroll). VoiceOver
/// reads the web app's name and gets its actions.
struct TaskRow: View {
    let row: RowModel
    var pending = false
    let onCheck: (Check.Ask) -> Void
    let onOpen: () -> Void
    var onAction: (String) -> Void = { _ in }
    /// A control at the row's end (a parent's fold).
    var trailing: AnyView?
    /// While its list selects (native-list-select): whether the row is ticked. Its mark stands in
    /// for the check, and the row's tap ticks it (`onOpen`). Nil: the list does not select.
    var ticked: Bool?
    @Environment(\.kit) private var kit

    var body: some View {
        HStack(spacing: 0) {
            if let ticked {
                SelectMark(ticked: ticked)
            } else {
                PriorityCircle(priority: row.priority, state: RowLook.check(row, pending: pending), label: row.checkLabel, enabled: !row.readOnly, wontDo: row.wontDo, onAsk: onCheck)
            }
            Button(action: onOpen) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.title).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color(RowLook.titleRole(row)))
                        .strikethrough(row.done && !row.wontDo).lineLimit(row.fullTitle ? nil : 2).frame(maxWidth: .infinity, alignment: .leading)
                        .userTextDirection(row.title)
                    if let notes = row.notes, row.detailed {
                        Text(notes).kitFont(Tokens.TypeScale.meta).foregroundColor(kit.color("muted"))
                            .lineLimit(2).frame(maxWidth: .infinity, alignment: .leading)
                            .userTextDirection(notes)
                    }
                    ForEach(Array(RowLook.factLines(row).enumerated()), id: \.offset) { _, facts in
                        HStack(spacing: 8) {
                            ForEach(facts, id: \.id) { f in
                                HStack(spacing: 4) {
                                    if let mark = f.mark { Circle().fill(kit.color(mark)).frame(width: 8, height: 8) }
                                    Text(f.text).kitFont(Tokens.TypeScale.meta).foregroundColor(kit.color(RowLook.factRole(f))).lineLimit(1)
                                }
                                .layoutPriority(f.id == "project" || f.id == "labels" || facts.count == 1 ? 0 : 1)
                            }
                        }
                    }
                }
                .padding(.vertical, 8).padding(.trailing, 16)
                .frame(maxHeight: .infinity)
                .contentShape(Rectangle())
            }
            .buttonStyle(RowPress(color: kit.color("selected")))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(row.accessibleName ?? row.title)
            .accessibilityAddTraits(ticked == true ? AccessibilityTraits([.isButton, .isSelected]) : AccessibilityTraits.isButton)
            .modifier(RowActions(actions: ticked == nil ? row.actions : [], onAction: onAction))
            if let trailing { trailing }
        }
        .frame(minHeight: RowLook.minHeight(kit.density))
        .fixedSize(horizontal: false, vertical: true)
    }
}

/// The `selected` fill while pressed.
private struct RowPress: ButtonStyle {
    let color: Color

    func makeBody(configuration: Configuration) -> some View {
        configuration.label.background(configuration.isPressed ? color : Color.clear)
    }
}

/// The row's actions as VoiceOver custom actions.
private struct RowActions: ViewModifier {
    let actions: [RowAction]
    let onAction: (String) -> Void

    func body(content: Content) -> some View {
        actions.reduce(AnyView(content)) { view, a in AnyView(view.accessibilityAction(named: Text(a.label)) { onAction(a.id) }) }
    }
}
#endif
