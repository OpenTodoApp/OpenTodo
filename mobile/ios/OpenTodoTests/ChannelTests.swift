import XCTest
#if canImport(WebKit)
import WebKit
#if canImport(UIKit)
import UIKit
#endif
#endif
@testable import OpenTodo

/// bridge-contract task 3.5: the shell's side of the version 2 channel, the same cases as the
/// Android app's ChannelTest.
final class ChannelTests: XCTestCase {
    private var n = 0
    private var sent: [[String: Any]] = []
    private lazy var channel: SurfaceChannel = {
        let c = SurfaceChannel { [unowned self] in n += 1; return "m\(n)" }
        c.connect { [unowned self] json in sent.append(try! JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any]) }
        return c
    }()

    private func today(_ raw: ContractRaw) -> Int { (try? raw.decode(ShellCounts.self))?.today ?? -1 }

    func testSubscribeAnswerAndPushesRoundTrip() throws {
        var values: [Int] = []
        let id = try XCTUnwrap(channel.subscribe("counts") { values.append(self.today($0)) })
        XCTAssertEqual(sent.count, 1)
        XCTAssertEqual(sent[0]["kind"] as? String, "subscribe")
        XCTAssertEqual(sent[0]["name"] as? String, "counts")
        XCTAssertEqual(sent[0]["v"] as? Int, 2)
        channel.receive(#"{"v":2,"id":"\#(id)","kind":"answer","seq":0,"data":{"inbox":1,"today":2,"locked":false}}"#)
        channel.receive(#"{"v":2,"id":"\#(id)","kind":"push","name":"counts","seq":1,"data":{"inbox":1,"today":3,"locked":false}}"#)
        // A repeat or an older push changes nothing; a field this build does not know is ignored.
        channel.receive(#"{"v":2,"id":"\#(id)","kind":"push","name":"counts","seq":1,"data":{"inbox":1,"today":9,"locked":false}}"#)
        channel.receive(#"{"v":2,"id":"\#(id)","kind":"push","name":"counts","seq":2,"data":{"inbox":1,"today":4,"locked":false},"later":true}"#)
        XCTAssertEqual(values, [2, 3, 4])
        XCTAssertEqual(channel.dropped, ["stale": 1])
        channel.unsubscribe(id)
        XCTAssertEqual(sent.last?["kind"] as? String, "unsubscribe")
        channel.receive(#"{"v":2,"id":"\#(id)","kind":"push","name":"counts","seq":3,"data":{"inbox":1,"today":5,"locked":false}}"#)
        XCTAssertEqual(values, [2, 3, 4])
    }

    func testInvalidMessagesAreDroppedAndCounted() {
        channel.receive("not json")
        channel.receive(#"{"v":1,"id":"x","kind":"answer"}"#)
        channel.receive(#"{"v":2,"id":"x","kind":"shout"}"#)
        channel.receive(#"{"v":2,"id":"x","kind":"query","name":"counts"}"#)
        channel.receive(#"{"v":2,"id":"nobody","kind":"answer","data":{}}"#)
        channel.receive(String(repeating: "x", count: SurfaceChannel.maxMessage + 1))
        XCTAssertEqual(channel.dropped, ["invalid": 2, "version": 1, "kind": 1, "unknown-id": 1, "size": 1])
        XCTAssertTrue(sent.isEmpty)
    }

    func testQueriesAndIntentsGetTheirAnswer() throws {
        var counts: SurfaceChannel.Answer?
        var refused: SurfaceChannel.Answer?
        channel.query("counts") { counts = $0 }
        channel.intent("complete", args: try ContractRaw(encoding: ["id": "t"])) { refused = $0 }
        channel.receive(#"{"v":2,"id":"m1","kind":"answer","data":{"inbox":0,"today":0,"locked":true}}"#)
        channel.receive(#"{"v":2,"id":"m2","kind":"answer","error":{"code":"teapot","message":"no"}}"#)
        guard case .data(let raw)? = counts else { return XCTFail("no counts") }
        XCTAssertEqual(try XCTUnwrap(raw).decode(ShellCounts.self).locked, true)
        XCTAssertEqual(refused, .failed(nil, "no"))
        var failed: [SurfaceChannel.Answer] = []
        channel.subscribe("counts", onFailed: { failed.append($0) }) { _ in }
        channel.receive(#"{"v":2,"id":"m3","kind":"answer","error":{"code":"limit"}}"#)
        XCTAssertEqual(failed, [.failed(.limit, nil)])
        XCTAssertEqual(channel.subscriptions, 0)
    }

    func testAtMostSixteenSubscriptions() {
        for _ in 0..<SurfaceChannel.maxSubscriptions { channel.subscribe("counts") { _ in } }
        XCTAssertNil(channel.subscribe("counts") { _ in })
        XCTAssertEqual(sent.count, SurfaceChannel.maxSubscriptions)
    }

    func testMessagesWaitForThePageAndSubscriptionsFollowAReload() {
        let waiting = SurfaceChannel()
        waiting.subscribe("counts") { _ in }
        waiting.event("visible")
        var out: [String] = []
        waiting.connect { out.append($0) }
        XCTAssertEqual(out.count, 2)
        XCTAssertTrue(out[0].contains(#""kind":"subscribe""#) && out[1].contains(#""kind":"event""#))
        // A new page says ready: it is sent the subscription again, under the same id.
        var events: [String] = []
        waiting.on("ready") { _ in events.append("ready") }
        waiting.receive(#"{"v":2,"id":"e1","kind":"event","name":"ready"}"#)
        waiting.receive(#"{"v":2,"id":"e2","kind":"event","name":"teleported"}"#)
        XCTAssertEqual(events, ["ready"])
        XCTAssertEqual(out.last, out[0])
    }

    /// A page that goes away never answers what it was asked: each ends as failed (a pull to
    /// refresh stopped spinning only on an answer). What waits for the page is kept for the next one.
    func testWhatAGonePageWasAskedFails() {
        let page = SurfaceChannel()
        var out: [String] = []
        page.connect { out.append($0) }
        var answers: [SurfaceChannel.Answer] = []
        page.intent("sync") { answers.append($0) }
        page.disconnect()
        XCTAssertEqual(answers, [.failed(nil, "page gone")])
        // Asked while no page is there: it waits, and the next page answers it.
        var later: [SurfaceChannel.Answer] = []
        page.intent("sync") { later.append($0) }
        page.disconnect()
        XCTAssertTrue(later.isEmpty)
        page.connect { out.append($0) }
        let id = (try? Contract.decode(ShellChannelMessage.self, from: out[1]))?.id ?? ""
        page.receive(#"{"v":2,"id":"\#(id)","kind":"answer","data":{"status":"applied"}}"#)
        XCTAssertEqual(later.count, 1)
        guard case .data? = later.first else { return XCTFail("no answer") }
        page.disconnect()
        XCTAssertEqual(later.count, 1)
    }

    func testPageEventsCarryTheirData() throws {
        var route: String?
        channel.on("navigated") { route = try? $0?.decode(ShellNavigated.self).route }
        channel.receive(#"{"v":2,"id":"e1","kind":"event","name":"navigated","data":{"route":"/today","canGoBack":true}}"#)
        XCTAssertEqual(route, "/today")
    }

    #if canImport(UIKit)
    @MainActor
    func testOnlyTheVisibleAppListsSurfacesWithItsSchema() throws {
        let caps = Bridge.capabilities(biometric: false, share: true, surfaces: true)
        XCTAssertTrue(caps.contains("surfaces"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: false, surfaces: true).contains("surfaces"))
        let origin = try XCTUnwrap(URL(string: "https://todo.example"))
        XCTAssertTrue(Bridge.script(origin: origin, app: "1.0", capabilities: caps).contains("schema: \(Contract.version),"))
        XCTAssertFalse(Bridge.script(origin: origin, app: "1.0", capabilities: caps.filter { $0 != "surfaces" }).contains("schema:"))
    }
    #endif

    #if canImport(WebKit)
    /// The port in a real web view: the page (standing in for the web app) speaks first,
    /// answers the subscription and pushes; the shell's `hidden` reaches it.
    @MainActor
    func testThePortCarriesASubscriptionBothWays() async throws {
        let origin = try XCTUnwrap(URL(string: "https://todo.example"))
        let config = WKWebViewConfiguration()
        let port = ChannelPort(origin: origin)
        port.install(into: config.userContentController)
        let web = WKWebView(frame: CGRect(x: 0, y: 0, width: 10, height: 10), configuration: config)
        port.webView = web
        // In the host app's window: a web view in no window is a hidden page, whose timers
        // WebKit slows and whose process it may suspend, so the 50 ms pushes below would not keep time.
        #if canImport(UIKit)
        if let window = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.windows.first }).first {
            window.addSubview(web)
            addTeardownBlock { @MainActor in web.removeFromSuperview() }
        }
        #endif
        let page = """
        <script>
        var h = window.webkit.messageHandlers.opentodoChannel, got = [];
        window.__got = got;
        window.__opentodoChannel = { receive: function (json) {
          var m = JSON.parse(json); got.push(m.kind + ':' + (m.name || ''));
          if (m.kind !== 'subscribe') return;
          h.postMessage(JSON.stringify({ v: 2, id: m.id, kind: 'answer', seq: 0, data: { inbox: 1, today: 2, locked: false } }));
          setTimeout(function () { h.postMessage(JSON.stringify({ v: 2, id: m.id, kind: 'push', name: 'counts', seq: 1, data: { inbox: 1, today: 3, locked: false } })) }, 50);
        } };
        h.postMessage(JSON.stringify({ v: 2, id: 'e1', kind: 'event', name: 'ready' }));
        </script>
        """
        let ready = expectation(description: "the page spoke")
        port.channel.on("ready") { _ in ready.fulfill() }
        web.loadHTMLString(page, baseURL: origin)
        await fulfillment(of: [ready], timeout: 20)
        let pushed = expectation(description: "answer and push")
        var values: [Int] = []
        port.channel.subscribe("counts") { raw in
            values.append(self.today(raw))
            if values.count == 2 { pushed.fulfill() }
        }
        await fulfillment(of: [pushed], timeout: 20)
        XCTAssertEqual(values, [2, 3])
        // The timing for a 200-row payload (bridge-contract 3.5): page to shell, decoded.
        _ = try await web.evaluateJavaScript("""
        (function () {
          var prev = window.__opentodoChannel.receive, n = 0;
          window.__opentodoChannel.receive = function (json) {
            var m = JSON.parse(json);
            if (m.kind !== 'subscribe' || m.name !== 'rows') return prev(json);
            window.__got.push('subscribe:rows');
            var t = setInterval(function () {
              var list = [];
              for (var i = 0; i < 200; i++) list.push({ id: 'task-' + i, title: 'Task number ' + i + ' with a title of some length', time: '09:30', priority: i % 4 + 1, project: 'Home', overdue: i % 7 === 0 });
              window.webkit.messageHandlers.opentodoChannel.postMessage(JSON.stringify({ v: 2, id: m.id, kind: n === 0 ? 'answer' : 'push', name: 'rows', seq: n, data: { sentAt: Date.now(), rows: list } }));
              if (++n === 10) clearInterval(t);
            }, 50);
          };
          return 1;
        })()
        """)
        // Subscribed once the page answers `rows`: sent before, the counts handler would answer it.
        let rows = expectation(description: "a 200-row push")
        var elapsed: [Double] = []
        port.channel.subscribe("rows") { raw in
            guard case .object(let o) = raw, case .number(let sentAt)? = o["sentAt"], case .array(let list)? = o["rows"], list.count == 200 else { return }
            elapsed.append(Date().timeIntervalSince1970 * 1000 - sentAt)
            if elapsed.count == 10 { rows.fulfill() }
        }
        await fulfillment(of: [rows], timeout: 20)
        let sorted = elapsed.sorted()
        guard sorted.count == 10 else { return XCTFail("10 pushes of 200 rows, got \(sorted.count)") }
        print("ChannelTiming: 200-row payload, 10 messages: median \(Int(sorted[5])) ms, max \(Int(sorted.last!)) ms")
        XCTAssertLessThan(sorted[5], 250, "\(sorted)")
        port.channel.event("hidden")
        for _ in 0..<100 {
            if (try? await web.evaluateJavaScript("window.__got.join(',')")) as? String == "subscribe:counts,subscribe:rows,event:hidden" { return }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        XCTFail("the page did not get the subscription and hidden")
    }
    #endif
}
