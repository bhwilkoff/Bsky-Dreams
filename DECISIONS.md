# Bsky Dreams — Architecture & Technology Decisions

Entries are ordered roughly by date. Superseded entries have been removed.
Platform is noted where a decision is specific to one; unlabeled entries
apply to both or to the project as a whole.

---

## [SHARED] App Passwords for Authentication
*2026-02-20*

App passwords only — recommended by BlueSky for third-party clients, independently revocable, scoped permissions. AT Protocol OAuth not yet stable. Trade-off: one extra setup step, mitigated by in-app instructions.

---

## [SHARED] Blobs Uploaded Before Post Creation
*2026-02-21*

All blobs uploaded before `createPost`. AT Protocol requires blob CIDs at post-creation time — no post-hoc attachment. Trade-off: orphaned blobs if `createPost` fails (GC'd eventually).

---

## [SHARED] AT Protocol Facets — Byte-Accurate UTF-8 Slicing
*2026-02-20*

Post text rendered via `record.facets` using byte-offset slicing. AT Protocol facets use byte offsets, not character indices — plain character indexing is wrong for non-ASCII. Web: `TextEncoder`/`TextDecoder`. iOS: `Array(text.utf8)` slicing.

---

## [SHARED] Notifications — Load-on-Demand, No Polling
*2026-02-21*

Notifications load on first navigation to the view. No server, no Firehose. Polling rejected (battery/bandwidth). Trade-off: badge may be stale until user navigates to the view.

---

## [SHARED] Discover Feed — `whats-hot`, Default Tab
*2026-02-24*

"Discover" tab uses `at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot` via `getFeed`. Two-tab toggle (Following / Discover). Provides a populated feed on first load. Trade-off: feed content policy controlled by BlueSky — update the constant if the URI changes.

---

## [SHARED] Direct Messages — Native Chat API
*2026-02-21*

`chat.bsky.convo.*` at `https://api.bsky.chat/xrpc/` with the same `accessJwt`. Only zero-cost, standards-compliant option. Custom AT Protocol repo messaging (not real-time/encrypted) and third-party APIs both rejected. Monitor AT Protocol changelog; docs are sparse.

---

## [SHARED] Like / Repost — Optimistic Update with Rollback
*2026-02-24*

UI updates applied before the API call; on error a snapshot restores prior state; button disabled during request. Non-optimistic updates feel laggy; no rollback left UI desynced on failure.

---

## [SHARED] Timestamp — Relative Time Badge, Links to bsky.app
*2026-02-24*

Relative-time display links to `https://bsky.app/profile/{handle}/post/{rkey}`. Gives users an escape hatch to the official app for unsupported actions. Web: `<a>` tag. iOS: tappable `Button` in author header that calls `UIApplication.shared.open`.

---

## [SHARED] GIF Provider — Klipy as External Embed
*2026-02-25*

GIFs posted as `app.bsky.embed.external` with the Klipy CDN URL; thumbnail uploaded as blob. BlueSky's AppView CDN transcodes blobs to JPEG, stripping animation — CDN URL reference is the only way to preserve animation (same approach as Tenor/Giphy in the native app).

**Update 2026-06-17 — Klipy is now Bluesky's official GIF provider (Tenor migration shipped), so GIFs render ANIMATED in the official app — but ONLY if the embed matches Bluesky's parser exactly.** The previous note ("not on the allowlist; native shows a thumbnail") was wrong — it's not an allowlist, it's a URL-format gate. To animate everywhere, the `app.bsky.embed.external.external` must be:
- `uri` = `<gif.url>?hh=<height>&ww=<width>&mp4=<mp4Slug>&webm=<webmSlug>` — host MUST stay `static.klipy.com` with path starting `/ii/` (which Klipy's `api.klipy.com` returns natively — verified live); the mp4/webm slugs are the same-size mp4/webm filenames (the official app rewrites the host to `k.gifs.bsky.app` at render time).
- `title` = alt text; `description` = `"ALT: " + alt` — the uppercase `ALT: ` prefix is **load-bearing** (Bluesky uses it to mark an auto vs user-authored caption).
- `thumb` = uploaded blob of the same-size `.jpg` still (the static-client fallback card).
Incoming GIFs are detected animated via host `static.klipy.com` + `/ii/` (plus the existing tenor/giphy/klipy hosts); the `?hh=…` query is stripped before loading the `.gif` for playback. Implemented on both platforms.

---

## [SHARED] Seen-Posts Deduplication — Simple URI Map + Session Bypass
*2026-02-24 (updated 2026-03-17)*

Seen posts are filtered based on a simple URI membership check (not an engagement threshold). The engagement-threshold idea (≥50 likes/reposts to re-show) was specced but never shipped on either platform; iOS previously had it and has been brought into parity with web. Both platforms use a session-level **bypass flag** (`feedSeenBypass`) so users can tap "N posts already seen — show anyway" to see everything for the rest of the session. 7-day rolling window; posts pruned on each save. Web: `Map` in localStorage (5,000-entry FIFO cap). iOS: SwiftData `SeenPost` records. Both platforms now sync via AT Protocol repo.

---

## [SHARED] Thread Depth Limit — Depth 4
*2026-02-21 (lowered from 8 to 4)*

Thread rendering stops at depth ≥ 4, replaced with a "Continue this thread →" link/button. At ~12px indent per level, depth 5+ causes horizontal overflow on 375px screens; depth 4 leaves ~315px. Revisit if users find 4 levels too shallow.

---

## [SHARED] Quoted Posts — Compact Preview Card
*2026-02-21*

Quoted posts render as a compact card (avatar, name, handle, truncated text). Nested full post cards are too heavy; ignoring record embeds caused silent data loss. Trade-off: no facet rendering in quoted card preview.

---

## [SHARED] Feed Reply Context — Parent Preview
*2026-02-21*

Replies in the feed show a compact parent preview above the reply card. Parent is already in the timeline response — no extra fetch needed. Preview omitted if parent is `notFoundPost` or `blockedPost`.

---

## [SHARED] Network Constellation — Search-Seeded
*2026-02-21*

Constellation seeded from a user-entered search term, not the follow graph. Search-seeded graph avoids mapping the user's social graph without intent. Cap at 150 nodes to avoid performance issues. Web uses D3.js v7 served locally. iOS implementation TBD.

---

## [SHARED] Deferred Milestones — Paid API Dependencies
*2026-02-21*

Fact-checking (M27a), political bias (M27b), and AI content detection (M27c) deferred — each requires a paid API. Partial zero-cost paths exist. Revisit if API keys are funded or free alternatives emerge.

---

## [WEB] No Framework — Vanilla HTML/CSS/JS
*2026-02-20*

Plain HTML/CSS/JS, no build step. GitHub Pages serves static files; framework abstractions cost more than they save at this scale. React/Vue/Svelte all rejected for requiring a build step. Trade-off: manual DOM manipulation, no reactive state. Revisit if component count exceeds ~20 or DOM work becomes error-prone.

---

## [WEB] AT Protocol HTTP API via fetch (no SDK)
*2026-02-20*

Direct `fetch` against XRPC endpoints. `@atproto/api` requires a bundler; CDN build is unstable and bloated. Trade-off: manual request construction, must track lexicon changes. Token refresh in `auth.js`. Revisit if Firehose/WebSocket or complex record operations are needed.

---

## [WEB] localStorage for Session Persistence
*2026-02-20*

Session (`accessJwt`, `refreshJwt`, handle, DID) stored under `bsky_session`. No server available; localStorage survives reloads and restarts; credentials only sent to bsky.social. XSS risk mitigated by no third-party scripts, strict CSP, HTTPS. Revisit if any third-party script is loaded.

---

## [WEB] GitHub Pages Root Deployment
*2026-02-20*

Deploy from root `/` of `main`. No subdirectory prefix to manage. Trade-off: main must always be deployable — dev on feature branches only. Switch to a `gh-pages` Actions workflow if a build step is introduced.

---

## [WEB] Third-Party Libraries — Served Locally (no CDN)
*2026-02-20 – 2026-03-10*

All third-party JS (`hls.min.js`, `d3.min.js`, `Readability.js`) served from `/js/`. CSP `script-src 'self'` blocks CDN scripts. Trade-off: manual updates for security fixes; HLS.js adds 413 KB, D3 ~270 KB, Readability ~80 KB.

---

## [WEB] CSP connect-src Widened to `*`
*2026-02-20*

HLS.js fetches video manifests via `fetch()`; BlueSky's CDN redirects to Cloudflare edge nodes with unpredictable hostnames. Explicit allowlist is too fragile. Risk is low: `script-src 'self'` still blocks foreign scripts. Revisit if a security audit demands tighter egress.

---

## [WEB] History API Routing (pushState / popstate)
*2026-02-20*

Browser History API for Back/Forward across view transitions. Hash routing produces ugly URLs with no Forward; a router library is overkill. Trade-off: state lost on hard refresh.

---

## [WEB] URL Routing — Query Parameters
*2026-02-21*

`?view=post&uri=...` style routing. GitHub Pages can't rewrite clean paths. Scheme: Thread `?view=post&uri=...&handle=...`, Profile `?view=profile&actor=...`, Search `?q=...&filter=posts`. `init()` parses `window.location.search` after session loads. bsky.app URLs auto-converted to AT URIs via `API.resolvePostUrl()`.

---

## [WEB] CORS — No Proxy for bsky.social
*2026-02-20*

Direct `fetch` to `bsky.social` and `video.bsky.app` — both serve `Access-Control-Allow-Origin: *`. Revisit if a CORS error appears in the console.

---

## [WEB] Cross-Device Prefs — AT Protocol Repo
*2026-02-21*

Preferences stored as JSON in `app.bsky-dreams.prefs` / rkey `self` via `putRecord`/`getRecord`; falls back to localStorage. The PDS is effectively a user-owned key-value store. Trade-off: records are publicly readable — non-sensitive prefs only, never secrets.

---

## [WEB] Sidebar — Always-Open Desktop, Drawer Mobile
*2026-02-25 (finalized M43)*

`#channels-sidebar` holds all navigation. Desktop (≥768px): always visible, top bar hidden. Mobile: slide-in drawer via hamburger. Top bar disappears on desktop; breadcrumb context via sidebar active state only.

---

## [WEB] Channel Unread Checking — Once Per Session
*2026-02-21*

`checkChannelUnreads()` runs once after login, fetching the latest 5 posts per channel with 700ms spacing. Per-channel polling and Firehose both rejected. Trade-off: badges stale later in the session.

---

## [WEB] TV — Two-Slot Slide System + Dual-Feed Seeding
*2026-02-24*

Two `position: absolute` video containers (`tv-slide-a/b`) swap roles per transition, enabling simultaneous outgoing/incoming `translateY` animations. Single `<video>` can't animate out while a new one animates in; dual seeding overcomes video sparsity in a single feed. Trade-off: two HLS instances live simultaneously.

---

## [WEB] TV — Splash Screen for Audio Autoplay
*2026-02-21*

"▶ Start TV" button required before any video plays. Browsers block audio autoplay without a user gesture. Auto-play muted with an unmute button was rejected as inconsistent with the "TV" metaphor.

---

## [WEB] iOS Safari PWA — `visibilitychange` JWT Refresh
*2026-02-24*

`visibilitychange` listener checks `accessJwt` expiry on every foreground. Proactively refreshes if within 15 minutes of expiry. Safari PWA suspends JS timers while backgrounded — `setInterval` and Service Worker sync both rejected as unreliable.

---

## [WEB] PTR Resistance — Two-Stage Threshold
*2026-02-24 (reduced from 96px to 48px in M65)*

Pull-to-refresh requires ≥ 48px drag plus 400ms hold before `ptrReadyToRelease` is true. Hold timer prevents accidental triggers from fast scrolls.

---

## [WEB] PTR Indicator — Fixed Position, Shared Across Views
*2026-03-10*

`#ptr-indicator` is `position: fixed; top: -52px`, sibling to all view sections. JS uses `style.top` (not `style.marginTop`). Previously lived inside `#view-feed .view-inner` and was invisible when other views were active. Hidden on desktop via `@media (min-width: 768px)`.

---

## [WEB] Mention Links — DID in Data Attribute + Event Delegation
*2026-02-24*

Mention facets store the DID in `data-mention-did` on the `<span>`. Listeners wired via `querySelectorAll('[data-mention-did]')` inside `buildPostCard()` after `innerHTML` is set. `renderPostText()` returns an HTML string so direct listener attachment during construction isn't possible.

---

## [WEB] Elastic Overscroll Suppression
*2026-02-24*

`overscroll-behavior: none` on `.view`. iOS Safari and Android Chrome rubber-banded inside `.view`. Intentional suppression — the app implements its own PTR gesture.

---

## [WEB] OG Link Preview — allorigins.win Proxy
*2026-02-25*

OG metadata fetched via `https://api.allorigins.win/get?url=…`. Thumbnail uploaded as a blob at submit time so native Bluesky renders a rich card. Direct `fetch` blocked by CORS. Trade-off: allorigins.win has no SLA; preview silently skips on failure.

---

## [WEB] Thread Gate and Post Gate via putRecord
*2026-02-25*

After `createPost`, non-default restrictions create `app.bsky.feed.threadgate` and/or `app.bsky.feed.postgate` records with rkey matching the post's rkey. Trade-off: two extra API calls; silent failure leaves post published without restrictions (acceptable).

---

## [WEB] Scroll-Based Seen Marking — Full-Viewport IntersectionObserver
*2026-02-25*

`IntersectionObserver` with `rootMargin: '0px'` and `threshold: 0`. Marks seen when `isIntersecting === false` AND `boundingClientRect.top < 0`.

---

## [WEB] Analytics Charts — Native Canvas API
*2026-03-08*

M22 charts use the browser Canvas 2D API. Chart.js blocked by CSP; locally-bundled Chart.js too large; D3.js overkill for simple charts. Trade-off: verbose custom rendering, manual ARIA labels, no animations.

---

## [WEB] Timeline Scrubber — Fractional Time Offset + 220px Minimum Step
*2026-03-08*

Cards positioned absolutely using `(postMs - firstMs) / spanMs`. Minimum 220px step prevents overlap in dense clusters. Trade-off: visual position may not perfectly reflect exact time in very dense clusters.

---

## [WEB] Timeline Scrubber — MutationObserver Toggle Visibility
*2026-03-08*

"List / Timeline" toggle appears only after a successful post search, detected via `MutationObserver` on `#search-results`. Avoids modifying the async search handler's control flow.

---

## [WEB] Reader View — Three-Proxy CORS Fallback Chain
*2026-03-10*

Article HTML fetched via **codetabs.com → corsproxy.io → allorigins.win**, each with 18s `AbortController` timeout. allorigins.win times out on large pages; codetabs.com is most reliable. Trade-off: up to 54 seconds before all three fail; users see live per-proxy progress.

---

## [WEB] Lightbox Carousel — Shared Array, startIndex
*2026-02-21*

`openLightbox(images, startIndex)` takes an `{src, alt}[]` array. `buildImageGrid` passes a shared `lightboxPayload` so all post images are browsable from any thumbnail.

---

## [WEB] Adaptive Image Sizing
*2026-02-21*

Single images: `object-fit: contain`, `max-height: 480px`. Grids (2–4): fixed-height crop (180px / 220px desktop). Trade-off: wide panoramas may pillarbox.

---

## [WEB] Inline Reply Compose — Context-Preserving
*2026-02-21*

`expandInlineReply(postCard, post)` inserts a compose box directly after the target card. One box at a time; opening a second closes the first. Trade-off: DOM rebuild on successful post closes the box (acceptable).

---

## [iOS] SwiftUI + @Observable + SwiftData
*2026-03-16*

SwiftUI for all UI. `@Observable` (iOS 17 macro) for `AuthManager` and `AppStore` — passed via `@Environment`. SwiftData for local persistence (`SeenPost`, `SavedSearch`, `CachedPreferences`). UIKit only where SwiftUI lacks a native equivalent (WKWebView, AVPlayerLayer, UIActivityViewController). Trade-off: iOS 17+ minimum deployment target.

---

## [iOS] Keychain for Session Persistence
*2026-03-16*

Session (`accessJwt`, `refreshJwt`, handle, DID) stored in Keychain under `kSecAttrAccessibleAfterFirstUnlock`. Survives app restarts and device lock. `UserDefaults` rejected — not encrypted, cleared on reinstall. `KeychainManager` handles SecItemAdd/SecItemUpdate/SecItemDelete/SecItemCopyMatching. On cold start, `AuthManager.refreshIfNeeded()` is called before any API call — extends the refresh window to 1 hour to avoid expiry races.

---

## [iOS] NavigationStack + NavigationPath for Routing
*2026-03-16*

Single `NavigationStack(path: Bindable(store).navigationPath)` at the app root. Push destinations as `Hashable` structs: `PostDestination(uri:post:)`, `ProfileDestination(actor:)`, `HashtagDestination(tag:)`. `PostDestination.post` is optional so notification taps (which have only a URI) work without a prefetched `PostView`. `NavigationSplitView` was used for DMs but collapsed poorly on compact iPhone — replaced with `NavigationStack` + `NavigationLink`.

---

## [iOS] Circular Avatars
*2026-03-16*

`AvatarView` uses `.clipShape(.circle)` + `Circle().strokeBorder(...)`. The web app uses square neubrutalist avatars; iOS uses circles. Rationale: square avatars with thick borders look heavy in compact SwiftUI lists; circles match native iOS conventions without abandoning the neubrutalist design elsewhere. This is an intentional platform divergence.

---

## [iOS] RichTextView — System Font for Emoji Fallback
*2026-03-16*

`RichTextView` uses `.system(size: 15)` as its default font instead of `.inter(15)`. Custom fonts loaded from app bundle do not include emoji or many Unicode characters; iOS does not automatically fall back to the system emoji font when a custom font is applied to an `AttributedString`. Using `.system(size:)` gives full emoji/Unicode support. UI chrome (buttons, labels, headers) still uses Syne/Inter.

---

## [iOS] TV — Single Shared AVPlayer + mute/unmute Swap
*2026-03-16*

One `AVPlayer` instance per TV session. On page change, `replaceCurrentItem` is called; player is briefly muted (400ms) to hide the audio pop during buffer prime, then restored to the user's mute state. Multiple concurrent `AVPlayer` instances caused audio overlap on rapid swipes; muting on swap is inaudible in practice.

---

## [iOS] TV — containerRelativeFrame for Full-Screen Paging
*2026-03-16*

`TVVideoCell` uses `.containerRelativeFrame([.horizontal, .vertical])` instead of reading a `GeometryReader` frame. Inside a `NavigationStack`, the `GeometryReader` value was unreliable (included or excluded navigation bar height unpredictably). `containerRelativeFrame` always reports the correct viewport size relative to the enclosing scroll container.

---

## [iOS] Reader — URLSession Fetch + Off-Screen WKWebView Extraction
*2026-03-16*

Readable mode: `URLSession.shared.data(for:)` with iPhone User-Agent fetches the HTML directly (no CORS proxy needed on iOS). The HTML is loaded into an off-screen `WKWebView` so JS can query the DOM with CSS selectors (article, main, .entry-content, etc.) and extract article body. Three-proxy chain is web-only.

---

## [iOS] Reader — Strip External Resources Before Extractor Load
*2026-03-16*

Before loading fetched HTML into the extractor WKWebView, all `<img>`, `<script>`, `<link>`, `<iframe>`, `<video>`, `<audio>`, `<source>`, `<picture>`, and `<style>` tags are removed via NSRegularExpression. This prevents the extractor from making any network requests, eliminating WEBP decoding errors, sub-frame SSL failures, and WKWebView process churn. The extractor only needs DOM structure; all resource URLs are irrelevant to text extraction.

---

## [iOS] Notification Tap Navigation
*2026-03-16*

`NotificationRowView` implements `navigateFromNotification()` based on reason type: follow → profile, like/repost → `reasonSubject` URI (the post that was liked/reposted), reply/mention/quote → notification's own URI. `BskyNotification.NotificationRecord.subject` field is intentionally omitted from the Codable model — its type varies (StrongRef for likes, plain DID string for follows) causing `typeMismatch` decoding errors that silently fail the entire notifications array.

---

## [iOS] Gallery — Card Layout with Actions
*2026-03-16*

Gallery shows full-card layout (`GalleryCardView`): full-width single image or 2-column grid for multiple images, alt text overlay on single images, author strip (circular avatar, name, @handle, relative time), and inline reply count / repost / like action row. The earlier 3-column Instagram-style grid was replaced because it lacked context (no author, no alt text, no actions) and didn't match the web app's card-first approach.

---

## [iOS] Persistent Translucent Navigation Bar
*2026-03-16*

All views apply `.toolbarBackground(.regularMaterial, for: .navigationBar)` and `.toolbarBackground(.visible, for: .navigationBar)`. Without these, the default SwiftUI behavior allows content to scroll behind the transparent navigation bar, making toolbar icons unreadable over dark or image content. Applied at the `DetailView` level (root of the navigation stack) and repeated on individual views that need it.

---

## [iOS] Sidebar Header — VStack + .background(), Not ZStack + Color
*2026-03-17*

`sidebarHeader` uses a `VStack` with `.background(Color.nbWhite)` rather than a `ZStack` with `Color.nbWhite` as a sibling. `Color` and `DiagonalStripeBackground` (which wraps a `GeometryReader`) are both layout-greedy — when used as `ZStack` siblings they cause the ZStack to fill all available height in the parent `VStack`, consuming the entire sidebar. Using `.background()` as a modifier (not a sibling) prevents it from participating in sizing. Every VStack child has a fixed height so the header stays compact.

---

## [iOS] Link Cards — Compact Horizontal Layout, Opens ArticleReaderSheet
*2026-03-17*

`LinkCardView` uses a horizontal layout: 72pt square thumbnail on the left, domain + title on the right. Height is fixed at 72pt. Tapping opens `ArticleReaderSheet` in Readable mode instead of `UIApplication.shared.open` (Safari). `ArticleReaderSheet.post` made optional (`var post: PostView? = nil`) so it can be called from link cards embedded in feed posts without a parent `PostView` reference. Trade-off: reader may fail on non-article URLs (video sites, social links); those still have the "Direct" tab as a fallback.

---

## [iOS] Gallery Lightbox — fullScreenCover(item:) with LightboxPresentation
*2026-03-17*

Gallery image taps use `fullScreenCover(item: $lightboxPresentation)` with a `LightboxPresentation: Identifiable` struct carrying `images` and `startIndex`. The earlier `fullScreenCover(isPresented:)` with separate `@State` vars was unreliable: `GalleryCardView` is a struct and SwiftUI may evaluate the cover content closure before state mutations are visible, producing an empty lightbox. Using `item:` embeds the data directly in the trigger value, guaranteeing it is available when the cover renders.

---

## [iOS] Image Grid Clipping — Constrain Both Dimensions Before .clipped()
*2026-03-17*

Multi-image grid cells in `GalleryCardView` use `.frame(maxWidth: .infinity, minHeight: 140, maxHeight: 140)` before `.clipped()`. Without an explicit width constraint, `scaledToFill()` scales the image to fill only the proposed height (140pt); for a wide landscape image this produces a rendered width far exceeding the column width, overflowing the card edges. Constraining `maxWidth: .infinity` forces the image to fill the column width, and `.clipped()` then clips correctly. The `LazyVGrid` itself also gets `.clipped()` as a second line of defence.

---

## [iOS] URLCache — Large Disk Cache at App Launch
*2026-03-17*

`URLCache.shared` is replaced at app init with `URLCache(memoryCapacity: 100 MB, diskCapacity: 500 MB)`. `AsyncImage` uses `URLSession` under the hood and benefits from this cache, reducing re-fetching of feed images and videos across sessions. Default iOS cache is 512 KB memory / 10 MB disk — far too small for a media-heavy feed app.

---

## [iOS] Seen Post Marking in Gallery and Reader
*2026-03-17*

`GalleryCardView` and `ReaderView` both insert `SeenPost` records into SwiftData when a post's view appears (`.onAppear`). A `seenURIs: Set<String>` guard prevents duplicate inserts within a session. This ensures the home feed deduplication logic treats gallery- and reader-viewed posts as seen, preventing them from re-appearing in the feed.

---

## [iOS] Quoted Posts — Inline Image Rendering
*2026-03-17*

`QuotedPostView` renders images from the quoted post's embed: single image at 100pt height, multi-image horizontal strip at 80pt. External card links (non-GIF) are shown as a domain chip with a link icon. Previously only text was shown, making quote posts appear incomplete when the original was image-only.

---

## [SHARED] Seen-Posts Cross-Device Sync — AT Protocol Repo
*2026-03-17*

Seen-posts are synced across devices using the AT Protocol repo as a key-value store: collection `app.bsky-dreams.seen`, rkey `recent`. Record schema: `{ $type: "app.bsky-dreams.seen", uris: string[], syncedAt: number }`. Only URIs are stored (no engagement data) — the 7-day rolling window keeps the payload small (~75–225 KB typical). Merge strategy: union (cloud + local, never remove). Sync timing: 30-second debounce after each mark-seen, plus an immediate flush when the app goes to background (web: `visibilitychange`; iOS: `scenePhase == .background`). On cold start, cloud record is fetched and merged into local SwiftData before the feed loads. TV watch history participates in the same unified seen-posts record (same collection, same dedup logic). iOS: `ATProtocolClient.getSeenRecord` / `putSeenRecord`; sync coordination in `AppStore.scheduleSeenSync` / `saveSeenToCloud` / `loadSeenFromCloud`.

---

## [iOS] Toolbar POST Button — Plain View + .onTapGesture, Not Button
*2026-03-17 — SUPERSEDED 2026-11-10: toolbar items are system `Button(title, systemImage:)` so they can move into the iPhone Duo's vertical bar.*

The POST button in `FeedView` and `ComposeView` toolbars uses a plain `Text` view with `.onTapGesture` rather than a SwiftUI `Button`. When a `Button` is placed inside a `ToolbarItem`, SwiftUI maps it to a `UIBarButtonItem` backed by a `UIButton` with `UIButtonConfiguration` — iOS 15+ uses this to render a rounded rect highlight background that cannot be suppressed via SwiftUI modifiers (`.buttonStyle(.plain)`) or the legacy `UIBarButtonItem.appearance().setBackgroundImage()` API. A plain view (non-Button) results in `UIBarButtonItem(customView: UIView)` which never receives `UIButtonConfiguration` treatment and therefore renders no rounded rect. Accessibility restored via `.accessibilityLabel` + `.accessibilityAddTraits(.isButton)`. `BskyDreamsApp.init()` also sets `UINavigationBarAppearance.buttonAppearance.backgroundEffect = nil` via the `UINavigationBar.appearance()` proxy (correct modern API; legacy `setBackgroundImage` had no effect). Trade-off: no automatic UIKit press-state feedback; the button visually looks identical pressed vs unpressed (acceptable for the neubrutalist style which doesn't use press states).

---

## [iOS] ConstellationView — UIGestureRecognizer Subclass for Touch Capture
*2026-03-18*

Gesture input in `ConstellationView` uses a custom `_ConstellationGestureRecognizer: UIGestureRecognizer` subclass whose `touchesBegan/touchesMoved/touchesEnded` overrides implement all four gesture types (tap, single-finger node drag, two-finger pinch, background pan). The subclass is attached to a `UIView` via `UIViewRepresentable` (`ConstellationGestureCapture`) placed as the frontmost layer of the graph ZStack.

Rejected: SwiftUI `DragGesture`/`TapGesture` — both pass through `_UIHostingView` recognizers with `delaysTouchesBegan = true`, causing gestures to require a "warm-up" before firing reliably. `UIView.touchesBegan` override on a descendant — delayed by the same mechanism. A recognizer subclass's own touch override methods are dispatched by the gesture recognizer system before responder-chain delivery, making them structurally immune to ancestor `delaysTouchesBegan` flags.

The recognizer stays passive (never transitions to `.recognized`; resets to `.failed` at sequence end). `cancelsTouchesInView = false`. `canPrevent`/`canBePrevented` both return `false`. Callbacks pass `view.bounds.size` so callers never need a `GeometryProxy` (which can be stale on first render). `BskyDreams-iOS/ConstellationTests/` SPM package contains 43 unit tests for the `ConstellationTouchRouter` logic, runnable via `swift test`. *(Deleted 2026-12: the package tested its own copy of a router the app no longer uses, so it could not fail when the app broke.)*

---

## [iOS] ConstellationView — GraphNode.Equatable Must Include Position
*2026-03-18*

`GraphNode.Equatable` compares `id AND x AND y`. The original id-only equality caused a silent, complete failure of all gesture hit-testing.

The physics simulation updates `nodes[idx].x/y` every 16ms. SwiftUI uses `Equatable` on `@State` values to skip re-renders when the new value equals the old. With id-only equality: every simulation write appeared identical to the previous state — SwiftUI never re-rendered the graph during simulation. The visual was permanently frozen at the initial circular layout. The hit test read simulation-updated positions from `@State`. Every tap missed by the full distance the physics had moved the nodes (~99pt in testing). Panning worked because `panOffset: CGSize` has correct memberwise equality and its change forced a re-render — which is why all gestures appeared to "work after the first pan."

Fix: `lhs.id == rhs.id && lhs.x == rhs.x && lhs.y == rhs.y`. Each simulation tick now properly invalidates the view. Trade-off: more re-render work per tick, acceptable at 60fps with ~60 nodes. `ForEach` uses `Identifiable` (by `id`) for stable child identity — existing node views are updated in place, not recreated.

---

## [iOS] Share Extension — Opening the Containing App via Responder Chain
*2026-03-19*

To open the containing app from a Share Extension, traverse the UIResponder chain to reach UIApplication and call `open:options:completionHandler:` with `nil` options. UIApplication exists in the extension's process but `UIApplication.shared` is restricted; the responder chain bypasses that restriction.

```swift
let selector = NSSelectorFromString("openURL:options:completionHandler:")
var responder: UIResponder? = self
while let r = responder {
    if r.responds(to: selector) {
        typealias OpenFunc = @convention(c) (AnyObject, Selector, NSURL, NSDictionary?, ((Bool) -> Void)?) -> Void
        let open = unsafeBitCast(r.method(for: selector), to: OpenFunc.self)
        open(r, selector, url as NSURL, nil, nil)
        break
    }
    responder = r.next
}
extensionContext?.completeRequest(returningItems: [], completionHandler: nil)
```

The Share Extension's Info.plist must also declare `LSApplicationQueriesSchemes: [bskydreams]` — without it `extensionContext?.open()` returns `false`.

**All rejected approaches (do not retry):**

| Approach | Result | Reason |
|---|---|---|
| `extensionContext?.open(url)` | Returns `false` | iOS routes through the host app (Photos); Photos can't handle custom URL schemes |
| Responder chain + `openURL:` selector | Force-blocked | Deprecated; iOS logs "needs to migrate to the non-deprecated UIApplication.open" and returns false |
| `open:options:completionHandler:` with `[:]` | Crash | `Swift.__EmptyDictionarySingleton` doesn't respond to `universalLinksOnly` (private UIKit selector) |
| `open:options:completionHandler:` with `NSDictionary()` | Crash | `__NSDictionary0` same problem — UIKit casts options to a private `_UIOpenURLOptions` class |
| `open:options:completionHandler:` with `nil` | **Works** | UIKit skips the options cast entirely |

The main app's `onOpenURL` receives `bskydreams://share` and calls `processPendingShare()`. As a belt-and-suspenders fallback, `processPendingShare()` is also called on `willEnterForegroundNotification` in `MainAppView` so pending shares are never lost if the user manually switches to the app.

---

## [SHARED] Hybrid Feed Architecture — Multi-Source Merging
*2026-04-01*

Both Following and Discover tabs fetch from multiple AT Protocol feed generators in parallel, deduplicate by post URI, and sort by a HN-style trending score: `(likes - 1) / (hours + 2)^1.8`. Secondary feeds fail silently (`try?` / `.catch(() => null)`).

**Discover sources** (3 feeds): Bluesky Discover (`whats-hot`, personalized), What's Hot Classic (`hot-classic`, network-wide pure engagement), Popular With Friends (`with-friends`, social graph trending).

**Following sources** (3 feeds): Chronological timeline (`getTimeline`), Best of Follows (`best-of-follows`, top posts from follows), For You by spacecowboy17 (`for-you`, collaborative filtering).

**Gallery sources** (4 feeds): Timeline + Discover + The 'Gram (`followpics`, all images from follows) + Artists: Trending (`art-new`, trending art by engagement).

**TV sources** (3 feeds): Timeline + Discover + Video (`thevids`, official trending videos).

**Reader sources** (3 feeds): Timeline + Discover + News (`verified-news`, verified news org headlines).

All feed URIs verified live via `getFeedGenerator` before implementation. Trade-off: more API calls per page load, but all run concurrently so wall-clock latency equals the slowest single feed.

---

## [SHARED] NSFW Content Filtering in Feed Views
*2026-04-01*

All feed views (Home, Gallery, Reader) filter posts with adult content labels (`porn`, `sexual`, `nudity`, `graphic-media`, `adult`, `gore`, `nsfw`) during the merge/dedup step. iOS: `PostView.isAdultContent` computed property. Web: shared `_isAdultPost(post)` function. TV retains its own user-toggleable `hideAdult` filter. Search is intentionally unfiltered — users control via the existing "Hide Adult Content" toggle. Rationale: third-party feeds (hot-classic, with-friends, for-you, followpics, art-new) do not apply the same content filtering as Bluesky's personalized Discover feed.

---

## [SHARED] Stream View — Full-Screen Post Slideshow
*2026-03-31*

Web: full-screen slideshow with setup screen (feed source, duration, content filter, background color, toggles) and player (auto-advance timer via `requestAnimationFrame`, progress bar, keyboard navigation, touch swipe, Wake Lock API). No landscape requirement — works at any screen size. iOS: landscape-only via `fullScreenCover`, requires physical device rotation to start. Both: slide types (text, image, combined, link card), per-slide dot navigation, auto-hiding controls after 3s.

---

## [iOS] Stream Conversation — fullScreenCover Overlay
*2026-03-31*

Reply button in StreamView presents ThreadView via `fullScreenCover(item: $conversationPresentation)` with a `StreamConversationPresentation` carrier struct — same pattern as the article reader overlay. Does NOT dismiss the stream or rotate to portrait. User reads/replies in the conversation overlay and taps back to return to the stream. Timer resumes on dismiss if not paused.

---

## [iOS] Inline Video Fullscreen — UIKit Presentation
*2026-03-31*

`VideoThumbnailView` fullscreen button presents `AVPlayerViewController` directly via UIKit `present(_:animated:completion:)`. A fresh `AVPlayer` is created from the same HLS URL at the current seek position (avoids shared-player conflicts with SwiftUI's `VideoPlayer`). The completion handler resumes playback after the presentation animation. Dismissed via AVKit's native Done button. Rejected: SwiftUI `fullScreenCover` wrapping `AVPlayerViewController` — created a double-fullscreen layer with no dismiss path and white borders.

---

## [iOS] VideoPlayer Animation Crash Prevention
*2026-03-31*

`VideoThumbnailView` applies `.transaction { $0.animation = nil }` to block SwiftUI animation propagation into `AVPlayerViewController`. Without this, animated layout changes (e.g. inline reply box opening in ThreadView) crash AVKit because `AVPlayerLayer` does not support CoreAnimation implicit frame animations. This does not affect the video thumbnail or play button — they appear/disappear without animation, which is acceptable.

---

## [iOS] Reader Share Sheet — Custom OpenInSafariActivity
*2026-04-01*

ArticleReaderSheet share button presents `UIActivityViewController` via UIKit (walks responder chain to topmost VC). Includes a custom `OpenInSafariActivity: UIActivity` subclass that calls `UIApplication.shared.open(url)`. The system's built-in "Open in Safari" action is suppressed when the share sheet is presented from within a WKWebView context; the custom activity guarantees it always appears. Rejected: SwiftUI `ShareLink` (omits Safari); `UIActivityViewController` inside SwiftUI `.sheet` (sheet-within-a-sheet breaks activity VC).

---

## [iOS] Notification Reason Strings — Kebab-Case Raw Values
*2026-03-31*

`NotificationReason` enum raw values use AT Protocol's kebab-case: `starterpack-joined`, `like-via-repost`, `repost-via-repost`. The previous camelCase raw values (`starterpackJoined`, `likeViaRepost`, `repostViaRepost`) never matched the API strings, causing all three to fall through to `.unknown` ("interacted with you"). Navigation for via-repost types now goes to the subject post (not profile).

---

## [iOS] Image Resize — Shared Static Method
*2026-04-01*

`ComposeImage.resizeImageData(_:maxBytes:)` is a static method on `ComposeImage` (in `AppStore.swift`), shared by both `ComposeView` and `InlineReplyView`. Previously `InlineReplyView` had no resize step, causing blob uploads to fail for large camera photos (> 1 MB AT Protocol limit).

---

## [WEB] Smart App Banner + App Store Promotion
*2026-03-31*

`<meta name="apple-itunes-app" content="app-id=6760909675">` in `<head>` renders Safari's native Smart App Banner. Auth screen footer and Settings modal link to the App Store listing. GitHub repository link removed from user-facing UI (repo remains public).

---

## [iOS] Xcode Cloud — Root Workspace + Workspace-Level Shared Scheme
*2026-06-17*

The Xcode project lives nested at `BskyDreams-iOS/Bsky Dreams/Bsky Dreams.xcodeproj` (the repo root is the web app). Xcode Cloud expects the project/workspace at the repository root and reverts a configured subdirectory path back to root, failing with `Bsky Dreams.xcodeproj does not exist at the root of the repository`.

Fix, in three parts:

1. **Root workspace.** `BskyDreams.xcworkspace` at the repo root references the nested project (`<FileRef location="group:BskyDreams-iOS/Bsky Dreams/Bsky Dreams.xcodeproj">`). The workflow targets this workspace, satisfying the "must be at root" check without moving the project or touching `project.pbxproj`. Rejected: relocating the whole project to the repo root — it would mix iOS source among the web-app files and is a large change to a live App Store project.

2. **Workspace-level shared scheme.** Building the workspace, Xcode Cloud validates the scheme at the *workspace's* shared-data path, not the project's. With only a project-level shared scheme, onboarding fails with `The Scheme 'Bsky Dreams' may only exist locally. To use this workflow it must be pushed to your repository`. The fix is `BskyDreams.xcworkspace/xcshareddata/xcschemes/Bsky Dreams.xcscheme`, copied from the project scheme with `ReferencedContainer` / test-plan paths rewritten relative to the repo root (`container:BskyDreams-iOS/Bsky Dreams/...`). `xcodebuild -list` then shows two "Bsky Dreams" entries (project + workspace); harmless, same target — the GUI picker collapses them and prefers the workspace one.

3. **ci_scripts at the repo root.** Xcode Cloud only runs `ci_scripts` located beside the project/workspace the workflow targets. Since the workflow targets the root workspace, `ci_scripts/` lives at the repo root (not beside the `.xcodeproj`). `ci_pre_xcodebuild.sh` stamps `CI_BUILD_NUMBER` into `CURRENT_PROJECT_VERSION` in `AppVersion.xcconfig` (resolved via `CI_PRIMARY_REPOSITORY_PATH`), leaving `MARKETING_VERSION` for manual release bumps. No-ops outside Xcode Cloud.

Also removed 252 MB of committed Xcode derived data (`build/`, 612 files) and gitignored it — Xcode Cloud re-clones the full repo per build, so compiled artifacts in the source tree are dead weight. The workflow must be created from the open root workspace (not the `.xcodeproj`), or Xcode rebinds it to the nested project and the root error returns.

---

## [iOS] Dynamic Type via `relativeTo:` on Custom Fonts
*2026-06-17*

The `.syne()` and `.inter()` font helpers build their fonts with `.custom(_, size:, relativeTo: .body)` instead of a fixed `.custom(_, size:)`. Without `relativeTo:`, a custom (non-system) font renders at a literal point size and ignores the user's Dynamic Type setting entirely — the app reads at one size regardless of the accessibility text-size slider, which fails Apple's accessibility expectations and makes the app unusable for low-vision users. Tying each custom font to a `TextStyle` lets the type-size system scale it proportionally. Post body text uses the system font (see the emoji-fallback decision) — but `.system(size:)` does NOT scale; that was wrong here until 2026-10-08. System-font reading text now goes through `.scaledSystemFont(_:)` (a `@ScaledMetric` modifier in `DesignSystem.swift`). Trade-off: very large accessibility sizes can force layout reflow in dense rows — acceptable, and far better than ignoring the setting.

---

## [iOS] Universal Feature-State Primitives + the Four-States Rule
*2026-06-17*

Every content surface (list, grid, search, sheet) must explicitly handle four states beyond the happy path: **loading**, **empty**, **error**, and **offline**. Shared primitives enforce this: `NBEmptyState` (structural "nothing here" message), `NBErrorBanner` (coral, with retry/dismiss — for transient failures that just occurred), `NBOfflineBanner` (lime — network unreachable), and `NBSkeleton` / `NBSkeletonPostRow` (shimmer placeholder during first load, reduce-motion aware). Previously each view either showed a spinner forever, a blank screen, or silently swallowed errors in a bare `catch {}` — the user could not tell "loading" from "broken" from "genuinely empty." Standardizing the primitives makes every feature legible in failure and keeps the neubrutalist styling consistent. The four states are a checklist, not a suggestion: a surface that doesn't define all four is incomplete.

---

## [iOS] Haptics Taxonomy — Semantic, Not Ad-Hoc
*2026-06-17*

The `Haptics` enum defines a fixed semantic vocabulary: `selection` (paging, toggles, tab/segment changes), `light`/`medium`/`heavy` (discrete user actions by weight), and `success`/`warning`/`error` (operation outcomes). Calls pick the meaning, not a specific generator. Ad-hoc `UIImpactFeedbackGenerator(style:)` calls scattered through views drift into inconsistency — the same conceptual event (e.g. a failed post) fires different feedback in different places, and feedback gets sprinkled where it adds noise. A central taxonomy makes haptics mean something: `error` always accompanies a surfaced `NBErrorBanner`, `selection` always accompanies a page/toggle change. Trade-off: a small indirection layer over UIKit's generators — worth it for a coherent feel.

---

## [iOS] CachedImage — URL-Bound Cached Async Image with Off-Main Downsample
*2026-06-17*

`CachedImage` (backed by `NBImageLoader`) replaces `AsyncImage` in high-churn media surfaces (feed/gallery image grids). It mirrors `AsyncImage`'s phase API but adds: a shared `NSCache` (600 items / 60 MB), off-main ImageIO downsampling to the display size (not full-resolution decode), and — critically — a re-check of the bound URL *after* the async load completes, discarding the result if the cell has been recycled to a different post. Plain `AsyncImage` in a `LazyVStack`/`LazyVGrid` shows the wrong image in a recycled cell (the in-flight load lands after the cell was reassigned) and decodes images at full resolution on the main thread, causing scroll hitches and memory spikes. The URL re-check kills the wrong-image bug; off-main downsample kills the hitch. `clearCache()` is exposed for the Settings "Clear Image Cache" action. This complements `URLCache` (transport layer) rather than replacing it. Existing grid cells still constrain both width and height before `.clipped()`.

---

## [iOS] NetworkMonitor — Reachability-Driven Graceful Degrade
*2026-06-17*

`NetworkMonitor` (`@Observable`, wrapping `NWPathMonitor`) is injected via `@Environment` and exposes connectivity state. Views observe it to show `NBOfflineBanner` and to keep cached content visible instead of replacing it with a confusing error. Without an explicit reachability signal, an offline launch produced a generic request failure indistinguishable from a server error — the user saw "something went wrong" rather than "you're offline," and a retry button that could not possibly succeed. The monitor lets the app degrade honestly: tell the user it's offline, keep showing what's cached, and re-enable actions when the path returns. Single shared instance; one `NWPathMonitor` on a background queue.

---

## [iOS] SwiftData Container — Graceful On-Disk → In-Memory Fallback
*2026-06-17*

The `ModelContainer` is created inside a `do/catch`: on failure to open the on-disk store, the app falls back to an in-memory container rather than trapping. A corrupt or migration-incompatible store (e.g. a botched lightweight migration, or a store written by a future schema) previously crashed the app on launch with no recovery path — the user was permanently locked out and could only fix it by deleting and reinstalling. The fallback guarantees the app always launches: cross-session persistence is lost for that session (seen-posts, saved channels), but the app is usable and the next clean launch can rebuild the store. Launch-blocking persistence is never worth a hard crash.

---

## [iOS] Synchronized-Group New-File Gotcha — Inline New Types into Existing Files
*2026-06-17*

The Xcode project uses file-system-synchronized groups (`PBXFileSystemSynchronizedRootGroup`). Brand-new standalone `.swift` files dropped into a synchronized group are **intermittently not picked up by the build** — confirmed via `xcodebuild` CLI even after a clean build and a DerivedData wipe; the type "cannot be found in scope" despite the file existing on disk. Mitigation: new Swift types added in this update (`NetworkMonitor`, `NBImageLoader` / `CachedImage`, and other primitives) were **inlined into already-compiled files** (`AppStore.swift`, `DesignSystem.swift`) rather than created as new standalone files. New **asset-catalog** entries (colorsets, imagesets) inside the existing `.xcassets` are picked up by `actool` regardless of the synchronized-group issue — which is why the branded launch assets work as new files. Rule for future work: prefer extending an existing compiled file over adding a new `.swift` file; if a new file is unavoidable, verify it compiles into the target before building on top of it.

---

## [iOS] Branded Launch Screen — `UILaunchScreen` Dict, Blue (Never Coral)
*2026-06-17*

The launch screen is defined via an Info.plist `UILaunchScreen` dictionary (not a storyboard): asset-catalog `LaunchBackground` colorset (brand blue `#0047FF`) plus a `LaunchCloud` imageset (white cloud with a thin black outline, generated from the same `cloud.fill` SF Symbol source as the app icons). The previous setup referenced a `UILaunchStoryboardName` storyboard that no longer existed, yielding a blank/default launch. The `UILaunchScreen` dict avoids the storyboard entirely and renders the brand instantly. The launch background is **blue**, matching the iOS default accent — never coral. (See the per-platform default-accent decision: iOS default is `#0047FF`, web default is `#FF5C35`.) Launch assets are new asset-catalog entries, which `actool` compiles reliably despite the synchronized-group new-file gotcha above.

---

## [iOS] Dark-Mode Accent Legibility — `Color.nbAccentLegible`
*2026-06-17*

`Color.nbAccentLegible` returns a lightened variant of the user's accent color in dark mode, used for foreground elements (links, mentions, icon tints) — while the raw accent is retained for fills (buttons, active backgrounds). The default blue accent `#0047FF` is too dark to read as text/icon color against a dark background; using the same accent for both fills and foregrounds made links and tinted glyphs nearly invisible in dark mode. Splitting fill-accent from foreground-accent keeps both legible across appearances without changing the brand. Same lesson carried from the sibling Archive-Watch app, where `#0047FF`-on-dark was the original offender.

---

## [iOS] First-Run Hints — `HintsManager` + `HintBanner`
*2026-06-17*

Contextual first-run tips are delivered by `HintsManager` (`@Observable`) + `HintBanner` (cyan/blue, visually distinct from the coral error banner and lime offline banner). Each hint is dismissible permanently per-device; dismissals are kept in a stored `Set` reassigned on mutation so `@Observable` fires and dependent views update. A `HintBanner` is a transient, dismissable, one-time teaching tip — categorically different from `NBEmptyState` (structural), `NBErrorBanner` (attention/failure), and a multi-step walkthrough (not used here). The distinction matters: conflating "here's a tip" with "something is wrong" trains users to ignore both. Hints are governed by a master "Show Tips" toggle and a "Reset All Tips" action in Settings, so a user who dismissed everything can bring them back.

---

## [SHARED] Discover Feed — Personalized, Conversation-Weighted, User-Moderated
*2026-06-17*

Discover was rebuilt away from a global virality firehose. The old design merged three feed generators (`whats-hot` + `hot-classic` + `with-friends`) and sorted by raw likes-per-hour `(likes-1)/(hours+2)^1.8`. Two-thirds of those sources are network-wide identical for every account (`hot-classic` is pure global engagement; `whats-hot` is only lightly viewer-aware), so two different accounts saw the same posts — the feed was generic, not personal. Engagement-ranking a global pool also surfaced whatever is viral network-wide (large high-engagement NSFW/furry communities dominate), which no amount of per-account blocking can outrun. And the score optimized for exactly the rage-bait/repost dynamic the app's "build for human engagement" ethos rejects.

The rebuild (`DiscoverEngine` in `AppStore.swift`; mirrored in `js/app.js`):
- **Sources:** `whats-hot` + `with-friends` only. `hot-classic` removed — it was the generic, NSFW-heavy firehose.
- **Honor the user's OWN moderation** via `app.bsky.actor.getPreferences` (never fetched before): muted words, per-label visibility (`contentLabelPref` hide/warn), adult-content toggle. Send the `atproto-accept-labelers` header (Bluesky's default labeler `did:plc:ar7c4by46qjdydhdevvrndac` + the user's subscribed labelers) so labels actually arrive. Filter author `viewer.muted`/`blocking`/`blockedBy` client-side. (Fixed `ActorViewer`: the model had `blocked` which never matched the API's `blocking`/`blockedBy`.)
- **Personalize from the user's own signals** — their network (`author.viewer.following` + `knownFollowers`) and their topics (hashtags from their own recent posts). No opaque model.
- **Conversation-weighted ranking:** replies dominate, reply-to-like ratio rewards discussion, questions boosted, originals favored, **reposts penalized (×0.5)**, raw likes de-emphasized.
- **Transparency:** every discovery post carries a "why you're seeing this" chip ("From someone you follow", "Followed by N you know", "Matches your interest in #X", "Active conversation · N replies"). No opaque "for you" box.

**Feed IA (simplified 2026-06-17):** the home feed is **three flat top-level tabs — Following · Conversations · Trending** — no nested sub-toggle. **Following** = your follows, chronological (`getTimeline` only, no re-rank); a clean "catch up on your people" feed, distinct from discovery, and it honors your moderation too. **Conversations** (default) and **Trending** are both the personalized discovery pipeline above — they differ only in the base signal (discussion vs popularity). An earlier design had two top tabs (Following/Discover) plus a Conversations/In Network/Trending sub-toggle; "In Network" was dropped as redundant (network-awareness is always-on in discovery ranking, and a chronological Following already represents your graph), and the two levels were flattened to remove the nesting.

Rationale: this is the feed run through the project's four-question values check — it deepens understanding (you see *why*), invites participation (your graph + topics + the tab choice are the inputs), supports agency (your own moderation is honored, not a hardcoded list), and rewards conversation over virality. Trade-off: a per-session `getPreferences` + author-feed fetch to build the context, and a smaller candidate pool than the old firehose (mitigated by pagination).

---

## [SHARED] Group DMs + Message Reactions — `chat.bsky.group.*`
*2026-06-17*

Bluesky shipped group chats (up to 50, June 2026) and message reactions. Both build on the EXISTING DM infrastructure rather than a new surface — our `Conversation` model already carried `members: [ActorProfile]`, so groups are an enhancement of the Messages tab, not a new tab. Key implementation facts (lexicons flagged "unstable" upstream — re-verify field names before each release):

- **Transport:** group endpoints (`chat.bsky.group.*`) use the same chat transport as `chat.bsky.convo.*` (same access token, same host) — no new client base URL.
- **Group detection:** a convo is a group when `convoView.kind` is the `#groupConvo` union arm; the group **name / memberCount / joinLink live inside `kind`**, not on the convo directly. iOS decodes `kind` as a custom Codable union; web reads `convo.kind.$type`.
- **Messages are a 3-way union now:** `#messageView | #deletedMessageView | #systemMessageView`. The existing decoder (text/sender optional → "deleted") had to gain a third arm: system messages carry a `data` union (`systemMessageDataAddMember/MemberJoin/RemoveMember/MemberLeave/EditGroup/…`) whose referred users are bare DIDs — render as centered pills ("X added Y", "Y joined") hydrating names from `convo.members`. iOS uses a custom `init(from:)` on `ChatMessage`; a memberwise init is kept for optimistic sends.
- **Reactions:** `chat.bsky.convo.addReaction`/`removeReaction` take `{convoId, messageId, value}` (one emoji grapheme) and **echo back the full updated `messageView`** — refresh local state from the response rather than mutating a partial. `messageView.reactions = [{value, sender:{did}, createdAt}]`.
- **Endpoints wired:** createGroup, addMembers, removeMembers, listConvoRequests + acceptConvo (requests inbox), requestJoin (invite-link join, takes a `code` not a convoId), createJoinLink, listJoinRequests/approve/rejectJoinRequest (owner approval, API present). Heterogeneous union arrays (`listConvoRequests`) are decoded with an always-succeeds failable wrapper so the array advances reliably and non-convo arms resolve to nil.
- **No media in group chats yet** (Bluesky hasn't shipped it — text-only).

---

## [SHARED] Communities — Watch, Don't Build (no lexicon yet)
*2026-06-17*

Bluesky announced **Communities** (Reddit-style topic spaces — handles-as-URLs like `name.bsky.social`, three privacy levels public/invite/private, custom home pages built on atproto apps) but as of June 2026 it is **not launched and has no published lexicon/API.** Decision: do NOT build speculative UI against an unannounced schema (it would be thrown away). When the lexicon ships, Communities warrants its **own top-level surface** (browse/join/post within topic spaces — distinct from feeds and DMs), not a fold-in. Tracked in SCRATCHPAD; re-check the atproto changelog + `lexicons/` periodically.

---

## [SHARED] Reader — Detect the ARTICLE's Language, Not the Post's Tag
*2026-06-18*

Non-English articles were leaking into the Reader because the filter used `isEnglish`, which checks the POST's `record.langs` and **treats a missing tag as English** — and most link-share/news/bot posts omit `langs`. It also judged the wrong thing: the Reader shows the linked *article*, whose language is independent of the post text. Fix: filter on the article's own card text (`title` + `description`). iOS uses Apple's on-device `NLLanguageRecognizer` (free, accurate for all languages; reject when the dominant language is non-English and English probability < 0.45). Web has no equivalent, so it uses a heuristic: honor explicit `langs` strictly, reject text that is >12% non-Latin-script letters (CJK/Cyrillic/Arabic/Hebrew/Thai/Devanagari/Greek), then an English function-word density check for Latin-script text (≥8 words, <5% stopwords → reject). Both err toward ALLOWING when genuinely ambiguous (don't over-filter English). The `langs`-only `isEnglish`/`_isEnglishPost` is still used by the feed views; only the Reader uses article-text detection.

---

## [iOS] Liquid Glass — Not Adopted; Neubrutalist Chrome Stays Opaque
*2026-10-08 — SUPERSEDED 2026-11-10: navigation chrome is now the system's (see "Native Shell" below). Content keeps the neubrutalist style.*

The app does not adopt iOS 26 Liquid Glass (`glassEffect`, glass toolbars/tab bars, `scrollEdgeEffectStyle`). Its identity is Neubrutalism: opaque fills, 2–3pt near-black borders, hard offset shadows — translucent, refractive chrome contradicts every one of those rules, and the custom `NBNavBar`/`FeedNavBar` would have to be rebuilt as system toolbars to get it. Floor stays iOS 18.6, so any glass would also need a parallel non-glass path. What iOS 26+ DOES require is honored: on iPad the window's controls sit in the top-leading corner, so custom nav bars inset their leading item there (`NBWindowControls.leadingInset`, iPad hardware only). Revisit if Apple makes glass mandatory for system chrome, or if the design language changes.

---

## [SHARED] Independence Disclaimer — App Review 4.1
*2026-10-08*

Settings → About (iOS) and the web auth footer state that Bsky Dreams is independent and not affiliated with or endorsed by Bluesky Social, PBC. A brand name inside an app's name is the trigger App Review uses for guideline 4.1 (copycats); the sibling BOBA app was rejected on exactly this in June 2026. The same sentence belongs in App Review notes on every submission.

---

## [iOS] iPhone Duo — Persistent Sidebar + Conversation Detail Pane
*2026-11-10*

Bsky Dreams adapts to iPhone Duo (iOS 27.1, Oct 2026) the way Apple asks and the way
Archive Watch already did: **one app, two size classes.** Outer display = compact width
(the phone layout, unchanged). Inner display = regular width + regular height in every
pose → the open-Duo layout. Rules in `docs/iOS-DESIGN.md` §10.

**What ships (1.49):**
- **Persistent sidebar** on the open Duo — the web app's desktop layout (sidebar always
  open ≥768px), so parity improves rather than diverges.
- **List / detail for conversations and chats.** The canonical foldable social pattern:
  read the feed on one side, the conversation on the other, without losing your place in
  the feed. Posts route through `AppStore.openPost`, chats through `openChat`; the pane
  shows `ThreadView` / `ChatView` unchanged. Closing the device pushes the open item onto
  the main stack (continuity across the fold).
- **Portrait split on the center line.** Inner portrait (~670pt) can't hold sidebar +
  two readable panes, so with a conversation open the sidebar returns to the drawer and
  the panes split exactly in half. The book pose folds along the center line, so neither
  pane bends across the fold (not yet confirmed on a physical device).
- No `UIScreen.main` (sidebar width, GIF grid, image-decode scale); Stream starts without
  rotation on the inner display (which ignores interface orientation); Gallery goes two
  columns by measured width ≥600pt; the profile banner extends under the trailing strip.
- **CI moves to the `xcode-27` image + newest non-beta Xcode** (Archive Watch's step). The
  edge-to-edge Duo layout needs the iOS 27.1 SDK; older SDKs run the app "boxed". The run
  logs the SDK and warns if it predates 27.1. Mandatory anyway from April 2027.

**Why a second NavigationStack in the pane** (an exception to §1.1): the pane is a detail
column; drilling into a reply must stay in the pane. `NavigationSplitView` was rejected
again: it would replace the custom drawer/sidebar shell on every iPhone (risking the
compact layout to gain the regular one), and it collapsed poorly here before.

**Rejected / deferred** (see §10.8): fold-aware `ArrangementView`/`ReservedRegion` APIs
(signatures not verified, no device or simulator here — Archive Watch also withdrew its
ArrangementView attempt); hinge effects; tabletop-specific layouts; a second window
(app-global `AppStore` state would mirror across windows). Built and shipped without a
Duo or the 27.1 simulator: first verification is the TestFlight build on the owner's device.

**Update 2026-11-10 (1.49 build 52) — collapsible sidebar + two columns.** Owner, after
seeing build 51 on the device: *"You should be able to collapse the sidebar and provide
more room for content. You should also be able to add two columns on the inner screen
… a search and one of the home feeds or two of the home feeds simultaneously. Or …
gallery and reader (or any other view that provides a feed of posts next to another)."*
- The hamburger on the open Duo now shows/hides the sidebar column (remembered).
- A **second column hosts any sidebar view**, independently navigable — the TweetDeck
  model rather than a fixed list/detail split. It replaces the detail pane while open
  (a third pane would not fit a ~950pt display); with one column the detail pane
  behaves as before.
- Making it possible was mostly routing: every open/push now names its column
  (`\.navColumn`). The audit found only ONE piece of tab state shared through the store
  that two instances of a view would fight over — Home's feed mode — now per column;
  the sidebar's one-shot handoffs (`pending*`) are primary-only. Every other tab view
  keeps its own `@State`, so it already works twice.
- Rejected: a "focused column" model where the sidebar targets whichever column was
  last touched — invisible state that makes the sidebar unpredictable. The sidebar
  always drives the left column; the right column has its own menu.

**Update 2026-11-10 (1.49 build 53) — column formatting.** From device screenshots of
build 52: in a ~310pt column the reply count "398" wrapped to two lines and only
"CONVERSATIONS" shrank in the feed toggle; in landscape with the sidebar hidden the
nav bar's corner button sat inside the display's rounded corner and post lines ran
~860pt. Fixes (iOS-DESIGN §10.6, §10.9): compact counts everywhere (`nbCompactCount`,
one line); the toggle derives ONE label size from its width and drops icons first;
custom bars add corner clearance when the top safe-area inset is ~0; reading lists cap
at 680pt and centre. Rejected: `ConcentricRectangle`/`containerCornerInsets` for the
corner — the bars are square neubrutalist chrome, so moving the buttons clear of the
corner keeps the design language where reshaping the bar would not.

**Update 2026-11-10 (1.49 build 54) — navigation in the side strip.** Owner, with a
closed-Duo screenshot: *"we should be putting our controls (sidebar items) into the empty
space below the time and WiFi indicators on the right side of the closed Duo."* Research:
Apple's model is that the vertical bar hosts the status bar, the tab bar and toolbar
items, and system `TabView`/`.toolbar` move there automatically (with
`toolbarVerticalBehavior`, `axisBehavior`, `visibilityPriority` to tune it); custom bars
don't. Options weighed:
- **Rebuild the shell on a system `TabView` + system toolbars** — the "free" native
  route, but it replaces the neubrutalist custom chrome with system (Liquid Glass) chrome
  on every iPhone, reverses the Liquid Glass decision, and 12 destinations overflow the
  strip anyway. Rejected.
- **System toolbar items only on the Duo** — mixed chrome, and the hidden-navigation-bar
  architecture would need a second path per screen. Rejected.
- **Chosen: `NBStripRail`, our own rail placed in the strip** using the system's signals
  (`toolbarVerticalEdge`, the asymmetric safe-area insets, `statusBarFrame`) — the tab-bar
  role, in the app's visual language, on the closed Duo and the open Duo's landscape when
  the sidebar is hidden. iOS-DESIGN §10.10.
Unverified until the device: the exact status-bar height (176pt fallback) and whether
`toolbarVerticalEdge` reports an edge when the app hides its navigation bar (the inset
fallback covers it).

---

## [iOS] Native Shell — System TabView, Sidebar, Navigation Bar, ArrangementView
*2026-11-10 (1.49 build 55)*

Owner, after seeing build 54's custom rail drawn over the content: *"You have to use the
built in APIs for the iPhone Duo. No custom interfaces should be used instead of the
elements that are specifically built for the DUO. I don't care which sdk you need to
use. It has to work the way Apple has built the interface."*

The custom chrome is gone, on every iPhone:
- **Shell:** system `TabView(.sidebarAdaptable)` — tab bar (Home · Search · Notifications ·
  Messages · More) that the Duo moves into its vertical bar; Apple's collapsible sidebar
  with every destination at regular width. Replaces the slide-in drawer, the custom
  persistent sidebar, its collapse button and `NBStripRail`. Pattern taken from Archive
  Watch's shipped shell (five phone tabs; sidebar places only at regular width so the
  phone never grows a system More tab; places hand over to More when the window narrows).
- **Bars:** the system navigation bar on every screen; `nbNavBar` keeps its call shape but
  configures the system bar. Apple's back button; system Close on roots; toolbar items
  are `Label`s. `NBNavBar`/`FeedNavBar` and the corner-clearance hack are deleted.
- **Columns:** Apple's `ArrangementView` (iOS 27.1) for list/detail and the second column
  — the divider goes to the fold in book pose — with an HStack only below iOS 27.1
  (never a Duo).
- **Channels / account** (were in the custom sidebar): a Channels place in the sidebar;
  Channels and Account sections in More.
- Per-tab navigation stacks (`store.paths`) replace the single shared path.

This supersedes the 2026-10-08 Liquid Glass decision for chrome. Content (cards, borders,
shadows, Syne/Inter) stays neubrutalist. Web is unaffected (web parity of destinations
and order is kept).

---

## [iOS] iPhone Duo — Device Verification + Content-Paired Layouts
*2026-11-10 (1.49, after build 55)*

**Verified on the owner's Duo** (Xcode 27.1, Debug, `tools/device_smoke.py duo`, which
screenshots the ACTIVE display — `devicectl` defaults to the outer one even when it's
off): outer display (every view; tab bar + toolbar items in the vertical strip), inner
flat (detail pane, second column of any view), inner book pose. Diagnostics on device
answered the open question in §10.8: in book pose `ArrangementView` DOES put the divider
on the fold — the `.division` reserved region is 455.5–495.5pt on the 951pt-wide inner
display and the columns measured 0–455.5 / 495.5–867. Flat, the region is reported
inactive and the split is 50/50 of the safe area (433.5pt each); an explicit
`idealHorizontal: 0.5` doesn't fight the fold.

**Like haptics fired without a tap.** `.sensoryFeedback(trigger: isLiked)` fires on ANY
change — including `syncState()` flipping a liked post's state false→true as it loads.
Haptics now come only from the tap action. Rule: never drive tap feedback from model
state that also changes on load.

**New (owner: "build out the features you have identified"; research ranked them by
common social activities):**
- **Reply in context** (§10.11) — reading before replying; also fixes Reply being a dead
  button on Search, Notifications, Timeline, Gallery cards.
- **Article beside its discussion** (§10.12) — reading a link, then what people make of it.
- **TV + conversation** (§10.13) — watching video without it becoming passive: the
  replies sit beside or below the clip. Keyed on measured shape, not pose (HIG: no
  per-pose layouts).
Beside an article the discussion is a `.companion` NavColumn with its own stack — a
sibling of the article's stack inside the cover, like the detail pane (§1.1 exception).
TV's conversation tried the same and failed on device: TV sits INSIDE its tab's stack,
nested stacks are ignored, and the conversation's title surfaced in TV's bar. It now has
no stack; its pushes go to TV's own stack (full width; Back returns to the video).

Deferred from the research shortlist: drag and drop into Compose (Duo behavior
unverified), DM beside a shared post, profile + interaction graph (needs the graph
port), multi-window event columns (needs per-scene state), outer-display camera
preview (`CameraCaptureAccessory`; no camera UI today).

**Update 2026-11-10 — Right Side, rotation, rail, haptic storms.** Owner, on device: *"I
can no longer put any two columns next to one another … the vertical interface … does
not allow for two columns at all … sort out the menu bar on the right rail (More in the
middle in addition to the three dots) … I'd like the side-by-side conversation view to
be the default for two columns, but I'd still like to be able to decide what to put next
to one another."* Also: the constant vibration returned.
- **Right Side menu everywhere** (§10.3): the column picker lived only inside the second
  column, so a closed column could never come back. Now it's on the pane, its empty
  state, the second column and full-display screens; "Conversations" is the default.
- **Rotated inner display** (§10.3): logs showed 669×835pt, regular/regular, split
  requested — and `ArrangementView` with `.axes(.horizontal)` silently showed only the
  primary. `.split` on both axes stacks the halves along the fold. Verified on device.
- **Rail** (§1.6): More was in the tab bar at regular width beside the system's "…".
  It's now compact-only.
- **Haptics** (§5): no reproduction yet; the storm breaker stops any burst after six in a
  second and logs the call stack to Documents/haptic-storm.log. TV's paging haptic is
  suppressed while TV is laid out at zero size (a hidden tab).
- **Rotated side by side, by choice.** Owner: *"I'd also like to be able to do side by
  side in the vertical layout."* Right Side gains a Layout section when the columns are
  taller than wide: Top & Bottom (default, the system's fold-aware split) or Side by
  Side — an HStack, because `ArrangementView` refuses a split across the fold. The
  columns then cross the crease; that's the person's call, not ours. Verified on device.
  The article reader's split also moved to both axes (it had the same drop-when-rotated
  restriction).

**Update 2026-11-10 — feeds survive open/close; layout requests.** Owner: *"opening and
closing the iPhone Duo makes it so that the feeds refresh"* → `TabColumns` switched
containers (one column ↔ ArrangementView ↔ HStack), so SwiftUI rebuilt the column on
every open/close/rotate. Replaced by ONE custom `Layout` (`FoldSplitLayout`) in every
state; the fold position comes from `reservedRegions(kind: .division)`. Verified on
device by the owner. ArrangementView stays for the article cover and TV (whose content
doesn't need to survive a layout change). Then, owner: swap Reader (now a tab, in the
vertical bar) and Messages (now a place, in overflow/More); Notifications and Messages
open their item on the right when it's unoccupied — added `DetailPaneItem.profile` /
`store.openProfile` (follow notifications, author taps); Timeline redesigned to use the
whole display (§10.14); and the left column was laid out 84pt narrower than its frame in
landscape — the vertical bar's trailing safe-area inset was applied to a column that
doesn't touch that edge (also true under ArrangementView, visible in earlier device
screenshots). `ignoresSafeArea` did NOT fix it — three rounds of on-device geometry logs
showed the inset arrives at each screen's own hosting controller straight from the tab
view (the navigation controller between them reports 0). Fixed in UIKit:
`BarInsetCanceller` sets a negative `additionalSafeAreaInsets` on every primary-column
screen. Device: left root 350 → 434pt.
- **Stream is full screen only** (owner: *"it really shouldn't be an option to put on the
  right side independently of what you have put on the left column"*):
  `AppTab.isFullScreenExperience` — removed from Right Side, no right side beside it, a
  remembered `.stream` second column is dropped on launch. TV stays a column choice (it
  works as a feed in a column) — revisit if the owner sees it the same way.
- **TV: full screen OR with its conversation, by choice** (owner: *"You should be able to
  do TV as a full screen experience, but I really like the side-by-side view of it as
  well."*). Not `isFullScreenExperience` (that removes the choice): a remembered
  `tvFullScreen` toggle on the video, default with-conversation. Full screen hides the
  right side too. Device check caught the overlay's like/mute buttons under the vertical
  bar once the video reached the edge — padded by the window's trailing inset.
- **Timeline and Constellation are full-screen experiences too** (owner: *"Timeline and
  Constellation are also full screen experiences too, right?"*) — they already filled
  the display on the left, but were still offered as right-side views and shared the
  screen when one was set. Now in `isFullScreenExperience` with Stream. Verified on
  device with Search set as the second view.


---

## [iOS] iPhone Duo — One Column; Stream Rebuilt as a Screen Saver
*2026-11-16*

**One Column.** Owner: *"allow for a single column mode for when the screen is open (it
shouldn't be the default, but it should still be possible)."* A third Right Side choice
(`store.singleColumn`, remembered) beside Conversations (default) and Show a View. It is a
flag rather than a fake `AppTab` so the existing `secondaryTab` semantics stay intact;
`detailPaneAvailable` honors it, so every `openPost`/`openProfile`/`openChat` pushes in
place exactly as on the outer display. Choosing it moves an open conversation onto the
primary stack instead of discarding it. Device-verified on the inner display.

**Stream.** Owner: *"redesign the Stream view to be the ultimate screen saver for the
iPhone Duo … text is too small, the images show at odd times and with bad cropping or
layout, and the posts are almost entirely non-interactive (you should be able to explore a
post and then resume Stream from where you left off) … the best design language and
interface elements for the latest version of iOS."* Rules in iOS-DESIGN §10.5. Root causes
of the old problems: a post was split into separate text / image / link slides (so its
pictures arrived a slide later), images were `scaledToFill` into a fixed 38% column (the
crop), and type sizes were fixed points chosen for a phone in landscape.
- **Scene per post, steps per image**; layout from the measured canvas + the fold; type
  from a binary search on UIKit text measurement (cheaper and more predictable than a
  ten-variant `ViewThatFits`).
- **Explore beside, not over.** The conversation opens in a `FoldSplitLayout` half (the
  same container as the Duo columns), with its own `.explore` stack — a sibling stack in
  Stream's cover, like the article's companion (§1.1). A full-screen cover over the stream
  (the old Reply) hid the post you were asking about.
- **One clock.** Elapsed time accrues only while nothing holds it (pause, panel, lightbox,
  article, prompt, background), in its own `@Observable` so only the progress bar
  re-renders at 10 Hz. Resume = same post, same point.
- **Liquid Glass for the floating controls only** (iOS 26+, material fallback for 18.6).
  Content keeps the neubrutalist frame/shadow.
- **Device lesson:** a view that measures itself must sit in a
  `frame(minWidth: 0, maxWidth: .infinity, …)`. With only `maxWidth`, the frame grows to
  oversized content, the measurement reports the grown size, and the stale layout confirms
  itself — opening the panel left the post laid out full width under it. Found on the
  first device screenshot; fixed and re-verified.
- Removed: the "Combine Text + Image" setting (always combined now). Added: "Blur Images
  Behind Posts". "Keep Screen Awake" now defaults on.
Web parity: Stream on web could adopt scene-per-post + explore-beside; noted in SCRATCHPAD.

**Update 2026-11-16 — Stream redesign, second pass.** Owner, after the first pass: *"It
still feels stuck in the previous version with a better layout. Let's actually do some
design work and functionally improve all aspects of the stream experience (great
screensaver viewing AND great interactions for when you see a post you'd like to dig
into more)."* Diagnosis: still a slideshow of feed cards — flat brand fills, a Stories
bar, a feed footer always on, no way back to a post that just passed, and posts shown
without the conversation around them. Decisions (iOS-DESIGN §10.5):
- **Two modes, one surface** (Watching / Interacting) instead of always-on controls —
  a screen saver should be calm until touched, then fully actionable.
- **Conversation beat** — after a post, its top replies. The project's values put
  conversation over virality; a stream of posts alone is the virality view. One
  `getPostThread(depth: 1)` per post, prefetched two ahead.
- **Filmstrip** — glanceable displays need memory: the post you half-saw is one tap back.
- **Color from the post** (3×3 sample → `MeshGradient`, slowly drifting) rather than a
  rotating brand palette: calmer, ties the backdrop to the content, and the gentle motion
  is kinder to an OLED left on. Bold keeps the brand palette for those who want it.
- **Editorial serif by default** (New York; system font so emoji render) — reads as a
  pull quote, not a feed.
- **Save for later** is device-local (UserDefaults URIs, newest first, cap 300), streamed
  back via `getPosts` — no new lexicon or server.
- **Hold-to-keep** uses a simultaneous zero-distance drag so it never steals taps.
- Device-verified on the Duo's inner display: watching, interacting (filmstrip +
  transport), conversation beat, Paper, explore panel, setup.

**Fix 2026-11-16 — closing the Duo ended the stream.** Owner: *"Everything works except
for closing it while the stream is running. When you do that, it takes you back to the
stream setup screen."* Cause: Stream is a sidebar place on the open Duo; closing it
switches the shell to the tab bar, where Stream lives inside More, so SwiftUI destroyed
the Stream screen and built a new one. The player was that screen's `fullScreenCover`,
and its `@State` held the session, so both went with it. Fix: `StreamSession.shared`
(an `@Observable` holding scenes, position, source, replies, colors, clock, saves) and
the cover presented from MainAppView. The setup screen and the player are two roles of
one `StreamView` reading the same session; the setup screen's `onDisappear` no longer
ends a playing stream. Rejected: keeping the Stream tab alive across the size-class
change (the system TabView drops sidebar-only tabs at compact width by design).

---

## [iOS] Design Language 2 — Stream's lessons, app-wide
*2026-11-16*

Owner: *"take all that you have learned from this redesign for the Stream interface and
make updates across all surfaces for the far more sophisticated design language and
interface elements and spread them across the whole app, especially for the iPhone Duo
screen size and functionality."* Audit on the Duo first: dense phone-size cards and 15pt
text on a 951pt display; half the display a capitalized "NO CONVERSATION OPEN"; profile,
TV and settings in the older flat style; none of Stream's reading type, content color,
glass or conversation-first layout. Rules in iOS-DESIGN §11. Decisions:
- **Reading typeface, default Editorial (New York).** Posts read like writing, not
  chrome; system serif keeps emoji. Modern (SF) one tap away in Settings → Reading.
  Size follows the measured column, not the device (§10.1).
- **Color from content, sparingly.** Only where a surface is about one thing (a
  person, a post, a photo). A list of many things on a moving field is noise.
- **Two pages at ≥760pt**, fold-aware: the conversation and the profile, the two places
  you stay with one thing. Keyed on measured width, so it applies in One Column, not
  in the ~434pt Duo columns.
- **Saved is app-wide and device-local** (same UserDefaults key Stream used, so nothing
  is lost); a Saved place (sidebar/More). No new lexicon.
- **Stream from anywhere**, and no more "turn your phone": the player lays out for any
  shape, so it starts at once and the phone may rotate (orientation mask
  `.allButUpsideDown` while streaming, never forced).
- **Found while in there:** TV's like button never called the API (it only flipped the
  heart). It likes for real now, with rollback.
- **Voice:** every sentence of UI copy rewritten against `LearningIsChange/BEN.md`
  (no em dashes, "folks", plain and a little wry); added to the pre-ship checklist.
Verified on the Duo (inner display: right pane, two-page conversation and profile,
Gallery, Reader, TV, Settings, Saved) and the iPhone 12 (home, profile, conversation).

---

## [iOS] Editorial Native — neubrutalism retires on iOS
*2026-11-16*

Owner: *"the old interface elements and the harsh difference between the old and new
across columns is pretty glaring now. Is there any way to update all of the interface
elements for this new approach to editorial and modern interface elements that take full
advantage of the latest APIs and design patterns on iOS?"* Asked how far; owner chose
**editorial native** over "soft neubrutalism" and "controls only". Rules: iOS-DESIGN §12.
How: change the shared primitives first so every surface moves at once (Font.syne/inter
→ SF text styles, nbBorder → soft clipped corners, nbShadow → nothing, NBEmptyState →
ContentUnavailableView, the button style → capsule, Memphis stripes → content field),
then convert by hand what primitives can't reach: post rows, segmented toggles → system
pickers, Settings → Form, the search field, 29 inline black outlines and 8 offset
shadows (mechanical). Supersedes the 2026-03 Neubrutalism + Memphis rules FOR iOS; web
keeps them (iOS is ahead of web here by choice; SCRATCHPAD notes the parity question).
The CLAUDE.md "Design Tokens" neubrutalist rules now describe web only.

---

## [iOS] Personality on native controls — magazine typography
*2026-11-16*

Owner, after Editorial Native: *"the app has lost a lot of its personality … What can we
add back … or develop further to ensure that the personality of a custom Bluesky app
isn't lost by moving to the native interface elements? Also, the individual posts …
are very difficult to differentiate."* Also: drop "Active conversation" and "From
someone you follow" chips (redundant). A first attempt scattered small Memphis shapes on
empty areas; owner: *"It is AI slop. We need an actual design pattern."* Removed
entirely. Offered three rule-based systems (magazine typography, the cloud mark, place
colors); owner chose **magazine typography**. Kept from the earlier pass: Syne back as
the brand voice, the signature lift (old offset shadow, rounded, accent-tinted),
accent-tinted paper, posts as distinct cards. Then, owner: *"blend the two columns in
the middle so that the colors aren't as stark in opposition"* → `nbBlendsIntoPaper`.
Lesson: personality comes from a small number of rules applied everywhere, not from
ornament. Rules: iOS-DESIGN §13.

**Update 2026-11-16 — rules and the Reader flash.** Owner: *"do a little more design work
on the dividing line between the two columns … it matches exactly with the dividing line
between notifications … The column divider should not match the list divider exactly, but
they should both be well designed."* Column gutter = fading accent rule with an upright
dash cap; list rule = dotted, text-inset; unread = the dash. Owner also saw *"a weird
redrawing color"* in Reader: device frames showed a white block behind the column that
shrank over ~2s. Cause: the hosting controllers' default white background, exposed while
`BarInsetCanceller` resized the content; the paper was only drawn in SwiftUI. Fix: paint
the paper on the hosting and navigation controllers' views too. Verified on device.

**Update 2026-11-16 — Constellation rebuilt, Messages verified, type roles.**
- *Constellation* (owner: "you may have to rewrite the constellation view for a modern
  interface"): a device UI test showed 0 touches reaching the custom UIKit recognizer
  inside the native TabView/Duo columns (the pre-session build failed the same way, so
  it broke with the native shell, not this session). Interaction is now SwiftUI's own
  `SpatialTapGesture` + `DragGesture` + `MagnifyGesture` on the graph; people are
  accessibility elements (VoiceOver can select them). Physics and data unchanged. Owner
  verified drag and pan by hand. Note for testing: synthetic drags that start near the
  leading edge or in the top band are taken by the system's sidebar/bar gestures, so
  they prove nothing about the app.
- *Messages*: "cannot select the messages": the device test opened chats, switched
  between them and went back, in both layouts, on the current build; not reproducible
  after the UIKit paper fix (the closed Duo can't be tested by machine). Dotted list
  rules added.
- *UI test*: `BskyDreamsScreenshots/DuoInteractionTests` drives the device with real
  taps (`xcodebuild test -scheme BskyDreamsScreenshots -only-testing:…`). Use it before
  asking the owner to tap (owner: "You have full control over the device").
- *Type roles* (iOS-DESIGN §13.11): Syne / reading face / SF; titles hide while the
  masthead is visible.

---

## [iOS] App Store listing 1.50 — positioned as an iPhone Duo app
*2026-11-16*

Owner: *"take new screenshots and fully document the duo support so that it gets picked up on
the app store for newly designed iPhone Duo Apps … update all of the descriptions and fields …
(using my voice/tone)."* Done via the App Store Connect API (no UI): a new **APP_IPHONE_DUO**
screenshot set (10, inner display) leading with Stream; the 6.7" set replaced with the new
design; subtitle "Bluesky, made for iPhone Duo"; description, promo text, keywords and What's New
rewritten in Ben's voice with a "MADE FOR IPHONE DUO" section first. Sources and the Duo
feature list for editors live in `docs/appstore/`. Notes: App Store Connect accepted the Duo shots
in landscape at the inner display's 2853×2007; a screenshot set lives on the version
localization, so each new version starts from the previous one's set.

---

## [iOS] GIFs in feeds: native decoding, not a WKWebView per GIF
*2026-11-16*

Owner: *"I just see blank images unless I tap into that individual post."* Each feed GIF was a
WKWebView rendering an <img>; dozens of web views created and recycled in a lazy list drew
blank, while a single post (one web view) worked. `GifEmbedView` now downloads once, decodes off
the main actor with ImageIO (frames downsampled to 600px, max 150 frames, per-frame GIF delays)
into an animated UIImage in a UIImageView, cached by URL. Verified on the iPhone 12 with a Search
list of Klipy GIF posts (`domain:static.klipy.com`), scrolling down and back:
`DuoInteractionTests/testGifsInList`. Also 2026-11-16: the GitHub default branch was a stale
`claude/…` branch; it is now `main`, like the other repos.

---

## [iOS] Media in its own shape; every view remembers where you were
*2026-11-28*

Owner: *"improve the way that images, videos, gifs, and other media display … Also, I'd
like the app to better remember where you were when you switch different views (from
stream to home, etc.)."* Rules: iOS-DESIGN §1.8, §7.3, §7.4.

**Media — what was wrong:** every embed had a fixed height (single image 100–480 fit,
grids 140/180, GIF 220 in black, video ≤300 then a fixed 300 player, link 160), so space
was wrong until the image loaded, playing a video jumped, vertical video and tall photos
were cropped to strips, and GIFs sat letterboxed. Grid cells decoded at 200pt (soft at
3x). The decoded-image cache was keyed by URL only, so a small decode from one surface
(grid, palette sampler) was served to a large one. The API already sends `aspectRatio`
for images and videos, and Klipy/Tenor GIF URLs carry `ww`/`hh`, so layout can be exact
up front. **Chosen:** `AspectBox` (a Layout: width offered → height from aspect, capped)
everywhere; whole-media-over-its-own-blur for shapes outside 4:5–3:1 (rather than
cropping, which hides what the author posted, or black bars); Bluesky's own 2/3/4
arrangements so a post looks as its author saw it; ALT/GIF badges; tap-to-pause GIFs;
`presentation: "gif"` videos loop silently (field verified in third-party lexicon
bindings; official lexicon not re-checked). Cache key now URL + size. Rejected: muted
autoplay for every video in feeds (one AVPlayer per cell in a lazy list, and the app's
values favour reading over passive watching; TV is the place for that).

**Place memory — what was wrong:** views keep state in `@State`, which dies whenever the
view is rebuilt: places opened from More (every iPhone), sidebar places on Duo
open/close, the second column on every left-column change. And some views threw their
place away even when alive: Reader reloaded page one in `.task` on every return; the
feed picker discarded Following when you looked at Trending; a #hashtag search re-ran on
coming Back from a post; TV started its video over on every appear; the Duo's right pane
was closed on every tab switch. **Chosen:** `ViewMemory.shared` (in-memory snapshots +
scroll anchors keyed by view·column·mode) restored instead of reloading;
`.nbRemembersScroll` on `scrollPosition(id:)`; parked detail panes per tab. Wired into
Home, Gallery, Reader, Search and TV. Notifications already merges new items into what
it has, so it was left as is. Rejected: moving every view's state into `AppStore`
(observable, so every snapshot write would re-render observers; and a much bigger
change); persisting to disk (after a relaunch, fresh content is the better default).

**Verified on the Duo's inner display** (`DuoInteractionTests` testHomeRemembersPlace /
testMediaShapes / testVerticalVideo, screenshots via `devicectl capture --display-unique-id`
because XCTest's own screenshots come back black on the Duo): Home → Search → Home lands
on the same post at the same y; Conversations → Trending → Conversations restores the
same posts; single photos whole with ALT; Klipy GIFs at their own shape; Bluesky's
`presentation: "gif"` videos (2800×1610 and 381×800) loop with the GIF badge; a 9:16
video's poster is 244×434pt centred in its 4:5 frame, plays without a layout jump.
Two bugs found on device and fixed: (1) a `CachedImage` whose loading branch draws
nothing never runs its `.task`, so the video poster never loaded; always draw a
`Color.clear`. (2) A scaled-to-fill backdrop reports its filled size and stretched its
ZStack, pushing the poster and play button off centre; backdrops live in an overlay of
`Color.clear`. Not checked: GIF-videos and the person's music (muted, by design);
More-hosted places on the closed Duo (outer display can't be driven by machine).

**Update 2026-11-28 — media takes its own shape; mastheads once.** Owner, after the first
pass: *"Are you noticing how different aspect ratios aren't working well in the feed?
Every image and video should display well on every surface."* Device captures of Home,
Gallery and Reader showed why: the first pass framed anything taller than 4:5 in a
full-width 4:5 box over a blur of itself, at a fixed 560pt cap, so a tall screenshot was
a narrow strip of unreadable text between two blurred bands taking most of the screen;
Gallery still had its own code (200pt grid decodes, three pictures in a 2×2 with an empty
cell, no height limit on a single picture) and Reader cropped every article image to a
180pt strip. **Chosen:** the frame is the media's own shape (1:2 to 3:1); the height cap
comes from the measured column (2/3 in a post, 1/3 in a quote, 4/5 in Gallery); media that
hits the cap shrinks in WIDTH and sits centred (Bluesky's and Ivory's approach); link and
article images stay full width; Gallery uses `ImageGridView`. Rejected: keeping the blur
bands (they read as filler and made the media small), and cropping tall photos to a fixed
shape (hides what the author posted). Also: *"get rid of the header text like 'where the
talk is' or at least not have it appear after the first time"*: mastheads show once per
place (per Home feed), then the bar title takes over; Reset All Tips restores them.
Verified on the Duo: tall screenshots and vertical video at their shape and centred;
Gallery and Reader whole; Home's masthead absent on the second launch.

---

## [iOS] Article tiles; colour audit (the Human Shaped method)
*2026-11-28*

**Article tiles.** Owner: *"ensure that the article previews show correctly as a well
designed tile. The idea is that all media is well displayed across all surfaces."* Link
cards cropped whatever image a site sent to 1.91:1, so sites that send a square logo
showed an unreadable strip of its middle; links without an image were a bare line of text;
quoted links were a domain chip; the Reader had its own card. Now one tile (iOS-DESIGN
§7.5) with `ArticleImage` deciding picture (fill) vs logo (whole, on a wash of its own
colours) from the decoded image. Verified on the Duo: a square Wikipedia logo whole and
centred; GitHub's 2:1 card filled; Reader tiles.

**Colour audit.** Owner: *"do a color audit using the skills we pioneered in the Human
Shaped app/repo. I need to make sure the colors are well designed and do not clash."*
Method from Human Shaped (DECISIONS "A green-black ground in dark mode"): measure grounds in
OKLCH, check each ground's hue against each accent, and check text with APCA as well as
WCAG. Findings, all seven accents × light/dark (`tools/color_audit.py`):
1. **Dark grounds were navy** (card #1A2840, chroma 0.049 at hue 261; border, bubble,
   heatmap and grey text all navy too). Coral, Orange, Lime, Pink and Teal sat 113–162°
   from their own ground: the near-opposite case Human Shaped found reads as a clash
   whatever the contrast. Now neutral graphite leaning faintly toward the accent's hue
   (chroma 0.006–0.019, within 40° of the accent).
2. **Accent text was unreadable for half the accents in light mode**: `nbAccentLegible`
   returned the raw accent, so Lime was 1.5:1 on white, Orange and Teal 2.2:1, Coral 3.1:1;
   dark Blue was APCA Lc 36. Now moved toward black/white just to WCAG 4.5:1 (light) /
   7.5:1 on the dark card; hue kept within 1.3°.
3. **Links were a second fixed hue** (blue light, teal dark) regardless of accent: with
   Coral, Orange or Pink they sat 131–177° from it in every post. Now the accent.
4. **Grey text**: dark secondary was Lc 46 and dark tertiary 3.8:1 (fails AA); light
   tertiary 4.3:1 (fails AA). Now Lc 70 / 6.4:1 / 5.3:1.
5. **Colours with two meanings or none**: reposted was lime text (1.5:1 on white; now
   `nbRepost`); reply depth cycled all eight brand colours (now the accent fading); like
   and follow badges were both blue with the default accent (follow now grey); TV's liked
   heart was a fixed pink while every other heart is the accent (now the accent); compose
   used fixed blue for its tools (now the accent); the hint icon had become the accent
   inside a blue box (now the box's blue).
Rejected: dropping the accent choice to one brand colour (the choice is the person's), and
tinting dark grounds more strongly with the accent (above chroma ~0.02 the ground starts
competing with the content). Not changed: Stream's looks (its own themed palettes),
Analytics and Constellation (categorical data colours), the semantic banners (§2.2).
Verified on the Duo in dark mode: Home, Search, Notifications, Reader. Light mode checked
by measurement only.

---

## [iOS] Surface audit: the article reader rebuilt, and what else was broken
*2026-11-28*

Owner: *"audit every surface for design issues and functionality that doesn't function as
it should. For example, the article reading interface looks terrible and broken."* Every
place was opened on the Duo (debug launch doors) and screenshotted; each finding fixed and
re-shot.

- **Article reader.** Extraction took the first matching container, so bylines, "Follow"
  links and a second copy of the headline came through, and every `<img>` was deleted
  before extraction, so articles had no pictures. Now Mozilla Readability (the web app's
  copy, bundled as `Bsky Dreams/Readability.txt`: a `.js` file isn't copied as a resource,
  and the `Resources/` folder isn't a synchronized group) with the old selectors as the
  fallback; images kept by moving their addresses to `data-bd-*` for extraction and back
  for rendering; a leading heading that repeats the title is dropped; leftover one-word
  furniture removed; nothing readable → the page itself. The page: the app's paper, ink,
  muted and legible-accent colours resolved for light and dark (was hard-coded white /
  #1C1C1E with #0047FF links and a 3px black rule), the reading face, a site kicker, byline
  and date, a lead picture when the article has none. Chrome: a system segmented picker
  (Readable / Original / Archive; was a square caps toggle), the site name in lowercase
  (was title-cased "Share.newsbreak.com"), a transparent web view over the paper running
  to the bottom edge (a black strip sat under it).
- **Timeline** opened on your own profile said "Nothing turned up": a fixed 1-day window.
  Now an empty first look fits the window to the person's ten latest posts (topics widen
  to a week).
- **Near-white 2pt rules** under Timeline's and Constellation's controls (nbBlack is
  near-white in dark) → hairlines. Remove-image ✕ buttons were white on near-white in dark.
- **Channels, Settings, More** drew the system's black grouped background over the paper;
  Channels' empty state was a grey row → `NBEmptyState`.
- **TV setup**: caps chips with offset shadows, a black-outlined field, a caps toggle row
  and a Start button that cut off the content above it → capsules, a hairline field, a
  system toggle row, a pinned capsule button on its own band; title "TV".
- **Profile**: caps Follow box → capsule; banner on `CachedImage` (was `AsyncImage`, §7.1).
- **Analytics**: a field that kept its placeholder while showing YOUR numbers, caps HANDLE,
  LOAD and MY ANALYTICS, a hand-built caps sort toggle → one row (field, Look, Mine; the
  field shows whose numbers they are) and a system picker.
- **Constellation / Search**: caps buttons and toggle rows → system bordered buttons and
  toggles.
- **Names**: an empty display name produced a chat with no title; `ActorProfile.name` now
  treats empty as missing (also Stream quotes, Constellation labels).
Not done: the sign-in screen (seen only signed out; not restyled blind); posting, liking and
replying were not exercised (they would act on the owner's real account).

**Update 2026-11-28 — dark text on dark grounds.** Owner: *"There are still instances of dark
text showing on dark backgrounds. Make sure all of those are solved for too."* Searched by
cause, then checked on the Duo in dark mode: (1) `nbWhite` used as ink on accent fills (it
is the dark card colour in dark mode): your own chat bubbles, DM badges, the join-link and
new-chat buttons; (2) `.white` on accent fills, unreadable on light accents: Stream setup,
compose and reply Post buttons, prominent buttons; (3) a button with no ink on an accent
fill took the system tint (compose's link "Add": blue on blue); (4) disabled controls in
`nbBorder` (#3A3D42 on the dark card) or system-dimmed white on grey (the reply box's Post);
(5) `nbBlack` (near-white in dark) on lime: the offline banner and the active channel chip;
(6) the raw accent as text in Timeline's empty state; raw coral as the error banner's icon.
All now go through `nbOnAccent` / `nbLabel(on:)` or the legible tones (iOS-DESIGN §3.3).
Verified: a chat (white on blue), the reply box, Stream, TV, Settings.

---

## [iOS] Account functions tested on the owner's account
*2026-11-28*

Owner: *"You can investigate posting, liking, replying, and all other functions on my real
account. Simply reply to my own posts and post things that claim to be Bsky dream tests."*
Driven with real taps (`DuoInteractionTests`: testComposePost, testInteractOnOwnPost,
testUndoAndSave, testGifAndMention, testImagePost, testDeleteOwnPost), each result checked
on the public AppView. Interaction tests run in One Column and refuse to tap unless exactly
the test post's buttons are on screen (a first run in the pane layout found ten "Repost"
buttons, Home's feed being visible beside the conversation, and stopped).
Worked: post with hashtag + link facets and a link card; like / unlike; repost / undo;
quote; reply; Save for Later; GIF from the Klipy picker (Bluesky's exact embed format,
`ALT:` description, thumb blob); @mention resolved to a DID; image post; delete.
Bugs found and fixed:
1. **Link cards were for a half-typed URL.** Detection fired on the first keystroke that
   looked like a link: typing https://bskydreams.com posted a card for "https://b" titled
   "b". Now it waits for a 0.9s pause, follows the link if it changes, drops an auto card
   when the link is removed, and re-checks at Post.
2. **Images and videos were posted without `aspectRatio`**, so every client (this one
   included, §7.4) laid them out blind until they loaded. Read from the image header
   (orientation-aware) in `createPost`; video from its first frame.
3. **A deleted post stayed on screen** (feed and its conversation) until a reload. Now
   `store.deletedPostURIs` hides its cards and closes its conversation (or the Duo pane).
4. GIF picker cells had no accessibility label.
Also: the first image run picked the first photo in the library, a personal photo; it was
deleted through the app's own Delete (verified gone). The image test now only uses a
picture labelled Screenshot. Not tested: mute, block, report, follow and DMs (they act on
other people).

**Update 2026-11-28 — inline reply, article and two-column checks; 1.51 (59).** Also
tested on the owner's account: an inline reply from Home (One Column, so Reply opens the
box in the feed) and an article link post (npr.org, card fetched with its image), both
verified on the AppView. Two-column views on the open Duo: Home beside Search, Gallery and
Reader, all laid out correctly. 1.50 (58) is live; this is 1.51 (59), built in the cloud.

---

## [All] One contact address and one set of URLs, on bskydreams.com
*2026-12-18*

Owner: *"We are trying to get everything synced up across all of our apps. Why wouldn't we change
the app submissions and the other documentation to match our unified approach?"* The contact
address is support@bskydreams.com, the Support URL is https://bskydreams.com/support/, the Privacy
URL is https://bskydreams.com/privacy/, and the Marketing URL is https://bskydreams.com. The
listing source (`docs/appstore/README.md`), the submission guide
(`BskyDreams-iOS/docs/APP_STORE_GUIDE.md`) and the iOS Settings links (Contact Support, Privacy
Policy) now say so.

**Why:** the support page and the address exist on the app's own domain, and a listing that sends
people to GitHub issues asks them for an account to get help.

**How to apply:** a new listing field, guide, or in-app link uses these four values. Read on
2026-12-18 through the App Store Connect API: live 1.51 still has the GitHub issues Support URL,
the Privacy URL without its closing slash, and an App Review contact at another bskydreams.com
address; no version was editable, so all three ride the next release, as does the iOS Settings
change (no version bump here).

---

## [iOS] Preferences merge three ways with the website's record
*2026-12-23*

The iPhone reads and writes `app.bsky-dreams.prefs`, the website's record (saved channels, search's
hide-adult choice, feed filters). `PrefsMerge` compares this device and the record with what both
agreed on last time: whichever side changed a value wins, and the phone wins if both did. Fields
it does not know are written back. `channelsSavedAt` moves only when channels change, because
the website replaces its whole list when that date is newer. A failed read writes nothing.

Sharing from the iPhone is off until the person turns on Settings, "Sync Channels and Filters
Publicly", per account (the owner chose "ask before sharing", 2026-12-23). Off means the record is
neither read nor written, so turning it off leaves the website's record as it is. It also drops
the agreed copy, so turning it on again is a first sync that only adds.

Read articles stay on the device, as the website keeps them in the browser.

**Why:** the website's own rule (newest list wins) has no memory of what was shared, so on a
phone that works offline it would undo a deletion or drop a channel saved before the first sync.

**How to apply:** a new synced preference goes into `SyncedPrefs`, `PrefsMerge`, and
`tools/test_ios_sync.py`, and keeps the website's field name. Keep the code between the
`sync-core` marks plain Foundation so CI can run it.

---

## [iOS] What shipped is merged into main
*2026-12-21*

1.51 (59) went to the App Store from the side branch `claude/peaceful-heisenberg-ut9ubw`, and
`main` stayed at 1.50 (58) for three weeks while the 2026-12-18 contact changes landed on top of
it. The branch is now merged into `main` by pull request. The only conflict was this file: both
sides appended entries at the end, and both are kept, in date order. `ContentView.swift` merged
cleanly with the bskydreams.com Settings links intact. No web file changed.

**Why:** a release built from a branch that never merges leaves `main` describing an app nobody
has, and the next release cut from `main` would quietly roll back what people already use.

**How to apply:** build every store release from `main`, or merge its branch into `main` the same
day it is submitted. Before cutting a release, check `git branch -r --no-merged origin/main` and
that `AppVersion.xcconfig` on `main` matches the live version.

---

## [Web] One account's data leaves with it, and a save reads the record first
*2026-12-23*

`clearAccountData()` is the one place that forgets an account in the browser: every key in
`ACCOUNT_DATA_KEYS`, the seen posts held in memory, and a flag that stops any further save. Sign-out
calls it, and so does a sign-in by a different account after a session ran out (`bsky_data_owner`
records whose data is here); both then load a fresh page. `savePrefsToCloud()` reads
`app.bsky-dreams.prefs` before it writes: a read that fails for any reason but "no record yet"
writes nothing, a list another device saved since the last sync is merged, and fields this version
does not know are written back. Stream filters its posts with `_discoverShouldHide`, like the feeds.

**Why:** a page that is being left still runs its page-hide handler, which saves the seen posts in
memory, so removing the key alone put them straight back for whoever signs in next. Filter words
were not in the list at all. And a save that never read the record replaced whatever a phone or
another tab had saved.

**How to apply:** a new per-account `localStorage` key goes into `ACCOUNT_DATA_KEYS`, and anything
that saves account data on a timer or as the page hides checks `leavingAccount`. A new synced field
is added to the record in `savePrefsToCloud()` beside the others, never by building the record from
nothing. A new view that shows posts filters them with `_discoverShouldHide`.
`tools/test_web_safety.mjs` holds the cases.

---

## [iOS] Nothing is thrown away or hidden without a way back
*2026-12-24*

A composer with content asks before Cancel discards it, and can't be swiped away. A report is
sent only by Submit Report. A mute or block takes that author's loaded posts off the screen and
offers Undo (`AppStore.mutes` / `blocks`, `hides(_:onProfile:)`); a muted person's own profile
still shows their posts. A new post's reply and quote settings are written after the post, and a
failure there never offers to send the post again. A reply has no "Who can reply" control: the
reply limit belongs to the first post of a conversation.

**Why:** a design audit found each of these done in one tap, with nothing on screen to say so.

**How to apply:** iOS-DESIGN §2.4 and §2.5. A new list of posts filters with `store.hides`.

---

## [SHARED] Blocks and mutes teach the feeds, and every feed shares one gate
*2026-12-29*

The owner, 2026-12-29: "I'd really like to audit the algorithms we are using in the app to look at
indicators like blocking or muting for further refining the feeds within the app."

**One gate.** Every feed that can hold strangers (Conversations, Trending, Gallery, TV, Reader, Stream's
Discover) passes its posts through `gateDiscovery` and reads feed services only through
`discoveryFeed`. The gate applies the person's Bluesky settings (blocks, mutes, labels, muted words in
text, tags, alt text, link cards and quotes), then the lessons.

**The lessons.** From the newest 300 blocks, 300 mutes and 300 follows, learn the words that at least
three (and 3%) of the hidden accounts use in their name, handle or bio, at least four times as often as
followed accounts do; twelve at most. A stranger who uses one in a bio, handle or tag, or who quotes a
hidden account, is left out. A post that only mentions one ranks at 0.3. Someone followed, and anything
they pass along, is never touched. Following and search never use the lessons.

**What is never learned:** `lesson-words.json` lists words about who people are (gender, orientation,
race, religion, disability, nationality, age, politics) and words too broad to mean anything. The
person's own hashtags and any word they removed are out too. With nobody followed, nothing is learned.

**The person holds it.** Each word is on screen with a way to remove it, the whole thing turns off, Home
counts what was left out, and nothing learned leaves the device. A block that outlasts its Undo also
sends `requestLess` to the feed service that picked the post, if that service takes it.

**Why:** Bluesky filters blocked and muted accounts one at a time, after its feed service has chosen the
posts, so each block removed one account from a pool that kept refilling. Ranking could not help either:
it only orders a page, and every post that passes the gate is shown. The gate itself was missing from
Gallery, TV and Reader, and `knownFollowers` is not sent in feeds, so "Followed by N you know" never
fired; bios are now looked up with `getProfiles`, which carries both.

**How to apply:** a new feed uses `discoveryFeed` and `gateDiscovery`; `tools/test_web_safety.mjs` fails
if a web feed doesn't. The rules live twice, in `js/app.js` and `FeedLessons`, and
`tools/lesson-cases.json` holds both; change the cases first. A learned word that describes who someone
is goes into `identity` in both copies of `lesson-words.json`. Where a view's own adult switch and the
person's Bluesky label settings differ, the stricter one wins.

---

## [SHARED] A picture is sized in pixels and goes up through one door

**Rule:** no picture goes to Bluesky over 950,000 bytes. On iOS `uploadBlob` sizes every image itself;
on the web a new upload calls `resizeImageFile` first. A link card's picture counts.

**Why:** the owner's post was refused at 2,353,166 bytes (December 31, 2026). `UIGraphicsImageRenderer`
without a format draws at screen scale, so the "2048" cap made 4096 to 6144 pixel pictures, and the last
fallback could be over the limit. Link card pictures were never sized.

**How to apply:** size stored or sent images with ImageIO. If a UIKit renderer must be used for one, set
`format.scale`. `tools/test_ios_sync.py` sends a 12 MP picture through `PictureFit`.

---

## [iOS] No header on the Home feeds

**Rule:** Following, Conversations, and Trending have no masthead, not even the first time. The feed
picker says which feed is showing. Reader, Gallery, Notifications, Saved, and Messages keep theirs,
shown once (iOS-DESIGN §13.1). The open Duo's empty pane keeps its "Pick a post." cover: it is not a
feed header.

**Why:** "Where the talk is" still showed, because the November 28 change showed each header once and
every fresh install is a first time. Asked what they wanted, the owner chose "Remove it everywhere"
(January 1, 2027): "Drop these large headers on all three Home feeds; the title bar and feed picker
already say where you are."

**How to apply:** posts start under the picker. `tools/test_ios_sync.py` fails if a masthead, its
kicker, or title-sized or display type returns to `FeedView`. The website never had these headers.
