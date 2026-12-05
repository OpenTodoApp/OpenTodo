import Foundation

/// The Undo of a change (native-surfaces D3: undo is the engine's): the `undo` intent with the
/// token the change's answer carried. The same as the Android app's `Undo`.
enum Undo {
    static let intent = "undo"

    static func args(_ token: String) -> ContractRaw { .object(["token": .string(token)]) }

    /// Sends the `undo` intent through `channel`; `done` gets the web app's answer.
    static func send(_ channel: SurfaceChannel, token: String, done: @escaping (SurfaceChannel.Answer) -> Void = { _ in }) {
        channel.intent(intent, args: args(token), done: done)
    }

    /// A sideways drag past this share of the toast's width dismisses it.
    static let dismissAt = 0.35
}

#if canImport(UIKit)
import SwiftUI

/// A text button of the kit: the label in the accent, the meta size, at least the hit target tall.
struct KitTextButton: View {
    let label: String
    var role = "accent"
    let action: () -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        Button(action: action) {
            Text(label).font(kit.font(Tokens.TypeScale.meta)).fontWeight(.medium).foregroundColor(kit.color(role))
                .padding(.horizontal, 8).frame(minHeight: Tokens.Size.hitTarget)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

/// The phone's group header (native-kit D4, `ListGroupHeader`): the label in the meta size, its
/// count in a pill, and an optional text action (for example Reschedule). A heading for VoiceOver.
struct SectionHeader: View {
    let title: String
    var count: Int?
    var countLabel: String?
    var action: String?
    var onAction: () -> Void = {}
    @Environment(\.kit) private var kit

    var body: some View {
        HStack(spacing: 6) {
            HStack(spacing: 6) {
                Text(title).font(kit.font(Tokens.TypeScale.meta)).fontWeight(.medium).foregroundColor(kit.color("text")).lineLimit(1)
                if let count {
                    Text("\(count)").font(kit.font(Tokens.TypeScale.hint)).monospacedDigit().foregroundColor(kit.color("muted"))
                        .padding(.horizontal, 6).frame(minWidth: 18, minHeight: 18)
                        .background(Capsule().fill(kit.color("selected")))
                        .accessibilityLabel(countLabel ?? "\(count)")
                }
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
            if let action { KitTextButton(label: action, action: onAction) }
        }
        .padding(.horizontal, 4)
        .frame(minHeight: 36)
    }
}

/// The phone's calm empty state (`EmptyState`): a title, an optional line and an optional text action.
struct EmptyState: View {
    let title: String
    var detail: String?
    var action: String?
    var onAction: () -> Void = {}
    @Environment(\.kit) private var kit

    var body: some View {
        VStack(spacing: 8) {
            Text(title).font(kit.font(Tokens.TypeScale.body)).fontWeight(.medium).foregroundColor(kit.color("text"))
                .multilineTextAlignment(.center).accessibilityAddTraits(.isHeader)
            if let detail {
                Text(detail).font(kit.font(Tokens.TypeScale.meta)).foregroundColor(kit.color("muted"))
                    .multilineTextAlignment(.center).frame(maxWidth: 384)
            }
            if let action { KitTextButton(label: action, action: onAction) }
        }
        .frame(maxWidth: .infinity)
        .padding(.horizontal, 16).padding(.vertical, 32)
    }
}

/// The undo message (`UndoToast`): the web app's text with its Undo, on the surface with the
/// control radius and a hairline. It leaves after `duration`, on a sideways swipe, or when Undo is
/// pressed, calling `onGone` once. VoiceOver announces it.
struct UndoToast: View {
    let message: String
    let undoLabel: String
    var duration: Duration = .seconds(5)
    let onUndo: () -> Void
    let onGone: () -> Void
    @Environment(\.kit) private var kit
    @State private var offset: CGFloat = 0
    @State private var width: CGFloat = 1
    @State private var gone = false

    var body: some View {
        HStack(spacing: 12) {
            Text(message).font(kit.font(Tokens.TypeScale.body)).foregroundColor(kit.color("text"))
                .frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 8)
            KitTextButton(label: undoLabel) {
                onUndo()
                leave()
            }
        }
        .padding(.leading, 12).padding(.trailing, 4)
        .background(RoundedRectangle(cornerRadius: Tokens.Radius.control).fill(kit.color("surface")))
        .overlay(RoundedRectangle(cornerRadius: Tokens.Radius.control).stroke(kit.color("border"), lineWidth: 1))
        .shadow(color: .black.opacity(0.12), radius: 8, y: 2)
        .background(GeometryReader { g in Color.clear.onAppear { width = max(g.size.width, 1) } })
        .offset(x: offset)
        .opacity(Double(1 - min(CGFloat(1), abs(offset) / width)))
        .gesture(DragGesture().onChanged { offset = $0.translation.width }.onEnded { _ in
            if abs(offset) > width * Undo.dismissAt { leave() } else { withAnimation { offset = 0 } }
        })
        .accessibilityElement(children: .contain)
        .task(id: message) {
            UIAccessibility.post(notification: .announcement, argument: message)
            try? await Task.sleep(for: duration)
            leave()
        }
    }

    private func leave() {
        guard !gone else { return }
        gone = true
        onGone()
    }
}
#endif
