import XCTest
@testable import OpenTodo

/// The completion check's state machine (native-kit task 3.1), the same cases as the Android app's `CheckTest`.
final class CheckTests: XCTestCase {
    func testCompletingFillsAtOnceWithTheSuccessHaptic() {
        XCTAssertEqual(Check.tap(.open), Check.Tap(next: .pending, haptic: "success", ask: .complete))
        XCTAssertTrue(Check.pops(from: .open, to: .pending))
        XCTAssertTrue(Check.filled(.pending))
    }

    func testAPendingCheckIgnoresTapsAndTheEnginesAnswerDoesNotPopAgain() {
        XCTAssertNil(Check.tap(.pending))
        XCTAssertFalse(Check.pops(from: .pending, to: .done))
    }

    func testReopeningEmptiesWithoutHapticOrPop() {
        XCTAssertEqual(Check.tap(.done), Check.Tap(next: .open, haptic: nil, ask: .reopen))
        XCTAssertFalse(Check.pops(from: .done, to: .open))
        XCTAssertFalse(Check.filled(.open))
    }

    func testATaskThePersonMayNotChangeIgnoresTaps() {
        for s in CheckState.allCases { XCTAssertNil(Check.tap(s, enabled: false)) }
    }

    func testTheRingFollowsThePriority() {
        XCTAssertEqual([1, 2, 3, 4, 0].map(Check.ring), ["p1", "p2", "p3", "borderInput", "borderInput"])
    }

    func testTheRolesExistInTheFallbackTable() {
        for role in [Check.ring(1), Check.ring(2), Check.ring(3), Check.ring(4), Check.fill, Check.mark] {
            XCTAssertNotNil(FallbackRoles.light[role], role)
        }
    }
}
