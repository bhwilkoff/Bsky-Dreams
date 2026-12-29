import SwiftUI
import SwiftData
import WebKit
import NaturalLanguage

// MARK: - Article language detection
//
// The Reader displays the linked ARTICLE, whose language is independent of the post's
// `langs` tag (which is often absent entirely — and `PostView.isEnglish` treats absent
// as English, so non-English articles leaked through). Detect the article's own language
// from its card text using Apple's on-device NLLanguageRecognizer (free, no network).

/// True unless `text` is confidently a non-English language. Empty/short/ambiguous → true
/// (we don't over-filter when we genuinely can't tell).
private func textLooksEnglish(_ text: String) -> Bool {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard trimmed.count >= 16 else { return true }
    let recognizer = NLLanguageRecognizer()
    recognizer.processString(trimmed)
    guard let dominant = recognizer.dominantLanguage else { return true }
    if dominant == .english { return true }
    // Non-English is the best guess — only reject if English isn't a close runner-up
    // (handles bilingual / English-with-loanwords cards).
    let englishProbability = recognizer.languageHypotheses(withMaximum: 3)[.english] ?? 0
    return englishProbability >= 0.45
}

/// Decide whether a Reader article is English. Prefers the article's OWN text (card
/// title + description); falls back to explicit post `langs`, then the post text.
func articleIsEnglish(post: PostView, card: ExternalCard) -> Bool {
    let articleText = (card.title + ". " + card.description).trimmingCharacters(in: .whitespacesAndNewlines)
    if articleText.count >= 16 { return textLooksEnglish(articleText) }
    // Too little article text — honor an explicit language tag if present.
    if let langs = post.record.langs, !langs.isEmpty {
        return langs.contains { $0.hasPrefix("en") }
    }
    // Last resort: judge from the post body, else allow.
    return textLooksEnglish(post.record.text)
}

struct ReaderView: View {
    @State private var mastheadVisible = true   // bar title shows only once it scrolls away (§13.11)
    private let discoverURI = "at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot"
    private let newsFeedURI = "at://did:plc:kkf4naxqmweop7dv4l2iqqf5/app.bsky.feed.generator/verified-news"

    @Environment(\.modelContext) private var modelContext
    @Environment(NetworkMonitor.self) private var network
    @State private var articles: [PostView] = []
    @State private var timelineCursor: String?
    @State private var discoverCursor: String?
    @State private var newsCursor: String?
    @State private var isLoading = false
    @State private var hasLoaded = false
    @State private var errorMessage: String?
    @State private var selectedArticle: PostView? = nil
    @Environment(\.navColumn) private var navColumn
    @Environment(AppStore.self) private var store
    @Environment(AuthManager.self) private var auth
    private var history: ReadArticles { .shared }
    // In-memory seen-URI cache — avoids @Query cascade re-renders on every
    // mark-seen insert (same pattern as FeedView).
    @State private var seenURISet: Set<String> = []
    @State private var autoFetchCount = 0

    /// Pre-filtered: only articles that actually have an external card.
    /// Prevents empty/invisible rows in the LazyVStack.
    private var articlesWithCards: [(post: PostView, card: ExternalCard)] {
        articles.compactMap { post in
            guard !store.hides(post.author), let card = post.embed?.external else { return nil }
            return (post: post, card: card)
        }
    }

    var body: some View {
        Group {
            if (isLoading || !hasLoaded) && articles.isEmpty {
                loadingState
            } else if let err = errorMessage, articles.isEmpty, !network.isOffline {
                VStack(spacing: 16) {
                    Image(systemName: "exclamationmark.triangle")
                        .font(.system(size: 40))
                        .foregroundStyle(Color.nbAccentLegible)
                    Text(err)
                        .font(.inter(14))
                        .multilineTextAlignment(.center)
                        .padding(.horizontal)
                    Button("Retry") { Task { await load() } }
                        .nbButton()
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                articleList
            }
        }
        .nbNavBar(title: mastheadVisible ? "" : "Reader", leading: { NBHamburger() })
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button("Mark All Read", systemImage: "checkmark.circle") {
                    history.mark(articlesWithCards.map { $0.card.uri })
                    Haptics.success()
                }
                .disabled(articlesWithCards.allSatisfy { history.urls.contains($0.card.uri) })
            }
        }
        .task {
            history.load(did: auth.session?.did ?? "")
            // Load seen URIs from SwiftData once, then manage in memory
            if seenURISet.isEmpty {
                let descriptor = FetchDescriptor<SeenPost>()
                seenURISet = Set((try? modelContext.fetch(descriptor))?.map { $0.uri } ?? [])
            }
            // Coming back to Reader used to reload page one and drop you at the top.
            // Load once; after that, put back what was here (§1.8). Pull down for new.
            if !hasLoaded {
                if restoreSnapshot() { hasLoaded = true } else { await load() }
            }
            #if DEBUG
            // Device-test door: open the first article (see DebugLaunchDoors, AppStore.swift).
            if ProcessInfo.processInfo.environment["BSKY_OPEN_FIRST_ARTICLE"] != nil, navColumn == .primary {
                selectedArticle = articlesWithCards.first?.post
            }
            #endif
        }
    }

    private var articleList: some View {
        ScrollView {
            LazyVStack(spacing: 0) {
                if network.isOffline {
                    NBOfflineBanner()
                        .padding(.horizontal, 8)
                        .padding(.top, 10)
                }

                if let err = errorMessage, !articlesWithCards.isEmpty {
                    NBErrorBanner(message: err, retry: {
                        Task { await load() }
                    })
                    .padding(.top, 10)
                }

                NBMasthead(kicker: "Reader", headline: "Today's reading",
                           deck: "Articles your network is sharing, without the clutter.",
                           onVisibleChange: { mastheadVisible = $0 })

                HintBanner(id: "reader.welcome", text: "Tap an article to read it without the clutter.")
                    .padding(.top, 10)

                if articlesWithCards.isEmpty && !isLoading && errorMessage == nil {
                    NBEmptyState(
                        icon: "doc.text",
                        title: "You're all caught up",
                        message: "Nothing new to read right now. Check back in a bit.",
                        actionTitle: "Refresh",
                        action: {
                            Task {
                                let descriptor = FetchDescriptor<SeenPost>()
                                seenURISet = Set((try? modelContext.fetch(descriptor))?.map { $0.uri } ?? [])
                                articles = []
                                timelineCursor = nil
                                discoverCursor = nil
                                newsCursor = nil
                                await load()
                            }
                        }
                    )
                    .padding(.top, 40)
                }

                ForEach(articlesWithCards, id: \.post.uri) { item in
                    ArticleCardView(
                        post: item.post,
                        card: item.card,
                        isRead: history.urls.contains(item.card.uri),
                        onMarkRead: { history.mark([item.card.uri]) }
                    ) {
                        history.mark([item.card.uri])
                        selectedArticle = item.post
                    }
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .opacity(history.urls.contains(item.card.uri) ? 0.5 : 1.0)
                    .onAppear {
                        markSeenPost(item.post)
                        // Trigger next page within last 5 articles
                        let count = articlesWithCards.count
                        if let idx = articlesWithCards.firstIndex(where: { $0.post.uri == item.post.uri }),
                           idx >= count - 5 {
                            Task { await load(loadMore: true) }
                        }
                    }
                }
                if isLoading && !articles.isEmpty {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                        .padding()
                }
            }
            .scrollTargetLayout()
            .nbReadableWidth()
        }
        .nbRemembersScroll(memoryKey, ready: !articlesWithCards.isEmpty)
        .onChange(of: articles.count) { _, _ in saveSnapshot() }
        .onDisappear { saveSnapshot() }
        .scrollIndicators(.hidden)
        .refreshable {
            // Re-sync seen set from SwiftData so cloud-merged posts are respected
            let descriptor = FetchDescriptor<SeenPost>()
            seenURISet = Set((try? modelContext.fetch(descriptor))?.map { $0.uri } ?? [])
            articles = []
            timelineCursor = nil
            discoverCursor = nil
            newsCursor = nil
            await load()
        }
        // Open Duo: full screen — the article and its discussion side by side (§10.12).
        .sheet(item: Binding(get: { store.splitLayoutActive ? nil : selectedArticle },
                             set: { selectedArticle = $0 })) { post in
            if let card = post.embed?.external {
                ArticleReaderSheet(card: card, post: post)
            }
        }
        .fullScreenCover(item: Binding(get: { store.splitLayoutActive ? selectedArticle : nil },
                                       set: { selectedArticle = $0 })) { post in
            if let card = post.embed?.external {
                ArticleReaderSheet(card: card, post: post)
            }
        }
    }

    private var loadingState: some View {
        ScrollView {
            LazyVStack(spacing: 0) {
                if network.isOffline {
                    NBOfflineBanner()
                        .padding(.horizontal, 8)
                        .padding(.top, 10)
                }
                ForEach(0..<5, id: \.self) { _ in
                    NBSkeletonPostRow()
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                }
            }
            .nbReadableWidth()
        }
        .scrollIndicators(.hidden)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    // MARK: Where you were (§1.8)

    private struct Snapshot {
        var articles: [PostView]
        var timelineCursor, discoverCursor, newsCursor: String?
        var autoFetchCount: Int
    }
    private var memoryKey: String { "reader.\(navColumn.memoryKey)" }

    private func saveSnapshot() {
        guard !articles.isEmpty else { return }
        ViewMemory.shared.save(Snapshot(articles: articles, timelineCursor: timelineCursor,
                                        discoverCursor: discoverCursor, newsCursor: newsCursor,
                                        autoFetchCount: autoFetchCount),
                               for: memoryKey)
    }

    private func restoreSnapshot() -> Bool {
        guard let snap = ViewMemory.shared.restore(Snapshot.self, for: memoryKey),
              !snap.articles.isEmpty else { return false }
        articles = snap.articles
        timelineCursor = snap.timelineCursor
        discoverCursor = snap.discoverCursor
        newsCursor = snap.newsCursor
        autoFetchCount = snap.autoFetchCount
        return true
    }

    private func load(loadMore: Bool = false) async {
        guard !isLoading else { return }
        isLoading = true
        errorMessage = nil
        defer {
            isLoading = false
            hasLoaded = true
        }

        do {
            // Fetch home timeline, discover, AND verified news feed in parallel
            async let homeResult = ATProtocolClient.shared.getTimeline(
                limit: 50, cursor: loadMore ? timelineCursor : nil
            )
            async let discoverResult = try? store.discoveryFeed(
                uri: discoverURI, limit: 30, cursor: loadMore ? discoverCursor : nil
            )
            async let newsResult = try? store.discoveryFeed(
                uri: newsFeedURI, limit: 30, cursor: loadMore ? newsCursor : nil
            )

            let home = try await homeResult
            let discover = await discoverResult
            let news = await newsResult

            timelineCursor = home.cursor
            if let discover { discoverCursor = discover.cursor }
            if let news { newsCursor = news.cursor }

            let allItems = await store.gateDiscovery(
                (home.feed + (discover?.feed ?? []) + (news?.feed ?? [])).filter { $0.post.embed?.external != nil },
                did: auth.session?.did).items
            let filtered = allItems.compactMap { item -> PostView? in
                guard !item.post.isAdultContent else { return nil }
                guard let ext = item.post.embed?.external else { return nil }
                guard isReadableArticle(ext) else { return nil }
                // Filter on the ARTICLE's language (card text), not the post's lang tag.
                guard articleIsEnglish(post: item.post, card: ext) else { return nil }
                guard !seenURISet.contains(item.post.uri) else { return nil }
                guard !history.urls.contains(ext.uri) else { return nil }
                return item.post
            }

            if loadMore {
                let existingUris = Set(articles.map { $0.uri })
                let existingLinks = Set(articles.compactMap { $0.embed?.external?.uri })
                let newArticles = onePerArticle(filtered.filter {
                    !existingUris.contains($0.uri) && !existingLinks.contains($0.embed?.external?.uri ?? "")
                })
                articles.append(contentsOf: newArticles)
                let urlsToWarm = newArticles.flatMap { feedItemImageURLs(for: $0) }
                Task.detached(priority: .background) { prefetchImageURLs(urlsToWarm) }

                let hasMore = timelineCursor != nil || discoverCursor != nil || newsCursor != nil
                if newArticles.isEmpty && hasMore && autoFetchCount < 5 {
                    autoFetchCount += 1
                    isLoading = false
                    await load(loadMore: true)
                    return
                }
                autoFetchCount = 0
            } else {
                var dedup = Set<String>()
                articles = onePerArticle(filtered.filter { dedup.insert($0.uri).inserted })
                let urlsToWarm = articles.flatMap { feedItemImageURLs(for: $0) }
                Task.detached(priority: .background) { prefetchImageURLs(urlsToWarm) }

                let hasMore = timelineCursor != nil || discoverCursor != nil || newsCursor != nil
                if articles.count < 5 && hasMore && autoFetchCount < 5 {
                    autoFetchCount += 1
                    isLoading = false
                    await load(loadMore: true)
                    return
                }
                autoFetchCount = 0
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func onePerArticle(_ posts: [PostView]) -> [PostView] {
        ReaderHistory.onePerArticle(posts, url: { $0.embed?.external?.uri ?? $0.uri },
                                    score: { ($0.likeCount ?? 0) + ($0.repostCount ?? 0) + ($0.replyCount ?? 0) })
    }

    private func markSeenPost(_ post: PostView) {
        guard seenURISet.insert(post.uri).inserted else { return }
        modelContext.insert(SeenPost(uri: post.uri, likeCount: post.likeCount ?? 0, repostCount: post.repostCount ?? 0))
    }

    private func isReadableArticle(_ card: ExternalCard) -> Bool {
        let uri = card.uri.lowercased()
        let excludedExtensions = [".gif", ".jpg", ".jpeg", ".png", ".mp4", ".mov", ".webp", ".webm", ".svg", ".bmp", ".avi", ".mkv"]
        for ext in excludedExtensions {
            if uri.hasSuffix(ext) { return false }
        }
        guard let host = URL(string: card.uri)?.host?.lowercased() else { return false }
        let excludedHosts = [
            // GIF/media providers
            "tenor.com", "giphy.com", "klipy.com", "media.tenor.com", "media.giphy.com",
            "imgur.com",
            // Social media
            "twitter.com", "x.com", "t.co",
            "instagram.com", "tiktok.com", "vm.tiktok.com",
            "facebook.com", "fb.com", "fb.watch",
            "threads.net", "reddit.com", "bsky.app",
            "linkedin.com", "pinterest.com",
            // Video
            "youtube.com", "youtu.be", "vimeo.com", "twitch.tv", "kick.com",
            "dailymotion.com",
            // Music / Podcasts
            "open.spotify.com", "spotify.com", "soundcloud.com", "music.apple.com",
            "podcasts.apple.com",
            // App stores / commerce
            "amazon.com", "amzn.to", "apps.apple.com", "play.google.com",
            // Link shorteners / generic
            "bit.ly", "goo.gl", "tinyurl.com", "linktr.ee"
        ]
        if excludedHosts.contains(where: { host == $0 || host.hasSuffix("." + $0) }) { return false }
        if card.title.count < 12 { return false }
        // Must look like an article: description or substantial title
        return true
    }
}

// MARK: - Article Card

struct ArticleCardView: View {
    let post: PostView
    let card: ExternalCard
    let isRead: Bool
    let onMarkRead: () -> Void
    let onTap: () -> Void

    @Environment(AuthManager.self) private var auth
    @Environment(AppStore.self) private var store
    @Environment(\.navColumn) private var navColumn

    @State private var isLiked: Bool = false

    @State private var likeURI: String?

    @State private var repostURI: String?
    @State private var likeCount: Int = 0
    @State private var isReposted: Bool = false
    @State private var repostCount: Int = 0
    @State private var showRepostSheet = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Tappable article area
            Button(action: onTap) {
                VStack(alignment: .leading, spacing: 0) {
                    if let thumb = card.thumb, let url = URL(string: thumb) {
                        // The same article image as every link tile (§7.5): a picture
                        // fills the share-image shape; a logo sits whole on its own colours.
                        ArticleImage(url: url, maxHeight: 300)
                    }

                    VStack(alignment: .leading, spacing: 6) {
                        if let host = URL(string: card.uri)?.host {
                            Text((host.hasPrefix("www.") ? String(host.dropFirst(4)) : host).uppercased())
                                .font(.syne(10))
                                .foregroundStyle(Color.nbAccentLegible)
                                .tracking(1)
                        }

                        // Headlines read as headlines: the reading face, large (§11).
                        Text(card.title)
                            .nbReadingFont(21, weight: .bold)
                            .foregroundStyle(Color.nbBlack)

                        if !card.description.isEmpty {
                            Text(card.description)
                                .nbReadingFont(15)
                                .foregroundStyle(Color.nbTextSecondary)
                                .lineLimit(3)
                        }

                        HStack(spacing: 8) {
                            AvatarView(url: post.author.avatar, size: 20)
                            Text("@\(post.author.handle)")
                                .font(.inter(12))
                                .foregroundStyle(Color.nbTextSecondary)
                            Spacer()
                        }
                    }
                    .padding(12)
                }
            }
            .buttonStyle(.plain)

            // Action bar — same layout as GalleryCardView
            HStack(spacing: 20) {
                Button {
                    store.openPost(uri: post.uri, post: post, column: navColumn)
                } label: {
                    Label(nbCompactCount(post.replyCount ?? 0), systemImage: "bubble.left")
                        .font(.inter(12))
                        .lineLimit(1)
                        .fixedSize()
                        .foregroundStyle(Color.nbTextSecondary)
                }
                .buttonStyle(.plain)

                Button { showRepostSheet = true } label: {
                    Label(nbCompactCount(repostCount), systemImage: "arrow.2.squarepath")
                        .font(.inter(12))
                        .lineLimit(1)
                        .fixedSize()
                        .foregroundStyle(isReposted ? Color.nbRepost : Color.nbTextSecondary)
                }
                .buttonStyle(.plain)
                    .accessibilityLabel(isReposted ? "Undo repost, \(repostCount) reposts" : "Repost, \(repostCount) reposts")

                Button { toggleLike() } label: {
                    Label(nbCompactCount(likeCount), systemImage: isLiked ? "heart.fill" : "heart")
                        .font(.inter(12))
                        .lineLimit(1)
                        .fixedSize()
                        .foregroundStyle(isLiked ? Color.nbAccentLegible : Color.nbTextSecondary)
                }
                .buttonStyle(.plain)
                    .accessibilityLabel(isLiked ? "Unlike, \(likeCount) likes" : "Like, \(likeCount) likes")

                Spacer()

                Button(action: onMarkRead) {
                    Image(systemName: isRead ? "checkmark.circle.fill" : "checkmark.circle")
                        .font(.inter(12))
                        .foregroundStyle(Color.nbTextSecondary)
                }
                .buttonStyle(.plain)
                .disabled(isRead)
                .accessibilityLabel(isRead ? "Read" : "Mark as read")
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 10)
        }
        .background(Color.nbWhite)
        .nbBorder()
        .nbShadow()
        .onAppear {
            isLiked = ATProtocolClient.shared.likes.isOn(post.uri, loaded: post.viewer?.like)
            likeURI = ATProtocolClient.shared.likes.record(post.uri, loaded: post.viewer?.like)
            repostURI = ATProtocolClient.shared.reposts.record(post.uri, loaded: post.viewer?.repost)
            likeCount = ATProtocolClient.shared.likes.count(post.uri, loaded: post.viewer?.like,
                                                      base: post.likeCount ?? 0)
            isReposted = ATProtocolClient.shared.reposts.isOn(post.uri, loaded: post.viewer?.repost)
            repostCount = ATProtocolClient.shared.reposts.count(post.uri, loaded: post.viewer?.repost,
                                                          base: post.repostCount ?? 0)
        }
        .confirmationDialog("Repost Options", isPresented: $showRepostSheet) {
            Button(isReposted ? "Undo Repost" : "Repost") { toggleRepost() }
            Button("Quote Post") {
                store.composeQuote = post
                store.showComposeSheet = true
            }
            Button("Cancel", role: .cancel) {}
        }
    }

    private func toggleLike() {
        guard let did = auth.session?.did else { return }
        let wasLiked = isLiked; let prevCount = likeCount
        Haptics.medium()
        isLiked.toggle(); likeCount += isLiked ? 1 : -1
        Task {
            do {
                likeURI = try await ATProtocolClient.shared.setLiked(!wasLiked, post: post, recordURI: likeURI, did: did)
            } catch { isLiked = wasLiked; likeCount = prevCount
                store.showActionError(wasLiked ? "Couldn't remove like." : "Couldn't like post.") }
        }
    }

    private func toggleRepost() {
        guard let did = auth.session?.did else { return }
        let wasReposted = isReposted; let prevCount = repostCount
        Haptics.light()
        isReposted.toggle(); repostCount += isReposted ? 1 : -1
        Task {
            do {
                repostURI = try await ATProtocolClient.shared.setReposted(!wasReposted, post: post, recordURI: repostURI, did: did)
            } catch { isReposted = wasReposted; repostCount = prevCount
                store.showActionError(wasReposted ? "Couldn't undo repost." : "Couldn't repost.") }
        }
    }
}

// MARK: - Article Reader Sheet

struct ArticleReaderSheet: View {
    let card: ExternalCard
    var post: PostView? = nil
    @Environment(\.dismiss) private var dismiss
    @Environment(AppStore.self) private var store
    @Environment(AuthManager.self) private var auth
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    @State private var mode: ReadMode = .reader
    @State private var readableProgress: String? = nil

    enum ReadMode: String, CaseIterable {
        case reader = "Readable"
        case direct = "Original"
        case archive = "Archive"
    }

    private var host: String {
        let h = URL(string: card.uri)?.host?.lowercased() ?? "Article"
        return h.hasPrefix("www.") ? String(h.dropFirst(4)) : h
    }

    var archiveURL: URL? {
        URL(string: "https://archive.ph/?url=\(card.uri.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "")")
    }

    var body: some View {
        if let post, horizontalSizeClass == .regular, verticalSizeClass == .regular {
            articleWithDiscussion(post)
        } else {
            articleStack
        }
    }

    /// Open iPhone Duo (§10.12): the article on one page, the post's Bluesky conversation
    /// on the other — read the piece, then what people make of it, without switching.
    /// In book pose the system puts the divider on the fold.
    @ViewBuilder
    private func articleWithDiscussion(_ post: PostView) -> some View {
        let discussion = NavigationStack(path: Bindable(store).companionPath) {
            ThreadView(uri: post.uri, initialPost: post)
                .withAppDestinations(myDid: auth.session?.did ?? "")
                .environment(\.nbIsPushed, true)   // the article side owns Close
        }
        .environment(\.navColumn, .companion)
        .onAppear { store.companionPath = NavigationPath() }

        if #available(iOS 27.1, *) {
            ArrangementView {
                articleStack
                    .splitArrangementLayoutRatio(minHorizontal: 0.4, idealHorizontal: 0.5,
                                                 minVertical: 0.4, idealVertical: 0.5)
            } secondary: {
                discussion
            }
            // Both axes: horizontal-only drops the discussion when rotated (§10.3).
            .arrangementViewStyle(.split)
        } else {
            HStack(spacing: 0) { articleStack; Divider(); discussion }
        }
    }

    private var articleStack: some View {
        NavigationStack {
            VStack(spacing: 0) {
                // Readable / Original / Archive: a system segmented picker (§12.4). Was a
                // square neubrutalist toggle in caps, left over from before Editorial Native.
                Picker("View", selection: Binding(get: { mode }, set: { mode = $0; readableProgress = nil })) {
                    ForEach(ReadMode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, 16)
                .padding(.vertical, 8)
                .frame(maxWidth: 520)

                if mode == .reader, let progress = readableProgress {
                    HStack(spacing: 8) {
                        ProgressView().controlSize(.small)
                        Text(progress)
                            .font(.inter(12))
                            .foregroundStyle(Color.nbTextSecondary)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
                }

                // WebView
                if let directURL = URL(string: card.uri) {
                    switch mode {
                    case .direct:
                        ArticleWebView(url: directURL, mode: .direct, onProgress: nil)
                    case .reader:
                        ArticleWebView(url: directURL, mode: .reader, card: card) { status in
                            readableProgress = status
                        }
                    case .archive:
                        if let url = archiveURL {
                            ArticleWebView(url: url, mode: .direct, onProgress: nil)
                        }
                    }
                }
            }
            // The page runs to the bottom edge (a black strip sat under it, device 2026-11-28).
            .ignoresSafeArea(.container, edges: .bottom)
            .background(Color.nbBackground.ignoresSafeArea())
            .nbNavBar(
                title: host,   // lowercase, as a site name is written (was "Share.newsbreak.com")
                leading: { NBBackButton() },
                trailing: {
                    Button {
                        guard let url = URL(string: card.uri) else { return }
                        // Present UIActivityViewController via UIKit so it gets the full
                        // system share sheet (including "Open in Safari" action).
                        // SwiftUI's ShareLink and .sheet-wrapped UIActivityViewController
                        // both omit Safari when presented inside an existing sheet.
                        guard let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene,
                              let root = scene.keyWindow?.rootViewController else { return }
                        var top = root
                        while let presented = top.presentedViewController { top = presented }
                        let avc = UIActivityViewController(activityItems: [url], applicationActivities: [OpenInSafariActivity()])
                        avc.popoverPresentationController?.sourceView = top.view
                        avc.popoverPresentationController?.sourceRect = CGRect(x: top.view.bounds.midX, y: 40, width: 0, height: 0)
                        top.present(avc, animated: true)
                    } label: {
                        Label("Share", systemImage: "square.and.arrow.up")
                    }
                }
            )
        }
    }
}

// MARK: - Open in Safari custom activity
// The system's built-in "Open in Safari" action is suppressed when the share sheet
// is presented from within a WKWebView context. A custom UIActivity guarantees the
// option is always visible in the share sheet's app/actions row.

private final class OpenInSafariActivity: UIActivity {
    private var url: URL?

    override var activityTitle: String? { "Open in Safari" }
    override var activityImage: UIImage? { UIImage(systemName: "safari") }
    override var activityType: UIActivity.ActivityType? { .init("com.bskydreams.openInSafari") }

    override func canPerform(withActivityItems activityItems: [Any]) -> Bool {
        activityItems.contains { $0 is URL }
    }

    override func prepare(withActivityItems activityItems: [Any]) {
        url = activityItems.first { $0 is URL } as? URL
    }

    override func perform() {
        if let url { UIApplication.shared.open(url) }
        activityDidFinish(true)
    }
}

// MARK: - ArticleWebView with Readable mode support

struct ArticleWebView: UIViewRepresentable {
    let url: URL
    let mode: ArticleReaderSheet.ReadMode
    var card: ExternalCard? = nil
    let onProgress: ((String?) -> Void)?

    func makeCoordinator() -> Coordinator {
        Coordinator(url: url, isReaderMode: mode == .reader, card: card, onProgress: onProgress)
    }

    func makeUIView(context: Context) -> WKWebView {
        let webView = WKWebView(frame: .zero)
        // Transparent, over the app's paper: no white or black flash before the page draws.
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.navigationDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        context.coordinator.mainWebView = webView
        context.coordinator.startLoad()
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    // MARK: - Coordinator

    final class Coordinator: NSObject, WKNavigationDelegate {
        let url: URL
        let isReaderMode: Bool
        let card: ExternalCard?
        let onProgress: ((String?) -> Void)?
        weak var mainWebView: WKWebView?
        // Keep extractor alive until JS finishes
        private var extractorWebView: WKWebView?
        /// True while the main view shows OUR rebuilt Readable HTML. That HTML is the
        /// article's own markup (inline handlers and all), so it renders with
        /// JavaScript OFF; tapping a link out of it restores normal browsing.
        private var renderingExtractedHTML = false

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     preferences: WKWebpagePreferences,
                     decisionHandler: @escaping @MainActor (WKNavigationActionPolicy, WKWebpagePreferences) -> Void) {
            if webView === mainWebView {
                if navigationAction.navigationType == .linkActivated { renderingExtractedHTML = false }
                preferences.allowsContentJavaScript = !renderingExtractedHTML
            }
            decisionHandler(.allow, preferences)
        }

        init(url: URL, isReaderMode: Bool, card: ExternalCard?, onProgress: ((String?) -> Void)?) {
            self.url = url
            self.isReaderMode = isReaderMode
            self.card = card
            self.onProgress = onProgress
        }

        func startLoad() {
            if isReaderMode {
                fetchAndExtract()
            } else {
                mainWebView?.load(URLRequest(url: url))
            }
        }

        // MARK: Readable fetch: native URLSession (no CORS on iOS)

        private func fetchAndExtract() {
            Task {
                await MainActor.run { onProgress?("Fetching article…") }
                do {
                    var req = URLRequest(url: url, timeoutInterval: 20)
                    req.setValue(
                        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
                        forHTTPHeaderField: "User-Agent"
                    )
                    let (data, _) = try await URLSession.shared.data(for: req)
                    let html = String(data: data, encoding: .utf8)
                               ?? String(data: data, encoding: .isoLatin1)
                               ?? ""
                    await MainActor.run { onProgress?("Extracting content…") }
                    // Strip external resources on a background thread — running 16 regex passes
                    // on large HTML (often 100–500 KB) on the main thread causes UI freezes.
                    let stripped = await Task.detached(priority: .userInitiated) { [self] in
                        self.stripExternalResources(html)
                    }.value
                    await MainActor.run { [self] in self.loadExtractor(stripped) }
                } catch {
                    // Fallback: load directly
                    await MainActor.run { [self] in
                        self.onProgress?(nil)
                        self.mainWebView?.load(URLRequest(url: self.url))
                    }
                }
            }
        }

        // Create the off-screen extractor WKWebView and load the pre-stripped HTML.
        // Must run on MainActor because WKWebView requires the main thread.
        @MainActor
        private func loadExtractor(_ strippedHTML: String) {
            let extractor = WKWebView(frame: CGRect(x: 0, y: 0, width: 390, height: 844))
            extractor.navigationDelegate = self
            extractorWebView = extractor
            extractor.loadHTMLString(strippedHTML, baseURL: url)
        }

        /// Removes all tags that would trigger network requests from the HTML string.
        /// Keeps the document structure intact so CSS selectors and JS still work.
        /// `nonisolated` so it can be called from Task.detached without a MainActor hop.
        nonisolated private func stripExternalResources(_ html: String) -> String {
            let patterns: [(String, String)] = [
                ("<script[^>]*>[\\s\\S]*?</script>", ""),   // script blocks
                ("<script[^>]*/?>", ""),                     // self-closing scripts
                ("<link[^>]*/?>", ""),                       // <link> (stylesheets, preload, prefetch)
                ("<link[^>]*>", ""),
                ("<iframe[^>]*>[\\s\\S]*?</iframe>", ""),   // iframes
                ("<iframe[^>]*/?>", ""),
                ("<video[^>]*>[\\s\\S]*?</video>", ""),     // video
                ("<video[^>]*/?>", ""),
                ("<audio[^>]*>[\\s\\S]*?</audio>", ""),     // audio
                ("<audio[^>]*/?>", ""),
                ("<style[^>]*>[\\s\\S]*?</style>", ""),     // inline style blocks
            ]
            // Images stay (articles had none at all), but can't load in the extractor:
            // their addresses move to data-bd-* and come back in the rendered page.
            var result = html
            if let imgTag = try? NSRegularExpression(pattern: "<(img|source)\\b[^>]*>", options: [.caseInsensitive]) {
                let ns = result as NSString
                var out = ""
                var last = 0
                for m in imgTag.matches(in: result, range: NSRange(location: 0, length: ns.length)) {
                    out += ns.substring(with: NSRange(location: last, length: m.range.location - last))
                    var tag = ns.substring(with: m.range)
                    for attr in ["srcset", "src"] {
                        tag = tag.replacingOccurrences(of: " \(attr)=", with: " data-bd-\(attr)=",
                                                       options: .caseInsensitive)
                    }
                    out += tag
                    last = m.range.location + m.range.length
                }
                out += ns.substring(from: last)
                result = out
            }
            for (pattern, replacement) in patterns {
                guard let regex = try? NSRegularExpression(
                    pattern: pattern,
                    options: [.caseInsensitive, .dotMatchesLineSeparators]
                ) else { continue }
                let range = NSRange(result.startIndex..., in: result)
                result = regex.stringByReplacingMatches(in: result, range: range, withTemplate: replacement)
            }
            return result
        }

        /// Mozilla's Readability (the engine behind Firefox Reader View; Apache 2.0), bundled
        /// from the web app's copy. The old extractor took the first matching container,
        /// which brought bylines, Follow buttons and a repeated headline with it.
        private static let readabilitySource: String? = {
            guard let url = Bundle.main.url(forResource: "Readability", withExtension: "txt") else { return nil }
            return try? String(contentsOf: url, encoding: .utf8)
        }()

        // After extractor finishes loading, run JS to pull out article content
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            guard webView === extractorWebView else { return }

            let runner = """
            (function() {
                var out = null;
                try {
                    if (typeof Readability !== 'undefined') {
                        var r = new Readability(document.cloneNode(true), { charThreshold: 300 }).parse();
                        if (r && r.content && r.textContent && r.textContent.trim().length > 300) out = r;
                    }
                } catch (e) {}
                if (!out) {
                    var candidates = ['article','[role="main"]','main','.post-content','.entry-content',
                        '.article-content','.article-body','.story-body','.post-body','.articleBody',
                        '#article-body','#article-content','#main-content','.main-content','#content'];
                    var content = '';
                    for (var i = 0; i < candidates.length; i++) {
                        var el = document.querySelector(candidates[i]);
                        if (el && el.innerText.trim().length > 200) {
                            var clone = el.cloneNode(true);
                            clone.querySelectorAll('nav, header, footer, aside, script, style, iframe, object, embed, ' +
                                '.ad, .ads, .advertisement, [class*="share"], [class*="social"], [class*="follow"], ' +
                                '[class*="related"], [class*="newsletter"], [class*="subscribe"], .comments, #comments, ' +
                                'svg').forEach(function(j) { j.remove(); });
                            content = clone.innerHTML;
                            break;
                        }
                    }
                    out = { title: document.title || '', content: content };
                }
                var d = document.createElement('div');
                d.innerHTML = out.content || '';
                var t = (out.title || '').trim().toLowerCase();
                // A heading that repeats the title (the reader prints the title once, above).
                var hs = d.querySelectorAll('h1, h2');
                for (var k = 0; k < Math.min(hs.length, 2); k++) {
                    var ht = hs[k].textContent.trim().toLowerCase();
                    if (ht && (ht === t || t.indexOf(ht) === 0)) hs[k].remove();
                }
                // Images come back: the addresses moved aside so the extractor couldn't load them.
                d.querySelectorAll('[data-bd-src]').forEach(function(e) {
                    e.setAttribute('src', e.getAttribute('data-bd-src')); e.removeAttribute('data-bd-src'); });
                d.querySelectorAll('[data-bd-srcset]').forEach(function(e) {
                    e.setAttribute('srcset', e.getAttribute('data-bd-srcset')); e.removeAttribute('data-bd-srcset'); });
                d.querySelectorAll('img').forEach(function(e) {
                    if (!e.getAttribute('src')) {
                        var lazy = e.getAttribute('data-src') || e.getAttribute('data-lazy-src') || e.getAttribute('data-original');
                        if (lazy) e.setAttribute('src', lazy); else e.remove();
                    }
                    e.removeAttribute('width'); e.removeAttribute('height'); e.removeAttribute('style');
                    e.setAttribute('loading', 'lazy');
                });
                // Leftover page furniture that survives extraction.
                d.querySelectorAll('p, li, a, span, div').forEach(function(p) {
                    if (p.children.length > 1) return;
                    var tx = p.textContent.trim();
                    if (/^(follow|share|share this|subscribe|sign up|advertisement|read more|skip to content|comments?)$/i.test(tx)) p.remove();
                });
                d.querySelectorAll('[style]').forEach(function(e) { e.removeAttribute('style'); });
                return JSON.stringify({ title: out.title || '', byline: out.byline || '', site: out.siteName || '',
                                        published: out.publishedTime || '', content: d.innerHTML });
            })();
            """
            let js = (Self.readabilitySource.map { $0 + "\n" } ?? "") + runner

            webView.evaluateJavaScript(js) { [weak self] result, error in
                guard let self else { return }
                var info: [String: String] = [:]
                if let jsonStr = result as? String,
                   let data = jsonStr.data(using: .utf8),
                   let json = try? JSONSerialization.jsonObject(with: data) as? [String: String] {
                    info = json
                }
                let content = info["content"] ?? ""
                guard content.count > 200 else {
                    // Nothing readable came out: show the page itself rather than an empty reader.
                    DispatchQueue.main.async { self.onProgress?(nil) }
                    self.mainWebView?.load(URLRequest(url: self.url))
                    self.extractorWebView = nil
                    return
                }
                let title = (info["title"] ?? "").isEmpty ? (self.card?.title ?? "") : (info["title"] ?? "")
                let styledHTML = self.buildReaderHTML(title: title, byline: info["byline"] ?? "",
                                                      site: info["site"] ?? "", published: info["published"] ?? "",
                                                      content: content)
                DispatchQueue.main.async { self.onProgress?("Laying it out…") }
                self.renderingExtractedHTML = true
                self.mainWebView?.loadHTMLString(styledHTML, baseURL: self.url)
                self.extractorWebView = nil
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.onProgress?(nil) }
            }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            if webView === extractorWebView {
                onProgress?(nil)
                mainWebView?.load(URLRequest(url: url))
                extractorWebView = nil
            }
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if webView === extractorWebView {
                onProgress?(nil)
                mainWebView?.load(URLRequest(url: url))
                extractorWebView = nil
            }
        }

        // MARK: Reader page (iOS-DESIGN §11.1, §3.3)

        /// The app's own colours, resolved for light and dark, so the article sits on the
        /// same paper as everything else (it was hard-coded white / #1C1C1E with a fixed
        /// #0047FF link colour and neubrutalist black rules).
        private static func hex(_ color: Color, dark: Bool) -> String {
            let c = UIColor(color).resolvedColor(with: UITraitCollection(userInterfaceStyle: dark ? .dark : .light))
            var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
            c.getRed(&r, green: &g, blue: &b, alpha: &a)
            return String(format: "#%02X%02X%02X", Int(r * 255), Int(g * 255), Int(b * 255))
        }

        private func esc(_ s: String) -> String {
            s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
             .replacingOccurrences(of: ">", with: "&gt;").replacingOccurrences(of: "\"", with: "&quot;")
        }

        private func buildReaderHTML(title: String, byline: String, site: String, published: String,
                                     content: String) -> String {
            let serif = (UserDefaults.standard.string(forKey: "reading_typeface") ?? "serif") == "serif"
            let bodyFace = serif ? "ui-serif, 'New York', Georgia, serif" : "-apple-system, system-ui, sans-serif"
            func pal(_ dark: Bool) -> [String: String] {
                ["paper": Self.hex(.nbBackground, dark: dark), "ink": Self.hex(.nbBlack, dark: dark),
                 "muted": Self.hex(.nbTextSecondary, dark: dark), "faint": Self.hex(.nbTextTertiary, dark: dark),
                 "accent": Self.hex(.nbAccentLegible, dark: dark), "rule": Self.hex(.nbBorder, dark: dark),
                 "card": Self.hex(.nbWhite, dark: dark)]
            }
            let l = pal(false), d = pal(true)
            let host: String = {
                let h = url.host?.lowercased() ?? ""
                return h.hasPrefix("www.") ? String(h.dropFirst(4)) : h
            }()
            let kicker = site.isEmpty ? host : site
            var dateText = ""
            if !published.isEmpty {
                let iso = ISO8601DateFormatter()
                iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
                let date = iso.date(from: published) ?? ISO8601DateFormatter().date(from: published)
                if let date { dateText = date.formatted(date: .long, time: .omitted) }
            }
            let meta = [byline.trimmingCharacters(in: .whitespacesAndNewlines), dateText]
                .filter { !$0.isEmpty }.map(esc).joined(separator: " · ")
            // A lead picture from the link card when the article brought none of its own.
            let lead = (!content.lowercased().contains("<img") && card?.thumb != nil)
                ? "<img class=\"lead\" src=\"\(esc(card?.thumb ?? ""))\" alt=\"\">" : ""
            return """
            <!DOCTYPE html>
            <html>
            <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <meta charset="UTF-8">
            <meta name="color-scheme" content="light dark">
            <style>
            :root { --paper: \(l["paper"]!); --ink: \(l["ink"]!); --muted: \(l["muted"]!); --faint: \(l["faint"]!);
                    --accent: \(l["accent"]!); --rule: \(l["rule"]!); --card: \(l["card"]!); }
            @media (prefers-color-scheme: dark) {
              :root { --paper: \(d["paper"]!); --ink: \(d["ink"]!); --muted: \(d["muted"]!); --faint: \(d["faint"]!);
                      --accent: \(d["accent"]!); --rule: \(d["rule"]!); --card: \(d["card"]!); }
            }
            * { box-sizing: border-box; -webkit-text-size-adjust: 100%; }
            html { background: var(--paper); }
            body { font: 19px/1.62 \(bodyFace); color: var(--ink); background: var(--paper);
                   max-width: 660px; margin: 0 auto; padding: 18px 22px 96px;
                   overflow-wrap: break-word; -webkit-hyphens: auto; hyphens: auto; }
            .kicker { font: 700 11px/1.3 -apple-system, system-ui, sans-serif; letter-spacing: 0.12em;
                      text-transform: uppercase; color: var(--accent); margin: 6px 0 10px; }
            h1.title { font: 700 30px/1.18 \(bodyFace); letter-spacing: -0.01em; margin: 0 0 10px; }
            .meta { font: 14px/1.4 -apple-system, system-ui, sans-serif; color: var(--muted); margin: 0 0 22px; }
            .rule { height: 1px; background: var(--rule); margin: 0 0 24px; }
            h1, h2, h3, h4, h5 { font-family: \(bodyFace); line-height: 1.25; margin: 30px 0 10px; }
            h2 { font-size: 24px; } h3 { font-size: 21px; } h4, h5 { font-size: 19px; }
            p, ul, ol, dl { margin: 0 0 18px; }
            li { margin-bottom: 6px; } ul, ol { padding-left: 24px; }
            a { color: var(--accent); text-decoration: underline; text-decoration-thickness: 1px;
                text-underline-offset: 3px; }
            img, video, picture { display: block; max-width: 100%; height: auto; margin: 22px auto;
                                  border-radius: 14px; }
            img.lead { margin-top: 0; }
            figure { margin: 24px 0; } figure img { margin-bottom: 8px; }
            figcaption, .caption { font: 14px/1.45 -apple-system, system-ui, sans-serif; color: var(--muted); }
            blockquote { margin: 24px 0; padding: 2px 0 2px 18px; border-left: 3px solid var(--accent);
                         color: var(--muted); font-style: italic; }
            hr { border: 0; height: 1px; background: var(--rule); margin: 28px 0; }
            code { font: 0.88em ui-monospace, Menlo, monospace; background: var(--card); padding: 2px 5px;
                   border-radius: 5px; }
            pre { font: 0.85em/1.5 ui-monospace, Menlo, monospace; background: var(--card); padding: 14px;
                  border-radius: 10px; overflow-x: auto; }
            table { border-collapse: collapse; width: 100%; margin: 22px 0; font-size: 16px; display: block;
                    overflow-x: auto; }
            th, td { border-bottom: 1px solid var(--rule); padding: 8px 10px; text-align: left; }
            nav, aside, footer, form, button, input, select, [hidden] { display: none !important; }
            </style>
            </head>
            <body>
            <div class="kicker">\(esc(kicker))</div>
            \(title.isEmpty ? "" : "<h1 class=\"title\">\(esc(title))</h1>")
            \(meta.isEmpty ? "" : "<div class=\"meta\">\(meta)</div>")
            <div class="rule"></div>
            \(lead)
            \(content)
            </body>
            </html>
            """
        }
    }
}
