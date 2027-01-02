# Design plan: after the January 1, 2027 audit, and the iPad app in 1.54

Written January 1, 2027, from the 161 pictures on `main`, the code at `511f063`, and `docs/iOS-DESIGN.md`.
The iPhone, Duo, and web pictures were opened one at a time. Most iPad pictures were read several to a sheet, since
they all show the phone-sized strip that group B replaces. No screen passes the newcomer check yet (`grid.py`: 0 of 115
pairs passed), because most have not been read by it and the 18 tried each had a finding or a record to fix.
Nothing here is built. Each step says what the screen is for, the rule it rests on, the files, what it does, and the
check that fails if it is wrong.

## Order of work

Merge #178 and #183 first (they carry #173, #174, and #177). Every iPhone step below edits files they change, and
nothing they fix is repeated here. Line numbers are left out on purpose; names are given instead.

| Group | What | When |
| --- | --- | --- |
| A | Defects the audit found that no open pull request fixes | With 1.53, which waits for the audit fixes |
| B | The iPad app | 1.54 |
| C | Missing functions, in order of how many people meet them | 1.54 if ready, otherwise 1.55. iPad does not wait for them |
| D | Records and fixtures | With the first step that touches the screen |

Website steps do not wait for an app version. They deploy when they merge.

**Every builder loads** `app-method:binding-design-doc-discipline` and `app-method:mobile-first-density-design`.
iPhone and iPad steps add `app-platforms:ios-production-gotchas` and `app-method:native-platform-first`. Website
steps add `app-platforms:web-platform-patterns`. Steps that load something add `app-method:universal-feature-states`.
A step names only what it needs beyond these.

**Every new test** carries the card in `docs/TESTING.md` (MEASURES, IF RED, SEEN RED) and is seen red on the builder's
Mac. Pure Swift rules go in `Store/AppStore.swift` between the `sync-core` marks, where `tools/test_ios_sync.py`
compiles and runs them. New Swift types go inside an already compiled file (iOS-DESIGN §9).

---

## A. Defects

### A1. Replies are never dropped without a word (iPhone, Duo)

**For:** reading what people said back. This is the app's main job, and today it loses replies.
**Found:** `ThreadView.replyView` shows `nestedReplies.prefix(3)` and nothing else. The fourth answer to a reply
cannot be reached and nothing says it exists. The website shows five and then "Show 2 more replies". Replies that are
blocked or deleted also vanish, and a failed pull to refresh is silent while a conversation is on screen.
**Rule:** DECISIONS, "Nothing is thrown away or hidden without a way back". Pre-ship checklist: "No swallowed
`catch {}`: every failure surfaces a banner + haptic."
**Files:** `Views/Thread/ThreadView.swift`, `Store/AppStore.swift` (the rule).
**Behavior:**
- After the third nested reply, a row reads "Show 2 more replies" ("Show 1 more reply"). A tap shows them in place.
  The opened set is a `Set<String>` of post URIs on the view, so a refresh keeps them open.
- `ReplyFold.split(count:shown:limit:)` returns how many to draw and how many are left. Limit is 3.
- A reply that arrives as `.notFound` draws one quiet line, "This post isn't available." A `.blocked` one draws
  "This post is hidden." Someone the person muted or blocked still leaves no trace (`store.hides`).
- When a refresh fails and a conversation is already drawn, `NBErrorBanner` appears above it with Retry.
**Check:** in `tools/test_ios_sync.py`, five replies give 3 drawn and 2 left, and 3 drawn plus 2 left always equals
the count. Seen red by making the function return 0 left. On a device: open a conversation with a reply that has five
answers and count them after the tap.

### A2. Alt text can be canceled, and read while it is written (iPhone, iPad, Duo)

**For:** describing a picture for someone who cannot see it.
**Found:** `AltTextSheet` has only Save. The field is one line, so a real description scrolls out of view.
**Rule:** DECISIONS, "Nothing is thrown away or hidden without a way back"; §1.5, "a root that would go back (sheet,
cover, Duo detail pane) gets a system Close item."
**Files:** `Views/Compose/ComposeView.swift` (`AltTextSheet`).
**Behavior:** Cancel leads and Save trails. The field is `TextField(..., axis: .vertical)` with `lineLimit(3...8)` and
takes focus on opening. Cancel closes without calling `onSave`. Swiping down with changed words asks
"Discard your description?" as the composer does.
**Check:** a UI test in `DuoInteractionTests.swift`: type a description, tap Cancel, open again, and the field holds
what it held before. Seen red by having Cancel call `onSave`.

### A3. Stream says what it does (iPhone, Duo, web)

**For:** sitting back while posts go by.
**Found:** two things. The kicker "STREAM · TURN IT SIDEWAYS FOR MORE ROOM" is an instruction. Newcomers shown the
picture took Start Streaming to mean "begin a live video stream to share with viewers".
**Rule:** owner's rule, "Show role, state, and options through the interface, not explanatory text." §13.1, a kicker is
"the place, and the mode".
**Files:** `Views/Stream/StreamView.swift`, `tools/shots.json` (`StreamView` expects "start streaming"),
`docs/SCREENS.md`.
**Behavior:** the kicker is "STREAM" at every size. The button reads "Play Posts". The place keeps its name. Resume
and Start Over are unchanged. The topic field and its button share one height, and the button reads "Play" and stays
disabled until there are words. The website's button becomes "Play Posts" too.
**Check:** `purpose.py` on the new picture: its "Newcomers say it is for" line no longer says live video. `shots.json`
expects "Play Posts". Three source cards share one top edge and one height: measure the card frames in the picture
after #183, which changes them, before doing more.

### A4. Sign In looks ready or not ready, never broken (iPhone, Duo)

**For:** getting into your own account. Used once, and it is the first thing anyone sees.
**Found:** the disabled button is a 60% fill over its own offset shadow, so the shadow shows through.
"SIGN IN" is both the card's title and the button.
**Rule:** §12.4, "primary actions are filled capsules or accent buttons"; §13.11, a name "is never shown twice".
**Files:** `Views/Auth/LoginView.swift`.
**Behavior:** when `signInReady` is false the fill is opaque `tertiarySystemFill` over paper with no shadow and no
-2pt offset. The card's title bar goes; the cloud and the app's name above it already say where you are. The label is
"Sign In" in sentence case. The link reads "Create an App Password".
**Check:** in the picture, no pixel inside the disabled button differs from its fill except the label. "SIGN IN"
appears once in the recognized text.

### A5. Two answers to one question look like a pair (iPhone, Duo)

**For:** deciding whether to let a stranger write to you.
**Found:** in `RequestsInboxView`, Accept is an SF capsule and Decline is a Syne box of another height. In
`GroupSheetView`, member rows give no sign that a swipe removes someone, and Leave Group and Create Invite Link are
drawn two ways.
**Rule:** §12.4 system controls; §13.11, "Interface = SF: lists, controls".
**Files:** `Views/DMs/DMsView.swift`.
**Behavior:** Decline is `.bordered` and Accept is `.borderedProminent`, both `.controlSize(.large)`, equal widths,
Decline first. The group sheet is a `Form`: a Members section whose rows open the profile and carry a system `Menu`
with Remove for admins, an Invite section with one row, and a last section with Leave Group in the destructive role.
**Check:** picture: both buttons have equal height and width within 1pt. UI test: Remove is reachable without a swipe.

### A6. The engagement chart counts conversation (iPhone, iPad, web)

**For:** seeing which posts people answered (`docs/SCREENS.md`, Analytics: "see which posts people answered").
**Found:** the chart draws likes and reposts and leaves out replies, which the screen's own purpose asks about. The
average line reads "Avg 54.0 ♥ 4.0 ↻", and that last mark is the refresh symbol. The first bar leaves the plot. On a
wide web page two posts make two enormous bars. Readers looking for posting frequency did not find it.
**Rule:** `docs/SCREENS.md`, Analytics; §13.11 for small labels in SF.
**Files:** `Views/Analytics/AnalyticsView.swift`, `js/app.js` (the chart and its dates), `css/styles.css`.
**Behavior:** three stacked series, Replies lowest. Averages are three `LabeledContent` values: Replies, Reposts,
Likes. `chartXScale(domain: -0.5...24.5)`. The web bars are at most 32px wide and start at the left. The y axis uses
whole steps of 1, 2, or 5. The two headings are "How each post did" and "When you post", or "When they post".
The fields read "Look up" and "My posts" on both platforms, in place of Look, Analyze, Mine, and My Profile.
**Check:** `tools/test_web.mjs`: a post with 9 replies and no likes draws a bar taller than one with 3 likes. Seen red
by removing replies from the sum. Axis test: a maximum of 53 gives 0, 20, 40, 60. Skill: `dataviz`.

### A7. Small things, one pull request (web)

**Rule for all:** density rule, "remove chrome"; 375px first.
**Files:** `index.html`, `css/styles.css`, `js/app.js`.
- **Home:** Filters sits on the same row as the three feeds at 375px, as its own comment in the CSS says it should.
  Today it takes a row of 65px alone. Use the slider symbol with the label "Filters" for a screen reader below 480px.
- **Write a post:** Post stays on the first line at 375px. The counter sits beside it, not among the tools.
- **Zero counts:** a card shows no number when it is 0. The button stays.
- **Discard dialog:** both buttons use one case. Discard uses the error color, since it is the one that loses work.
- **Write a post:** newcomers did not find Picture, GIF, and video. Give the three tools their words beside the symbols
  from 480px up, and put them at the left, directly under the words.
- **Timeline:** From and To share one row with the field's Go at 375px, and minus, 1d, and plus sit on the chart.
  The first card starts above 300px. Date fields are at most 180px on a wide page.
- **Gallery and Reader, empty:** keep the sentence and Try Again, and add "Open Home", which has posts.
- **Support and Privacy:** header and body share one left edge.
- **Home, the line above a post:** it says something new or nothing (iOS-DESIGN §13.8, which the website now follows
  too). Remove "From someone you follow" and "Active conversation · N replies" from `js/app.js`, and the icon test for
  the second. A followed person's post then falls through to the lines below it, such as a shared hashtag. Check: a
  post by someone you follow with nine replies has no such line.
**Check:** extend `tools/test_web_touch.mjs`, which already measures a drawn page: at 375px the Filters box and the
Following box share a top edge, and Post and the counter share a row. Seen red by setting `flex-wrap` back.

### A8. A GIF shows its whole self on a wide sheet (Duo open, iPad)

**For:** picking the right GIF, which you can only do if you can see it.
**Found:** the grid is always three columns and 90pt tall, so on the open Duo each cell is over twice as wide as it is
tall and the top and bottom of every GIF are cut off.
**Rule:** density rule 3, "Every cell has the same aspect ratio".
**Files:** `GifPickerView` and `GifThumbnailView` in `Views/Compose/ComposeView.swift`.
**Behavior:** the columns are `GridItem(.adaptive(minimum: 104, maximum: 160), spacing: 8)` and the cell is 4:3 at any
width, in place of the fixed 90pt. The iPhone and the closed Duo keep three columns. The KLIPY field and mark stay,
since its rules ask for them.
**Check:** picture on the open Duo: at least four columns, and the face in the first fixture is whole. Seen red on
today's picture.

---

## B. iPad in 1.54

**For:** the same people, on a bigger display, mostly at home and mostly reading. They want the list and the
conversation together, and a real keyboard when they answer. Today the iPad shows a phone-sized strip, 516pt of a
1376pt display, and wallpaper on the rest. The window's own buttons cover the feed picker, Save on a picture, and the
search field.

**The idea:** the iPad is not a third layout. §10 already describes it: "`horizontalSizeClass == .regular &&
verticalSizeClass == .regular` is the open-Duo layout." Turning on the iPad device family gives it the sidebar, the
primary column, and the right side. The work is where an iPad differs from a Duo: no fold, more width, windows of any
size, a keyboard, and a pointer.

**This cannot be taken back.** Apple does not accept an update that drops a device family the live app supports. B7
comes before submission for that reason.

### B0. The rules, before the code

Edit `docs/iOS-DESIGN.md` in the first commit.

- **§10 title:** "Regular width: the open iPhone Duo, and iPad".
- **§10.1,** replace "The iPhone-only app runs phone-sized on iPad, so it never sees regular/regular there." with:
  "An iPad window that is regular in both directions uses the same layout. A narrow iPad window is compact and uses
  the phone layout, with More. Nothing asks whether the device is an iPad."
- **New §10.15, Columns on a flat display.** "With no fold to meet at, width decides. Under 960pt the two sides are
  equal. From 960pt up, the list is 42% of the width, never under 420pt or over 460pt, and the conversation has the
  rest. Two chosen views (Right Side) are always equal. 960 is wider than the Duo's inner display (951pt), so the Duo
  never changes."
- **New §10.16, Tall windows.** "Top & Bottom is the default under 700pt of width, and Side by Side from 700pt up. A
  choice the person made wins while each side keeps 280pt. Under that the columns stack."
- **New §10.17, Keyboard and pointer.** "Every action in the menu bar also has a button on screen. A control that
  reacts to a finger reacts to a pointer (`hoverEffect`)."
- **New §10.18, One window.** "`UIApplicationSupportsMultipleScenes` is false until `AppStore` is per scene (§10.8)."

**DECISIONS.md entry:** "[iOS] iPad: the open Duo's layout on a flat display. 1.54. One app and two size classes, as
with the Duo. Rejected: a `NavigationSplitView` shell for iPad (a second navigation tree to keep in step, rejected
twice before), and three fixed columns (the sidebar already is one). Deferred: more than one window."

`SCRATCHPAD.md` holds the parity table: add "iPad: native layout" and "Keyboard shortcuts" rows.

### B1. Turn it on

**Files:** `Bsky Dreams.xcodeproj/project.pbxproj`, `Info.plist`, `BskyDreamsApp.swift`.
**Behavior:**
- `TARGETED_DEVICE_FAMILY = "1,2"` in the app target's Debug and Release settings. The other targets already say so.
- `UISupportedInterfaceOrientations~ipad` in `Info.plist` lists all four. It lists two today, and the project file's
  own orientation settings are ignored because `GENERATE_INFOPLIST_FILE` is NO. Apple refuses an iPad build that
  lacks any of the four.
- `AppDelegate`: `isIPadHardware` was there because compatibility mode reports a phone. Keep the `.all` answer and
  correct the comment. This is orientation, not layout, so §10.1 is not broken.
- Do not add a scene manifest.
**Check:** a new test in `tools/test_ios_sync.py` marked `SOURCE RULE:` ("the store refuses the build, and nothing
before upload would say so"). It reads the configurations that belong to the app target by following the target's
configuration list, not by counting matches, and reads the plist with `plistlib`. Seen red three ways: Debug only,
Release only, and three orientations.

### B2. Columns that suit the width

**Files:** `ContentView.swift` (`TabColumns`, `FoldSplitLayout`, `BarInsetCanceller`), `Store/AppStore.swift`.
**Behavior:** one pure type, `ColumnRule`, in `sync-core`:

```swift
enum ColumnRule {
    /// Width of the list when nothing folds (iOS-DESIGN §10.15).
    static func listWidth(total: Double, even: Bool) -> Double {
        if even || total < 960 { return (total / 2).rounded() }
        return min(460, max(420, (total * 0.42).rounded()))
    }
    /// True when the columns go one above the other (§10.16). `sideBySide` is nil until chosen.
    static func stacks(width: Double, height: Double, sideBySide: Bool?) -> Bool {
        if width < 560 { return true }
        if height <= width { return false }
        if let sideBySide { return !sideBySide }
        return width < 700
    }
}
```

- `FoldSplitLayout` gains `even`, passed as `store.secondaryTab != nil`. Its fold branch stays first and unchanged.
  Stacked columns stay equal.
- `store.columnsSideBySideWhenTall` becomes `Bool?`, read with `object(forKey:)`, so a choice already saved on a Duo
  is kept and no choice is nil. The menu's check mark follows what is drawn, not the stored value.
- `FoldGeometry` also carries the measured width and height. Keep one `FoldSplitLayout` in every state, because
  changing containers reloaded the feed (§10.3).
- **Insets.** §10.3 records that the tab view hands its inset to every screen under it, even a column that does not
  touch that edge. On iPad the sidebar is a leading inset, so the right side may get it. Give `BarInsetCanceller` a
  `.leading` case (`want.left`) and set `\.barInsetEdges` to `.leading` on the right side when side by side. It
  measures first, so it does nothing where the inset is 0.

| Window | Sidebar | Space | List | Conversation |
| --- | --- | --- | --- | --- |
| iPad 13-inch, sideways | hidden | 1376 | 460 | 916, two pages (§11.4) |
| iPad 13-inch, sideways | about 320 | 1056 | 444 | 612 |
| iPad 11-inch, sideways | hidden | 1210 | 460 | 750 |
| iPad 13-inch, upright | hidden | 1032 | 433 | 599 |
| iPad 11-inch, upright | hidden | 834 | 417 | 417 |
| iPad mini, upright | hidden | 744 | 372 | 372 |
| Duo, open | hidden | 867 | 434 | 433, as today |
| Duo, turned | hidden | 669 | Top & Bottom, as today | |

The sidebar's width is the system's. The 320 is an estimate; the rule uses what is measured.

**Check:** a case in `tools/test_ios_sync.py` for every row, plus: two chosen views at 1376 are 688 each, and a saved
Side by Side on a 669pt Duo stays side by side. Seen red by changing 960 to 800 (the Duo row fails) and 700 to 660
(the turned Duo fails). On the iPad: the right side's content is as wide as its column with the sidebar open.

### B3. The sidebar, and the bar when it is hidden

**Files:** `ContentView.swift` (`MainAppView`), `Store/AppStore.swift` (`AppTab`).
**Rule:** §1.0, "Navigation chrome is Apple's"; §10.2, "the system's own collapsible sidebar listing every
destination at regular width".
**Behavior:**
- `.defaultAdaptableTabBarPlacement(.sidebar)`, so the iPad opens with the sidebar as the Duo does. The person's own
  choice wins after that.
- **Your own profile.** At regular width there is no way to it, since it sits in More, which is compact only. Add a
  `.tabViewSidebarFooter` row with the avatar and handle that opens the profile through `store.openProfile`. The
  website's sidebar has the same row.
- One name for signing out. Settings says "Log Out" and More says "Sign Out". Both say "Sign Out", as the button that
  let them in says "Sign In".
- TV's symbol is an iPhone. Use `play.tv`.
- Do not hide tabs from the tab bar to shorten it. The Duo's vertical bar draws the same list (§1.6).
**Needs seeing, and what to do:** with the sidebar hidden, iPadOS puts a tab bar at the top center, in the same row as
navigation titles. Two columns have two titles there. If the bar covers a title or a button, give both columns
`.safeAreaPadding(.top, height)` with the tab bar's measured height while the sidebar is hidden. Do not draw a bar of
our own.
**Check:** pictures of Home with the sidebar open and hidden, in both directions: no title, button, or window control
overlaps another. UI test: open your own profile on an iPad starting from Home.

### B4. Each screen on a wide window

| Screen | On iPad |
| --- | --- |
| Home, Search, Notifications, Gallery, Reader, Saved, Analytics | List, and the conversation beside it |
| Messages | Chats, and the chat beside them |
| Conversation, Profile | Two pages from 760pt (§11.4) |
| TV | The video and its conversation, or full screen (§10.13) |
| Stream, Constellation, Timeline | The whole display (§10.4b) |
| Channels, Settings | One column, capped with `nbReadableWidth(680)`. Channels has no cap today |
| Write a post, and other sheets | The system's form size. Write a post uses `.presentationSizing(.page)` |
| A picture | The whole window. #183 already moves Save and Close clear of the window's buttons; only confirm it |
| Sign in | The 440pt card from #183, centered |

**Rules:** §10.9, "Reading lists cap at ~680pt and centre". A popover never opens another sheet, because on iPad that
does nothing and Apple has rejected an app for it. Use popovers only for menus and pickers.
**Words:** "Opens your iPhone's notification settings" becomes "Opens notification settings". The empty right side
reads "Pick a post." and "Its conversation opens right here." Right Side is a named menu above it and needs no
sentence.
**Files:** `ContentView.swift`, `Views/Compose/ComposeView.swift`, `Components/ImageGridView.swift`.
**Check:** open the picture of each screen in both directions. On every one the app fills the window, and no line of
reading text is wider than 680pt.

### B5. Keyboard, pointer, and drag

**Files:** `BskyDreamsApp.swift` (`.commands`), `Views/Compose/ComposeView.swift`, `Components/PostCardView.swift`,
`Views/DMs/DMsView.swift`. **Rule:** new §10.17, and "native platform features before any custom workaround".

| Keys | Does |
| --- | --- |
| Command-N | Write a post (replaces New Window, which does nothing with one window) |
| Command-F | Search, with the field ready |
| Command-1 to Command-4 | Home, Search, Notifications, Reader |
| Command-Return | Post, Reply, or Send, when the button would work |
| Escape | Close the sheet or the open conversation |

- Shortcuts live in `.commands`, so the iPad's menu bar and the Command-key list show them. They act through
  `store.select` and the composer flag, and are disabled when signed out.
- `.hoverEffect(.highlight)` on the post's action buttons and icon buttons.
- A context menu on a post with the same items as its menu button, from one shared builder, so they cannot drift.
- Pictures dropped on the composer go through the same function as picked ones: four at most, sized once (DECISIONS,
  "A picture is sized in pixels and goes up through one door"). Text dropped goes into the words.
**Check:** UI tests with `typeKey`: Command-N opens the composer; Command-Return with an empty composer does not post;
Escape with words in it asks before discarding. Seen red by removing the disabled state.

### B6. Pictures

**Files:** `tools/shots.json`. Each of the 26 Apple screens is taken again on iPad, upright and sideways, from the
native build. The old ones show the strip and prove nothing. Take SelectedNodePanel too: it was refused on iPad as the
wrong screen and never tried on the Duo. Add doors for the iPhone screens that have no picture on any device:
Notifications, Gallery, Reader, TV, Timeline, Messages, Saved, Settings, and More.
Skill: `app-shipping:device-observation-harness`.
Take ImageGridView on the open Duo again: it is in dark mode, with gray bars over the handles and a patch over the
corner of the card, so it shows the tool's covering and not the app.
**Check:** the app's window equals the display in every iPad picture: the four corners are paper, not wallpaper.

### B7. Before the store

- Screenshots for the 13-inch iPad, 2064 by 2752 or sideways. The store will not take the submission without them.
- The listing says iPhone Duo first (DECISIONS, "App Store listing 1.50"). Add one sentence for iPad.
- One pass on the real iPad, under a lease: open, turn, hide the sidebar, resize to a narrow window and back, and
  check the same post is still open. Narrowing hands the conversation to the main stack
  (`setSplitLayoutActive(false)`); widening should bring it back to the right side. It does not today: reopen the
  last pushed post or chat on the right when the window widens.
Skills: `app-store-review:app-store-review`, `app-shipping:store-submission-playbook`, `app-store-screenshots`.

---

## C. Missing functions

### C1. A profile you can look around (iPhone, iPad, Duo, web)

**For:** deciding whether to follow somebody. Replies say more about a person than posts do, and the app shows none.
**Found:** both platforms load `posts_no_replies` and offer nothing else. The counts cannot be tapped. On iPhone there
is no way to write to them, share them, or copy their link, and the handle is shown twice.
**Rule:** density rule, "at most ONE persistent filter row"; §12.4, "Segmented choices are `Picker(.segmented)`"; §1.2,
destinations are `Hashable` structs; §13.11, a name is never shown twice.
**Files:** `Views/Profile/ProfileView.swift`, `Networking/ActorAPI.swift`, `Networking/FeedAPI.swift`,
`ContentView.swift` (`withAppDestinations`), `js/api.js`, `js/app.js`, `index.html`, `css/styles.css`.
**Behavior:**
- One row under the header: Posts, Replies, Media. Filters `posts_no_replies`, `posts_with_replies`,
  `posts_with_media`. Each keeps its own list, cursor, and place (§1.8). In Replies, a card shows what it answers.
- Followers and Following open a list of people. Its title is "Followers" or "Following", rows are `ActorRowView` with
  Follow, and it loads more at the end. Empty: "No followers yet." The API calls gain a `cursor`.
- The same list serves "Liked by" and "Reposted by" (C3): one `PeopleDestination(kind:subject:)` and one
  `PeopleListView`, both in `ProfileView.swift`.
- The menu gains Message (when `viewer` allows it), Share, and Copy Link above Mute.
- The bar's title is empty until the name scrolls away, then shows the name.
- "Network" becomes "Constellation" on iPhone, the name of the place it opens.
- While here: `ConstellationView` asks for the filter `posts_and_replies`, which is not one of Bluesky's names. Use
  `posts_with_replies`.
**Check:** `tools/test_web.mjs`: choosing Replies asks for `posts_with_replies`, and a late answer for Posts does not
land in Replies. Seen red by dropping the check on the chosen filter. iPhone: UI test opens Followers and a person.

### C2. Answer without hunting (iPhone, iPad, Duo, web)

**For:** joining the conversation.
**Found:** nothing on the screen invites a reply until a small speech bubble is tapped. The post you opened looks like
every answer to it, and shows only "3h". Replies come in one order.
**Rule:** §10.11, "the person reads what others have said before adding to it"; §11.1, type grows with its column.
**Files:** `Views/Thread/ThreadView.swift`, `js/app.js` (`renderThread`, `expandInlineReply`), `css/styles.css`.
**Behavior:**
- A one-line field waits at the bottom: "Reply to Ana". A tap opens `InlineReplyView` on the opened post. The speech
  bubble on any reply still answers that reply. On the web the field sits under the opened post. When
  `viewer.replyDisabled` is true, the line "Replies are limited on this post." stands in its place.
- The opened post reads at the size of a 560pt column (`\.nbColumnWidth`), the way the two-page layout already does
  it, and shows the full date and time beneath.
- Under it, "12 replies · 3 reposts · 40 likes", zero counts left out. Reposts and likes open C3.
- A Sort menu in the bar when there are two or more replies: Bluesky's Order, Newest, Most Liked. It sorts answers to
  the opened post only, and is remembered. On the web it is a `<select>` beside the count.
- No replies: the two-page sentence, "No replies yet. You could be the first.", in one column too.
**Check:** sort rule in `tools/test_ios_sync.py` and `tools/test_web.mjs` with the same five replies and a tie, which
keeps its given order. UI test: from a conversation, one tap reaches a field with the keyboard up.

### C3. Who liked and reposted it (iPhone, iPad, Duo)

The website has it (`showEngagers`); the iPhone does not. Uses `app.bsky.feed.getLikes` and `getRepostedBy` with a
cursor, and the list from C1. **Rule:** same verb on each platform. **Files:** `Networking/FeedAPI.swift`,
`Views/Thread/ThreadView.swift`, `Views/Profile/ProfileView.swift`. **Check:** UI test: tap the likes on a post that
has them, and a person's name appears. Errors use the banner with Retry, never an empty list.

### C4. Search is a field and results (iPhone, iPad, Duo, web)

**For:** finding posts and people.
**Found:** the iPhone draws its own field, a Search button the keyboard already has, a bookmark, a filter circle, and
two pickers. The website spends 285 of 812px on the form, and puts Latest, which is an order, beside Posts and
People, which are kinds. Readers started with the button, not the field.
**Rule:** §1.0, never a custom element "standing in for a system element"; density, "one persistent filter row".
**Files:** `Views/Search/SearchView.swift`, `index.html`, `js/app.js`, `css/styles.css`.
**Behavior, Apple:** `.searchable` with `.searchScopes` Posts and People. Return searches. The bar has one Filters menu
with Sort (Latest, Top) and the filters now in the panel, filled when any is on, and a second menu with Save as
Channel and Stream These Posts once there are results. Saved channels show as suggestions while the field is empty.
`SearchState` and `SearchMode` stay. Keep `nbRemembersScroll` keys as they are.
**Behavior, web:** field first, then one row: Posts, People, and a Filters button at the end. Sort, Hide adult
content, and the Advanced fields live in that panel. No Search button at any width; the field is in a `<form>`, and
Return and the keyboard's search key submit it. Keep a visually hidden submit for screen readers. Save as Channel
joins the List and Timeline row. At 375px the first result starts above 200px.
**Check:** `tools/test_web_touch.mjs`: first result's top is under 200px at 375 wide. `tools/test_web.mjs`: Posts with
Latest asks for `sort=latest`, People ignores sort. Seen red by leaving the panel open by default.

### C5. Write to someone you know (iPhone, iPad, Duo)

**Found:** New Message and Add People are blank until two letters are typed, and they ask for a handle, which few
people remember. Nothing says two people make a group.
**Rule:** universal states, an empty screen offers the next thing to do.
**Files:** `Views/DMs/DMsView.swift`.
**Behavior:** before typing, the list shows people from recent chats, then people you follow (`getActorFollows`), at
most 30, without duplicates. The prompt is "Name or handle". A quiet line under the chips reads "2 people: a group"
from the second pick. Invite links move to a menu item, "Join with a Link". The title shows once. Typing searches
after 250ms, and an older answer never replaces a newer one: today each letter starts its own search.
**Check:** the order rule in `tools/test_ios_sync.py`: recent first, then follows, no one twice, never yourself. UI
test: pick a person without typing.

### C6. Only the people talking to you (iPhone, iPad, Duo, web)

**For:** answering. Likes bury replies.
**Files:** `Views/Notifications/NotificationsView.swift`, `Networking/NotificationAPI.swift`, `js/api.js`, `js/app.js`.
**Rule:** the app favors conversation (DECISIONS, "Discover Feed: Personalized, Conversation-Weighted").
**Behavior:** one picker, All and Conversations. Conversations asks the server with `reasons` reply, mention, and quote,
so a page is never filtered down to nothing. A reply's words show up to three lines on the web. The bar's Mark All
Read stays and acts on everything, not on the filter.
**Check:** the request carries the three reasons; with All it carries none.

### C7. The website uses a wide window (web)

**Found:** at 1440px one 640px column sits between two empty sides. The iPad and the Duo put the conversation there.
**Rule:** §10.3, "opens its conversation beside the list"; web pattern, set the breakpoint where the second column
still fits. 240 sidebar, 480 list, 480 conversation: 1200px.
**Files:** `js/app.js` (`showView`, `openThread`), `css/styles.css`, `index.html`.
**Behavior:** from 1200px, opening a post from Home, Search, Notifications, Profile, Gallery, or Reader keeps the list
and draws `#view-thread` beside it. The open post keeps the accent border. Each side scrolls alone. The address is
the same `?view=post` address, Back closes the pane, and a shared link opened fresh shows the conversation alone,
centered. Below 1200px nothing changes, and narrowing with a pane open shows the conversation.
**Check:** in the touch test's browser at 1280: after opening a post, the list's scroll place is the same and both
views have width; at 1100 only one does. Resize from 1600 to 320 with no sideways scroll.

### C8. Constellation fills its space (iPhone, iPad, Duo, web)

**Found:** the map draws small in the middle, names are 9pt and cut at 64pt, and Reset View is the loudest thing there.
Empty circles are the picture's fixture, which has no faces; the code draws them.
**Rule:** §10.4b, it "owns the display"; §11.3, "Glass for what floats".
**Files:** `Views/Constellation/ConstellationView.swift`, `js/app.js`.
**Behavior:** when the map settles, it is scaled and centered so every person fits with 48pt around, between 0.5 and
2.5 times, unless the person has already moved it. Reset does the same. It becomes a round glass button with the fit
symbol and the label "Fit". Names are 12pt caption text, up to 110pt wide, and shown for the person, whoever is
selected, and the eight with the most links. On the web, Map joins the field's row and quiets to an outline once a map
is drawn, since newcomers went to it first, and the card's "Explore connections" reads "Map this person".
**Check:** the fit rule in `sync-core`: for a set of points and a size, each lands inside the margin. Seen red by
leaving out the center.

### C9. Saved posts go where you go (iPhone, iPad, Duo, web)

**For:** finding what you meant to come back to. Saved is only on the device that saved it, and the website has none.
**First, find out:** Bluesky has private bookmarks (`app.bsky.bookmark.createBookmark`, `deleteBookmark`,
`getBookmarks`). Confirm with one read on the test account that an app password may use them. If not, stop here and
record it. Do not use a public record: whether saved things may be public is an open owner question in `SCRATCHPAD.md`.
**Files:** `Networking/FeedAPI.swift`, `SavedPosts` in `Store/AppStore.swift`, `js/api.js`, `js/app.js`, `index.html`.
**Behavior:** saving writes the bookmark and keeps the local copy. On first run, local saves are added and nothing is
removed. Saved appears in the website's sidebar after Stream, and in each web post's menu. Offline, a save waits and
is sent later.
**Check:** the merge rule: a post saved here and one saved elsewhere are both there after; a removal made after both
agreed is removed in both. Skill: `app-data:per-ecosystem-sync-islands`.

### C10. Smaller gaps

- **React to a message.** Long press works and nothing shows it. Double-tap adds the heart, and the message's menu
  leads with the emoji row. Keep the long press. The avatar lines up with the bubble, not with the time under it.
  `Views/DMs/DMsView.swift`. Check: UI test, double-tap adds one heart and a second removes it.
- **Edit your profile.** Name, picture, banner, and words, on your own profile, on all platforms. Write with the
  record's current `cid` so another app's change is not lost, and keep fields this app does not know. Check: an
  unknown field survives a save.
- **Who they talk with.** The website's profile graph is planned for iPhone in `SCRATCHPAD.md`. Build it as a list,
  "Talks with", of five faces that open a profile. The full picture is Constellation.
- **An article's missing picture** shows nothing, not the browser's question mark, and the site's name shows once.
  `Views/Reader/ReaderView.swift`. Check: an article with a broken picture address draws no image box.
- **Times** read "1h", as on the website, not "1h ago".
- **The share extension** shows the app's name and "Opening…" while it works, on paper, not a blank white sheet.
- **Website parity still planned:** media in its own shape with ALT and GIF marks, a place remembered when you come
  back, and the reading typeface. In that order, as separate pull requests, from the notes in `SCRATCHPAD.md`.

---

## D. Records for docs/SCREENS.md

Add these after #183 merges; it changes the same file. They are not added on this branch, to avoid a conflict.

**Change `From:` lines** to words on the screen or `an item`, which the newcomer check asks for: Profile and A post and
its replies become `Home > an item`; Channels becomes `More > Channels`; Home and Sign in become `open`.
**Views to add to sections that exist:** Search gains `SearchView`. Messages gains `NewConversationView`,
`RequestsInboxView`, and `GroupSheetView` only if the sections below are not added. Reader gains `ArticleReaderSheet`.
Share a post gains `ShareSheet`. Write a post gains `ShareViewController`.

### Profile (replaces its table)

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Name, picture, and words | someone who met a new name | decide whether to follow them | most visits | |
| Posts, Replies, and Media | the same | see how they talk, and with whom | most visits | |
| Follow | someone who likes what they read | see their posts from now on | many visits | |
| Followers and Following | someone looking for more people like this | find them | some visits | |
| Timeline, Constellation, Analytics, and Stream | someone who already knows them | see their posts another way | some visits | |
| Message, Share, Mute, Block, and Report | someone with something to say to them, or enough of them | do that | rarely | |

### A post and its replies (replaces its table)

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The post | someone who tapped it | read it whole, with its date | most visits | |
| The replies | the same | follow who said what to whom | most visits | |
| The reply field | someone with something to add | answer | many visits | |
| Show more replies | someone in a long conversation | read the rest | some visits | |
| Likes and reposts | someone curious who agreed | see their names | some visits | |
| Sort | someone with a hundred replies | find the newest or the best liked | rarely | |

### Search (replaces its table, adds `SearchView`)

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The field | someone with words in mind | find who is talking about it | most visits | |
| Posts and People | the same | find a person instead | many visits | |
| Filters | someone with too many results | narrow by date, person, or language, and put the newest first | some visits | |
| Save as Channel | someone who looks for it every week | get back to it without typing | rarely | |

### People (new)

Files: BskyDreams-iOS/Bsky Dreams/Views/Profile/ProfileView.swift, js/app.js
Views: PeopleListView
From: Home > an item > Followers
For: see who follows somebody, or who liked a post

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The people | someone curious about a circle | find someone to read | most visits | |
| Follow | the same | see their posts from now on | some visits | |

### New message (new)

Files: BskyDreams-iOS/Bsky Dreams/Views/DMs/DMsView.swift
Views: NewConversationView
From: Messages > New Message
For: write to one person, or start a group

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The people you know | someone with a friend in mind | write to them | most visits | |
| The field | someone whose friend is not listed | find them by name | many visits | |
| Group name | someone who picked two or more | tell this group from the others | some visits | |
| Join with a Link | someone sent an invitation | get into that group | rarely | |

### Message requests (new)

Files: BskyDreams-iOS/Bsky Dreams/Views/DMs/DMsView.swift
Views: RequestsInboxView
From: Messages > Requests
For: decide whether a stranger may write to you

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Who it is, and what they wrote | someone with a request | judge whether they know them | most visits | |
| Accept and Decline | the same | answer, or make it go away | most visits | |

### A group (new)

Files: BskyDreams-iOS/Bsky Dreams/Views/DMs/DMsView.swift
Views: GroupSheetView
From: Messages > an item > an item
For: see who is in a group, and change it

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The members | someone unsure who is reading | check before writing | most visits | |
| Add People | someone whose friend is missing | bring them in | some visits | |
| Invite link | someone with many to add | let them join by themselves | rarely | |
| Leave Group, and Remove | someone who is done, or who runs the group | get out, or take someone out | rarely | |

### The sidebar on iPad and the open Duo (new)

Files: BskyDreams-iOS/Bsky Dreams/ContentView.swift
Views: MainAppView
From: open
For: go to another part of the app

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The places | anyone | move to another screen | most visits | |
| Your name and picture | someone who wants to see their own posts | open their profile | some visits | |
| Right Side | someone who wants two things at once | choose what sits beside the list | some visits | |

**Analytics** rows use the new words: "Look up" and "My posts". **Stream** rows use "Play Posts". **Notifications**
gains a row: Conversations, someone with many likes, find who wrote to them, many visits.

**The website's top bar** (the cloud, and the person's picture) has no row, and the check asks for one on every web
screen. Add "The cloud and your picture" to The sidebar: someone anywhere, go Home or to their account, many visits.
**Gives the answer away:** reword "Came to" for A person's card ("find out who this is"), The count ("not get cut
off"), The speech bubble ("keep strangers out of it"), and From and To ("go back to last month").

**Fixtures** (`tools/shots_web.js`, `Shots/ShotsServer.swift`): faces for the people, at least six pictures, three
article links, a reply with five answers, and one request. Gallery and Reader have only ever been pictured empty, and
Constellation only without faces, so their filled designs are still ungraded.

## Left alone on purpose

- More than one iPad window (§10.8), and a Mac app, which is not shipped.
- Custom feeds and lists made on Bluesky. The three feeds are a decision about what the app is for, so adding others is
  a new proposal, not a gap.
- Renaming Stream, Constellation, or Channels. Only the words on buttons change.
