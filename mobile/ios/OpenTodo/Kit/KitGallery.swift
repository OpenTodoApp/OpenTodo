#if DEBUG
import SwiftUI

/// The kit's gallery (native-kit D5): every component in every state, photographed by
/// `KitGalleryShots` at iPhone and iPad widths, light and dark, `.large` and `.accessibility3`.
/// A component task adds its states here. Debug builds only.
struct GalleryState: Identifiable {
    let name: String
    let content: () -> AnyView
    var id: String { name }
}

enum KitGallery {
    /// Every weight of the bundled Inter (the variable face draws each one).
    static let everyWeight = [100, 200, 300, 400, 500, 600, 650, 700, 800, 900]

    static let states: [GalleryState] = [
        GalleryState(name: "inter-weights") { AnyView(InterWeights()) },
        GalleryState(name: "type-scale") { AnyView(TypeScaleState()) },
        GalleryState(name: "priority-circle") { AnyView(PriorityCircles()) },
    ]
}

private struct InterWeights: View {
    @Environment(\.kit) private var kit

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            ForEach(KitGallery.everyWeight, id: \.self) { w in
                // The variable face at the weight itself, not the nearest system step.
                Text("\(w)  Today, 9:41 · Ångström café")
                    .font(.custom(KitValues.inter, size: Tokens.TypeScale.prose.size, relativeTo: .body).weight(KitValues.weight(w)))
                    .foregroundColor(kit.color("textStrong"))
            }
        }
    }
}

private struct TypeScaleState: View {
    @Environment(\.kit) private var kit
    private let steps: [(String, TypeStep)] = [
        ("display", Tokens.TypeScale.display), ("h1", Tokens.TypeScale.h1), ("h2", Tokens.TypeScale.h2),
        ("title", Tokens.TypeScale.title), ("h3", Tokens.TypeScale.h3), ("prose", Tokens.TypeScale.prose),
        ("body", Tokens.TypeScale.body), ("meta", Tokens.TypeScale.meta), ("hint", Tokens.TypeScale.hint),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            ForEach(steps, id: \.0) { row in
                Text("\(row.0) — Plan the week").font(kit.font(row.1)).foregroundColor(kit.color("textStrong"))
            }
        }
    }
}

private struct PriorityCircles: View {
    @Environment(\.kit) private var kit
    private let rows: [(String, CheckState, Bool)] = [
        ("open", .open, true), ("done", .done, true), ("pending", .pending, true),
        ("read-only", .open, false), ("read-only done", .done, false),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(rows, id: \.0) { row in
                HStack(spacing: 0) {
                    ForEach(1...4, id: \.self) { p in
                        PriorityCircle(priority: p, state: row.1, label: "Complete task", enabled: row.2) { _ in }
                            .frame(height: Tokens.Size.phoneRow)
                    }
                    Text(row.0).font(kit.font(Tokens.TypeScale.hint)).foregroundColor(kit.color("muted"))
                }
            }
        }
    }
}

/// A state on the side's canvas, with its name above it.
struct GalleryFrame: View {
    let state: GalleryState
    @Environment(\.kit) private var kit

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(state.name).font(kit.font(Tokens.TypeScale.meta)).foregroundColor(kit.color("muted"))
            state.content()
        }
        .padding(Tokens.Space.pageGutter)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(kit.color("canvas"))
    }
}
#endif
