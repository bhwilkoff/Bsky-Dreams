import SwiftUI
import SwiftData

struct GalleryView: View {
    @Environment(\.navColumn) private var navColumn
    @State private var mastheadVisible = true   // bar title shows only once it scrolls away (§13.11)
    private let discoverURI   = "at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot"
    private let followPicsURI = "at://did:plc:vpkhqolt662uhesyj6nxm7ys/app.bsky.feed.generator/followpics"
    private let artTrendURI   = "at://did:plc:y7crv2yh74s7qhmtx3mvbgv5/app.bsky.feed.generator/art-new"

    @Environment(AppStore.self) private var store
    @Environment(AuthManager.self) private var auth
    @Environment(\.modelContext) private var modelContext
    @State private var seenURISet: Set<String> = []
    /// URIs marked seen this session. A reference type on purpose: cards insert into
    /// it without invalidating every card (the value-type snapshot never learned of
    /// inserts, so a card scrolled back into view inserted a duplicate SeenPost).
    @State private var markedSeen = SeenURIBox()

    @State private var posts: [FeedItem] = []
    @State private var timelineCursor: String?
    @State private var discoverCursor: String?
    @State private var followPicsCursor: String?
    @State private var artTrendCursor: String?
    @State private var isLoading = false
    @State private var hasLoaded = false
    @State private var errorMessage: String?
    @State private var galleryWidth: CGFloat = 0

    var body: some View {
        Group {
            if (isLoading || !hasLoaded) && posts.isEmpty {
                ProgressView("Loading gallery...")
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if let err = errorMessage, posts.isEmpty {
                VStack {
                    NBErrorBanner(message: err, retry: { Task { await load() } })
                    Spacer()
                }
                .padding(.top, 8)
            } else if posts.isEmpty {
                NBEmptyState(
                    icon: "photo.on.rectangle",
                    title: "No photos yet",
                    message: "Pictures from your feeds will show up here."
                )
            } else {
                cardFeed
            }
        }
        .nbOfflineBanner()
        .nbNavBar(title: mastheadVisible ? "" : "Gallery", leading: { NBHamburger() })
        .task {
            if seenURISet.isEmpty {
                let descriptor = FetchDescriptor<SeenPost>()
                seenURISet = Set((try? modelContext.fetch(descriptor))?.map { $0.uri } ?? [])
            }
            if !hasLoaded {
                if restoreSnapshot() { hasLoaded = true } else { await load() }
            }
        }
        .onChange(of: posts.count) { _, _ in saveSnapshot() }
        .onDisappear { saveSnapshot() }
    }

    // MARK: Where you were (§1.8)

    private struct Snapshot {
        var posts: [FeedItem]
        var timelineCursor, discoverCursor, followPicsCursor, artTrendCursor: String?
    }
    private var memoryKey: String { "gallery.\(navColumn.memoryKey)" }

    private func saveSnapshot() {
        guard !posts.isEmpty else { return }
        ViewMemory.shared.save(Snapshot(posts: posts, timelineCursor: timelineCursor,
                                        discoverCursor: discoverCursor,
                                        followPicsCursor: followPicsCursor,
                                        artTrendCursor: artTrendCursor), for: memoryKey)
    }

    private func restoreSnapshot() -> Bool {
        guard let snap = ViewMemory.shared.restore(Snapshot.self, for: memoryKey),
              !snap.posts.isEmpty else { return false }
        posts = snap.posts
        timelineCursor = snap.timelineCursor
        discoverCursor = snap.discoverCursor
        followPicsCursor = snap.followPicsCursor
        artTrendCursor = snap.artTrendCursor
        return true
    }

    // MARK: - Card Feed

    private var cardFeed: some View {
        ScrollViewReader { proxy in
        ScrollView {
            Color.clear.frame(height: 0).id("gallery-top")
            NBMasthead(kicker: "Gallery", headline: "Pictures worth a look",
                       deck: "Images from your feeds, shown whole.",
                       onVisibleChange: { mastheadVisible = $0 })
                .padding(.bottom, 6)
            // One column on a phone; two once the column itself is wide (open iPhone Duo
            // landscape, a Pro Max on its side) — keyed on measured width, not device.
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 0, alignment: .top),
                                     count: galleryWidth >= 600 ? 2 : 1),
                      spacing: 0) {
                ForEach(posts.filter { !store.hides($0.post.author) }) { item in
                    GalleryCardView(post: item.post, seenURIs: seenURISet, markedSeen: markedSeen)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .onAppear {
                            if item.id == posts.last?.id {
                                Task { await load(loadMore: true) }
                            }
                        }
                }
                if isLoading && !posts.isEmpty {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                        .padding()
                }
            }
            .scrollTargetLayout()
        }
        .nbRemembersScroll(memoryKey, ready: !posts.isEmpty)
        .scrollIndicators(.hidden)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { galleryWidth = $0 }
        .refreshable {
            posts = []
            timelineCursor = nil
            discoverCursor = nil
            await load()
        }
        }
    }

    // MARK: - Helpers

    private func firstImage(_ post: PostView) -> EmbedImage? {
        if case .images(let imgs) = post.embed { return imgs.images.first }
        if case .recordWithMedia(let rwm) = post.embed,
           case .images(let imgs) = rwm.media { return imgs.images.first }
        return nil
    }

    private func hasImages(_ post: PostView) -> Bool { firstImage(post) != nil }

    // MARK: - Data Loading

    /// `attempt` bounds the auto-advance below.
    private func load(loadMore: Bool = false, attempt: Int = 0) async {
        guard !isLoading else { return }
        isLoading = true
        errorMessage = nil
        defer {
            isLoading = false
            hasLoaded = true
        }

        do {
            // Fetch home timeline, discover, follow-pics, and trending art in parallel
            async let homeResult = ATProtocolClient.shared.getTimeline(
                limit: 50, cursor: loadMore ? timelineCursor : nil
            )
            async let discoverResult = try? store.discoveryFeed(
                uri: discoverURI, limit: 30, cursor: loadMore ? discoverCursor : nil
            )
            async let picsResult = try? store.discoveryFeed(
                uri: followPicsURI, limit: 30, cursor: loadMore ? followPicsCursor : nil
            )
            async let artResult = try? store.discoveryFeed(
                uri: artTrendURI, limit: 20, cursor: loadMore ? artTrendCursor : nil
            )

            let home = try await homeResult
            let discover = await discoverResult
            let pics = await picsResult
            let art = await artResult

            timelineCursor = home.cursor
            if let discover { discoverCursor = discover.cursor }
            if let pics { followPicsCursor = pics.cursor }
            if let art { artTrendCursor = art.cursor }

            let combined = home.feed + (discover?.feed ?? []) + (pics?.feed ?? []) + (art?.feed ?? [])
            let all = await store.gateDiscovery(
                combined.filter { hasImages($0.post) && !$0.post.isAdultContent && $0.post.isEnglish },
                did: auth.session?.did).items

            if loadMore {
                let existingUris = Set(posts.map { $0.post.uri })
                let fresh = all.filter { !existingUris.contains($0.post.uri) }
                posts.append(contentsOf: fresh)
                // A page that filters down to nothing leaves the same last card on screen,
                // so its onAppear never fires again — paging stalled. Advance (bounded).
                if fresh.isEmpty, timelineCursor != nil, attempt < 3 {
                    isLoading = false
                    await load(loadMore: true, attempt: attempt + 1)
                    return
                }
            } else {
                var seen = Set<String>()
                posts = all.filter { seen.insert($0.post.uri).inserted }
            }
        } catch {
            Haptics.error()
            errorMessage = error.localizedDescription
        }
    }
}

// MARK: - Gallery Card

final class SeenURIBox { var uris = Set<String>() }

struct GalleryCardView: View {
    let post: PostView
    let seenURIs: Set<String>
    let markedSeen: SeenURIBox

    @Environment(AuthManager.self) private var auth
    @Environment(AppStore.self) private var store
    @Environment(\.navColumn) private var navColumn
    @Environment(\.modelContext) private var modelContext
    @State private var isLiked: Bool = false
    @State private var likeURI: String?
    @State private var repostURI: String?
    @State private var likeCount: Int = 0
    @State private var isReposted: Bool = false
    @State private var repostCount: Int = 0
    @State private var showRepostSheet = false
    @State private var lightboxPresentation: LightboxPresentation? = nil
    @Environment(\.nbColumnWidth) private var columnWidth

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Full-width image(s) — tap opens lightbox
            imageSection

            // Metadata — tap navigates to conversation
            VStack(alignment: .leading, spacing: 8) {
                // Author strip
                HStack(spacing: 8) {
                    AvatarView(url: post.author.avatar, size: 28)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(post.author.name)
                            .font(.inter(13, weight: .semibold))
                            .foregroundStyle(Color.nbBlack)
                            .lineLimit(1)
                        Text("@\(post.author.handle)")
                            .font(.inter(11))
                            .foregroundStyle(Color.nbTextSecondary)
                    }
                    Spacer()
                    Text(post.relativeTime)
                        .font(.inter(11))
                        .foregroundStyle(Color.nbTextTertiary)
                }

                // What they said about it (galleries used to drop the words entirely).
                if !post.record.text.isEmpty {
                    Text(post.record.text)
                        .nbReadingFont(15)
                        .foregroundStyle(Color.nbBlack)
                        .lineLimit(4)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }

                // Action row
                HStack(spacing: 20) {
                    // Reply count (no action — tap card to open conversation)
                    Label(nbCompactCount(post.replyCount ?? 0), systemImage: "bubble.left")
                        .font(.inter(12))
                        .lineLimit(1)
                        .fixedSize()
                        .foregroundStyle(Color.nbTextSecondary)

                    // Repost
                    Button { showRepostSheet = true } label: {
                        Label(nbCompactCount(repostCount), systemImage: "arrow.2.squarepath")
                            .font(.inter(12))
                            .lineLimit(1)
                            .fixedSize()
                            .foregroundStyle(isReposted ? Color.nbRepost : Color.nbTextSecondary)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(isReposted ? "Undo repost, \(repostCount) reposts" : "Repost, \(repostCount) reposts")

                    // Like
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
                }
            }
            .padding(12)
            .contentShape(Rectangle())
            .onTapGesture {
                store.openPost(uri: post.uri, post: post, column: navColumn)
            }
            .accessibilityAction(named: "Open conversation") {
                store.openPost(uri: post.uri, post: post, column: navColumn)
            }
        }
        .background(Color.nbWhite)
        .nbBorder()
        .nbShadow()
        .onAppear {
            syncState()
            markSeen()
        }
        .confirmationDialog("Repost Options", isPresented: $showRepostSheet) {
            Button(isReposted ? "Undo Repost" : "Repost") { toggleRepost() }
            Button("Cancel", role: .cancel) {}
        }
        .fullScreenCover(item: $lightboxPresentation) { pres in
            LightboxView(images: pres.images, startIndex: pres.startIndex)
        }
    }

    @ViewBuilder
    private var imageSection: some View {
        if case .images(let imgs) = post.embed {
            imageGrid(imgs.images)
        } else if case .recordWithMedia(let rwm) = post.embed,
                  case .images(let imgs) = rwm.media {
            imageGrid(imgs.images)
        }
    }

    /// The same media rules as every post (iOS-DESIGN §7.4): each picture at its own
    /// shape, Bluesky's arrangements for 2–4, ALT badges. A gallery is about the
    /// pictures, so they may take more of the column's height than in a feed. Before,
    /// grids decoded at 200pt (soft), three pictures left an empty fourth cell, and a
    /// single tall picture had no height limit.
    private func imageGrid(_ images: [EmbedImage]) -> some View {
        ImageGridView(images: Array(images.prefix(4)), heightShare: 0.8, framed: false)
            .frame(maxWidth: .infinity)   // a narrow (tall) picture sits centred
            .background(Color.nbBorder.opacity(0.12))
    }

    private func markSeen() {
        guard !seenURIs.contains(post.uri), markedSeen.uris.insert(post.uri).inserted else { return }
        modelContext.insert(SeenPost(uri: post.uri, likeCount: post.likeCount ?? 0, repostCount: post.repostCount ?? 0))
    }

    private func syncState() {
        isLiked = ATProtocolClient.shared.likes.isOn(post.uri, loaded: post.viewer?.like)
        likeURI = ATProtocolClient.shared.likes.record(post.uri, loaded: post.viewer?.like)
        repostURI = ATProtocolClient.shared.reposts.record(post.uri, loaded: post.viewer?.repost)
        likeCount = ATProtocolClient.shared.likes.count(post.uri, loaded: post.viewer?.like,
                                                      base: post.likeCount ?? 0)
        isReposted = ATProtocolClient.shared.reposts.isOn(post.uri, loaded: post.viewer?.repost)
        repostCount = ATProtocolClient.shared.reposts.count(post.uri, loaded: post.viewer?.repost,
                                                          base: post.repostCount ?? 0)
    }

    private func toggleLike() {
        guard let did = auth.session?.did else { return }
        let wasLiked = isLiked
        let prevCount = likeCount
        Haptics.medium()
        isLiked.toggle()
        likeCount += isLiked ? 1 : -1
        Task {
            do {
                likeURI = try await ATProtocolClient.shared.setLiked(!wasLiked, post: post, recordURI: likeURI, did: did)
            } catch {
                isLiked = wasLiked; likeCount = prevCount
                store.showActionError(wasLiked ? "Couldn't remove like." : "Couldn't like post.")
            }
        }
    }

    private func toggleRepost() {
        guard let did = auth.session?.did else { return }
        let wasReposted = isReposted
        let prevCount = repostCount
        Haptics.light()
        isReposted.toggle()
        repostCount += isReposted ? 1 : -1
        Task {
            do {
                repostURI = try await ATProtocolClient.shared.setReposted(!wasReposted, post: post, recordURI: repostURI, did: did)
            } catch {
                isReposted = wasReposted; repostCount = prevCount
                store.showActionError(wasReposted ? "Couldn't undo repost." : "Couldn't repost.")
            }
        }
    }
}

// MARK: - Lightbox presentation carrier
// Using fullScreenCover(item:) guarantees the images array is captured
// in the item itself, avoiding the stale-closure issue of isPresented + separate @State.
struct LightboxPresentation: Identifiable {
    let id = UUID()
    let images: [EmbedImage]
    let startIndex: Int
}
