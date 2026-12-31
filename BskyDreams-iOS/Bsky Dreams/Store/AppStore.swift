import Foundation
import ImageIO
import Observation
import SwiftUI
import SwiftData
import UIKit
import Network

// MARK: - Global App State

@Observable
@MainActor
final class AppStore {
    // Navigation
    var selectedTab: AppTab? = .home
    /// One stack per tab — the native TabView keeps each tab's place (iOS-DESIGN §1.1).
    var paths: [AppTab: NavigationPath] = [:]
    /// The selected tab's stack. Views push through `push` / `openPost`, not this.
    var navigationPath: NavigationPath {
        get { paths[selectedTab ?? .home] ?? NavigationPath() }
        set { paths[selectedTab ?? .home] = newValue }
    }
    func pathBinding(_ tab: AppTab) -> Binding<NavigationPath> {
        Binding(get: { self.paths[tab] ?? NavigationPath() },
                set: { self.paths[tab] = $0 })
    }
    /// True at regular width, where the system sidebar lists every destination. At
    /// compact width (every iPhone, the closed Duo) only `phoneTabs` are tabs and the
    /// rest live in More.
    var sidebarPlacesShown = false

    /// Go to a destination wherever it lives: its own tab, or pushed inside More.
    func select(_ tab: AppTab) {
        if tab.isPhoneTab || sidebarPlacesShown {
            selectedTab = tab
        } else {
            var path = NavigationPath()
            path.append(ExplorePlace(tab: tab))
            paths[.explore] = path
            selectedTab = .explore
        }
    }

    /// Open a saved channel (search or timeline query).
    func openChannel(query: String, isTimeline: Bool) {
        if isTimeline {
            pendingTimelineQuery = query
            select(.timeline)
        } else {
            pendingChannelQuery = query
            select(.search)
        }
    }

    // MARK: iPhone Duo — columns + detail pane (iOS-DESIGN §10)
    //
    // On the OPEN iPhone Duo (regular width AND regular height) the app is a set of
    // columns: the sidebar (collapsible), the PRIMARY column (`selectedTab`), and on the
    // right either a SECOND COLUMN showing any other view (`secondaryTab` — e.g. Search
    // beside Home, Following beside Trending, Gallery beside Reader) or, when there is no
    // second column, a DETAIL PANE showing the conversation/chat opened from the list.
    // Everywhere else (every other iPhone, the closed Duo, Split View) only the primary
    // column exists and every open pushes onto `navigationPath` exactly as before.
    // Views open posts/chats/profiles ONLY through `openPost` / `openChat` / `push`,
    // passing the `\.navColumn` they sit in.
    var splitLayoutActive = false
    var detailPane: DetailPaneItem? = nil
    var detailPanePath = NavigationPath()
    /// The second column's view, or nil for one column. Remembered across launches.
    var secondaryTab: AppTab? = AppTab(rawValue: UserDefaults.standard.string(forKey: "duo_secondary_tab") ?? "")
        .flatMap { $0.isFullScreenExperience ? nil : $0 } {
        didSet { UserDefaults.standard.set(secondaryTab?.rawValue, forKey: "duo_secondary_tab") }
    }
    var secondaryPath = NavigationPath()
    /// One column on the open Duo: no right side at all — the primary view takes the
    /// whole display and posts push in place, as on the outer display. Not the default
    /// (the conversation pane is); the person's choice in Right Side; remembered (§10.3).
    var singleColumn: Bool = UserDefaults.standard.bool(forKey: "duo_single_column") {
        didSet { UserDefaults.standard.set(singleColumn, forKey: "duo_single_column") }
    }
    /// Rotated open Duo (taller than wide, fold across): columns side by side instead of
    /// the default top/bottom along the fold. The person's choice; remembered (§10.3).
    var columnsSideBySideWhenTall: Bool = UserDefaults.standard.bool(forKey: "duo_tall_side_by_side") {
        didSet { UserDefaults.standard.set(columnsSideBySideWhenTall, forKey: "duo_tall_side_by_side") }
    }
    /// Open Duo TV: the video alone on the whole display (true) or with its conversation
    /// (false, default). The person's choice; remembered (§10.13).
    var tvFullScreen: Bool = UserDefaults.standard.bool(forKey: "duo_tv_full_screen") {
        didSet { UserDefaults.standard.set(tvFullScreen, forKey: "duo_tv_full_screen") }
    }
    /// The open Duo's columns are taller than wide (rotated) — shows the Layout choice.
    var columnsAreTall = false
    /// Home's feed in the second column — independent of the primary column's, so two
    /// home feeds can sit side by side. Defaults to Following (primary defaults to Conversations).
    var secondaryFeedMode: FeedMode = .following
    /// The open Duo's sidebar column, hidden for more room. Remembered across launches.
    var sidebarCollapsed: Bool = UserDefaults.standard.bool(forKey: "duo_sidebar_collapsed") {
        didSet { UserDefaults.standard.set(sidebarCollapsed, forKey: "duo_sidebar_collapsed") }
    }

    /// `.companion`: the discussion beside an article on the open Duo (ArticleReaderSheet,
    /// §10.12) — a sibling stack in the article's full-screen cover.
    /// `.explore`: the panel Stream opens beside a post (StreamView, §10.5) — a sibling
    /// stack in Stream's full-screen cover.
    enum NavColumn: Hashable { case primary, secondary, detail, companion, explore }
    /// The companion conversation's stack (open Duo only).
    var companionPath = NavigationPath()
    /// Stream's explore panel stack.
    var explorePath = NavigationPath()

    enum DetailPaneItem: Hashable, Identifiable {
        case post(PostDestination)
        case chat(Conversation)
        case profile(ProfileDestination)
        var id: String {
            switch self {
            case .post(let d): "post:\(d.uri)"
            case .chat(let c): "chat:\(c.id)"
            case .profile(let p): "profile:\(p.actor)"
            }
        }
    }

    private var currentTab: AppTab { selectedTab ?? .home }
    /// A second column is on screen (open Duo + one chosen).
    var secondaryColumnVisible: Bool { splitLayoutActive && secondaryTab != nil }
    /// Posts from the primary column open in the detail pane (open Duo, one column).
    private var detailPaneAvailable: Bool { splitLayoutActive && secondaryTab == nil && !singleColumn }

    /// Push any destination in the column the tap came from.
    func push<D: Hashable>(_ value: D, column: NavColumn = .primary) {
        switch column {
        case .secondary where secondaryColumnVisible: secondaryPath.append(value)
        case .detail where detailPane != nil:          detailPanePath.append(value)
        case .companion:                                  companionPath.append(value)
        case .explore:                                    explorePath.append(value)
        default:                                       navigationPath.append(value)
        }
    }

    /// Open a conversation. From the primary column on the open Duo (one column) it
    /// opens in the detail pane beside the list; inside a column or the pane it drills
    /// down in place; everywhere else it pushes as before.
    func openPost(uri: String, post: PostView?, column: NavColumn = .primary) {
        let dest = PostDestination(uri: uri, post: post)
        if column == .primary, detailPaneAvailable, currentTab.hostsPostPane {
            detailPanePath = NavigationPath()
            detailPane = .post(dest)
        } else {
            push(dest, column: column)
        }
    }

    /// Reply in context: open the post's conversation with its reply box already open,
    /// so the person reads what others have said before adding to it. On the open Duo
    /// (one column) the conversation opens BESIDE the list; elsewhere it pushes.
    /// ThreadView consumes `pendingReplyURI` when it shows that post (iOS-DESIGN §10.11).
    var pendingReplyURI: String? = nil
    func openReply(to post: PostView, column: NavColumn = .primary) {
        pendingReplyURI = post.uri
        openPost(uri: post.uri, post: post, column: column)
    }

    /// True when a post tapped in the current primary list opens in the detail pane
    /// (the open Duo, one column, a reading tab) rather than pushing.
    var postsOpenBeside: Bool { detailPaneAvailable && currentTab.hostsPostPane }

    /// Open a profile. From a list in the primary column on the open Duo (right side
    /// unoccupied) it opens in the pane beside the list — e.g. a follow notification shows
    /// who followed you without leaving Notifications. Elsewhere it pushes.
    func openProfile(_ actor: String, column: NavColumn = .primary) {
        let dest = ProfileDestination(actor: actor)
        if column == .primary, detailPaneAvailable, currentTab.hostsPostPane || currentTab == .dms {
            detailPanePath = NavigationPath()
            detailPane = .profile(dest)
        } else {
            push(dest, column: column)
        }
    }

    /// Open a DM conversation — in the pane on the open Duo's Messages tab.
    func openChat(_ convo: Conversation, column: NavColumn = .primary) {
        if column == .primary, detailPaneAvailable, currentTab == .dms {
            detailPanePath = NavigationPath()
            detailPane = .chat(convo)
        } else {
            push(convo, column: column)
        }
    }

    func closeDetailPane() {
        detailPane = nil
        detailPanePath = NavigationPath()
    }

    /// Show `tab` in the second column (replaces the detail pane).
    func openSecondColumn(_ tab: AppTab) {
        closeDetailPane()
        secondaryPath = NavigationPath()
        secondaryTab = tab
        singleColumn = false
    }

    /// Right Side → Conversations: the detail pane (the default).
    func closeSecondColumn() {
        secondaryTab = nil
        secondaryPath = NavigationPath()
        singleColumn = false
    }

    /// Right Side → One Column: nothing on the right; the primary takes the display.
    /// An open conversation moves onto the primary stack, so the person keeps it.
    func useSingleColumn() {
        if let item = detailPane {
            switch item {
            case .post(let d): navigationPath.append(d)
            case .chat(let c): navigationPath.append(c)
            case .profile(let p): navigationPath.append(p)
            }
        }
        closeDetailPane()
        secondaryTab = nil
        secondaryPath = NavigationPath()
        singleColumn = true
    }

    /// Called by MainAppView when the layout changes (Duo opens/closes, Split View).
    /// Closing the Duo with a conversation open CONTINUES it on the outer display:
    /// the pane's item is pushed onto the main stack, so the person keeps their place.
    /// The second column's choice is kept (hidden) and returns when the Duo reopens.
    func setSplitLayoutActive(_ active: Bool) {
        guard active != splitLayoutActive else { return }
        splitLayoutActive = active
        if !active, let item = detailPane {
            switch item {
            case .post(let d): navigationPath.append(d)
            case .chat(let c): navigationPath.append(c)
            case .profile(let p): navigationPath.append(p)
            }
            closeDetailPane()
        }
        if !active { secondaryPath = NavigationPath() }
    }

    /// Tab switch: the detail pane belongs to the tab it was opened from, so it's put
    /// away with that tab and comes back when you return, instead of being thrown away
    /// (owner, 2026-11-28: "better remember where you were when you switch views").
    func detailPaneTabChanged(from old: AppTab?, to new: AppTab?) {
        if let old {
            parkedPanes[old] = detailPane.map { ($0, detailPanePath) }
        }
        if let new, let parked = parkedPanes.removeValue(forKey: new), detailPaneAvailable {
            detailPane = parked.0
            detailPanePath = parked.1
        } else {
            closeDetailPane()
        }
    }
    private var parkedPanes: [AppTab: (DetailPaneItem, NavigationPath)] = [:]

    /// Posts deleted this session: their cards vanish at once and an open conversation of
    /// one closes, instead of a deleted post staying on screen until a reload (found
    /// testing on the owner's account, 2026-11-28).
    var deletedPostURIs: Set<String> = []

    // MARK: Mute and block
    /// What was muted or unmuted since launch, by DID. It overrides what was loaded.
    var mutes: [String: Bool] = [:]
    /// The block record made since launch, by DID; empty once unblocked.
    var blocks: [String: String] = [:]
    /// What just left the screen, with the way to bring it back.
    var undoNotice: UndoNotice?

    struct UndoNotice: Identifiable {
        let id = UUID()
        let message: String
        let undo: () -> Void
    }

    func isMuted(_ author: ActorProfile) -> Bool { mutes[author.did] ?? (author.viewer?.muted == true) }

    func blockURI(_ author: ActorProfile) -> String? {
        guard let made = blocks[author.did] else { return author.viewer?.blocking }
        return made.isEmpty ? nil : made
    }

    /// Whether this author's loaded posts leave the screen. A muted person's own profile
    /// still shows their posts, as on Bluesky; a blocked person's doesn't.
    func hides(_ author: ActorProfile, onProfile profile: String? = nil) -> Bool {
        if blocks[author.did]?.isEmpty == false { return true }
        return mutes[author.did] == true && profile != author.did && profile != author.handle
    }

    func setMuted(_ muted: Bool, author: ActorProfile) async throws {
        if muted {
            try await ATProtocolClient.shared.muteActor(actor: author.did)
        } else {
            try await ATProtocolClient.shared.unmuteActor(actor: author.did)
        }
        withAnimation { mutes[author.did] = muted }
        if muted { teachFeeds(author) }
        undoNotice = muted ? UndoNotice(message: "Muted @\(author.handle)") { [weak self] in
            Task { @MainActor in
                do { try await self?.setMuted(false, author: author) }
                catch { self?.showActionError("Couldn't unmute @\(author.handle).") }
            }
        } : nil
    }

    func setBlocked(_ blocked: Bool, author: ActorProfile, myDid: String) async throws {
        if blocked {
            let made = try await ATProtocolClient.shared.blockActor(did: author.did, myDid: myDid).uri
            withAnimation { blocks[author.did] = made }
            teachFeeds(author)
        } else {
            guard let uri = blockURI(author) else { return }
            try await ATProtocolClient.shared.unblockActor(blockUri: uri, myDid: myDid)
            withAnimation { blocks[author.did] = "" }
        }
        undoNotice = blocked ? UndoNotice(message: "Blocked @\(author.handle)") { [weak self] in
            Task { @MainActor in
                do { try await self?.setBlocked(false, author: author, myDid: myDid) }
                catch { self?.showActionError("Couldn't unblock @\(author.handle).") }
            }
        } : nil
    }

    // Unread badge
    var unreadNotificationCount: Int = 0
    var unreadDMCount: Int = 0

    // Feed state
    var feedMode: FeedMode = .conversations
    var feedCursor: String?

    // Search state
    var searchQuery: String = ""
    var searchActorResults: [ActorProfile] = []
    var searchIsLoading = false
    var pendingChannelQuery: String? = nil    // triggers channel search in SearchView
    var pendingTimelineQuery: String? = nil   // triggers timeline search in TimelineView
    var pendingAnalyticsActor: String? = nil  // pre-loads an actor when navigating to Analytics from a profile

    // Compose state (shared for sheet presentation)
    var composeText: String = ""
    var composeGate = PostGate()
    var composeImages: [ComposeImage] = []
    var composeVideo: ComposeVideo? = nil
    var composeLinkEmbed: ExternalCard?
    var composeQuote: PostView?
    var showComposeSheet = false
    /// A post whose background upload failed AFTER the sheet closed. Held so the
    /// user can reopen it intact — the old local-notification-only path lost the
    /// post silently whenever notifications were off.
    var failedPost: FailedPost?

    struct FailedPost {
        let text: String
        let images: [ComposeImage]
        let video: ComposeVideo?
        let quote: PostView?
        var gate = PostGate()
        let reason: String
    }

    /// A short-lived app-level error for actions taken in surfaces without their own
    /// banner slot (gallery/reader cards). Shown by MainAppView; clears itself.
    var actionError: String?

    func showActionError(_ message: String) {
        Haptics.error()
        actionError = message
        Task {
            try? await Task.sleep(for: .seconds(3))
            if actionError == message { actionError = nil }
        }
    }

    /// Sign-out or account change: nothing in memory carries to the next person.
    /// `failedPost` stays until a DIFFERENT account signs in (RootView): an expired
    /// session also lands here, and that is when a post fails to send.
    func resetForAccountChange() {
        seenSyncTask?.cancel()
        seenSyncTask = nil
        PrefsSync.shared.reset()
        selectedTab = .home
        paths = [:]
        detailPane = nil
        detailPanePath = NavigationPath()
        secondaryPath = NavigationPath()
        companionPath = NavigationPath()
        explorePath = NavigationPath()
        pendingReplyURI = nil
        deletedPostURIs = []
        unreadNotificationCount = 0
        unreadDMCount = 0
        feedCursor = nil
        searchQuery = ""
        searchActorResults = []
        pendingChannelQuery = nil
        pendingTimelineQuery = nil
        pendingAnalyticsActor = nil
        pendingDMConvoId = nil
        showComposeSheet = false
        composeText = ""
        composeGate = PostGate()
        mutes = [:]
        blocks = [:]
        undoNotice = nil
        composeImages = []
        composeVideo = nil
        composeLinkEmbed = nil
        composeQuote = nil
        actionError = nil
        notifications = []
        conversations = []
        currentUserAvatar = nil
        feedSeenBypass = false
        moderationPrefs = ModerationPrefs()
        interestTags = []
        discoverContextReady = false
        discoverContextTask?.cancel()
        discoverContextTask = nil
        lessons = Lessons()
        lessonsDid = ""
        strangers = [:]
        feedOrigins = [:]
    }

    /// Reopen the composer with a failed post's content.
    func retryFailedPost() {
        guard let f = failedPost else { return }
        composeText = f.text
        composeGate = f.gate
        composeImages = f.images
        composeVideo = f.video
        composeQuote = f.quote
        failedPost = nil
        showComposeSheet = true
    }

    // Notifications
    var notifications: [BskyNotification] = []

    // DMs
    var conversations: [Conversation] = []
    var pendingDMConvoId: String? = nil   // set by notification tap; DMsView opens on appear

    // Theme
    var accentColorHex: String = UserDefaults.standard.string(forKey: "nb_accent_color_hex") ?? "#0047FF"
    var accentColor: Color { Color(hex: accentColorHex) }

    /// Color scheme override: "system" (nil) | "light" | "dark"
    var colorSchemeOverride: String = UserDefaults.standard.string(forKey: "nb_color_scheme") ?? "system"

    var preferredColorScheme: ColorScheme? {
        switch colorSchemeOverride {
        case "light": return .light
        case "dark": return .dark
        default: return nil
        }
    }

    func setColorScheme(_ mode: String) {
        colorSchemeOverride = mode
        UserDefaults.standard.set(mode, forKey: "nb_color_scheme")
    }

    // Current user profile
    var currentUserAvatar: String? = nil

    // Seen posts — bypass flag lets the user see already-seen posts for one session
    var feedSeenBypass = false
    private var seenSyncTask: Task<Void, Never>? = nil

    // MARK: - Discover moderation + personalization context

    /// The user's own Bluesky moderation settings (muted words, hidden labels, adult pref,
    /// subscribed labelers) — fetched once per session so Discover honors them.
    var moderationPrefs = ModerationPrefs()
    /// Topic hashtags drawn from the user's own posts — their declared interests.
    var interestTags: Set<String> = []
    /// True once preferences + interest model are loaded.
    var discoverContextReady = false

    @ObservationIgnored private var discoverContextTask: Task<Void, Never>?

    /// Preferences, interests and lessons, once per session, before any feed shows a post.
    /// Two feeds opening together wait for the same load.
    func buildDiscoverContext(did: String) async {
        if let running = discoverContextTask { return await running.value }
        let task = Task { await fetchDiscoverContext(did: did) }
        discoverContextTask = task
        await task.value
    }

    /// Failures degrade gracefully: feeds still work, with weaker personalization/moderation.
    private func fetchDiscoverContext(did: String) async {
        if let prefs = try? await ATProtocolClient.shared.getPreferences() {
            var m = ModerationPrefs()
            for p in prefs.preferences {
                switch p.type {
                case "app.bsky.actor.defs#adultContentPref":
                    m.adultEnabled = p.enabled ?? false
                case "app.bsky.actor.defs#contentLabelPref":
                    if p.visibility == "hide" || p.visibility == "warn", let l = p.label { m.hiddenLabels.insert(l) }
                case "app.bsky.actor.defs#mutedWordsPref":
                    let active = (p.items ?? []).filter { word in
                        word.expiresAt.flatMap { ATDate.parse($0) }.map { $0 > Date() } ?? true
                    }
                    m.mutedWords.append(contentsOf: active.map { $0.value.lowercased() }.filter { !$0.isEmpty })
                case "app.bsky.actor.defs#labelersPref":
                    m.subscribedLabelers = (p.labelers ?? []).map { $0.did }
                default: break
                }
            }
            moderationPrefs = m
            ATProtocolClient.shared.setAcceptLabelers(m.subscribedLabelers)
        }
        // Interest tags from the user's own recent posts (what THEY choose to post about).
        if let mine = try? await ATProtocolClient.shared.getAuthorFeed(actor: did, limit: 60, filter: "posts_no_replies") {
            var tags = Set<String>()
            for item in mine.feed { tags.formUnion(DiscoverEngine.hashtags(in: item.post)) }
            interestTags = tags
        }
        guard !Task.isCancelled else { return }
        lessonsDid = did
        if let data = UserDefaults.standard.data(forKey: lessonsKey),
           let saved = try? JSONDecoder().decode(Lessons.self, from: data) { lessons = saved }
        // Only the first lesson is worth waiting for; after that the last one serves meanwhile.
        if lessons.learned { Task { await learnFromBlocks() } } else { await learnFromBlocks() }
        discoverContextReady = !Task.isCancelled
    }

    // MARK: - What blocks and mutes teach the feeds

    /// Kept on this iPhone only, one per account (DECISIONS.md, 2026-12-29).
    private(set) var lessons = Lessons()
    @ObservationIgnored private var lessonsDid = ""
    private var lessonsKey: String { "feed_lessons.\(lessonsDid)" }
    /// Bios of accounts met in discovery.
    @ObservationIgnored private var strangers: [String: ActorProfile] = [:]
    /// Whose posts each feed service picked.
    @ObservationIgnored private var feedOrigins: [String: [FeedOrigin]] = [:]

    private func saveLessons() {
        guard !lessonsDid.isEmpty else { return }
        UserDefaults.standard.set(try? JSONEncoder().encode(lessons), forKey: lessonsKey)
    }

    func setLessonsOn(_ on: Bool) {
        lessons.on = on
        saveLessons()
        if on { Task { await learnFromBlocks() } }
    }

    func dropLesson(_ term: String) {
        lessons.terms.removeAll { $0 == term }
        lessons.removed.append(term)
        saveLessons()
    }

    func restoreLessons() {
        lessons.removed = []
        saveLessons()
        Task { await learnFromBlocks() }
    }

    /// Read the newest blocks, mutes and follows and work out what the first two share.
    /// A failed read keeps the last lesson.
    private func learnFromBlocks() async {
        let did = lessonsDid
        guard !did.isEmpty, lessons.on else { return }
        let client = ATProtocolClient.shared
        async let blocks = client.newestAccounts(.blocks, actor: did)
        async let mutes = client.newestAccounts(.mutes, actor: did)
        async let follows = client.newestAccounts(.follows, actor: did)
        guard let blocked = try? await blocks, let muted = try? await mutes,
              let followed = try? await follows, did == lessonsDid else { return }
        var seen = Set<String>()
        lessons.terms = FeedLessons.learn(
            blocked: (blocked + muted).filter { seen.insert($0.did).inserted }.map { FeedLessons.Bio($0) },
            follows: followed.map { FeedLessons.Bio($0) },
            own: interestTags, removed: Set(lessons.removed), words: PrefKeys.lessonWords)
        lessons.learned = true
        saveLessons()
    }

    /// Look up bios, 25 accounts at a time. Without them, handles and tags still count.
    private func meetStrangers(_ items: [FeedItem]) async {
        let new = Set(items.filter { $0.post.author.viewer?.isFollowing != true }.map(\.post.author.did))
            .subtracting(strangers.keys).sorted()
        await withTaskGroup(of: [ActorProfile].self) { group in
            for start in stride(from: 0, to: new.count, by: 25) {
                let some = Array(new[start..<min(start + 25, new.count)])
                group.addTask { (try? await ATProtocolClient.shared.getProfiles(dids: some)) ?? [] }
            }
            for await profiles in group {
                for profile in profiles { strangers[profile.did] = profile }
            }
        }
    }

    /// The gate in front of every feed that can hold strangers: the person's moderation
    /// settings, then what their blocks and mutes teach. Search and Following skip the second.
    func gateDiscovery(_ items: [FeedItem], did: String?) async -> (items: [FeedItem], leftOut: Int) {
        if !discoverContextReady, let did { await buildDiscoverContext(did: did) }
        let prefs = moderationPrefs
        let allowed = items.filter { !DiscoverEngine.shouldHide($0.post, prefs: prefs) && !hides($0.post.author) }
        guard lessons.on else { return (allowed, 0) }
        await meetStrangers(allowed)
        var kept: [FeedItem] = []
        for var item in allowed {
            let author = item.post.author
            let profile = strangers[author.did]
            var bio = FeedLessons.Bio(author)
            bio.description = profile?.description ?? author.description
            let quoted = item.post.embed?.quotedAuthorViewer
            let familiar = author.did == did || author.viewer?.isFollowing == true
                || item.reason?.by?.viewer?.isFollowing == true
            let verdict = FeedLessons.verdict(
                of: bio, tags: DiscoverEngine.hashtags(in: item.post), said: DiscoverEngine.words(in: item.post),
                quotesHidden: quoted?.muted == true || quoted?.blocking != nil,
                familiar: familiar, terms: lessons.terms)
            guard verdict != .leaveOut else { continue }
            item.lowered = verdict == .lower
            item.knownBy = profile?.viewer?.knownFollowers
            kept.append(item)
        }
        return (kept, allowed.count - kept.count)
    }

    /// A feed service's page, remembering whose posts it picked in case the person blocks one.
    func discoveryFeed(uri: String, limit: Int, cursor: String? = nil) async throws -> FeedResponse {
        let page = try await ATProtocolClient.shared.getFeed(uri: uri, limit: limit, cursor: cursor)
        for item in page.feed {
            let origin = FeedOrigin(feed: uri, uri: item.post.uri, feedContext: item.feedContext, reqId: item.reqId)
            feedOrigins[item.post.author.did] = Array((feedOrigins[item.post.author.did] ?? []).suffix(4)) + [origin]
        }
        return page
    }

    /// After a mute or block has outlasted its Undo, the feeds that picked the account's
    /// posts are asked for less like them, and the lessons are worked out again.
    private func teachFeeds(_ author: ActorProfile) {
        let did = lessonsDid
        Task {
            try? await Task.sleep(for: .seconds(10))
            guard lessons.on, !did.isEmpty, did == lessonsDid, hides(author) else { return }
            let origins = Dictionary(grouping: feedOrigins.removeValue(forKey: author.did) ?? [], by: \.feed)
            for (feed, posts) in origins {
                guard let service = try? await ATProtocolClient.shared.feedbackService(for: feed) else { continue }
                try? await ATProtocolClient.shared.requestLess(like: posts, from: feed, service: service)
            }
            await learnFromBlocks()
        }
    }

    // MARK: - Share Extension Handoff

    /// Read pending shared content from the App Group container and open the compose sheet.
    /// Checks UserDefaults directly — no flag needed. Safe to call on every foreground.
    func processPendingShare() {
        let appGroupID = "group.app.bskydreams.ios"
        guard let defaults = UserDefaults(suiteName: appGroupID),
              let containerURL = FileManager.default.containerURL(
                  forSecurityApplicationGroupIdentifier: appGroupID) else { return }

        let imagePaths = defaults.stringArray(forKey: "pendingShare_imagePaths") ?? []
        let videoPaths = defaults.stringArray(forKey: "pendingShare_videoPaths") ?? []
        let urlStrings = defaults.stringArray(forKey: "pendingShare_urls") ?? []
        let sharedText = defaults.string(forKey: "pendingShare_text")

        // Nothing pending — bail out without touching compose state
        guard !imagePaths.isEmpty || !videoPaths.isEmpty || !urlStrings.isEmpty || sharedText != nil else { return }

        let shareDir = containerURL.appendingPathComponent("PendingShare", isDirectory: true)
        var loadedImages: [ComposeImage] = []
        for path in imagePaths.prefix(4) {
            let fileURL = shareDir.appendingPathComponent(path)
            if let data = try? Data(contentsOf: fileURL) {
                loadedImages.append(ComposeImage(imageData: data))
            }
        }

        var loadedVideo: ComposeVideo? = nil
        if let firstVideoPath = videoPaths.first {
            let fileURL = shareDir.appendingPathComponent(firstVideoPath)
            if let data = try? Data(contentsOf: fileURL) {
                let ext = firstVideoPath.components(separatedBy: ".").last?.lowercased() ?? "mp4"
                let mimeType = (ext == "mov") ? "video/quicktime" : "video/mp4"
                loadedVideo = ComposeVideo(videoData: data, mimeType: mimeType)
            }
        }

        var draft = ""
        if let urlString = urlStrings.first { draft = urlString }
        else if let t = sharedText { draft = t }

        // Clear so a second foreground doesn't re-open compose
        defaults.removeObject(forKey: "pendingShare_urls")
        defaults.removeObject(forKey: "pendingShare_text")
        defaults.removeObject(forKey: "pendingShare_imagePaths")
        defaults.removeObject(forKey: "pendingShare_videoPaths")

        self.composeText = draft
        self.composeImages = loadedImages
        self.composeVideo = loadedVideo
        self.showComposeSheet = true
    }

    /// Called when iOS opens the app as a document handler (CFBundleDocumentTypes).
    /// Reads the image or video file at the given URL and opens the compose sheet.
    func handleIncomingFile(_ url: URL) {
        // Security-scope the URL if needed (sandboxed file from another app)
        let accessing = url.startAccessingSecurityScopedResource()
        defer { if accessing { url.stopAccessingSecurityScopedResource() } }

        let ext = url.pathExtension.lowercased()
        let videoExts = ["mp4", "mov", "m4v", "avi"]

        if videoExts.contains(ext) {
            // Size first: reading a long recording whole can end the app.
            let size = (try? url.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0
            guard size <= 50 * 1024 * 1024 else {
                showActionError("Videos need to be under 50 MB.")
                return
            }
            // Read now, while the security scope is open.
            guard let data = try? Data(contentsOf: url) else {
                showActionError("That video didn't load.")
                return
            }
            composeVideo = ComposeVideo(videoData: data, mimeType: ext == "mov" ? "video/quicktime" : "video/mp4")
            showComposeSheet = true
        } else {
            // Image — convert to JPEG data via UIImage so HEIC/TIFF/etc. all work
            guard let data = try? Data(contentsOf: url),
                  let uiImage = UIImage(data: data),
                  let jpeg = uiImage.jpegData(compressionQuality: 0.85) else {
                showComposeSheet = true
                return
            }
            composeImages = [ComposeImage(imageData: jpeg)]
            showComposeSheet = true
        }
    }

    func setAccentColor(_ hex: String) {
        accentColorHex = hex
        UserDefaults.standard.set(hex, forKey: "nb_accent_color_hex")
    }

    // MARK: - Seen Posts Cloud Sync

    /// Notification posted after cloud seen-posts merge completes.
    /// FeedView observes this to refresh its in-memory seenURISet.
    static let seenPostsMergedNotification = Notification.Name("BskyDreamsSeenPostsMerged")

    /// Debounces a seen-posts upload: cancels any pending sync and schedules a new
    /// one 30 seconds out. Pass the current list of URIs (7-day window).
    func scheduleSeenSync(entries: [SeenEntry], did: String) {
        seenSyncTask?.cancel()
        seenSyncTask = Task { [weak self] in
            try? await Task.sleep(for: .seconds(30))
            guard !Task.isCancelled, let self else { return }
            await self.saveSeenToCloud(entries: entries, did: did)
        }
    }

    static let seenWindow: TimeInterval = 7 * 24 * 3600
    static let seenCloudCap = 3000

    /// Union of both histories: inside the window, newest first, capped.
    nonisolated static func mergeSeen(_ local: [SeenEntry], _ cloud: [SeenEntry], now: Date,
                                      window: TimeInterval, cap: Int) -> [SeenEntry] {
        var latest: [String: Date] = [:]
        for entry in local + cloud where entry.at >= now.addingTimeInterval(-window) {
            latest[entry.uri] = max(entry.at, latest[entry.uri] ?? entry.at)
        }
        return Array(latest.map { SeenEntry(uri: $0.key, at: $0.value) }.sorted { $0.at > $1.at }.prefix(cap))
    }

    /// Read, merge, write. A failed read skips the write: writing would replace the
    /// other device's history with this one's.
    func saveSeenToCloud(entries: [SeenEntry], did: String) async {
        guard let cloud = try? await ATProtocolClient.shared.getSeenRecord(repo: did) else { return }
        let merged = Self.mergeSeen(entries, cloud, now: Date(), window: Self.seenWindow, cap: Self.seenCloudCap)
        // Background sync: a miss is retried on the next debounce/background flush.
        try? await ATProtocolClient.shared.putSeenRecord(repo: did, entries: merged)
    }

    /// "Clear seen posts" must clear the cloud copy too, or the next merge restores it.
    func clearSeenInCloud(did: String) async {
        try? await ATProtocolClient.shared.putSeenRecord(repo: did, entries: [])
    }

    /// The cloud history, for merging into SwiftData.
    func loadSeenFromCloud(did: String) async -> [SeenEntry] {
        (try? await ATProtocolClient.shared.getSeenRecord(repo: did)) ?? []
    }

    enum AppTab: String, CaseIterable {
        case home, search, notifications, dms, gallery, tv, stream, reader, analytics, constellation, timeline, settings
        /// Posts saved for later, from any post's menu or Stream (§11).
        case saved
        /// Compact width only: the list of everything that isn't a tab-bar tab.
        case explore
        /// Regular width only: the saved channels, as a sidebar place.
        case channels

        /// The tab bar on every iPhone and the closed Duo (the system moves it into the
        /// Duo's vertical bar). Five, so the system never adds its own More tab.
        static let phoneTabs: [AppTab] = [.home, .search, .notifications, .reader, .explore]
        /// The system sidebar's other places at regular width (the open Duo), in the
        /// sidebar order of iOS-DESIGN §1.7. At compact width they are rows in More.
        // Reader and Messages swapped places (owner, 2026-11-10): Reader is a tab (in the
        // Duo's vertical bar), Messages is a place (sidebar / overflow / More).
        static let sidebarPlaces: [AppTab] = [.gallery, .tv, .stream, .saved, .dms, .analytics,
                                              .constellation, .timeline, .channels, .settings]
        /// Views a column can show (the open Duo's right column picker).
        static let columnChoices: [AppTab] = ([.home, .search, .notifications, .reader] + sidebarPlaces)
            .filter { !$0.isFullScreenExperience }
        /// Takes the whole display on the open Duo: never a right-side view, and no right
        /// side beside it. Stream (owner: "Stream is a full screen experience"), and the two
        /// canvases that need the width (owner: "Timeline and Constellation are also full
        /// screen experiences"). TV is NOT here — it has its own full-screen toggle.
        var isFullScreenExperience: Bool { self == .stream || self == .constellation || self == .timeline }
        var isPhoneTab: Bool { Self.phoneTabs.contains(self) }

        var label: String {
            switch self {
            case .home: "Home"
            case .search: "Search"
            case .notifications: "Notifications"
            case .dms: "Messages"
            case .gallery: "Gallery"
            case .tv: "TV"
            case .stream: "Stream"
            case .reader: "Reader"
            case .analytics: "Analytics"
            case .constellation: "Constellation"
            case .timeline: "Timeline"
            case .settings: "Settings"
            case .explore: "More"
            case .channels: "Channels"
            case .saved: "Saved"
            }
        }
        var icon: String {
            switch self {
            case .home: "house"
            case .search: "magnifyingglass"
            case .notifications: "bell"
            case .dms: "bubble.left.and.bubble.right"
            case .gallery: "photo.stack"
            case .tv: "iphone"
            case .stream: "play.rectangle"
            case .reader: "doc.text"
            case .analytics: "chart.bar"
            case .constellation: "network"
            case .timeline: "calendar.day.timeline.leading"
            case .settings: "gearshape"
            case .explore: "square.grid.2x2"
            case .channels: "number"
            case .saved: "bookmark"
            }
        }
        /// Reading surfaces whose post taps open the Duo detail pane. Full-screen media
        /// (TV, Stream), the graph, Messages (which hosts chats) and Settings push instead.
        var hostsPostPane: Bool {
            switch self {
            case .home, .search, .notifications, .gallery, .reader, .analytics, .saved: true
            // Timeline takes the whole display like Constellation (§10.14).
            case .dms, .tv, .stream, .constellation, .timeline, .settings, .explore, .channels: false
            }
        }
    }

    /// The three top-level feeds. Following is your follows, chronological. Conversations
    /// (default) and Trending are both personalized + moderated discovery — they differ
    /// only in ranking. ("In Network" was removed as redundant: network-awareness is
    /// always on in discovery ranking; a chronological Following already covers your graph.)
    enum FeedMode: String, CaseIterable {
        case following = "Following"
        case conversations = "Conversations"
        case trending = "Trending"

        /// Conversations + Trending are discovery feeds (personalized, ranked, with why-chips).
        var isDiscovery: Bool { self != .following }
        var icon: String {
            switch self {
            case .following: "person.2"
            case .conversations: "bubble.left.and.bubble.right"
            case .trending: "flame"
            }
        }
    }

    enum SearchMode: String, CaseIterable {
        case posts = "Posts"
        case people = "People"
    }
}

// MARK: - Reader history, synced preferences, and feed filters
//
// The lines between the two `sync-core` marks are plain Foundation:
// `tools/test_ios_sync.py` compiles and runs them in CI, so keep UIKit, SwiftUI,
// and SwiftData out of them.

// sync-core:begin
nonisolated enum ReaderHistory {
    static let cap = 10_000   // the website's READER_SEEN_MAX

    /// Oldest first; the oldest fall off past the cap.
    static func adding(_ urls: [String], to list: [String], cap: Int = ReaderHistory.cap) -> [String] {
        var have = Set(list)
        var out = list
        for url in urls where have.insert(url).inserted { out.append(url) }
        return Array(out.suffix(cap))
    }

    /// One card per article: the post with the most engagement, where the article first appeared.
    static func onePerArticle<T>(_ items: [T], url: (T) -> String, score: (T) -> Int) -> [T] {
        var order: [String] = []
        var best: [String: T] = [:]
        for item in items {
            let key = url(item)
            if let held = best[key] {
                if score(item) > score(held) { best[key] = item }
            } else {
                order.append(key)
                best[key] = item
            }
        }
        return order.compactMap { best[$0] }
    }
}

nonisolated enum FeedFilterRules {
    static let categories: [(id: String, label: String)] = [
        ("politics", "Politics"), ("sports", "Sports"),
        ("news", "Current Events"), ("entertainment", "Entertainment"),
    ]

    static func list(_ commaSeparated: String) -> [String] {
        commaSeparated.split(separator: ",")
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
            .filter { !$0.isEmpty }
    }

    /// The website's rule: the post text contains a word from a chosen category, or a keyword.
    static func hides(_ text: String, categories: [String], words: [String: [String]], keywords: [String]) -> Bool {
        let haystack = text.lowercased()
        let needles = categories.flatMap { words[$0] ?? [] } + keywords
        return needles.contains { !$0.isEmpty && haystack.contains($0.lowercased()) }
    }
}

nonisolated struct SyncedChannel: Codable, Equatable, Sendable {
    var id: String
    var name: String
    var query: String
    var type: String = "search"
}

nonisolated struct SyncedPrefs: Codable, Equatable, Sendable {
    var channels: [SyncedChannel] = []
    var hideAdult = true
    var categories: [String] = []
    var keywords: [String] = []
}

/// The website's `app.bsky-dreams.prefs` record, merged three ways: what both sides
/// agreed on last time (`base`), this device, and the record. Whichever side changed
/// a value since `base` wins; if both did, this device does.
nonisolated enum PrefsMerge {
    /// A field the record lacks reads as `fallback`, which means "unchanged".
    static func parse(_ record: [String: Any]?, fallback: SyncedPrefs) -> SyncedPrefs {
        var out = fallback
        if let rows = record?["savedChannels"] as? [[String: Any]] {
            out.channels = rows.compactMap { row in
                guard let id = row["id"] as? String, let query = row["query"] as? String else { return nil }
                return SyncedChannel(id: id, name: row["name"] as? String ?? query, query: query,
                                     type: row["type"] as? String ?? "search")
            }
        }
        if let value = (record?["uiPrefs"] as? [String: Any])?["hideAdult"] as? Bool { out.hideAdult = value }
        let filters = record?["feedFilters"] as? [String: Any]
        if let value = filters?["categories"] as? [String] { out.categories = value.sorted() }
        if let value = filters?["custom"] as? [String] { out.keywords = value }
        return out
    }

    static func merge(base: SyncedPrefs, local: SyncedPrefs, cloud: SyncedPrefs) -> SyncedPrefs {
        func pick<V: Equatable>(_ b: V, _ l: V, _ c: V) -> V { l != b ? l : c }
        func byID(_ list: [SyncedChannel]) -> [String: SyncedChannel] {
            Dictionary(list.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        }
        let b = byID(base.channels), l = byID(local.channels), c = byID(cloud.channels)
        var ids = Set<String>(), queries = Set<String>()
        var channels: [SyncedChannel] = []
        for id in (cloud.channels + local.channels).map(\.id) where ids.insert(id).inserted {
            // The same search saved on two devices before they first synced is one channel.
            guard let channel = pick(b[id], l[id], c[id]),
                  queries.insert(channel.type + "\n" + channel.query.lowercased()).inserted else { continue }
            channels.append(channel)
        }
        return SyncedPrefs(channels: channels,
                           hideAdult: pick(base.hideAdult, local.hideAdult, cloud.hideAdult),
                           categories: pick(base.categories, local.categories.sorted(), cloud.categories),
                           keywords: pick(base.keywords, local.keywords, cloud.keywords))
    }

    static func needsWrite(_ merged: SyncedPrefs, over record: [String: Any]?) -> Bool {
        merged != parse(record, fallback: SyncedPrefs())
    }

    /// The record to write. Fields this app does not know are carried over.
    static func record(_ merged: SyncedPrefs, over old: [String: Any]?, now: Date) -> [String: Any] {
        var record = old ?? [:]
        let oldRows = record["savedChannels"] as? [[String: Any]] ?? []
        let rowsByID = Dictionary(oldRows.compactMap { row in (row["id"] as? String).map { ($0, row) } },
                                  uniquingKeysWith: { first, _ in first })
        let channelsChanged = parse(old, fallback: SyncedPrefs()).channels != merged.channels
        record["$type"] = "app.bsky-dreams.prefs"
        record["savedChannels"] = merged.channels.map { channel -> [String: Any] in
            var row = rowsByID[channel.id]
                ?? ["lastSeenAt": ISO8601DateFormatter().string(from: now), "unreadCount": 0]
            row["id"] = channel.id
            row["name"] = channel.name
            row["query"] = channel.query
            row["type"] = channel.type == "search" ? nil : channel.type   // the website's field
            return row
        }
        // The website replaces its channels when this is newer than its last sync.
        if channelsChanged || record["channelsSavedAt"] == nil {
            record["channelsSavedAt"] = Int(now.timeIntervalSince1970 * 1000)
        }
        var ui = record["uiPrefs"] as? [String: Any] ?? [:]
        ui["hideAdult"] = merged.hideAdult
        record["uiPrefs"] = ui
        var filters = record["feedFilters"] as? [String: Any] ?? [:]
        filters["categories"] = merged.categories
        filters["custom"] = merged.keywords
        record["feedFilters"] = filters
        return record
    }
}
/// Nothing is shared from this phone until the person turns it on, per account: the
/// record is public.
nonisolated enum PrefsShare {
    static func key(_ did: String) -> String { "prefs_sync_on.\(did)" }
    static func base(_ did: String) -> String { "prefs_sync_base.\(did)" }
    static func isOn(_ did: String, in defaults: UserDefaults) -> Bool { defaults.bool(forKey: key(did)) }

    /// Turning it off leaves the record alone, and forgets what was agreed, so that
    /// turning it on again only adds: nothing removed here meanwhile is removed there.
    static func set(_ on: Bool, did: String, in defaults: UserDefaults) {
        defaults.set(on, forKey: key(did))
        if !on { defaults.removeObject(forKey: base(did)) }
    }
}

/// One round trip with the record. `allowed` is asked again after the read, since
/// sharing can be turned off, or the account changed, while it loads.
@MainActor
enum PrefsExchange {
    static func run(allowed: () -> Bool,
                    read: () async throws -> [String: Any]?,
                    base: () -> SyncedPrefs,
                    local: () throws -> SyncedPrefs,
                    apply: (SyncedPrefs) throws -> Void,
                    write: ([String: Any]) async throws -> Void,
                    agreed: (SyncedPrefs) throws -> Void) async throws {
        guard allowed() else { return }
        let old = try await read()
        guard allowed() else { return }
        let base = base(), local = try local()
        let merged = PrefsMerge.merge(base: base, local: local,
                                      cloud: PrefsMerge.parse(old, fallback: base))
        if merged != local { try apply(merged) }
        if PrefsMerge.needsWrite(merged, over: old) {
            try await write(PrefsMerge.record(merged, over: old, now: Date()))
        }
        guard allowed() else { return }
        try agreed(merged)
    }
}

/// Who can answer a new post: Bluesky keeps this in records beside the post, under the
/// post's own rkey. Only a post that starts a conversation can carry a reply limit.
nonisolated struct PostGate: Equatable {
    nonisolated enum Replies: String, CaseIterable {
        case everyone, mentioned, following
        var choice: String {
            switch self {
            case .everyone: "Everyone"
            case .mentioned: "Mentioned"
            case .following: "Following"
            }
        }
    }
    var replies: Replies = .everyone
    var allowQuotes = true

    var summary: String {
        let who = switch replies {
        case .everyone: "Everyone can reply"
        case .mentioned: "Mentioned people can reply"
        case .following: "People you follow can reply"
        }
        return allowQuotes ? who : who + ", no quotes"
    }

    nonisolated struct Write {
        let collection: String
        let rkey: String
        let record: [String: Any]
    }

    /// The records to write for a new post. The defaults need none.
    func writes(post uri: String, now: Date) -> [Write] {
        guard let rkey = uri.split(separator: "/").last.map(String.init) else { return [] }
        let created = ISO8601DateFormatter().string(from: now)
        var out: [Write] = []
        if replies != .everyone {
            let rule = replies == .mentioned ? "mentionRule" : "followingRule"
            out.append(Write(collection: "app.bsky.feed.threadgate", rkey: rkey, record: [
                "$type": "app.bsky.feed.threadgate", "post": uri, "createdAt": created,
                "allow": [["$type": "app.bsky.feed.threadgate#\(rule)"]]
            ]))
        }
        if !allowQuotes {
            out.append(Write(collection: "app.bsky.feed.postgate", rkey: rkey, record: [
                "$type": "app.bsky.feed.postgate", "post": uri, "createdAt": created,
                "embeddingRules": [["$type": "app.bsky.feed.postgate#disableRule"]]
            ]))
        }
        return out
    }
}

/// What the search screen shows under its pickers. "Nothing turned up" is only said
/// about a search that actually ran and finished for the words now in the field.
nonisolated enum SearchState: Equatable {
    case prompt, loading, results, nothing, failed

    nonisolated struct Request: Equatable {
        var query: String
        var mode: String
        var sort: String
    }

    static func of(query: String, searched: Request?, isLoading: Bool,
                   hasResults: Bool, hasError: Bool) -> SearchState {
        if hasResults { return .results }
        if query.isEmpty { return .prompt }
        if isLoading { return .loading }
        if hasError { return .failed }
        return searched?.query == query ? .nothing : .prompt
    }
}

/// What one account's lessons are: whether to use them, and the words.
nonisolated struct Lessons: Codable, Equatable {
    var on = true
    var learned = false          // worked out at least once
    var terms: [String] = []
    var removed: [String] = []   // the person dropped these; never learned again
}

/// What blocks and mutes teach the feeds (DECISIONS.md, 2026-12-29). The same rules as
/// `_learnFromBlocks` and `_lessonVerdict` in js/app.js; tools/lesson-cases.json holds both.
nonisolated enum FeedLessons {
    static let minAccounts = 3
    static let maxTerms = 12

    nonisolated enum Verdict: String { case keep, lower, leaveOut }

    /// How an account describes itself.
    nonisolated struct Bio {
        var handle: String
        var displayName: String?
        var description: String?
    }

    /// The words in a name, bio or post. Links and other people's handles are not theirs.
    static func tokens(_ text: String) -> Set<String> {
        var out = Set<String>()
        for word in text.lowercased().split(whereSeparator: { $0.isWhitespace }) {
            if word.contains("://") || word.hasPrefix("@") || isDotted(word) { continue }
            for part in word.split(whereSeparator: { !isWordCharacter($0) }) {
                if part.count >= 3, part.count <= 24, part.contains(where: { $0.isLetter }) { out.insert(String(part)) }
            }
        }
        return out
    }

    private static func isWordCharacter(_ c: Character) -> Bool { c.isLetter || c.isNumber }

    /// "example.com" or "pat.example": an address, not something said.
    private static func isDotted(_ word: Substring) -> Bool {
        let c = Array(word)
        guard c.count >= 3 else { return false }
        return (1..<(c.count - 1)).contains { c[$0] == "." && isWordCharacter(c[$0 - 1]) && isWordCharacter(c[$0 + 1]) }
    }

    /// The part of a handle its owner chose: "stamp-fan" in stamp-fan.bsky.social.
    static func handleName(_ handle: String) -> String {
        String(handle.lowercased().prefix { $0 != "." })
    }

    static func selfDescription(_ bio: Bio) -> Set<String> {
        tokens([handleName(bio.handle), bio.displayName ?? "", bio.description ?? ""].joined(separator: " "))
    }

    /// The words the blocked and muted accounts share and the followed ones don't, most
    /// shared first. `identity` words (who someone is) and `broad` words (that fit half of
    /// Bluesky) are never learned, nor is anything the person posts about.
    static func learn(blocked: [Bio], follows: [Bio], own: Set<String>, removed: Set<String>,
                      words: [String: [String]]) -> [String] {
        guard let identity = words["identity"], let broad = words["broad"], !blocked.isEmpty else { return [] }
        let never = own.union(removed).union(identity).union(broad)
        let theirs = counts(blocked)
        let friends = counts(follows)
        let enough = max(minAccounts, Int((Double(blocked.count) * 0.03).rounded(.up)))
        var learned: [(term: String, count: Int)] = []
        for (term, count) in theirs where count >= enough && !never.contains(term) {
            let share = Double(count) / Double(blocked.count)
            let usual = (Double(friends[term] ?? 0) + 0.5) / Double(follows.count + 1)
            if share >= 4 * usual { learned.append((term, count)) }
        }
        learned.sort { $0.count == $1.count ? $0.term < $1.term : $0.count > $1.count }
        return learned.prefix(maxTerms).map { $0.term }
    }

    private static func counts(_ bios: [Bio]) -> [String: Int] {
        var out: [String: Int] = [:]
        for bio in bios { for term in selfDescription(bio) { out[term, default: 0] += 1 } }
        return out
    }

    /// `leaveOut` when a stranger uses a learned word about themselves, tags the post with
    /// it, or quotes an account the person blocked or muted; `lower` when the post only
    /// mentions one. `familiar` (followed, or passed along by someone followed) is kept.
    static func verdict(of bio: Bio, tags: Set<String>, said: String, quotesHidden: Bool,
                        familiar: Bool, terms: [String]) -> Verdict {
        if familiar { return .keep }
        if quotesHidden { return .leaveOut }
        let name = handleName(bio.handle)
        let own = selfDescription(bio)
        for term in terms {
            let long = term.count >= 5
            if own.contains(term) || (long && name.contains(term)) { return .leaveOut }
            if tags.contains(where: { $0 == term || (long && $0.hasPrefix(term)) }) { return .leaveOut }
        }
        let words = tokens(said)
        return terms.contains(where: { words.contains($0) }) ? .lower : .keep
    }
}
// sync-core:end

extension FeedLessons.Bio {
    init(_ author: ActorProfile) {
        self.init(handle: author.handle, displayName: author.displayName, description: author.description)
    }
}

nonisolated enum PrefKeys {
    static let hideAdult = "hide_adult_content"
    static let categories = "feed_filter_categories"   // comma-separated
    static let keywords = "feed_filter_keywords"       // comma-separated

    static let filterWords = words(in: "filter-words")
    static let lessonWords = words(in: "lesson-words")

    private static func words(in file: String) -> [String: [String]] {
        guard let url = Bundle.main.url(forResource: file, withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let words = try? JSONDecoder().decode([String: [String]].self, from: data) else { return [:] }
        return words
    }
}

/// Articles opened or marked in Reader, kept per account on this device (the website
/// keeps its list in the browser).
@MainActor @Observable
final class ReadArticles {
    static let shared = ReadArticles()
    private(set) var urls: Set<String> = []
    private var list: [String] = []
    private var did = ""
    private var key: String { "reader_read.\(did)" }

    func load(did: String) {
        guard did != self.did else { return }
        self.did = did
        list = UserDefaults.standard.stringArray(forKey: key) ?? []
        urls = Set(list)
    }

    func mark(_ new: [String]) {
        guard !did.isEmpty, new.contains(where: { !urls.contains($0) }) else { return }
        list = ReaderHistory.adding(new, to: list)
        urls = Set(list)
        UserDefaults.standard.set(list, forKey: key)
    }
}

/// Keeps saved channels, the adult-content choice, and feed filters the same here and
/// on the website, once the person turns sharing on.
@MainActor
final class PrefsSync {
    static let shared = PrefsSync()
    private var pending: Task<Void, Never>?
    private var running = false
    private var again = false
    private var generation = 0

    func reset() {
        pending?.cancel()
        generation += 1
    }

    func schedule(did: String, context: ModelContext) {
        pending?.cancel()
        let asked = generation
        pending = Task {
            try? await Task.sleep(for: .seconds(2))
            guard !Task.isCancelled, asked == generation else { return }
            // Not a child of `pending`: a later change must not cancel a write in flight.
            Task { await sync(did: did, context: context) }
        }
    }

    func sync(did: String, context: ModelContext) async {
        // A store that failed to open runs in memory and looks empty, which would read
        // as "every channel was deleted here".
        guard !context.container.configurations.contains(where: \.isStoredInMemoryOnly) else { return }
        guard !running else { again = true; return }
        running = true
        defer { running = false; again = false }
        let asked = generation
        let defaults = UserDefaults.standard
        repeat {
            again = false
            do {
                try await PrefsExchange.run(
                    allowed: { asked == generation && PrefsShare.isOn(did, in: defaults) },
                    read: { try await ATProtocolClient.shared.getPrefsRecord(repo: did) },
                    base: {
                        defaults.data(forKey: PrefsShare.base(did))
                            .flatMap { try? JSONDecoder().decode(SyncedPrefs.self, from: $0) } ?? SyncedPrefs()
                    },
                    local: { try snapshot(context) },
                    apply: { try apply($0, context) },
                    write: { try await ATProtocolClient.shared.putPrefsRecord(repo: did, record: $0) },
                    agreed: { defaults.set(try JSONEncoder().encode($0), forKey: PrefsShare.base(did)) })
            } catch {
                // Offline or refused: nothing is marked as synced, so the next change,
                // foreground, or launch tries again.
                return
            }
        } while again
    }

    private func snapshot(_ context: ModelContext) throws -> SyncedPrefs {
        let defaults = UserDefaults.standard
        let saved = try context.fetch(FetchDescriptor<SavedSearch>(sortBy: [SortDescriptor(\.createdAt)]))
        return SyncedPrefs(
            channels: saved.map { SyncedChannel(id: $0.id, name: $0.name, query: $0.query, type: $0.channelType) },
            hideAdult: defaults.object(forKey: PrefKeys.hideAdult) as? Bool ?? true,
            categories: FeedFilterRules.list(defaults.string(forKey: PrefKeys.categories) ?? "").sorted(),
            keywords: FeedFilterRules.list(defaults.string(forKey: PrefKeys.keywords) ?? ""))
    }

    private func apply(_ prefs: SyncedPrefs, _ context: ModelContext) throws {
        var wanted = Dictionary(uniqueKeysWithValues: prefs.channels.map { ($0.id, $0) })
        for saved in try context.fetch(FetchDescriptor<SavedSearch>()) {
            guard let channel = wanted.removeValue(forKey: saved.id) else { context.delete(saved); continue }
            if saved.name != channel.name { saved.name = channel.name }
            if saved.query != channel.query { saved.query = channel.query }
            if saved.channelType != channel.type { saved.channelType = channel.type }
        }
        for channel in prefs.channels where wanted[channel.id] != nil {
            context.insert(SavedSearch(id: channel.id, name: channel.name, query: channel.query,
                                       channelType: channel.type))
        }
        try context.save()
        let defaults = UserDefaults.standard
        defaults.set(prefs.hideAdult, forKey: PrefKeys.hideAdult)
        defaults.set(prefs.categories.joined(separator: ","), forKey: PrefKeys.categories)
        defaults.set(prefs.keywords.joined(separator: ","), forKey: PrefKeys.keywords)
    }
}

/// Navigation destination that pushes a fresh AnalyticsView pre-loaded for a specific actor.
/// Used by ProfileView's "ANALYTICS" button so the actor is injected at init time,
/// avoiding any `.task` / `.onChange` timing issues.
struct AnalyticsDestination: Hashable {
    let actor: String   // handle or DID
}

nonisolated struct SeenEntry: Sendable, Equatable {
    let uri: String
    let at: Date
}

/// Navigation destination that pushes a fresh ConstellationView pre-seeded for a specific actor.
struct ConstellationDestination: Hashable {
    let actor: String   // handle
}

// image-fit:begin
/// How a picture is made small enough to send, and how a refusal reads.
/// `tools/test_ios_sync.py` compiles and runs what is between these marks.
nonisolated enum PictureFit {
    /// Under Bluesky's smallest picture limit (1,000,000 for a link card; 2,000,000 for a photo).
    static let maxBytes = 950_000

    /// The first encoding, large to small, that fits. Nil rather than anything over.
    static func firstFit(maxBytes: Int, encode: (_ longSide: Int, _ quality: Double) -> Data?) -> Data? {
        var side = 2048
        while side >= 64 {
            for quality in [0.85, 0.75, 0.65, 0.55, 0.45] {
                guard let data = encode(side, quality) else { return nil }
                if data.count <= maxBytes { return data }
            }
            side = side * 3 / 4
        }
        return nil
    }

#if canImport(ImageIO)
    /// A JPEG no bigger than `maxBytes`, upright, its long side 2048 pixels at most.
    /// ImageIO counts pixels; a UIKit renderer counts points and tripled them on a phone,
    /// which sent photos over the limit (builds through 1.53).
    static func jpeg(_ data: Data, maxBytes: Int = PictureFit.maxBytes) -> Data? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        var last: (side: Int, image: CGImage)?
        return firstFit(maxBytes: maxBytes) { side, quality in
            if last?.side != side {
                let options: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                                                kCGImageSourceCreateThumbnailWithTransform: true,
                                                kCGImageSourceThumbnailMaxPixelSize: side]
                guard let small = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
                      let flat = onWhite(small) else { return nil }
                last = (side, flat)
            }
            let out = NSMutableData()
            guard let image = last?.image,
                  let destination = CGImageDestinationCreateWithData(out, "public.jpeg" as CFString, 1, nil) else { return nil }
            CGImageDestinationAddImage(destination, image,
                                       [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
            return CGImageDestinationFinalize(destination) ? out as Data : nil
        }
    }

    /// JPEG has no clear pixels; without this a cut-out turns black.
    private static func onWhite(_ image: CGImage) -> CGImage? {
        guard let context = CGContext(data: nil, width: image.width, height: image.height,
                                      bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
                                      bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
        let rect = CGRect(x: 0, y: 0, width: image.width, height: image.height)
        context.setFillColor(red: 1, green: 1, blue: 1, alpha: 1)
        context.fill(rect)
        context.draw(image, in: rect)
        return context.makeImage()
    }

    /// What may be uploaded: the bytes as they are when already small enough.
    static func forUpload(_ data: Data) -> Data? {
        data.count <= maxBytes ? data : jpeg(data)
    }
#endif
}

/// What a person reads when Bluesky refuses something: what happened and what to do.
nonisolated enum PlainWords {
    static let pictureTooBig = "A picture is too big. Take it off or pick another, then post again."

    static func refusal(_ status: Int, _ detail: String) -> String {
        if detail.localizedCaseInsensitiveContains("blob too big") { return pictureTooBig }
        if status == 413 { return "That file is too big. Try a smaller one." }
        if status == 401 || detail.hasPrefix("ExpiredToken") { return "You're signed out. Sign in again, then retry." }
        if status == 429 { return "Bluesky wants a short break. Wait a few minutes, then try again." }
        if status >= 500 { return "Bluesky is having trouble. Try again in a few minutes." }
        // Drop the protocol's error code ("InvalidRequest. ") and keep a sentence a person can read.
        var text = detail
        if let code = text.range(of: "^[A-Za-z]+(\\. |$)", options: .regularExpression) { text.removeSubrange(code) }
        let jargon = ["app.bsky", "chat.bsky", "com.atproto", "$.", "Unknown error"]
        if text.isEmpty || jargon.contains(where: text.contains) {
            return "Bluesky didn't accept that. Change it, then try again."
        }
        return text
    }
}
// image-fit:end

struct ComposeImage: Identifiable {
    var id = UUID()
    var imageData: Data
    var uiImage: UIImage? { UIImage(data: imageData) }
    var altText: String = ""

    /// A picked photo as an upright JPEG under the limit, or as it came when it cannot be read.
    nonisolated static func resizeImageData(_ data: Data) -> Data {
        PictureFit.jpeg(data) ?? data
    }
}

struct ComposeVideo: Identifiable {
    var id = UUID()
    var videoData: Data
    var thumbnail: UIImage?
    var mimeType: String = "video/mp4"
    var altText: String = ""
}

// MARK: - Network reachability
//
// NOTE: this type lives here (not a standalone NetworkMonitor.swift) because the
// project uses Xcode file-system-synchronized groups, which intermittently fail to
// pick up brand-new .swift files even after a clean build. Co-locating new types in
// an already-compiled file is the reliable workaround (see DECISIONS.md).

/// Observable network-reachability monitor. Inject via `.environment` and read
/// `monitor.isOffline` to drive the offline banner and to distinguish a true
/// "no network" condition from a server-side error. Degrade, don't block:
/// cached content stays usable while offline.
@Observable
@MainActor
final class NetworkMonitor {
    /// True when the device has no usable network path. Starts `false` (optimistic)
    /// so the UI never flashes an offline banner before the first path update.
    private(set) var isOffline = false

    /// True when the active path is expensive (cellular) or constrained (Low Data Mode).
    private(set) var isConstrained = false

    private let monitor = NWPathMonitor()
    private let queue = DispatchQueue(label: "app.bskydreams.networkmonitor")

    init() {
        monitor.pathUpdateHandler = { [weak self] path in
            let offline = path.status != .satisfied
            let constrained = path.isConstrained || path.isExpensive
            Task { @MainActor [weak self] in
                self?.isOffline = offline
                self?.isConstrained = constrained
            }
        }
        monitor.start(queue: queue)
    }

    deinit { monitor.cancel() }
}

// MARK: - Discover engine (moderation + conversation-weighted personalization)
//
// Inlined here (not a standalone file) because Xcode file-system-synchronized groups
// don't reliably pick up new .swift files (see DECISIONS.md). The Discover feed is
// rebuilt around three principles aligned with the app's purpose:
//   1. Honor the USER's own moderation (muted words, label visibility, blocks) — not a
//      hardcoded list.
//   2. Personalize from the user's OWN signals (their network + their topics), and tell
//      them WHY each post is shown — no opaque "for you" box.
//   3. Reward conversation (replies, questions) over raw virality; penalize reposts.

/// The user's moderation settings, fetched from app.bsky.actor.getPreferences.
struct ModerationPrefs {
    var adultEnabled = false           // does the user allow adult content at all?
    var hiddenLabels: Set<String> = [] // labels the user set to hide/warn
    var mutedWords: [String] = []      // lowercased
    var subscribedLabelers: [String] = []

    /// Adult/violent labels always hidden when the user has adult content disabled.
    static let adultLabels: Set<String> = [
        "porn", "sexual", "nudity", "graphic-media", "adult", "gore", "nsfw", "sexual-figurative"
    ]
}

/// AT Protocol timestamps, parsed once-cached. Bluesky timestamps usually carry
/// fractional seconds, which a default ISO8601DateFormatter REJECTS (returns nil) —
/// that silently blanked notification + DM-list times. Formatters are expensive;
/// never build them per render.
enum ATDate {
    private static let frac: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()
    private static let plain = ISO8601DateFormatter()
    private static let relativeFmt: RelativeDateTimeFormatter = {
        let f = RelativeDateTimeFormatter()
        f.unitsStyle = .abbreviated
        return f
    }()

    static func parse(_ s: String) -> Date? { frac.date(from: s) ?? plain.date(from: s) }

    /// "5 min. ago"-style relative label; empty when unparseable.
    static func relative(_ s: String) -> String {
        guard let d = parse(s) else { return "" }
        return relativeFmt.localizedString(for: d, relativeTo: Date())
    }
}

enum DiscoverEngine {

    static func date(_ s: String) -> Date {
        ATDate.parse(s) ?? Date()
    }

    /// Hashtags for a post — from the structured `tags` field plus any `#word` in the text.
    static func hashtags(in post: PostView) -> Set<String> {
        var out = Set((post.record.tags ?? []).map { $0.lowercased() })
        let text = post.record.text
        var idx = text.startIndex
        while let hash = text[idx...].firstIndex(of: "#") {
            var end = text.index(after: hash)
            while end < text.endIndex, text[end].isLetter || text[end].isNumber || text[end] == "_" {
                end = text.index(after: end)
            }
            let tag = text[text.index(after: hash)..<end]
            if tag.count >= 2 { out.insert(tag.lowercased()) }
            idx = end < text.endIndex ? text.index(after: end) : text.endIndex
            if idx >= text.endIndex { break }
        }
        return out
    }

    /// Everything a post says: its text and tags, alt text, link card, and quoted post.
    static func words(in post: PostView) -> String {
        var parts = [post.record.text] + (post.record.tags ?? []) + (post.embed?.captions ?? [])
        if let quoted = post.embed?.quotedPost { parts += [quoted.record.text] + (quoted.embed?.captions ?? []) }
        return parts.joined(separator: " ")
    }

    /// Moderation gate: true = hide this post from every feed.
    static func shouldHide(_ post: PostView, prefs: ModerationPrefs) -> Bool {
        // Author muted/blocked (by you or them).
        if post.author.viewer?.isHidden == true { return true }
        // Post + author labels.
        let allLabels = (post.labels ?? []) + (post.author.labels ?? [])
        for lbl in allLabels where !(lbl.neg ?? false) {
            if prefs.hiddenLabels.contains(lbl.val) { return true }
            if !prefs.adultEnabled && ModerationPrefs.adultLabels.contains(lbl.val) { return true }
        }
        // Muted words, wherever the post says them.
        if !prefs.mutedWords.isEmpty {
            let hay = words(in: post).lowercased()
            for w in prefs.mutedWords where hay.contains(w) { return true }
        }
        return false
    }

    /// Personalized score for a discovery post. `conversational` = the Conversations feed
    /// (rewards discussion); otherwise the Trending feed (rewards popularity). Both apply
    /// the same network + topic personalization — they differ only in the base signal.
    static func score(_ item: FeedItem, conversational: Bool, interestTags: Set<String>) -> Double {
        let post = item.post
        let likes = Double(post.likeCount ?? 0)
        let replies = Double(post.replyCount ?? 0)

        let hours = max(0, Date().timeIntervalSince(date(post.indexedAt)) / 3600)
        let recency = pow(hours + 2, 1.6)

        // Network boost — your graph is the input, not a hidden model.
        var network = 1.0
        if post.author.viewer?.isFollowing == true { network += 1.2 }
        else if let kf = item.knownBy?.count, kf > 0 {
            network += min(Double(kf) * 0.15, 0.9)
        }
        // Topic boost — overlap with the user's own hashtags.
        var topic = 1.0
        if !interestTags.isEmpty, !hashtags(in: post).isDisjoint(with: interestTags) { topic += 0.8 }

        // A stranger's post that mentions a word the person's blocks share comes later.
        let learned = item.lowered ? 0.3 : 1.0

        if !conversational {
            // Trending: popularity over time, still personalized.
            return ((likes + replies - 1) / recency) * network * topic * learned
        }

        // Conversations: replies dominate; reply-to-like ratio rewards genuine discussion
        // over applause. Questions boosted, originals favored, reposts penalized, raw
        // likes de-emphasized.
        let replyRatio = replies / max(1, likes)
        var conversation = (replies * 3 + likes * 0.4) * (1 + min(replyRatio, 2))
        let isReply = post.record.reply != nil
        let isRepost = item.reason != nil
        if post.record.text.contains("?") && !isReply { conversation *= 1.25 }
        if isRepost { conversation *= 0.5 }
        else if !isReply { conversation *= 1.15 }
        return (conversation / recency) * network * topic * learned
    }

    /// A short, honest reason this post is in Discover — shown as a chip. nil = no chip.
    static func why(_ item: FeedItem, interestTags: Set<String>) -> String? {
        let post = item.post
        if let by = item.reason?.by?.name { return "Reposted by \(by)" }
        // Following someone is the default reason a post is here; saying so on every post
        // is noise (owner, 2026-11-16). Same for reply counts: they're under the post.
        if post.author.viewer?.isFollowing == true { return nil }
        if let kf = item.knownBy, kf.count > 0 {
            if let first = kf.followers.first?.name {
                return kf.count == 1 ? "Followed by \(first)" : "Followed by \(first) +\(kf.count - 1) you know"
            }
            return "Popular in your network"
        }
        if !interestTags.isEmpty, let m = hashtags(in: post).first(where: { interestTags.contains($0) }) {
            return "Matches your interest in #\(m)"
        }
        return nil
    }
}

// MARK: - Debug launch doors (device testing)
//
// DEBUG builds only — compiled out of Release/App Store builds entirely. Lets an
// agent reach any screen on a physical test device without tapping, by passing
// environment variables to `devicectl device process launch --environment-variables`
// (see tools/device_smoke.py). Same pattern as Archive Watch's AW_* doors.
//   BSKY_TEST_HANDLE / BSKY_TEST_PASSWORD  sign in (test account, from tools/test-account.env)
//   BSKY_START_VIEW                       an AppTab raw value: home, search, notifications, dms, …
//   BSKY_OPEN_POST                        an at:// post URI to push as a conversation
//   BSKY_OPEN_PROFILE                     a handle or DID to open as a profile (openProfile)
//   BSKY_TYPE_SIZE                        Dynamic Type override: large, xLarge, xxxLarge,
//                                         accessibility1 … accessibility5
#if DEBUG
/// Forces a Dynamic Type size app-wide so accessibility layouts can be checked on a
/// device without changing the phone's settings.
struct DebugTypeSizeOverride: ViewModifier {
    private static let sizes: [String: DynamicTypeSize] = [
        "large": .large, "xLarge": .xLarge, "xxLarge": .xxLarge, "xxxLarge": .xxxLarge,
        "accessibility1": .accessibility1, "accessibility2": .accessibility2,
        "accessibility3": .accessibility3, "accessibility4": .accessibility4,
        "accessibility5": .accessibility5,
    ]
    func body(content: Content) -> some View {
        if let raw = ProcessInfo.processInfo.environment["BSKY_TYPE_SIZE"], let size = Self.sizes[raw] {
            content.dynamicTypeSize(size)
        } else {
            content
        }
    }
}

enum DebugLaunchDoors {
    @MainActor
    static func apply(auth: AuthManager, store: AppStore) async {
        let env = ProcessInfo.processInfo.environment
        if !auth.isLoggedIn, let handle = env["BSKY_TEST_HANDLE"], let password = env["BSKY_TEST_PASSWORD"] {
            await auth.login(handle: handle, appPassword: password)
        }
        guard auth.isLoggedIn else { return }
        // Let the shell report its layout first (open Duo → split), as it has by the
        // time a person taps; otherwise openPost falls back to a push.
        try? await Task.sleep(for: .seconds(1.5))
        if let view = env["BSKY_START_VIEW"], let tab = AppStore.AppTab(rawValue: view) {
            store.select(tab)
        }
        if let q = env["BSKY_TIMELINE_QUERY"] { store.openChannel(query: q, isTimeline: true) }
        // App Store screenshots: run a search in the primary column (calm, chosen content).
        if let q = env["BSKY_SEARCH_QUERY"] { store.openChannel(query: q, isTimeline: false) }
        if let v = env["BSKY_TV_FULL_SCREEN"] { store.tvFullScreen = (v == "1") }
        if let v = env["BSKY_TALL_SIDE_BY_SIDE"] { store.columnsSideBySideWhenTall = (v == "1") }
        // Duo testing: BSKY_SECOND_COLUMN=<tab> opens a second column; "none" closes it.
        // "single" = One Column.
        if let col = env["BSKY_SECOND_COLUMN"] {
            if let tab = AppStore.AppTab(rawValue: col) { store.openSecondColumn(tab) }
            else if col == "single" { store.useSingleColumn() }
            else { store.closeSecondColumn() }
        }
        if let uri = env["BSKY_REPLY_POST"], uri.hasPrefix("at://") {
            store.pendingReplyURI = uri      // as AppStore.openReply, for a URI-only door
            store.openPost(uri: uri, post: nil)
        }
        if let uri = env["BSKY_OPEN_POST"], uri.hasPrefix("at://") {
            try? await Task.sleep(for: .seconds(0.6))   // let a tab switch settle (it clears the pane)
            // Through openPost so the open Duo shows it in the detail pane, as a tap would.
            store.openPost(uri: uri, post: nil)
        }
        if let actor = env["BSKY_OPEN_PROFILE"], !actor.isEmpty {
            try? await Task.sleep(for: .seconds(0.5))   // let a tab switch settle (it clears the pane)
            store.openProfile(actor)   // as a tap would: the pane on the open Duo
        }
    }
}
#endif


// MARK: - View memory (iOS-DESIGN §1.8)
//
// Where you were in each view, kept for the life of the app. A view can be rebuilt
// for reasons the person never sees: a place opened from More is a fresh screen each
// time, the open Duo's sidebar places are torn down when it closes, the second column is
// rebuilt when the left column changes, and switching Following → Trending threw the
// Following feed away. Owner (2026-11-28): "I'd like the app to better remember where you
// were when you switch different views (from stream to home, etc.)."
//
// Each view saves a snapshot of what it loaded (posts, cursors) under a key that names
// the view, its column and its mode, and restores it instead of reloading. The scroll
// spot is the id of the item at the top, kept by `.nbRemembersScroll(_:ready:)`.
// Deliberately not persisted to disk: after a relaunch, fresh content is the right
// default. Not @Observable: nothing renders from it.

@MainActor
final class ViewMemory {
    static let shared = ViewMemory()
    private var snapshots: [String: Any] = [:]
    private var anchors: [String: String] = [:]

    func save<T>(_ value: T, for key: String) { snapshots[key] = value }
    func restore<T>(_ type: T.Type = T.self, for key: String) -> T? { snapshots[key] as? T }
    func forget(_ key: String) { snapshots[key] = nil; anchors[key] = nil }

    func anchor(for key: String) -> String? { anchors[key] }
    func setAnchor(_ id: String?, for key: String) { if let id { anchors[key] = id } }

    /// Sign-out: nothing of one account may show for the next.
    func clear() { snapshots.removeAll(); anchors.removeAll() }
}

extension AppStore.NavColumn {
    /// For memory keys: two columns showing the same view keep separate places.
    var memoryKey: String { "\(self)" }
}

/// Keeps the scroll spot of a lazy list under `key` and returns to it when the view is
/// rebuilt or the key changes (a different feed). `ready` = the content is on screen.
/// The list's items must be direct children of a `.scrollTargetLayout()` container with
/// String ids.
struct NBRemembersScroll: ViewModifier {
    let key: String
    let ready: Bool
    @State private var position: String?
    @State private var restoredKey: String?

    func body(content: Content) -> some View {
        content
            .scrollPosition(id: $position, anchor: .top)
            .onChange(of: position) { _, id in
                // Only after this key's spot has been put back, or the first item
                // reporting itself would overwrite the remembered one.
                if restoredKey == key { ViewMemory.shared.setAnchor(id, for: key) }
            }
            .onChange(of: key) { _, _ in restore() }
            .onChange(of: ready, initial: true) { _, _ in restore() }
    }

    private func restore() {
        guard ready, restoredKey != key else { return }
        restoredKey = key
        position = ViewMemory.shared.anchor(for: key)
    }
}

extension View {
    func nbRemembersScroll(_ key: String, ready: Bool) -> some View {
        modifier(NBRemembersScroll(key: key, ready: ready))
    }
}
