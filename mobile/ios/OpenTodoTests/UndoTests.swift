import XCTest
@testable import OpenTodo

/// The undo toast's Undo (native-kit task 3.3): it posts the `undo` intent with the change's
/// token, and hears the answer. The same case as the Android app's `UndoTest`.
final class UndoTests: XCTestCase {
    func testUndoPostsTheIntentWithTheToken() throws {
        var sent: [[String: Any]] = []
        let channel = SurfaceChannel { "m1" }
        channel.connect { json in sent.append(try! JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any]) }
        var answer: SurfaceChannel.Answer?
        Undo.send(channel, token: "undo-7f3a") { answer = $0 }
        XCTAssertEqual(sent.count, 1)
        XCTAssertEqual(sent[0]["v"] as? Int, 2)
        XCTAssertEqual(sent[0]["kind"] as? String, "intent")
        XCTAssertEqual(sent[0]["name"] as? String, "undo")
        XCTAssertEqual((sent[0]["args"] as? [String: Any])?["token"] as? String, "undo-7f3a")
        channel.receive(#"{"v":2,"id":"m1","kind":"answer","data":{"status":"applied","message":"Restored"}}"#)
        guard case .data? = answer else { return XCTFail("no answer: \(String(describing: answer))") }
    }
}
