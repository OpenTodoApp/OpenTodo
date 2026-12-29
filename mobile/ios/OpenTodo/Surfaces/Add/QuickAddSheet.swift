#if canImport(UIKit)
import SwiftUI
import UIKit

/// The native quick-add sheet (native-quick-add-ios D2, D3; the Android `QuickAddSheet`): the line
/// with its recognised words tinted, the chips with their ×, the misses, the dashed dates and
/// placeholders, the tool row and send. Every word, chip and option comes from the web app's preview.
struct QuickAddSheet: View {
    @ObservedObject var surface: QuickAddSurface
    @Environment(\.kit) private var kit

    var body: some View {
        if surface.shown {
            GeometryReader { g in
            let dialog = Self.dialogWidth(g.size.width) != nil
            ZStack(alignment: .bottom) {
                // From 600 pt a centred dialog 560 pt wide (native-tablet-ios D5); below, a sheet.
                Sheet(onDismiss: { surface.close() }, dialogWidth: Self.dialogWidth(g.size.width), header: { EmptyView() }) {
                    VStack(spacing: 0) {
                        if let t = surface.toast {
                            // Each add's toast has its own time: the same "Added" twice is two toasts.
                            UndoToast(message: t.message, undoLabel: surface.preview?.words.undo ?? "",
                                      onUndo: { surface.undo(t) }, onGone: { surface.toastGone(t) })
                                .id(t.serial)
                                .frame(maxWidth: 480)
                                .padding(.horizontal, 12).padding(.vertical, 4)
                        }
                        // The dialog has room: the line and the chips on one margin, as the web dialog.
                        field.padding(.top, dialog ? 8 : 0).padding(.horizontal, dialog ? 4 : 0)
                        QuickAddChips(surface: surface, gutter: dialog ? 20 : 12)
                        QuickAddTools(surface: surface).padding(.bottom, dialog ? 4 : 0)
                    }
                }
                if let t = surface.tool {
                    QuickAddToolSheet(tool: t, onDismiss: { surface.closeTool() }, onPick: { surface.pick($0) })
                }
            }
            }
        }
    }

    /// The dialog's width in a window `width` wide: 560 pt from 600 pt (D5), else the sheet.
    static func dialogWidth(_ width: CGFloat) -> Double? { width >= TabletLayout.from ? 560 : nil }

    private var field: some View {
        let placeholder = surface.preview?.words.placeholder ?? ""
        return ZStack(alignment: .topLeading) {
            if surface.text.isEmpty {
                Text(placeholder).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("faint"))
                    .accessibilityHidden(true)
            }
            TintField(surface: surface, text: surface.text, serial: surface.serial, spans: surface.spans,
                      placeholder: placeholder, kit: kit)
        }
        .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 8)
    }
}

/// The line in a `UITextView` (D2): SwiftUI's field cannot tint ranges of its text. The tint is
/// set on the text storage, so the caret and the keyboard's state stay as they are.
struct TintField: UIViewRepresentable {
    let surface: QuickAddSurface
    let text: String
    let serial: Int
    let spans: [ShellQuickAddSpan]
    let placeholder: String
    let kit: KitValues
    @Environment(\.dynamicTypeSize) private var typeSize

    /// The field grows to this many lines, then scrolls.
    static let maxLines: CGFloat = 6
    /// The soft step's strength over the canvas, light and dark (QuickAddTint's `--hue-soft`).
    static let light = 0.16
    static let dark = 0.30

    func makeCoordinator() -> Coordinator { Coordinator(surface) }

    func makeUIView(context: Context) -> UITextView {
        let v = UITextView()
        v.backgroundColor = .clear
        v.textContainerInset = .zero
        v.textContainer.lineFragmentPadding = 0
        v.isScrollEnabled = false
        v.returnKeyType = .send
        v.autocapitalizationType = .sentences
        v.enablesReturnKeyAutomatically = true
        v.delegate = context.coordinator
        v.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        v.text = text
        context.coordinator.serial = serial
        // The sheet rises with the keyboard: the field asks for it as it appears.
        DispatchQueue.main.async { v.becomeFirstResponder() }
        return v
    }

    func updateUIView(_ v: UITextView, context: Context) {
        let c = context.coordinator
        let font = Self.font(kit, typeSize)
        let color = UIColor(kit.color("textStrong"))
        v.typingAttributes = [.font: font, .foregroundColor: color]
        v.tintColor = UIColor(kit.color("accent"))
        v.accessibilityLabel = text.isEmpty ? placeholder : nil
        // A line set from outside the field (a tool, a date, a send) replaces what is typed.
        if c.serial != serial {
            c.serial = serial
            if v.text != text { v.text = text }
            let caret = min(surface.caret, (v.text as NSString).length)
            v.selectedRange = NSRange(location: caret, length: 0)
        }
        // While a word is being composed (marked text) the keyboard owns the attributes.
        guard v.markedTextRange == nil else { return }
        let storage = v.textStorage
        let all = NSRange(location: 0, length: storage.length)
        storage.beginEditing()
        storage.setAttributes([.font: font, .foregroundColor: color], range: all)
        let fallback = UIColor(kit.color("accentSoft"))
        let strength = kit.dark ? Self.dark : Self.light
        for s in spans where s.start >= 0 && s.start < s.end && s.end <= storage.length {
            let tint = ListLook.hue(s.color).map { UIColor($0).withAlphaComponent(strength) } ?? fallback
            storage.addAttribute(.backgroundColor, value: tint, range: NSRange(location: s.start, length: s.end - s.start))
        }
        storage.endEditing()
    }

    func sizeThatFits(_ proposal: ProposedViewSize, uiView v: UITextView, context: Context) -> CGSize? {
        let width = proposal.width ?? 320
        let line = Self.font(kit, typeSize).lineHeight
        let fits = v.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height
        let cap = line * Self.maxLines
        let scrolls = fits > cap
        if v.isScrollEnabled != scrolls { DispatchQueue.main.async { v.isScrollEnabled = scrolls } }
        return CGSize(width: width, height: max(line, min(fits, cap)))
    }

    /// The prose step in the theme's face, scaled with Dynamic Type or the app's own text size.
    static func font(_ kit: KitValues, _ size: DynamicTypeSize) -> UIFont {
        let step = Tokens.TypeScale.prose
        let base: UIFont
        switch kit.typeface {
        case .inter: base = KitValues.inter(size: step.size, weight: step.weight) as UIFont
        case .serif: base = UIFont.systemFont(ofSize: step.size).fontDescriptor.withDesign(.serif).map { UIFont(descriptor: $0, size: step.size) } ?? .systemFont(ofSize: step.size)
        case .mono: base = .monospacedSystemFont(ofSize: step.size, weight: .regular)
        case .system: base = .systemFont(ofSize: step.size)
        }
        if let scale = kit.textScale { return base.withSize(step.size * scale) }
        let traits = UITraitCollection(preferredContentSizeCategory: UIContentSizeCategory(size))
        return UIFontMetrics(forTextStyle: .body).scaledFont(for: base, compatibleWith: traits)
    }

    @MainActor
    final class Coordinator: NSObject, UITextViewDelegate {
        let surface: QuickAddSurface
        var serial = -1
        init(_ s: QuickAddSurface) { surface = s }

        func textView(_ v: UITextView, shouldChangeTextIn range: NSRange, replacementText text: String) -> Bool {
            // Return sends, as the keyboard's Send; pasted lines keep their breaks.
            guard text == "\n" else { return true }
            surface.send()
            return false
        }

        func textViewDidChange(_ v: UITextView) {
            surface.edit(text: v.text, caret: v.selectedRange.location + v.selectedRange.length)
        }

        func textViewDidChangeSelection(_ v: UITextView) {
            surface.moved(caret: v.selectedRange.location + v.selectedRange.length)
        }
    }
}

/// The chips, the misses, the dashed dates and the placeholders; one row that scrolls sideways.
struct QuickAddChips: View {
    @ObservedObject var surface: QuickAddSurface
    var gutter: CGFloat = 12
    @Environment(\.kit) private var kit

    var body: some View {
        if let p = surface.preview, p.parsing, !(p.chips.isEmpty && p.unmatched.isEmpty && p.dates.isEmpty && (p.placeholders ?? []).isEmpty) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(p.chips, id: \.key) { c in QuickAddChip(chip: c) { surface.dismiss(c) } }
                    // A miss as the web sheet shows it: a neutral dashed chip with its words, read out.
                    ForEach(Array(p.unmatched.enumerated()), id: \.offset) { _, m in
                        Dashed { Text(m.text).kitFont(Tokens.TypeScale.body).foregroundColor(kit.color("muted")).lineLimit(1) }
                    }
                    // The Date tool offers the same days: the dashed chips are a shortcut, not read out.
                    ForEach(p.dates, id: \.id) { d in
                        Button { surface.date(d) } label: {
                            Dashed {
                                Image(systemName: "calendar").font(.system(size: 13)).foregroundColor(kit.color("faint"))
                                Text(d.label).kitFont(Tokens.TypeScale.body).foregroundColor(kit.color("faint")).lineLimit(1)
                            }
                        }
                        .buttonStyle(.plain).accessibilityHidden(true)
                    }
                    // What the line does not name yet: each opens its tool; the tool row says the same.
                    ForEach(p.placeholders ?? [], id: \.tool) { ph in
                        if let tool = p.tools.first(where: { $0.id == ph.tool }) {
                            Button { surface.openTool(tool) } label: {
                                Dashed {
                                    Image(systemName: QuickAddTools.symbol(ph.tool)).font(.system(size: 13)).foregroundColor(kit.color("faint"))
                                    Text(ph.label).kitFont(Tokens.TypeScale.body).foregroundColor(kit.color("faint")).lineLimit(1)
                                }
                            }
                            .buttonStyle(.plain).accessibilityHidden(true)
                        }
                    }
                }
                .padding(.horizontal, gutter)
            }
            .padding(.bottom, 10)
            .accessibilityElement(children: .contain)
            .accessibilityLabel(p.words.understood)
        }
    }
}

/// A chip: its field's icon or colour, its words, and its ×; read as "field: words", the × an action.
struct QuickAddChip: View {
    let chip: ShellQuickAddChip
    let onDismiss: () -> Void
    @Environment(\.kit) private var kit

    /// The web sheet's icon for a chip's field (FIELD_ICON), by the chip's kind.
    static let symbols: [String: String] = [
        "due": "calendar", "someday": "calendar", "evening": "calendar", "daypart": "calendar", "sector": "calendar",
        "priority": "flag", "project": "folder", "label": "tag", "recurrence": "repeat", "reminder": "bell",
    ]

    var body: some View {
        HStack(spacing: 6) {
            HStack(spacing: 6) {
                if let hue = ListLook.hue(chip.color) {
                    Circle().fill(hue).frame(width: 8, height: 8)
                } else if let symbol = Self.symbols[chip.kind] {
                    Image(systemName: symbol).font(.system(size: 13)).foregroundColor(kit.color("muted"))
                }
                Text(chip.text).kitFont(Tokens.TypeScale.body).foregroundColor(kit.color("textStrong")).lineLimit(1)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(chip.field): \(chip.text)")
            .accessibilityAction(named: chip.dismiss, onDismiss)
            Button(action: onDismiss) {
                Image(systemName: "xmark").font(.system(size: 11, weight: .semibold)).foregroundColor(kit.color("faint"))
                    .frame(width: 28, height: 28).contentShape(Circle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(chip.dismiss)
        }
        .padding(.leading, 10).padding(.trailing, 2).padding(.vertical, 1)
        .frame(minHeight: 30)
        .background(Capsule().fill(kit.color("raised")))
        .overlay(Capsule().stroke(kit.color("border"), lineWidth: 1))
    }
}

/// A pill with a dashed edge: a date to tap, or words the sheet did not understand.
struct Dashed<Content: View>: View {
    @ViewBuilder var content: () -> Content
    @Environment(\.kit) private var kit

    var body: some View {
        HStack(spacing: 6) { content() }
            .padding(.horizontal, 10).padding(.vertical, 4)
            .frame(minHeight: 30)
            .overlay(Capsule().strokeBorder(kit.color("borderInput"), style: StrokeStyle(lineWidth: 1, dash: [4, 3])))
            .contentShape(Capsule())
    }
}

/// The tool row: Date, Reminder, Priority, Project and Label, More options, and send; icons keep it on one
/// line at any text size, so send stays on screen.
struct QuickAddTools: View {
    @ObservedObject var surface: QuickAddSurface
    @Environment(\.kit) private var kit

    static func symbol(_ id: ShellQuickAddToolId) -> String {
        switch id {
        case .date: return "calendar"
        case .reminder: return "bell"
        case .priority: return "flag"
        case .project: return "folder"
        case .label: return "tag"
        }
    }

    var body: some View {
        let p = surface.preview
        HStack(spacing: 4) {
            ForEach(p?.tools ?? [], id: \.id) { t in
                icon(Self.symbol(t.id), label: t.label) { surface.openTool(t) }
            }
            Spacer(minLength: 0)
            if let more = p?.words.more {
                icon("ellipsis", label: more) { surface.more() }
            }
            let on = surface.canSend
            Button { surface.send() } label: {
                Image(systemName: "arrow.up").font(.system(size: 16, weight: .bold)).foregroundColor(kit.color("onAccent"))
                    .frame(width: 36, height: 36)
                    .background(Circle().fill(kit.color("accent")))
                    .opacity(on ? 1 : 0.4)
                    .frame(width: Tokens.Size.hitTarget, height: Tokens.Size.hitTarget)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(!on)
            .accessibilityLabel(p?.words.send ?? "")
        }
        .padding(.horizontal, 10).padding(.vertical, 4)
        .overlay(alignment: .top) { Rectangle().fill(kit.color("border")).frame(height: 1) }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(p?.words.tools ?? "")
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
    }

    private func icon(_ symbol: String, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol).font(.system(size: 18)).foregroundColor(kit.color("muted"))
                .frame(width: Tokens.Size.hitTarget, height: Tokens.Size.hitTarget)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }
}

/// A tool's options in a sheet over the quick-add sheet: a project's or a label's colour beside it.
struct QuickAddToolSheet: View {
    let tool: ShellQuickAddTool
    let onDismiss: () -> Void
    let onPick: (ShellQuickAddOption) -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        Sheet(onDismiss: onDismiss, header: {
            Text(tool.label).kitFont(Tokens.TypeScale.title).foregroundColor(kit.color("textStrong"))
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.vertical, 8)
                .accessibilityAddTraits(.isHeader)
        }) {
            ScrollView {
                VStack(spacing: 0) {
                    ForEach(tool.options, id: \.id) { o in
                        Button { onPick(o) } label: {
                            HStack(spacing: 10) {
                                if let hue = ListLook.hue(o.color) { Circle().fill(hue).frame(width: 10, height: 10) }
                                Text(o.label).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("text")).lineLimit(1)
                                Spacer(minLength: 0)
                            }
                            .padding(.horizontal, 20).padding(.vertical, 12)
                            .frame(minHeight: Tokens.Size.hitTarget)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .frame(maxHeight: 420)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.bottom, 12)
        }
    }
}
#endif
