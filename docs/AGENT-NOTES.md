# Agent notes: the rules that are Bsky Dreams' own

Moved word for word from `AGENTS.md` on December 22, 2026, when it was cut to
the facts every session needs. These rules bind exactly as if they were still
there. The method both platforms share with other apps is
`docs/AGENT-RULES.md`.

## Platforms

### Feature Parity Model

Both platforms implement the same core feature set. Platform-specific
implementation choices are acceptable and expected (e.g., AVPlayer on iOS
vs. HLS.js on web; Keychain vs. localStorage for auth). What should stay
in sync:

- Which views/features exist
- Core UX flows (compose, thread navigation, reader modes)
- Design language: Neubrutalism + Memphis hybrid, same color tokens
- AT Protocol usage (same endpoints, same lexicon handling)

When a feature exists on one platform but not the other, it is tracked in
SCRATCHPAD.md under the per-platform status tables.

---

## Web App

### Tech Stack

- **Rendering:** Vanilla HTML/JS — no framework, no build step required
- **Styling:** Custom CSS (mobile-first, CSS custom properties for theming)
- **API:** BlueSky AT Protocol HTTP API (`https://bsky.social/xrpc/*`) via fetch
- **Auth:** App password stored in localStorage (user-provided, never sent to any backend other than bsky.social)
- **Deployment:** GitHub Pages static hosting (branch: main, root: /)

### Key Directories

- `/` — Root: index.html, AGENTS.md, CLAUDE.md, SCRATCHPAD.md, DECISIONS.md, README.md
- `/css/` — Stylesheets (styles.css is the single main stylesheet)
- `/js/` — JavaScript modules (app.js, api.js, auth.js, Readability.js, hls.min.js, d3.min.js)
- `/assets/` — Static assets (icons, images)

### How to Run Locally

```
open index.html
# or
python3 -m http.server 8080  # then visit http://localhost:8080
```

No build step required. The app runs as a static file.

### How to Deploy

1. Push changes to `main` branch
2. GitHub Pages serves from root of `main` automatically
3. Live URL: https://bskydreams.com

### Web Conventions

- All API calls go through `js/api.js` — never call `fetch` against bsky.social directly from other files
- Auth state (JWT session) is managed exclusively in `js/auth.js`
- CSS custom properties (variables) are defined in `:root` in `styles.css`
- Mobile-first: all media queries use `min-width` breakpoints
- Semantic HTML throughout — use `<article>`, `<section>`, `<nav>`, `<button>` appropriately
- No inline styles — all styling via CSS classes
- Error states must be user-visible (not just console logs)
- **Navigation**: All nav items live inside `#channels-sidebar`. On desktop (≥768px) the
  sidebar is always open; on mobile it is a slide-in drawer. Do not add nav items to the
  top bar.
- **Compose**: Link preview, GIF picker, and post-settings panels are toggled by toolbar
  buttons inside the compose form. State lives in `composeLinkEmbed`, `composeImages`, and
  the gate `<select>` elements. Clean up on every successful post and on `showView('compose')`.
- **IntersectionObserver cleanup**: Any `IntersectionObserver` created for a view must be
  disconnected in `showView()` when leaving that view to prevent memory leaks.

### Web Constraints

- GitHub Pages static deployment only — no server runtime, no Node.js
- Zero-cost tools only — no paid APIs, no paid hosting
- No build pipeline — everything must work as plain HTML/CSS/JS
- User credentials (app password) stored in localStorage only, never transmitted anywhere except bsky.social
- AT Protocol base URL: `https://bsky.social/xrpc/` for all API calls
- Chat API base URL: `https://api.bsky.chat/xrpc/` for `chat.bsky.convo.*` endpoints
- GIF provider: Klipy (`api.klipy.com`) — key hardcoded as `KLIPY_KEY` in `app.js`; GIFs posted as `app.bsky.embed.external` (CDN URL) to preserve animation
- Reader: CORS proxy chain codetabs.com → corsproxy.io → allorigins.win (18s timeout each)

### Do Not Touch (Web)

- `.git/` directory
- GitHub Pages deployment settings (configured in repo settings, branch: main)

---

## iOS App

### Tech Stack

- **Language / UI:** Swift 6, SwiftUI (`@Observable`, iOS 18.6+ deployment target)
- **Local persistence:** SwiftData (SeenPost, SavedSearch, CachedPreferences)
- **Auth storage:** Keychain via Security framework (`kSecAttrAccessibleAfterFirstUnlock`)
- **API:** AT Protocol HTTP API via `URLSession` async/await — no SDK
- **Video:** AVPlayer + HLS (single shared instance per TV session)
- **Reader:** `URLSession` fetch (no CORS on iOS) + off-screen `WKWebView` for DOM extraction
- **Fonts:** Syne + Inter loaded from `Resources/Fonts/` (registered in Info.plist)
- **Deployment:** **cloud build → App Store** (DEFAULT) — `gh workflow run appstore-build.yml -f platform=ios`; the dev Mac's beta macOS can't ship locally (ITMS-90301), so do NOT `xcodebuild archive` locally. See `docs/CLOUD-SUBMISSION.md`. Live: https://apps.apple.com/us/app/bsky-dreams/id6760909675

### Key Directories

- `BskyDreams-iOS/Bsky Dreams/` — All Swift source
  - `App/` — Entry point, app delegate config
  - `Auth/` — AuthManager, KeychainManager
  - `Models/` — Codable AT Protocol types (Post, Actor, Notification, etc.)
  - `Networking/` — ATProtocolClient (all API calls go here)
  - `Store/` — AppStore (@Observable global state, navigation path)
  - `Views/Feed/` — FeedView, InlineReplyView
  - `Views/Search/` — SearchView
  - `Views/Thread/` — ThreadView
  - `Views/Profile/` — ProfileView
  - `Views/Notifications/` — NotificationsView
  - `Views/DMs/` — DMsView, ChatView, NewConversationView
  - `Views/Gallery/` — GalleryView, GalleryCardView
  - `Views/TV/` — TVView, TVVideoCell, TVOverlayView, AVPlayerFillView
  - `Views/Reader/` — ReaderView, ArticleReaderSheet, ArticleWebView
  - `Views/Analytics/` — AnalyticsView
  - `Views/Constellation/` — ConstellationView
  - `Views/Compose/` — ComposeView
  - `Views/Stream/` — StreamView (landscape slideshow)
  - `Components/` — PostCardView, AvatarView, RichTextView, ImageGridView, etc.
  - `ContentView.swift` — RootView, MainAppView, SidebarView, DetailView, SettingsView

### How to Run Locally

Open the repo-root `BskyDreams.xcworkspace` in Xcode, select an iOS 18.6+ physical
device (no local simulators), and press Run. No build scripts or dependencies to
install — all third-party code is absent (pure Apple frameworks only).

### iOS Conventions

- **Binding design contract**: `docs/iOS-DESIGN.md` governs all iOS UI/IA — navigation, the four required feature states (loading/empty/error/offline), brand-vs-semantic color, Dynamic Type, haptics taxonomy, accessibility, and image loading. Quote a rule before adding any new view/sheet/picker/nav level; if no rule fits, add the rule there first. **Build gotcha**: the Xcode project uses file-system-synchronized groups that intermittently fail to pick up brand-new `.swift` files — inline new types into an already-compiled file (`AppStore.swift`, `DesignSystem.swift`) instead of creating new files; new `.xcassets` entries are picked up by `actool` regardless.
- All AT Protocol API calls go through `ATProtocolClient.shared` — never call `URLSession` directly from views
- Auth state is owned exclusively by `AuthManager` — views read via `@Environment(AuthManager.self)`
- Global navigation state lives in `AppStore.navigationPath: NavigationPath` — push `PostDestination`, `ProfileDestination`, or `HashtagDestination`
- All views use `.toolbarBackground(.regularMaterial, for: .navigationBar)` + `.toolbarBackground(.visible, for: .navigationBar)` to prevent content scrolling behind the nav bar
- Avatars are **circular** everywhere (`.clipShape(.circle)`) — this is an intentional divergence from the web app's square neubrutalist style, chosen for native iOS ergonomics
- Post author header layout: name on top, @handle below (stacked VStack), tappable relative time badge at trailing edge
- Action bar "..." menu contains: Share, Open in Bluesky, Report — no standalone share button
- `RichTextView` uses `.system(size: 15)` as base font (not `.inter`) to ensure emoji and Unicode render correctly; the Inter font family does not include emoji glyphs
- `PostDestination.post` is optional — notification tap navigation provides only a URI
- TV: single shared `AVPlayer` instance; mute briefly on item swap to prevent audio pop; `containerRelativeFrame([.horizontal, .vertical])` for full-screen paging (not GeometryReader)
- Reader: strip external resources (img, script, link, iframe, video) from fetched HTML before loading into extractor WKWebView — prevents network churn and WEBP errors in the extractor process
- **Conversation view** (formerly "Thread view"): all user-visible text uses "Conversation" — toolbar title, loading indicator, and "Continue" link. Never use "Thread" in UI labels.
- **Share Extension → open containing app**: Traverse the UIResponder chain with `NSSelectorFromString("openURL:options:completionHandler:")` and pass `nil` for options — full implementation in DECISIONS.md. **Never retry:** `extensionContext?.open()` (returns `false`), deprecated `openURL:` selector (force-blocked), or any dictionary for options (crashes on `universalLinksOnly`). The Share Extension's Info.plist must declare `LSApplicationQueriesSchemes: [bskydreams]`.
- **Navigation chrome is native (2026-11-10)**: system `TabView(.sidebarAdaptable)` shell, system navigation bars, `Label` toolbar items, Apple's back button, `ArrangementView` for Duo columns. No custom bars/drawers/rails in place of system elements — they can't move into the iPhone Duo's vertical bar. See `docs/iOS-DESIGN.md` §1.0, §10.
- **Lightbox / fullScreenCover with data**: use `fullScreenCover(item:)` with an `Identifiable` carrier struct (e.g., `LightboxPresentation(images:startIndex:)`). Never use `fullScreenCover(isPresented:)` + separate `@State` arrays — SwiftUI may evaluate the content closure before batched state mutations are applied, producing stale/empty data.
- **Image grid cells**: always constrain both width AND height before `.clipped()`. `scaledToFill()` without a width constraint overflows column bounds in a `LazyVGrid`. Use `.frame(maxWidth: .infinity, minHeight: H, maxHeight: H)` then `.clipped()`.
- **Link cards** (`LinkCardView`): vertical card — full-width thumbnail (max 160pt) above domain + title + description. Tap opens `ArticleReaderSheet` in Readable mode (not `UIApplication.shared.open` to Safari).
- **`ArticleReaderSheet`**: `post` parameter is optional (`var post: PostView? = nil`) so it can be called from `LinkCardView` in feed cards (no post context available).
- **URLCache**: configured at app launch in `BskyDreamsApp.init()` — 100 MB memory / 500 MB disk — to persist `AsyncImage` and `URLSession` responses across sessions. Do not remove this configuration.
- **Seen posts**: mark via SwiftData `SeenPost` insert in `.onAppear` — applies to FeedView, GalleryView, and ReaderView. Always guard with `seenURIs.contains(post.uri)` before inserting to prevent duplicates.
- **NSFW filtering**: `PostView.isAdultContent` checks labels (`porn`, `sexual`, `nudity`, `graphic-media`, `adult`, `gore`, `nsfw`). Applied in FeedView, GalleryView, ReaderView merge steps. TV has its own `hideAdult` toggle. Search is intentionally unfiltered (user controls via toggle).
- **Hybrid feeds**: FeedView merges multiple AT Protocol feeds in parallel for both Following and Discover modes. Secondary feeds use `try?` so failures never break the primary. See DECISIONS.md for feed URIs and architecture.
- **Inline video fullscreen**: `VideoThumbnailView` presents `AVPlayerViewController` directly via UIKit `present(_:animated:completion:)` — NOT via SwiftUI `fullScreenCover`. Creates a fresh `AVPlayer` at the current seek position to avoid shared-player conflicts. Completion handler calls `player.play()` to resume after presentation.
- **VideoPlayer animation crash**: `VideoThumbnailView` uses `.transaction { $0.animation = nil }` to block SwiftUI animation propagation into `AVPlayerViewController`. Without this, animated layout changes (e.g. inline reply opening) crash AVKit.
- **Image resize**: `ComposeImage.resizeImageData(_:maxBytes:)` is the single shared resize function (in `AppStore.swift`). Used by both `ComposeView` and `InlineReplyView`. Never duplicate this logic.
- **Stream conversation overlay**: Reply button in StreamView presents `ThreadView` via `fullScreenCover(item:)` (same pattern as article reader). Does NOT dismiss the stream — user returns to stream on back.
- **Reader share sheet**: Uses `UIActivityViewController` presented via UIKit (NOT SwiftUI `ShareLink` or `.sheet`). Includes a custom `OpenInSafariActivity` because the system's "Open in Safari" action is suppressed when presenting from within a WKWebView context.

### iOS Constraints

- iOS 18.6 minimum deployment target — the app AND the Share Extension must match (an extension above the app floor silently fails to load on older iOS)
- No third-party Swift packages — use only Apple frameworks
- Keychain for all credential storage — never UserDefaults for secrets
- AT Protocol base URL: `https://bsky.social/xrpc/`
- Chat API base URL: `https://api.bsky.chat/xrpc/`
- GIF provider: Klipy — same as web app, same embed approach
- App password auth only (same as web) — AT Protocol OAuth not yet stable

---

## iOS App

### Tech Stack

- **Language / UI:** Swift 6, SwiftUI (`@Observable`, iOS 18.6+ deployment target)
- **Local persistence:** SwiftData (SeenPost, SavedSearch, CachedPreferences)
- **Auth storage:** Keychain via Security framework (`kSecAttrAccessibleAfterFirstUnlock`)
- **API:** AT Protocol HTTP API via `URLSession` async/await — no SDK
- **Video:** AVPlayer + HLS (single shared instance per TV session)
- **Reader:** `URLSession` fetch (no CORS on iOS) + off-screen `WKWebView` for DOM extraction
- **Fonts:** Syne + Inter loaded from `Resources/Fonts/` (registered in Info.plist)
- **Deployment:** **cloud build → App Store** (DEFAULT) — `gh workflow run appstore-build.yml -f platform=ios`; the dev Mac's beta macOS can't ship locally (ITMS-90301), so do NOT `xcodebuild archive` locally. See `docs/CLOUD-SUBMISSION.md`. Live: https://apps.apple.com/us/app/bsky-dreams/id6760909675

### Key Directories

- `BskyDreams-iOS/Bsky Dreams/` — All Swift source
  - `App/` — Entry point, app delegate config
  - `Auth/` — AuthManager, KeychainManager
  - `Models/` — Codable AT Protocol types (Post, Actor, Notification, etc.)
  - `Networking/` — ATProtocolClient (all API calls go here)
  - `Store/` — AppStore (@Observable global state, navigation path)
  - `Views/Feed/` — FeedView, InlineReplyView
  - `Views/Search/` — SearchView
  - `Views/Thread/` — ThreadView
  - `Views/Profile/` — ProfileView
  - `Views/Notifications/` — NotificationsView
  - `Views/DMs/` — DMsView, ChatView, NewConversationView
  - `Views/Gallery/` — GalleryView, GalleryCardView
  - `Views/TV/` — TVView, TVVideoCell, TVOverlayView, AVPlayerFillView
  - `Views/Reader/` — ReaderView, ArticleReaderSheet, ArticleWebView
  - `Views/Analytics/` — AnalyticsView
  - `Views/Constellation/` — ConstellationView
  - `Views/Compose/` — ComposeView
  - `Views/Stream/` — StreamView (landscape slideshow)
  - `Components/` — PostCardView, AvatarView, RichTextView, ImageGridView, etc.
  - `ContentView.swift` — RootView, MainAppView, SidebarView, DetailView, SettingsView

### How to Run Locally

Open the repo-root `BskyDreams.xcworkspace` in Xcode, select an iOS 18.6+ physical
device (no local simulators), and press Run. No build scripts or dependencies to
install — all third-party code is absent (pure Apple frameworks only).

### iOS Conventions

- **Binding design contract**: `docs/iOS-DESIGN.md` governs all iOS UI/IA — navigation, the four required feature states (loading/empty/error/offline), brand-vs-semantic color, Dynamic Type, haptics taxonomy, accessibility, and image loading. Quote a rule before adding any new view/sheet/picker/nav level; if no rule fits, add the rule there first. **Build gotcha**: the Xcode project uses file-system-synchronized groups that intermittently fail to pick up brand-new `.swift` files — inline new types into an already-compiled file (`AppStore.swift`, `DesignSystem.swift`) instead of creating new files; new `.xcassets` entries are picked up by `actool` regardless.
- All AT Protocol API calls go through `ATProtocolClient.shared` — never call `URLSession` directly from views
- Auth state is owned exclusively by `AuthManager` — views read via `@Environment(AuthManager.self)`
- Global navigation state lives in `AppStore.navigationPath: NavigationPath` — push `PostDestination`, `ProfileDestination`, or `HashtagDestination`
- All views use `.toolbarBackground(.regularMaterial, for: .navigationBar)` + `.toolbarBackground(.visible, for: .navigationBar)` to prevent content scrolling behind the nav bar
- Avatars are **circular** everywhere (`.clipShape(.circle)`) — this is an intentional divergence from the web app's square neubrutalist style, chosen for native iOS ergonomics
- Post author header layout: name on top, @handle below (stacked VStack), tappable relative time badge at trailing edge
- Action bar "..." menu contains: Share, Open in Bluesky, Report — no standalone share button
- `RichTextView` uses `.system(size: 15)` as base font (not `.inter`) to ensure emoji and Unicode render correctly; the Inter font family does not include emoji glyphs
- `PostDestination.post` is optional — notification tap navigation provides only a URI
- TV: single shared `AVPlayer` instance; mute briefly on item swap to prevent audio pop; `containerRelativeFrame([.horizontal, .vertical])` for full-screen paging (not GeometryReader)
- Reader: strip external resources (img, script, link, iframe, video) from fetched HTML before loading into extractor WKWebView — prevents network churn and WEBP errors in the extractor process
- **Conversation view** (formerly "Thread view"): all user-visible text uses "Conversation" — toolbar title, loading indicator, and "Continue" link. Never use "Thread" in UI labels.
- **Share Extension → open containing app**: Traverse the UIResponder chain with `NSSelectorFromString("openURL:options:completionHandler:")` and pass `nil` for options — full implementation in DECISIONS.md. **Never retry:** `extensionContext?.open()` (returns `false`), deprecated `openURL:` selector (force-blocked), or any dictionary for options (crashes on `universalLinksOnly`). The Share Extension's Info.plist must declare `LSApplicationQueriesSchemes: [bskydreams]`.
- **Navigation chrome is native (2026-11-10)**: system `TabView(.sidebarAdaptable)` shell, system navigation bars, `Label` toolbar items, Apple's back button, `ArrangementView` for Duo columns. No custom bars/drawers/rails in place of system elements — they can't move into the iPhone Duo's vertical bar. See `docs/iOS-DESIGN.md` §1.0, §10.
- **Lightbox / fullScreenCover with data**: use `fullScreenCover(item:)` with an `Identifiable` carrier struct (e.g., `LightboxPresentation(images:startIndex:)`). Never use `fullScreenCover(isPresented:)` + separate `@State` arrays — SwiftUI may evaluate the content closure before batched state mutations are applied, producing stale/empty data.
- **Image grid cells**: always constrain both width AND height before `.clipped()`. `scaledToFill()` without a width constraint overflows column bounds in a `LazyVGrid`. Use `.frame(maxWidth: .infinity, minHeight: H, maxHeight: H)` then `.clipped()`.
- **Link cards** (`LinkCardView`): vertical card — full-width thumbnail (max 160pt) above domain + title + description. Tap opens `ArticleReaderSheet` in Readable mode (not `UIApplication.shared.open` to Safari).
- **`ArticleReaderSheet`**: `post` parameter is optional (`var post: PostView? = nil`) so it can be called from `LinkCardView` in feed cards (no post context available).
- **URLCache**: configured at app launch in `BskyDreamsApp.init()` — 100 MB memory / 500 MB disk — to persist `AsyncImage` and `URLSession` responses across sessions. Do not remove this configuration.
- **Seen posts**: mark via SwiftData `SeenPost` insert in `.onAppear` — applies to FeedView, GalleryView, and ReaderView. Always guard with `seenURIs.contains(post.uri)` before inserting to prevent duplicates.
- **NSFW filtering**: `PostView.isAdultContent` checks labels (`porn`, `sexual`, `nudity`, `graphic-media`, `adult`, `gore`, `nsfw`). Applied in FeedView, GalleryView, ReaderView merge steps. TV has its own `hideAdult` toggle. Search is intentionally unfiltered (user controls via toggle).
- **Hybrid feeds**: FeedView merges multiple AT Protocol feeds in parallel for both Following and Discover modes. Secondary feeds use `try?` so failures never break the primary. See DECISIONS.md for feed URIs and architecture.
- **Inline video fullscreen**: `VideoThumbnailView` presents `AVPlayerViewController` directly via UIKit `present(_:animated:completion:)` — NOT via SwiftUI `fullScreenCover`. Creates a fresh `AVPlayer` at the current seek position to avoid shared-player conflicts. Completion handler calls `player.play()` to resume after presentation.
- **VideoPlayer animation crash**: `VideoThumbnailView` uses `.transaction { $0.animation = nil }` to block SwiftUI animation propagation into `AVPlayerViewController`. Without this, animated layout changes (e.g. inline reply opening) crash AVKit.
- **Image resize**: `ComposeImage.resizeImageData(_:maxBytes:)` is the single shared resize function (in `AppStore.swift`). Used by both `ComposeView` and `InlineReplyView`. Never duplicate this logic.
- **Stream conversation overlay**: Reply button in StreamView presents `ThreadView` via `fullScreenCover(item:)` (same pattern as article reader). Does NOT dismiss the stream — user returns to stream on back.
- **Reader share sheet**: Uses `UIActivityViewController` presented via UIKit (NOT SwiftUI `ShareLink` or `.sheet`). Includes a custom `OpenInSafariActivity` because the system's "Open in Safari" action is suppressed when presenting from within a WKWebView context.

### iOS Constraints

- iOS 18.6 minimum deployment target — the app AND the Share Extension must match (an extension above the app floor silently fails to load on older iOS)
- No third-party Swift packages — use only Apple frameworks
- Keychain for all credential storage — never UserDefaults for secrets
- AT Protocol base URL: `https://bsky.social/xrpc/`
- Chat API base URL: `https://api.bsky.chat/xrpc/`
- GIF provider: Klipy — same as web app, same embed approach
- App password auth only (same as web) — AT Protocol OAuth not yet stable

---

## Shared: AT Protocol & Design

### API Endpoints (both platforms)

- All standard XRPC endpoints at `https://bsky.social/xrpc/`
- Chat endpoints at `https://api.bsky.chat/xrpc/` (`chat.bsky.convo.*`)
- Blob upload: `com.atproto.repo.uploadBlob` — raw binary POST, Content-Type set to file MIME type
- Blobs must be uploaded before `createPost` — AT Protocol requires CIDs at creation time
- AT Protocol facets use **byte offsets** (UTF-8), not character indices

### Design Tokens (both platforms)

```
Accent (coral):  #FF5C35   — buttons, active states, logo
Blue:            #0047FF   — links, mentions, hashtags, chips
Lime:            #B8E04A   — channel active, seen-post indicator
Near-black:      #0A0A0A   — ALL borders and shadows
Background:      #FFFFFF
Border/separator:#E0E0E0
```

Neubrutalist rules: `border-radius: 0`, `border: 2-3px solid #0A0A0A`,
`box-shadow: 3px 3px 0 #0A0A0A`. Hover grows shadow, active shrinks it.
Memphis accents: diagonal stripe in sidebar header, dot-grid on auth screen.

Typography: **Syne 700/800** for headings/nav/buttons (uppercase, tight tracking);
**Inter 400/600** for body/UI labels. On iOS, `RichTextView` post content uses
`.system(size:)` instead of Inter to ensure emoji fallback.

### Default accent color

iOS default accent: `#0047FF` (blue). Web default accent: `#FF5C35` (coral).
Never change the iOS default to coral — this is an intentional per-platform
choice documented in memory.

---

## Debugging and Diagnostic Philosophy

**Do not iterate blindly on behavior you cannot observe.** When a feature
does not work correctly and the root cause is not immediately clear from
reading the code, the first move is always diagnostics — not another
implementation attempt.

### Rule: Instrument before iterating

If a gesture, interaction, layout, or networking issue resists a first fix:

1. **Add console diagnostics immediately.** Print the values that matter:
   coordinates, sizes, state, what was found, what was nil. Ask the user to
   run and share the output. One round of real data is worth more than ten
   rounds of guessing.

2. **Design diagnostics to answer a specific question.** Before adding a
   print, write down what you expect to see vs. what would indicate the bug.
   "If `viewSize` matches `geo.size`, that theory is wrong. If `hitNode`
   returns nil for a tap that should hit, the math is wrong."

3. **Isolate layers.** For gesture issues: confirm the recognizer fires
   (`touchesBegan` print), then confirm the callback fires (print in
   `onTap`/`onPanChange`), then confirm the hit test result (print in
   `hitNode`). Don't assume all three layers work — verify each one.

4. **For iOS interaction bugs, add a temporary visual overlay** (a `Text`
   showing the last tap coordinate, size, or hit result) when the user
   cannot easily share a console. This surfaces diagnostic state directly
   on device without needing Xcode attached.

5. **Remove all diagnostics before considering a fix complete.**

### The lesson from 16 iterations on ConstellationView

Sixteen implementation attempts failed on the same tap/drag gesture problem
because each attempt changed the gesture infrastructure without first
verifying which layer was broken. A single round of `print` statements
revealed in one test that:
- The gesture recognizer WAS firing correctly
- `viewSize` and `geo.size` WERE identical
- `hitNode` WAS being called with the right coordinates
- But the closest node was 99pt away from where the user tapped

That data pointed immediately to a state/render mismatch: the physics
simulation was updating `nodes[idx].x/y` every frame but SwiftUI was not
re-rendering because `GraphNode.Equatable` compared only `id`. The visual
was frozen at initial positions; the hit test used simulation-updated
positions. One-line fix. None of the 16 earlier attempts touched this
because none had instrumented the right layer.

**Protocol for any future interaction/gesture bug:**
- Do not write a second implementation before adding diagnostics to the first.
- Share console output with the user after the first failed attempt, not the
  sixteenth.

---

## Reference Repositories

When researching new features, API capabilities, or implementation patterns:

- **AT Protocol Python SDK + examples**: https://github.com/MarshalX/atproto
- **Awesome AT Protocol**: https://github.com/beeman/awesome-atproto
- **Awesome Bluesky**: https://github.com/fishttp/awesome-bluesky

When a feature request touches AT Protocol specifics (lexicons, record types,
feed generators, labelers, chat API), scan these repos first.
