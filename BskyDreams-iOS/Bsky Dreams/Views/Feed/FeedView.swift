import SwiftUI
import SwiftData

// MARK: - Home Feed (Discover | Following tabs)

struct FeedView: View {
    var toggleSidebar: () -> Void = {}

    @Environment(AppStore.self) private var store
    @Environment(AuthManager.self) private var auth
    @Environment(NetworkMonitor.self) private var network
    @Environment(\.modelContext) private var modelContext
    @Environment(\.navColumn) private var navColumn

    /// This column's feed. The open Duo's second column keeps its own, so two home
    /// feeds (e.g. Following beside Trending) can sit side by side (iOS-DESIGN §10).
    private var feedMode: AppStore.FeedMode {
        get { navColumn == .secondary ? store.secondaryFeedMode : store.feedMode }
        nonmutating set {
            if navColumn == .secondary { store.secondaryFeedMode = newValue } else { store.feedMode = newValue }
        }
    }

    // Discovery sources (Conversations + Trending). Following uses getTimeline only.
    private let discoverFeedURI  = "at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot"
    private let withFriendsURI   = "at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/with-friends"

    @State private var items: [FeedItem] = []
    @State private var cursor: String?
    @State private var cursorWithFriends: String?
    @State private var cursorBestOf: String?
    @State private var cursorForYou: String?
    @State private var isLoading = false
    @State private var errorMessage: String?
    @State private var replyingToURI: String? = nil
    @State private var showCompose = false
    @State private var scrollToTopTrigger = 0
    @State private var toggleWidth: CGFloat = 390
    @State private var discoverLooped = false
    @State private var autoFetchCount = 0
    /// Bumped on tab switch so an in-flight load for the OLD tab can't land its
    /// results (or cursors) into the new one.
    @State private var loadGeneration = 0
    /// Per-post "why this is in Discover" reason chips (Discover mode only).
    @State private var whyReasons: [String: String] = [:]
    /// Posts kept out of this feed by what your blocks teach.
    @State private var leftOut = 0

    // Seen post tracking — @State instead of @Query so SwiftData inserts don't
    // trigger ForEach re-renders of every visible card on each mark-seen event.
    @State private var seenURISet: Set<String> = []
    private let seenMaxAge: TimeInterval = 7 * 24 * 3600 // 7 days

    @AppStorage(PrefKeys.categories) private var filterCategories = ""
    @AppStorage(PrefKeys.keywords) private var filterKeywords = ""

    /// The loaded posts minus the ones your filters hide (Settings, synced with the website).
    private var visibleItems: [FeedItem] {
        let categories = FeedFilterRules.list(filterCategories)
        let keywords = FeedFilterRules.list(filterKeywords)
        guard !categories.isEmpty || !keywords.isEmpty else { return items }
        return items.filter {
            !FeedFilterRules.hides($0.post.record.text, categories: categories,
                                   words: PrefKeys.filterWords, keywords: keywords)
        }
    }

    var body: some View {
        Group {
            if isLoading && items.isEmpty {
                loadingState
            } else if let err = errorMessage, items.isEmpty, !network.isOffline {
                errorState(err)
            } else {
                feedList
            }
        }
        // System navigation bar (iOS-DESIGN §1.5, §10): on iPhone Duo the New Post item
        // moves into the vertical bar beside the status bar, as Apple's own apps do.
        .navigationTitle("Home")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .principal) {
                Button { scrollToTopTrigger += 1 } label: {
                    ZStack {
                        Image(systemName: "cloud.fill")
                            .resizable()
                            .scaledToFit()
                            .foregroundStyle(Color.nbAccent)
                        Image(systemName: "cloud")
                            .resizable()
                            .scaledToFit()
                            .foregroundStyle(Color.nbBlack)
                            .fontWeight(.black)
                    }
                    .frame(height: 28)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Bsky Dreams. Scroll to top")
            }
            ToolbarItem(placement: .topBarTrailing) {
                Button("New Post", systemImage: "square.and.pencil") { showCompose = true }
            }
        }
        .task {
            // Load seen URIs from SwiftData once, then manage in memory.
            // Avoids @Query cascade re-renders on every mark-seen insert.
            if seenURISet.isEmpty {
                let descriptor = FetchDescriptor<SeenPost>()
                seenURISet = Set((try? modelContext.fetch(descriptor))?.map { $0.uri } ?? [])
            }
            if items.isEmpty, !restoreSnapshot() { await loadFeed() }
        }
        // Where you were (§1.8): kept per feed and column, so leaving Home (or switching
        // Following → Trending and back) returns you to the same posts at the same spot.
        .onChange(of: items.count) { _, _ in saveSnapshot() }
        .onChange(of: cursor) { _, _ in saveSnapshot() }
        .onDisappear { saveSnapshot() }
        .sheet(isPresented: $showCompose) {
            ComposeView()
        }
        .onReceive(NotificationCenter.default.publisher(for: AppStore.seenPostsMergedNotification)) { _ in
            // Cloud merge completed — refresh in-memory set so newly synced URIs are filtered
            let descriptor = FetchDescriptor<SeenPost>()
            seenURISet = Set((try? modelContext.fetch(descriptor))?.map { $0.uri } ?? [])
        }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willEnterForegroundNotification)) { _ in
            if errorMessage != nil {
                errorMessage = nil
                items = []
                cursor = nil
                Task { await loadFeed() }
            }
        }
        .onChange(of: auth.session?.accessJwt) { old, new in
            guard old != nil && new != nil && old != new else { return }
            if errorMessage != nil {
                errorMessage = nil
                items = []
                cursor = nil
                Task { await loadFeed() }
            }
        }
    }

    private var feedList: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 0) {
                    Color.clear.frame(height: 0).id("feed-top")

                    if network.isOffline {
                        NBOfflineBanner()
                            .padding(.horizontal, 12)
                            .padding(.top, 10)
                    }

                    if let err = errorMessage, !items.isEmpty {
                        NBErrorBanner(message: err, retry: {
                            Task { await loadFeed() }
                        })
                        .padding(.top, 10)
                    }

                    HintBanner(id: "feed.welcome", text: "Tap any post to read its conversation. Pull down for new ones.")
                        .padding(.top, 10)

                    // Feed selector: Following · Conversations · Trending
                    feedModeToggle
                        .padding(.horizontal, 12)
                        .padding(.vertical, 10)

                    // The masthead for the chosen feed (§13).
                    NBMasthead(kicker: "Home · \(feedMode.rawValue)",
                               headline: feedMasthead.headline, deck: feedMasthead.deck)
                        .padding(.bottom, 4)

                    if items.isEmpty && !isLoading && errorMessage == nil {
                        NBEmptyState(
                            icon: "checkmark.circle",
                            title: "You're all caught up",
                            message: "Nothing new right now. Go outside, or pull down in a bit.",
                            actionTitle: "Refresh",
                            action: {
                                Task {
                                    let descriptor = FetchDescriptor<SeenPost>()
                                    seenURISet = Set((try? modelContext.fetch(descriptor))?.map { $0.uri } ?? [])
                                    items = []
                                    cursor = nil; cursorWithFriends = nil; cursorBestOf = nil; cursorForYou = nil
                                    discoverLooped = false
                                    autoFetchCount = 0
                                    await loadFeed()
                                }
                            }
                        )
                        .padding(.top, 40)
                    }

                    let shown = visibleItems
                    if shown.count < items.count || leftOut > 0 {
                        Text([shown.count < items.count ? "\(items.count - shown.count) filtered" : nil,
                              leftOut > 0 ? "\(leftOut) post\(leftOut == 1 ? "" : "s") left out based on your blocks" : nil]
                            .compactMap { $0 }.joined(separator: " · "))
                            .font(.footnote)
                            .foregroundStyle(Color.nbTextSecondary)
                            .padding(.vertical, 4)
                    }
                    if shown.isEmpty && !items.isEmpty && !isLoading {
                        NBEmptyState(
                            icon: "line.3.horizontal.decrease.circle",
                            title: "All filtered",
                            message: "Your filters hid everything loaded so far.",
                            actionTitle: "Load More",
                            action: { Task { await loadFeed(loadMore: true) } }
                        )
                        .padding(.top, 40)
                    }

                    ForEach(shown) { item in
                        VStack(alignment: .leading, spacing: 4) {
                            if store.hides(item.post.author) {
                                EmptyView()   // its card is gone, so its chip goes too
                            } else if feedMode.isDiscovery, let why = whyReasons[item.post.uri] {
                                DiscoverWhyChip(text: why)
                            } else if let reposted = item.repostAttribution {
                                DiscoverWhyChip(text: reposted)
                            }
                            PostCardView(
                                post: item.post,
                                showParentPreview: item.reply != nil,
                                onReply: { post in
                                    // Open Duo: reply beside the list, in the conversation.
                                    if navColumn == .primary, store.postsOpenBeside {
                                        store.openReply(to: post, column: navColumn)
                                        return
                                    }
                                    let isOpening = replyingToURI != post.uri
                                    withAnimation(.easeInOut(duration: 0.2)) {
                                        replyingToURI = isOpening ? post.uri : nil
                                    }
                                    if isOpening {
                                        // Scroll the tapped post into view so it's visible above the reply box
                                        Task {
                                            try? await Task.sleep(for: .milliseconds(400))
                                            withAnimation { proxy.scrollTo(post.uri, anchor: .center) }
                                        }
                                    }
                                }
                            )
                        }
                        .id(item.post.uri)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 7)   // room for the signature lift between cards
                        .onAppear {
                            markPostSeen(item.post)
                            // Trigger next page when within last 10 items — loads ahead
                            // of the scroll position so images are cached before they're visible.
                            let count = shown.count
                            if let idx = shown.lastIndex(where: { $0.id == item.id }),
                               idx >= count - 10 {
                                Task { await loadFeed(loadMore: true) }
                            }
                        }
                    }

                    if isLoading && !items.isEmpty {
                        ProgressView()
                            .frame(maxWidth: .infinity)
                            .padding()
                    }
                }
                .scrollTargetLayout()
                .nbReadableWidth()
            }
            .nbRemembersScroll(memoryKey, ready: !items.isEmpty)
            .scrollIndicators(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if let uri = replyingToURI,
                   let item = items.first(where: { $0.post.uri == uri }) {
                    InlineReplyView(replyTo: item.post) {
                        withAnimation(.easeInOut(duration: 0.2)) { replyingToURI = nil }
                    }
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
            .animation(.easeInOut(duration: 0.2), value: replyingToURI)
            .refreshable {
                // Re-sync seen set from SwiftData so cloud-merged posts are respected
                let descriptor = FetchDescriptor<SeenPost>()
                seenURISet = Set((try? modelContext.fetch(descriptor))?.map { $0.uri } ?? [])
                let previousURIs = Set(items.map { $0.post.uri })
                items = []
                cursor = nil; cursorWithFriends = nil; cursorBestOf = nil; cursorForYou = nil
                discoverLooped = false
                autoFetchCount = 0
                await loadFeed()
                if errorMessage == nil, items.contains(where: { !previousURIs.contains($0.post.uri) }) {
                    Haptics.success()
                }
            }
            .onChange(of: scrollToTopTrigger) { _, _ in
                withAnimation { proxy.scrollTo("feed-top", anchor: .top) }
            }
        }
    }

    // MARK: - Where you were (§1.8)

    private struct Snapshot {
        var items: [FeedItem]
        var cursor, cursorWithFriends, cursorBestOf, cursorForYou: String?
        var whyReasons: [String: String]
        var discoverLooped: Bool
        var autoFetchCount: Int
        var leftOut: Int
    }

    private var memoryKey: String { "home.\(navColumn.memoryKey).\(feedMode.rawValue)" }

    private func saveSnapshot() {
        guard !items.isEmpty else { return }
        ViewMemory.shared.save(Snapshot(items: items, cursor: cursor,
                                        cursorWithFriends: cursorWithFriends,
                                        cursorBestOf: cursorBestOf, cursorForYou: cursorForYou,
                                        whyReasons: whyReasons, discoverLooped: discoverLooped,
                                        autoFetchCount: autoFetchCount, leftOut: leftOut),
                               for: memoryKey)
    }

    /// Puts back this feed's posts and cursors. False when there's nothing to put back.
    private func restoreSnapshot() -> Bool {
        guard let snap = ViewMemory.shared.restore(Snapshot.self, for: memoryKey),
              !snap.items.isEmpty else { return false }
        items = snap.items
        cursor = snap.cursor; cursorWithFriends = snap.cursorWithFriends
        cursorBestOf = snap.cursorBestOf; cursorForYou = snap.cursorForYou
        whyReasons = snap.whyReasons
        discoverLooped = snap.discoverLooped
        autoFetchCount = snap.autoFetchCount
        leftOut = snap.leftOut
        return true
    }

    /// Headline and deck per feed, in Ben's voice (§13).
    private var feedMasthead: (headline: String, deck: String) {
        switch feedMode {
        case .following: ("Your people", "Everyone you follow, newest first. Nothing reordered, nothing left out.")
        case .conversations: ("Where the talk is", "Posts folks are actually discussing, from your corner of Bluesky.")
        case .trending: ("What's catching on", "Popular in your network right now. Popular isn't the same as good, so read with care.")
        }
    }

    // MARK: - Feed picker (system segmented control, §12)

    private var feedModeToggle: some View {
        Picker("Feed", selection: Binding(
            get: { feedMode },
            set: { mode in
                guard mode != feedMode else { return }
                Haptics.selection()
                saveSnapshot()   // keep this feed's place before leaving it
                feedMode = mode
                items = []
                whyReasons.removeAll()
                leftOut = 0
                cursor = nil; cursorWithFriends = nil; cursorBestOf = nil; cursorForYou = nil
                discoverLooped = false
                autoFetchCount = 0
                loadGeneration += 1
                isLoading = false
                if !restoreSnapshot() { Task { await loadFeed() } }
            }
        )) {
            ForEach(AppStore.FeedMode.allCases, id: \.self) { mode in
                Text(mode.rawValue).tag(mode)
            }
        }
        .pickerStyle(.segmented)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { toggleWidth = $0 }
    }

    // One label size for all three tabs, derived from the toggle's measured width, so
    // "CONVERSATIONS" is never the only one shrunk (it was, in a ~310pt Duo column).
    // Width per tab ≈ 9.75 × size + padding (+14pt with the icon); icons drop out first.
    private var toggleShowsIcons: Bool { toggleWidth >= 380 }
    private var toggleLabelSize: CGFloat {
        let perTab = toggleWidth / 3 - 12 - (toggleShowsIcons ? 14 : 0)
        return min(12, max(9, perTab / 9.75))
    }

    private var loadingState: some View {
        ScrollView {
            LazyVStack(spacing: 0) {
                if network.isOffline {
                    NBOfflineBanner()
                        .padding(.horizontal, 12)
                        .padding(.top, 10)
                }
                ForEach(0..<5, id: \.self) { _ in
                    NBSkeletonPostRow()
                        .padding(.horizontal, 12)
                        .padding(.vertical, 4)
                }
            }
            .nbReadableWidth()
        }
        .scrollIndicators(.hidden)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func errorState(_ message: String) -> some View {
        // Rule §2: one error primitive everywhere (coral banner + Retry).
        VStack {
            NBErrorBanner(message: "Your feed didn't load. \(message)", retry: { Task { await loadFeed() } })
            Spacer()
        }
        .padding(.top, 10)
    }

    // MARK: - Seen Posts

    private func markPostSeen(_ post: PostView) {
        guard !store.feedSeenBypass else { return }
        guard seenURISet.insert(post.uri).inserted else { return }
        modelContext.insert(SeenPost(uri: post.uri, likeCount: post.likeCount ?? 0, repostCount: post.repostCount ?? 0))
        if let did = auth.session?.did {
            // Apply the same 7-day window used by TVView and the background flush.
            // seenURISet is pre-populated from ALL SwiftData entries (no age filter),
            // so using it directly would upload stale URIs and inflate the cloud record.
            let cutoff = Date().addingTimeInterval(-seenMaxAge)
            let descriptor = FetchDescriptor<SeenPost>(predicate: #Predicate { $0.seenAt >= cutoff })
            let recent = (try? modelContext.fetch(descriptor))?.map { SeenEntry(uri: $0.uri, at: $0.seenAt) } ?? []
            store.scheduleSeenSync(entries: recent, did: did)
        }
    }

    // MARK: - Load Feed

    private func loadFeed(loadMore: Bool = false) async {
        guard !isLoading else { return }
        let generation = loadGeneration
        isLoading = true
        errorMessage = nil
        defer { if generation == loadGeneration { isLoading = false } }

        do {
            let mergedFeed: [FeedItem]
            let seenSnapshot: Set<String>? = store.feedSeenBypass ? nil : seenURISet

            // The user's own moderation (muted words, label/adult prefs, labelers) is built
            // once per session and applied to ALL feeds — including Following.
            if !store.discoverContextReady, let did = auth.session?.did {
                await store.buildDiscoverContext(did: did)
            }
            let prefs = store.moderationPrefs

            switch feedMode {
            case .following:
                // Following = your follows, chronological. Pure getTimeline (reverse-chron
                // of the people you follow) — a clean "catch up on your people" feed,
                // distinct from the ranked discovery feeds. Honors your moderation.
                let fetchCursor = loadMore ? cursor : nil
                let timeline = try await ATProtocolClient.shared.getTimeline(limit: 40, cursor: fetchCursor)
                guard generation == loadGeneration else { return }
                cursor = timeline.cursor

                var seen = Set<String>()
                mergedFeed = timeline.feed.filter {
                    seen.insert($0.post.uri).inserted && $0.post.isEnglish && !DiscoverEngine.shouldHide($0.post, prefs: prefs)
                }
                // Keep the API's chronological order (do NOT re-rank).

            case .conversations, .trending:
                // Personalized discovery. Sources: whats-hot (trending) + with-friends
                // (social graph). hot-classic was removed (identical for every account; the
                // generic NSFW firehose). Conversations rewards discussion; Trending rewards
                // popularity. Both apply the same network+topic personalization + moderation.
                let fetchCursor: String?
                if loadMore && discoverLooped { fetchCursor = nil }
                else { fetchCursor = loadMore ? cursor : nil }

                async let primary = store.discoveryFeed(uri: discoverFeedURI, limit: 40, cursor: fetchCursor)
                async let friends = try? store.discoveryFeed(uri: withFriendsURI, limit: 30, cursor: loadMore ? cursorWithFriends : nil)

                let p = try await primary
                let f = await friends
                guard generation == loadGeneration else { return }
                cursor = p.cursor
                cursorWithFriends = f?.cursor

                var all = p.feed
                if let f { all.append(contentsOf: f.feed) }

                let tags = store.interestTags
                let conversational = feedMode == .conversations
                var seen = Set<String>()
                let gated = await store.gateDiscovery(
                    all.filter { seen.insert($0.post.uri).inserted && $0.post.isEnglish }, did: auth.session?.did)
                guard generation == loadGeneration else { return }
                leftOut = (loadMore ? leftOut : 0) + gated.leftOut
                mergedFeed = gated.items
                    .sorted { DiscoverEngine.score($0, conversational: conversational, interestTags: tags) > DiscoverEngine.score($1, conversational: conversational, interestTags: tags) }
            }

            if loadMore {
                let existingUris = Set(items.map { $0.post.uri })
                let newItems = mergedFeed.filter { item in
                    guard !existingUris.contains(item.post.uri) else { return false }
                    return !(seenSnapshot?.contains(item.post.uri) ?? false)
                }
                items.append(contentsOf: newItems)
                if feedMode.isDiscovery {
                    for it in newItems { whyReasons[it.post.uri] = DiscoverEngine.why(it, interestTags: store.interestTags) }
                }

                let urlsToWarm = newItems.flatMap { feedItemImageURLs(for: $0.post) }
                Task.detached(priority: .background) { prefetchImageURLs(urlsToWarm) }

                if feedMode.isDiscovery && cursor == nil && !discoverLooped && !mergedFeed.isEmpty {
                    discoverLooped = true
                }
                let hasMore = cursor != nil || cursorWithFriends != nil || cursorBestOf != nil || cursorForYou != nil || discoverLooped
                if newItems.isEmpty && hasMore && autoFetchCount < 3 {
                    autoFetchCount += 1
                    isLoading = false   // release our own guard, or the recursion is a no-op
                    await loadFeed(loadMore: true)
                } else {
                    autoFetchCount = 0
                }
            } else {
                var seen = Set<String>()
                items = mergedFeed.filter { item in
                    guard seen.insert(item.post.uri).inserted else { return false }
                    return !(seenSnapshot?.contains(item.post.uri) ?? false)
                }
                if feedMode.isDiscovery {
                    whyReasons.removeAll()
                    for it in items { whyReasons[it.post.uri] = DiscoverEngine.why(it, interestTags: store.interestTags) }
                }
                let urlsToWarm = items.flatMap { feedItemImageURLs(for: $0.post) }
                Task.detached(priority: .background) { prefetchImageURLs(urlsToWarm) }
                cursor = mergedFeed.isEmpty ? nil : cursor
                discoverLooped = false
                autoFetchCount = 0
            }
        } catch {
            guard generation == loadGeneration else { return }
            Haptics.error()
            errorMessage = error.localizedDescription
        }
    }
}

// MARK: - "Why is this in Discover?" chip
// A small, honest line of provenance above a Discover post. Transparency is the point:
// the user should understand why a post reached them, not face an opaque "for you" box.

struct DiscoverWhyChip: View {
    let text: String

    private var icon: String {
        if text.hasPrefix("From someone you follow") || text.hasPrefix("Followed by") { return "person.2.fill" }
        if text.hasPrefix("Reposted by") { return "arrow.2.squarepath" }
        if text.hasPrefix("Matches your interest") { return "number" }
        if text.hasPrefix("Active conversation") { return "bubble.left.and.bubble.right.fill" }
        return "sparkles"
    }

    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: icon)
                .font(.system(size: 9, weight: .bold))
            Text(text)
                .font(.inter(11, weight: .medium))
                .lineLimit(2)   // wraps at large text instead of "37 rep…"
        }
        .foregroundStyle(Color.nbTextSecondary)
        .padding(.horizontal, 8)
        .padding(.vertical, 3)
        .padding(.leading, 4)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Why you're seeing this: \(text)")
    }
}


// MARK: - Saved (posts kept for later, §11)

/// The posts you saved from any post's menu, TV or Stream, newest first. Stream them, or
/// read them here; remove one from its menu.
struct SavedView: View {
    @State private var mastheadVisible = true   // bar title shows only once it scrolls away (§13.11)
    @Environment(NetworkMonitor.self) private var network
    @State private var posts: [PostView] = []
    @State private var isLoading = false
    @State private var errorMessage: String? = nil
    private var saved: SavedPosts { SavedPosts.shared }

    var body: some View {
        Group {
            if saved.uris.isEmpty {
                NBEmptyState(
                    icon: "bookmark",
                    title: "Nothing saved yet",
                    message: "When a post is worth another look, open its ••• menu and pick Save for Later. It will wait for you here."
                )
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if posts.isEmpty && isLoading {
                ScrollView {
                    VStack(spacing: 8) {
                        ForEach(0..<4, id: \.self) { _ in NBSkeletonPostRow() }
                    }
                    .padding(12)
                }
                .accessibilityLabel("Loading saved posts")
            } else {
                ScrollView {
                    LazyVStack(spacing: 14) {
                        NBMasthead(kicker: "Saved", headline: "Worth another look",
                                   deck: "Posts you set aside. Read them here, or stream them.",
                                   onVisibleChange: { mastheadVisible = $0 })
                            .padding(.horizontal, -16)
                        if let errorMessage {
                            NBErrorBanner(message: errorMessage,
                                          retry: network.isOffline ? nil : { Task { await load() } },
                                          onDismiss: { self.errorMessage = nil })
                        }
                        ForEach(posts.filter { saved.contains($0.uri) }) { post in
                            PostCardView(post: post)
                        }
                    }
                    .padding(12)
                    .nbReadableWidth()
                }
                .refreshable { await load() }
            }
        }
        .nbOfflineBanner()
        .nbNavBar(title: mastheadVisible ? "" : "Saved", leading: { NBHamburger() }, trailing: {
            if !saved.uris.isEmpty {
                Button("Stream These", systemImage: "play.rectangle") {
                    StreamSession.shared.play(.saved)
                }
            }
        })
        .task(id: saved.uris.count) { await load() }
    }

    private func load() async {
        let uris = Array(saved.uris.prefix(100))
        guard !uris.isEmpty else { posts = []; return }
        // Only fetch what we don't already have (a removal just filters).
        let have = Set(posts.map(\.uri))
        guard !Set(uris).isSubset(of: have) else { return }
        isLoading = true
        defer { isLoading = false }
        do {
            let fetched = try await ATProtocolClient.shared.getPosts(uris: uris)
            let order = Dictionary(uniqueKeysWithValues: uris.enumerated().map { ($1, $0) })
            posts = fetched.sorted { (order[$0.uri] ?? 0) < (order[$1.uri] ?? 0) }
            errorMessage = nil
        } catch {
            Haptics.error()
            errorMessage = network.isOffline
                ? "You're offline. Your saved posts will show up when you're back."
                : "Your saved posts didn't load. Pull down to try again."
        }
    }
}
