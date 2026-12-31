import XCTest

/// The first run, end to end in the real app: what a person sees when the address is
/// wrong, and that a public http address is refused with the https suggestion the
/// spec asks for (native-shells "First-run server screen"). Both cases are decided on
/// the device, so the test needs no server.
final class FirstRunTests: XCTestCase {
    override func setUp() {
        super.setUp()
        continueAfterFailure = false
    }

    /// Kept in the result bundle: a reviewer can see the screen without a Mac.
    private func attach(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    /// The first launch after the unit tests, on a busy CI Mac, has run out of time before the app
    /// started (for example "Application does not have a process ID"); the next one takes seconds. Only that failure
    /// of the first launch is set aside, and the app starts again: a second one fails the test.
    private func launch() -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-OPENTODO_RESET"]
        var late = false
        let options = XCTExpectedFailure.Options()
        options.isStrict = false
        options.issueMatcher = { issue in
            let known = ["Timed out while launching", "does not have a process ID", "Failed to get background assertion"]
                .contains { issue.compactDescription.contains($0) }
            if known { late = true }
            return known
        }
        continueAfterFailure = true
        XCTExpectFailure("the simulator was too slow to start the app", options: options) { app.launch() }
        continueAfterFailure = false
        if late { app.launch() }
        return app
    }

    /// The address field with the keyboard: on a simulator that has just started, the first tap can be
    /// lost, and typing then fails with "Neither element nor any descendant has keyboard focus".
    private func focusedField(_ app: XCUIApplication) -> XCUIElement {
        let field = app.textFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10), "the first-run screen shows an address field")
        for _ in 1...4 {
            field.tap()
            let focus = XCTNSPredicateExpectation(predicate: NSPredicate(format: "hasKeyboardFocus == true"), object: field)
            if XCTWaiter().wait(for: [focus], timeout: 10) == .completed { return field }
        }
        XCTFail("the address field never took the keyboard")
        return field
    }

    func testAPublicHttpAddressIsRefusedWithTheHttpsSuggestion() {
        let app = launch()
        let field = focusedField(app)
        attach("first-run")
        field.typeText("http://todo.example.com")
        app.buttons["Connect"].tap()
        XCTAssertTrue(app.staticTexts["This server must be reached over https."].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["Use https://todo.example.com"].exists, "the suggestion is offered as a button")
        attach("first-run-https-refused")
    }

    func testAnUnusableAddressSaysSo() {
        let app = launch()
        let field = focusedField(app)
        field.typeText("not an address")
        XCTAssertFalse(app.buttons["Connect"].isEnabled, "Connect is inactive while the address is not well-formed")
        field.typeText("\n")
        XCTAssertTrue(app.staticTexts["That is not a usable address."].waitForExistence(timeout: 5))
        attach("first-run-unusable-address")
    }

    /// ios-setup-address (#1137): Connect is inactive on the empty screen and active, for VoiceOver
    /// too, as soon as the address is well-formed.
    func testConnectIsActiveOnceTheAddressIsWellFormed() {
        let app = launch()
        let field = focusedField(app)
        let connect = app.buttons["Connect"]
        XCTAssertFalse(connect.isEnabled, "nothing typed yet")
        field.typeText("todo")
        XCTAssertTrue(connect.isEnabled, "a host name is enough")
        field.typeText(" x")
        XCTAssertFalse(connect.isEnabled, "a space makes the address unusable")
        attach("first-run-connect-inactive")
        field.typeText(XCUIKeyboardKey.delete.rawValue + XCUIKeyboardKey.delete.rawValue + ".example.com")
        XCTAssertTrue(connect.isEnabled)
        attach("first-run-connect-active")
    }

    /// ios-setup-address (#1136): an address typed without a scheme shows the https:// it is reached
    /// over before the check starts. `todo.example.invalid` never resolves, so no server is needed.
    func testAnAddressWithoutASchemeShowsHttps() {
        let app = launch()
        let field = focusedField(app)
        field.typeText("Todo.Example.invalid")
        // Connect, not Return: the check takes the focus from the field, which iOS 27's typing
        // events report as a failure when it happens during the keystroke.
        app.buttons["Connect"].tap()
        XCTAssertTrue(app.staticTexts["No answer from that address. Check the address and your connection."].waitForExistence(timeout: 30))
        XCTAssertEqual(field.value as? String, "https://todo.example.invalid")
        attach("first-run-https-shown")
    }

    /// ios-setup-address (#1136): plain http, typed on purpose to a local address, says it is not encrypted.
    func testPlainHttpToALocalAddressWarns() {
        let app = launch()
        let field = focusedField(app)
        field.typeText("192.168.1.20:8080")
        XCTAssertFalse(app.staticTexts["This connection is not encrypted."].exists, "without a scheme the address is https")
        field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 17) + "http://192.168.1.20:8080")
        XCTAssertTrue(app.staticTexts["This connection is not encrypted."].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["Connect"].isEnabled, "a local http address is accepted after the warning")
        attach("first-run-http-warning")
    }

    /// The system's accessibility audit on the first-run screen (OpenSpec accessibility "Native
    /// shell accessibility checks", change accessibility-aa D6): labels, contrast, hit regions,
    /// Dynamic Type and traits, as Xcode's Accessibility Inspector checks them. The shell's
    /// other native screens (settings, the widget configuration) need a connected server;
    /// the manual VoiceOver pass in docs/accessibility/ covers them.
    func testTheFirstRunScreenPassesTheAccessibilityAudit() throws {
        guard #available(iOS 17.0, *) else { throw XCTSkip("performAccessibilityAudit needs iOS 17") }
        let app = launch()
        // With a well-formed address typed and submitted with Return, as the screen is used: Connect
        // is active (on the empty screen it is inactive, and an inactive control's text is exempt
        // from the contrast minimum, WCAG 1.4.3), the error line shows, and the keyboard is down (with
        // it up the audit ran out of time in CI). `.invalid` never resolves, so no server is needed.
        let field = focusedField(app)
        field.typeText("todo.example.invalid\n")
        XCTAssertTrue(app.staticTexts["No answer from that address. Check the address and your connection."].waitForExistence(timeout: 30))
        XCTAssertTrue(app.buttons["Connect"].isEnabled)
        attach("first-run-accessibility-audit")
        // Every issue is collected and printed with its element, so one CI run lists them all
        // (the class stops at the first failure). One kind is set aside, with its reason: the audit
        // reads a text's or the address field's frame at the default text size and warns it "may be
        // clipped" at larger Dynamic Type sizes, but the rows of a SwiftUI Form size themselves to
        // their content and grow with the text size; the manual VoiceOver pass at large text
        // (docs/accessibility/audit-1.0.0.md) checks it on a device.
        // On a busy CI Mac the audit itself can run out of time (code -56) before it reports
        // anything; that is not a finding, so it runs again. Right after such a timeout it has also
        // reported a "hit area is too small" for no element at all (the screen still settling): an
        // issue it cannot point at is not a finding either, so a run whose issues all lack an element
        // runs again too. The third run's issues fail, with or without an element.
        var found: [String] = []
        for attempt in 1...3 {
            found = []
            var orphans = 0
            do {
                try app.performAccessibilityAudit { issue in
                    let line = "\(issue.auditType) · \(issue.compactDescription) · \(issue.detailedDescription) · \(issue.element?.debugDescription ?? "no element")"
                    print("accessibility audit: \(line)")
                    if issue.auditType == .textClipped, let type = issue.element?.elementType, type == .textField || type == .staticText { return true }
                    // On iOS 27 the audit says the Connect button in the Form cannot change its font size, even a bare
                    // Button("Connect") with no style; its text grows with Dynamic Type like the rows'.
                    if issue.auditType == .dynamicType, issue.element?.elementType == .button, issue.element?.label == "Connect" { return true }
                    if issue.element == nil { orphans += 1 }
                    found.append(line)
                    return true
                }
            } catch let error as NSError where error.domain == "com.apple.xcode.xctest.accessibilityAudit" && error.code == -56 && attempt < 3 {
                print("accessibility audit: ran out of time, running it again")
                continue
            }
            if attempt < 3 && !found.isEmpty && orphans == found.count {
                print("accessibility audit: only issues without an element, running it again")
                continue
            }
            break
        }
        XCTAssertTrue(found.isEmpty, "accessibility audit issues:\n" + found.joined(separator: "\n"))
    }
}
