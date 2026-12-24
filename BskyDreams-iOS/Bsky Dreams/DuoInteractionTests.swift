import XCTest

/// Drives the app on a real device the way a person would (taps, not launch doors), so
/// interaction bugs can be found without asking anyone to tap. Run with
/// `xcodebuild test -scheme BskyDreamsScreenshots -only-testing:BskyDreamsScreenshots/DuoInteractionTests`.
/// The app must already be signed in on the device.
final class DuoInteractionTests: XCTestCase {
    override func setUp() { continueAfterFailure = true }

    private func launch(_ env: [String: String]) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchEnvironment = env
        app.launch()
        return app
    }

    private func report(_ app: XCUIApplication, _ label: String) {
        // (XCTest screenshots are black on the Duo; captured from outside instead.)
        let shot = app.screenshot()
        let a = XCTAttachment(screenshot: shot)
        a.name = label
        a.lifetime = .keepAlways
        add(a)
    }

    /// Messages: tap a chat row; the chat should open (its message field appears).
    func testMessagesRowOpensChat() throws {
        let app = launch(["BSKY_START_VIEW": "dms", "BSKY_SECOND_COLUMN": "none"])
        sleep(8)
        report(app, "messages-before")
        let row = app.buttons.containing(NSPredicate(format: "label CONTAINS[c] %@", "Kee")).firstMatch
        let rowExists = row.waitForExistence(timeout: 10)
        print("[DuoTest] messages row exists=\(rowExists) frame=\(row.frame) hittable=\(row.isHittable)")
        if rowExists {
            row.tap()
        } else {
            XCTFail("No chat row named Kee; refusing to tap blind"); return
        }
        sleep(3)
        report(app, "messages-after-tap")
        let field = app.textFields["Message..."]
        print("[DuoTest] chat field exists=\(field.exists)")
        XCTAssertTrue(field.exists, "Tapping a chat row should open the chat")
        sleep(10)   // held open for an outside capture (dark-text audit)
    }

    /// Messages: switch between chats (pane layout, then One Column).
    func testMessagesSwitchChats() throws {
        for layout in ["none", "single"] {
            let app = launch(["BSKY_START_VIEW": "dms", "BSKY_SECOND_COLUMN": layout])
            sleep(8)
            for name in ["Kee", "Zoe", "Test"] {
                let row = app.buttons.containing(NSPredicate(format: "label CONTAINS[c] %@", name)).firstMatch
                let found = row.waitForExistence(timeout: 6)
                print("[DuoTest] \(layout) row \(name) found=\(found) hittable=\(found && row.isHittable)")
                XCTAssertTrue(found && row.isHittable, "\(layout): chat row \(name) should be tappable")
                if found && row.isHittable { row.tap() }
                sleep(3)
                let field = app.textFields["Message..."].exists
                let title = app.navigationBars.allElementsBoundByIndex.map { $0.identifier }.joined(separator: " | ")
                XCTAssertTrue(field, "\(layout): tapping \(name) should open the chat; navBars=\(title)")
                report(app, "\(layout)-after-\(name)")
                if layout == "single" {
                    // Back to the list for the next tap: the system back button.
                    let back = app.buttons.matching(NSPredicate(format: "label IN %@ OR identifier == %@", ["Back", "Messages"], "BackButton")).firstMatch
                    if back.exists { back.tap(); sleep(2) } else {
                        // Edge swipe back.
                        app.coordinate(withNormalizedOffset: CGVector(dx: 0.0, dy: 0.5))
                            .press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.6, dy: 0.5)))
                        sleep(2)
                    }
                    XCTAssertTrue(app.buttons.containing(NSPredicate(format: "label CONTAINS[c] %@", "Zoe")).firstMatch.waitForExistence(timeout: 5),
                                  "Back from \(name) should return to the chat list")
                }
            }
            app.terminate()
        }
    }

    /// Constellation: tap a person by name, drag the background, pinch.
    func testConstellationTapSelectsNode() throws {
        let app = launch(["BSKY_START_VIEW": "constellation"])
        let seed = app.descendants(matching: .any)
            .matching(NSPredicate(format: "label ENDSWITH %@", "the center")).firstMatch
        let found = seed.waitForExistence(timeout: 30)
        sleep(4)   // let the simulation settle
        print("[DuoTest] seed found=\(found) frame=\(seed.frame)")
        report(app, "constellation-before")
        guard found else { XCTFail("No center node"); return }
        seed.tap()
        sleep(2)
        let panel = app.staticTexts["VIEW PROFILE"].exists || app.buttons.containing(NSPredicate(format: "label CONTAINS[c] %@", "profile")).firstMatch.exists
        print("[DuoTest] after tap: panel=\(panel) selected=\(seed.isSelected)")
        report(app, "constellation-after-tap")
        XCTAssertTrue(panel, "Tapping a person should open their panel")
        // Drags are not asserted here: synthetic drags near the leading edge or the top
        // band are claimed by the system's sidebar and bar gestures (2026-11-16); the owner
        // verified drag and pan by hand.
    }

    /// GIFs in a list (Search): scroll away and back. Asserts that GIFs still draw; whether
    /// every one did is judged from the captures.
    func testGifsInList() throws {
        let app = launch(["BSKY_SEARCH_QUERY": "domain:static.klipy.com"])
        sleep(10)
        report(app, "gifs-top")
        let scroll = app.scrollViews.firstMatch
        for i in 0..<4 { scroll.swipeUp(); sleep(2); report(app, "gifs-scroll-\(i)") }
        for _ in 0..<4 { scroll.swipeDown() }
        sleep(3)
        report(app, "gifs-back-top")
        let gifs = app.descendants(matching: .any).matching(identifier: "gif").count
        XCTAssertGreaterThan(gifs, 0, "A search for GIF links should still draw GIFs after scrolling away and back")
    }

    /// Place memory (iOS-DESIGN §1.8): scroll Home, go to another view and to another feed,
    /// come back; the same posts should be on screen.
    func testHomeRemembersPlace() throws {
        let app = launch(["BSKY_START_VIEW": "home", "BSKY_SECOND_COLUMN": "single"])
        sleep(10)
        let scroll = app.scrollViews.firstMatch
        for _ in 0..<4 { scroll.swipeUp(); sleep(1) }
        sleep(2)
        report(app, "home-scrolled")
        let beforeSearch = topAuthors(app)
        XCTAssertFalse(beforeSearch.isEmpty, "Home should show posts after scrolling")
        // Another view, then back.
        tapTab(app, "Search"); sleep(3); report(app, "away-search")
        tapTab(app, "Home"); sleep(3)
        report(app, "home-after-search")
        XCTAssertEqual(topAuthors(app), beforeSearch, "Home should keep its place across a visit to Search")
        // Another feed, then back. The picker scrolled away, so return to it with the logo.
        for _ in 0..<12 { scroll.swipeDown() }; sleep(2)
        for _ in 0..<3 { scroll.swipeUp(); sleep(1) }
        sleep(2)
        let beforeTrending = topAuthors(app)
        XCTAssertFalse(beforeTrending.isEmpty, "Conversations should show posts after scrolling")
        for _ in 0..<12 { scroll.swipeDown() }; sleep(2)
        app.buttons["Trending"].firstMatch.tap(); sleep(6); report(app, "trending")
        app.buttons["Conversations"].firstMatch.tap(); sleep(3)
        report(app, "home-after-trending")
        XCTAssertEqual(topAuthors(app), beforeTrending, "Conversations should keep its place across a visit to Trending")
    }

    private func tapTab(_ app: XCUIApplication, _ name: String) {
        let b = app.buttons.matching(NSPredicate(format: "label == %@", name)).firstMatch
        if b.waitForExistence(timeout: 5) { b.tap() } else { print("[DuoTest] no tab \(name)") }
    }

    /// The first three handles on screen, without positions.
    private func topAuthors(_ app: XCUIApplication) -> [String] {
        // A card's name and handle are one button, "Name, @handle".
        Array(app.buttons.matching(NSPredicate(format: "label CONTAINS ', @'")).allElementsBoundByIndex.prefix(60)
            .filter { $0.frame.minY > 0 && $0.frame.minY < 1000 }
            .map { $0.label }.prefix(3))
    }

    /// A 9:16 video in a post: shown whole over its blur, play button centred.
    func testVerticalVideo() throws {
        let app = launch(["BSKY_OPEN_POST": "at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.post/3myi2ihquwk26"])
        sleep(12)
        let views = app.scrollViews.allElementsBoundByIndex
        print("[DuoTest] scroll views: \(views.map { $0.frame })")
        if let left = views.min(by: { $0.frame.minX < $1.frame.minX }) { left.swipeUp(velocity: .slow) }
        sleep(10)
        let play = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Play video")).firstMatch
        XCTAssertTrue(play.exists && play.isHittable, "A vertical video should offer a play button")
    }

    // MARK: - Account functions (owner authorised, 2026-11-28: own posts only, posts marked
    // as Bsky Dreams tests). The stamp makes each run's posts findable on the public API.

    private var stamp: String { ProcessInfo.processInfo.environment["BSKY_STAMP"] ?? "t0" }
    private let me = "laserdiscleftist.bsky.social"

    private func type(into app: XCUIApplication, _ text: String) {
        let editor = app.textViews.firstMatch
        print("[DuoTest] editor exists=\(editor.waitForExistence(timeout: 5))")
        editor.tap()
        editor.typeText(text)
    }

    private func tapPost(_ app: XCUIApplication) {
        let post = app.buttons.matching(NSPredicate(format: "label == %@", "Post")).firstMatch
        print("[DuoTest] post button exists=\(post.waitForExistence(timeout: 5)) enabled=\(post.isEnabled)")
        post.tap()
    }

    /// Compose a text post with a hashtag and a link from Home's New Post button.
    func testComposePost() throws {
        let app = launch(["BSKY_START_VIEW": "home"])
        sleep(6)
        let newPost = app.buttons["New Post"].firstMatch
        XCTAssertTrue(newPost.waitForExistence(timeout: 8), "Home should offer New Post")
        newPost.tap()
        sleep(2)
        type(into: app, "Bsky Dreams test \(stamp): posting from the redesigned app. #BskyDreamsTest https://bskydreams.com")
        sleep(4)   // link preview fetch
        report(app, "compose-filled")
        tapPost(app)
        sleep(8)
        XCTAssertFalse(app.textViews.firstMatch.exists, "The composer should close once the post is sent")
    }

    /// Cancel asks before it throws away typed words, and closes an empty composer at
    /// once. Sends nothing.
    func testCancelAsksBeforeDiscarding() throws {
        let app = launch(["BSKY_START_VIEW": "home"])
        sleep(6)
        let newPost = app.buttons["New Post"].firstMatch
        XCTAssertTrue(newPost.waitForExistence(timeout: 8), "Home should offer New Post")
        newPost.tap(); sleep(2)
        type(into: app, "A draft that is never sent")
        app.buttons["Cancel"].firstMatch.tap()
        let discard = app.buttons["Discard Post"]
        XCTAssertTrue(discard.waitForExistence(timeout: 4), "Cancel should ask before discarding")
        report(app, "compose-discard")
        discard.tap(); sleep(2)
        XCTAssertFalse(app.textViews.firstMatch.exists, "Discard Post should close the composer")
        newPost.tap(); sleep(2)
        app.buttons["Cancel"].firstMatch.tap(); sleep(2)
        XCTAssertFalse(app.textViews.firstMatch.exists, "An empty composer should close at once")
    }

    /// On the run's test post: like, repost, quote, reply (all from the conversation view).
    func testInteractOnOwnPost() throws {
        let uri = ProcessInfo.processInfo.environment["BSKY_POST"] ?? ""
        // One Column: the conversation is the only thing on screen, so every query below
        // can only find the test post's own buttons (the pane layout put Home's feed first).
        let app = launch(["BSKY_OPEN_POST": uri, "BSKY_SECOND_COLUMN": "single"])
        sleep(8)
        func count(_ label: String) -> Int {
            app.buttons.matching(NSPredicate(format: "label == %@", label)).count
        }
        print("[DuoTest] buttons: Like=\(count("Like")) Unlike=\(count("Unlike")) Repost=\(count("Repost")) Reply=\(count("Reply"))")
        guard count("Like") + count("Unlike") == 1 else {
            XCTFail("Expected exactly one post on screen; refusing to tap"); return
        }
        func btn(_ label: String) -> XCUIElement {
            app.buttons.matching(NSPredicate(format: "label == %@", label)).firstMatch
        }
        // Like
        print("[DuoTest] like exists=\(btn("Like").waitForExistence(timeout: 8))")
        btn("Like").tap(); sleep(3)
        XCTAssertTrue(btn("Unlike").exists, "Like should turn into Unlike")
        // Repost
        btn("Repost").tap(); sleep(1)
        let sheetRepost = app.buttons.matching(NSPredicate(format: "label == %@", "Repost")).element(boundBy: 1)
        print("[DuoTest] repost dialog buttons: \(app.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'repost' OR label CONTAINS[c] 'quote'")).allElementsBoundByIndex.map { $0.label })")
        if sheetRepost.exists { sheetRepost.tap() }
        else if let last = app.buttons.matching(NSPredicate(format: "label == %@", "Repost")).allElementsBoundByIndex.last { last.tap() }
        sleep(3)
        XCTAssertTrue(btn("Undo repost").exists, "Repost should turn into Undo repost")
        // Quote
        btn("Undo repost").tap(); sleep(1)
        let quote = btn("Quote Post")
        print("[DuoTest] quote exists=\(quote.waitForExistence(timeout: 3))")
        quote.tap(); sleep(2)
        type(into: app, "Bsky Dreams test \(stamp): quoting my own test post.")
        tapPost(app); sleep(6)
        // Reply
        btn("Reply").tap(); sleep(2)
        let field = app.textFields.matching(NSPredicate(format: "placeholderValue CONTAINS[c] 'reply'")).firstMatch
        let fieldTV = app.textViews.firstMatch
        let target = field.exists ? field : fieldTV
        print("[DuoTest] reply field textField=\(field.exists) textView=\(fieldTV.exists)")
        target.tap(); target.typeText("Bsky Dreams test \(stamp): replying to my own test post.")
        sleep(1)
        tapPost(app); sleep(6)
        print("[DuoTest] done")
    }

    private func btn(_ app: XCUIApplication, _ label: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    /// Undo like and repost, and Save for Later, on the run's test post (One Column).
    func testUndoAndSave() throws {
        let uri = ProcessInfo.processInfo.environment["BSKY_POST"] ?? ""
        let app = launch(["BSKY_OPEN_POST": uri, "BSKY_SECOND_COLUMN": "single"])
        sleep(8)
        // Only the test post is liked and reposted on this screen (its own reply isn't),
        // so "Unlike" and "Undo repost" can only mean the test post.
        let unlikes = app.buttons.matching(NSPredicate(format: "label == 'Unlike'")).count
        let undos = app.buttons.matching(NSPredicate(format: "label == 'Undo repost'")).count
        print("[DuoTest] unlike=\(unlikes) undo repost=\(undos)")
        guard unlikes == 1, undos == 1 else { XCTFail("Expected exactly the test post liked and reposted"); return }
        btn(app, "Unlike").tap(); sleep(3)
        XCTAssertTrue(btn(app, "Like").exists, "Unlike should turn back into Like")
        btn(app, "Undo repost").tap(); sleep(1)
        let undo = btn(app, "Undo Repost")
        print("[DuoTest] undo dialog=\(undo.waitForExistence(timeout: 3))")
        undo.tap(); sleep(3)
        XCTAssertTrue(btn(app, "Repost").exists, "Undo Repost should turn back into Repost")
        btn(app, "More actions").tap(); sleep(1)
        let save = btn(app, "Save for Later")
        print("[DuoTest] save item=\(save.waitForExistence(timeout: 3))")
        save.tap(); sleep(1)
        btn(app, "More actions").tap(); sleep(1)
        XCTAssertTrue(btn(app, "Remove from Saved").waitForExistence(timeout: 3), "Save for Later should save the post")
        app.tap()   // dismiss the menu
    }

    /// A GIF post from the Klipy picker, and a post that mentions the account.
    func testGifAndMention() throws {
        let app = launch(["BSKY_START_VIEW": "home"])
        sleep(6)
        btn(app, "New Post").tap(); sleep(2)
        btn(app, "Attach GIF").tap(); sleep(5)
        let cell = app.buttons.matching(identifier: "gif-cell").firstMatch
        print("[DuoTest] gif cells=\(app.buttons.matching(identifier: "gif-cell").count)")
        XCTAssertTrue(cell.exists, "The GIF picker should offer GIFs")
        cell.tap(); sleep(3)
        type(into: app, "Bsky Dreams test \(stamp): a GIF from the picker.")
        tapPost(app); sleep(10)
        XCTAssertFalse(app.textViews.firstMatch.exists, "A GIF post should send and close the composer")

        btn(app, "New Post").tap(); sleep(2)
        type(into: app, "Bsky Dreams test \(stamp): mentioning myself @\(me) to check mentions.")
        sleep(2)
        tapPost(app); sleep(6)
        XCTAssertFalse(app.textViews.firstMatch.exists, "A post with a mention should send and close the composer")
    }

    /// An image post: can the photo picker be driven? (logs what it finds)
    func testImagePost() throws {
        let app = launch(["BSKY_START_VIEW": "home"])
        sleep(6)
        btn(app, "New Post").tap(); sleep(2)
        btn(app, "Attach image").tap(); sleep(4)
        let imgs = app.images.count, cells = app.cells.count, other = app.scrollViews.count
        print("[DuoTest] picker images=\(imgs) cells=\(cells) scrolls=\(other)")
        // Only a picture the test put there itself (a screenshot of the app): never a
        // person's own photos (the first run posted a real one, 2026-11-28).
        let photo = app.images.matching(NSPredicate(format: "label CONTAINS[c] 'Screenshot'")).firstMatch
        print("[DuoTest] first photo=\(photo.exists) \(photo.exists ? photo.label : "")")
        if photo.exists {
            photo.tap(); sleep(1)
            let add = app.buttons.matching(NSPredicate(format: "label == 'Add' OR label == 'Done'")).firstMatch
            if add.exists { add.tap() }
            sleep(4)
            type(into: app, "Bsky Dreams test \(stamp): an image from the photo library.")
            sleep(1)
            tapPost(app); sleep(15)
            XCTAssertFalse(app.textViews.firstMatch.exists, "An image post should send and close the composer")
        } else {
            throw XCTSkip("No screenshot in the photo picker to post; image posting was not tested")
        }
    }

    /// Delete a test post through its ••• menu (One Column, only that post on screen).
    func testDeleteOwnPost() throws {
        let uri = ProcessInfo.processInfo.environment["BSKY_POST"] ?? ""
        let app = launch(["BSKY_OPEN_POST": uri, "BSKY_SECOND_COLUMN": "single"])
        sleep(8)
        let more = app.buttons.matching(NSPredicate(format: "label == 'More actions'"))
        print("[DuoTest] more buttons=\(more.count)")
        guard more.count == 1 else { XCTFail("Expected one post on screen"); return }
        more.firstMatch.tap(); sleep(1)
        btn(app, "Delete Post").tap(); sleep(1)
        let confirm = btn(app, "Delete")
        print("[DuoTest] confirm=\(confirm.waitForExistence(timeout: 3))")
        confirm.tap()
        XCTAssertTrue(more.firstMatch.waitForNonExistence(timeout: 10), "The deleted post should leave the screen")
    }

    /// Inline reply from Home (phone-style: One Column, so Reply opens the box in the feed),
    /// on the run's test post, found by its text.
    func testInlineReply() throws {
        let app = launch(["BSKY_START_VIEW": "home", "BSKY_SECOND_COLUMN": "single"])
        sleep(4)
        // Following, newest first: the test post is at the top.
        app.buttons["Following"].firstMatch.tap(); sleep(6)
        let replies = app.buttons.matching(NSPredicate(format: "label == 'Reply'"))
        print("[DuoTest] reply buttons=\(replies.count)")
        let firstPostText = app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Bsky Dreams test \(stamp)")).firstMatch
        print("[DuoTest] test post visible=\(firstPostText.waitForExistence(timeout: 5))")
        guard firstPostText.exists else { XCTFail("Test post not at top"); return }
        // The Reply button of that post: the first one below its text.
        let textBottom = firstPostText.frame.maxY
        guard let reply = replies.allElementsBoundByIndex.filter({ $0.frame.minY >= textBottom })
            .min(by: { $0.frame.minY < $1.frame.minY }) else { XCTFail("No reply button under the test post"); return }
        reply.tap(); sleep(2)
        let field = app.textFields.firstMatch
        print("[DuoTest] inline field=\(field.waitForExistence(timeout: 4))")
        field.tap(); field.typeText("Bsky Dreams test \(stamp): an inline reply from Home.")
        tapPost(app); sleep(6)
        XCTAssertFalse(app.textFields.firstMatch.exists, "The reply box should close once the reply is sent")
    }

    /// An article link post (a real news article), the card fetched from the page.
    func testArticlePost() throws {
        let app = launch(["BSKY_START_VIEW": "home"])
        sleep(5)
        btn(app, "New Post").tap(); sleep(2)
        type(into: app, "Bsky Dreams test \(stamp): sharing an article. https://www.npr.org/sections/science/")
        sleep(6)
        tapPost(app); sleep(8)
        XCTAssertFalse(app.textViews.firstMatch.exists, "An article post should send and close the composer")
    }
}
