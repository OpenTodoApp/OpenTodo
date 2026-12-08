import XCTest
@testable import OpenTodo

/// The kit's gesture rules (native-kit tasks 3.4, 3.5), the web app's scenarios; the same cases as the Android app's `GesturesTest`.
final class GesturesTests: XCTestCase {
    func testASheetDraggedPast80OrFlickedCloses() {
        XCTAssertTrue(Gestures.Sheet.closes(dy: 140, speed: 0.1, restedMs: 300), "140 pt down")
        XCTAssertFalse(Gestures.Sheet.closes(dy: 40, speed: 0.1, restedMs: 300), "40 pt slowly springs back")
        XCTAssertTrue(Gestures.Sheet.closes(dy: 60, speed: 0.9, restedMs: 10), "a 60 pt flick")
        XCTAssertFalse(Gestures.Sheet.closes(dy: 60, speed: 0.9, restedMs: 150), "a flick after a rest")
        XCTAssertFalse(Gestures.Sheet.closes(dy: 20, speed: 2, restedMs: 10), "too short to be a flick")
        XCTAssertEqual(Gestures.Sheet.offset(-30), 0, "never above its place")
    }

    func testAPullTakesTheGestureOnlyWhenClearlyDownAndSyncsPastTheThreshold() {
        XCTAssertNil(Gestures.Pull.lock(dx: 2, dy: 8))
        XCTAssertEqual(Gestures.Pull.lock(dx: 4, dy: 20), .pull)
        XCTAssertEqual(Gestures.Pull.lock(dx: 14, dy: 40), .leave)
        XCTAssertEqual(Gestures.Pull.lock(dx: 10, dy: 15), .leave)
        XCTAssertEqual(Gestures.Pull.offset(60), 30)
        XCTAssertEqual(Gestures.Pull.offset(500), 96)
        XCTAssertEqual(Gestures.Pull.offset(-10), 0)
        XCTAssertFalse(Gestures.Pull.fires(Gestures.Pull.offset(100)), "a short pull")
        XCTAssertTrue(Gestures.Pull.fires(Gestures.Pull.offset(128)))
    }

    func testTheBarFrostsOnceTheLargeTitleHasScrolledAway() {
        XCTAssertFalse(Gestures.Header.barShown(scrolled: 0, largeTitleBottom: 90))
        XCTAssertTrue(Gestures.Header.barShown(scrolled: 90, largeTitleBottom: 90))
    }
}
