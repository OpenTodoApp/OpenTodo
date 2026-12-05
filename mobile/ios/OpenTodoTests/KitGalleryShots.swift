import SwiftUI
import XCTest
@testable import OpenTodo

/// The gallery's photographs (native-kit task 4.2): every state at iPhone and iPad widths, light
/// and dark, `.large` and `.accessibility3`, written as PNGs to mobile/ios/build/kit-gallery,
/// which the CI `ios` job uploads.
@MainActor
final class KitGalleryShots: XCTestCase {
    private final class NoStore: ThemeStore {
        func load() -> String? { nil }
        func save(_ json: String) {}
    }

    func testEveryStateAtTwoWidthsTwoSidesAndTwoTextSizes() throws {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("build/kit-gallery")
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let theme = KitTheme(store: NoStore())
        var written = 0
        for state in KitGallery.states {
            for (device, width) in [("iphone", 390.0), ("ipad", 820.0)] {
                for dark in [false, true] {
                    for (sizeName, size) in [("large", DynamicTypeSize.large), ("accessibility3", .accessibility3)] {
                        let view = GalleryFrame(state: state)
                            .frame(width: width)
                            .environment(\.kit, KitValues(theme: theme, systemDark: dark))
                            .environment(\.colorScheme, dark ? .dark : .light)
                            .environment(\.dynamicTypeSize, size)
                        let renderer = ImageRenderer(content: view)
                        renderer.scale = 2
                        let png = try XCTUnwrap(renderer.uiImage?.pngData(), state.name)
                        try png.write(to: dir.appendingPathComponent("\(state.name)-\(device)-\(dark ? "dark" : "light")-\(sizeName).png"))
                        written += 1
                    }
                }
            }
        }
        XCTAssertEqual(written, KitGallery.states.count * 8)
    }
}
