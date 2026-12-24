import SwiftUI
import SwiftData

struct SearchView: View {
    var initialQuery: String = ""

    @Environment(AppStore.self) private var store
    @Environment(\.navColumn) private var navColumn
    @Environment(\.modelContext) private var modelContext
    @Environment(NetworkMonitor.self) private var network
    @Query(sort: \SavedSearch.createdAt) private var savedSearches: [SavedSearch]

    @State private var query: String = ""
    /// One height for every control in the search row (field, GO, save, filters) —
    /// they were 34/36/40pt with misaligned tops. Scales with Dynamic Type.
    /// Capped: uncapped at accessibility sizes the square buttons took ~55% of the row
    /// and squeezed the field to "Search Blue…" (device run, accessibility3).
    @ScaledMetric(relativeTo: .body) private var rawControlHeight: CGFloat = 40
    private var searchControlHeight: CGFloat { min(rawControlHeight, 52) }
    @State private var mode: AppStore.SearchMode = .posts
    @State private var posts: [PostView] = []
    @State private var actors: [ActorProfile] = []
    @State private var cursor: String?
    @State private var isLoading = false
    @State private var sort: String = "latest"
    @State private var showFilters = false
    @State private var showSaveChannelAlert = false
    @State private var newChannelName = ""
    @State private var errorMessage: String?
    /// The search that last ran, and its task: a newer choice replaces it.
    @State private var searched: SearchState.Request?
    @State private var searchTask: Task<Void, Never>?


    // Advanced filters
    @State private var filterAuthor = ""
    @State private var filterSince = ""
    @State private var filterUntil = ""
    @State private var filterLang = ""
    @AppStorage(PrefKeys.hideAdult) private var hideAdult = true
    /// The "Hide adult content" toggle, actually applied (it used to be decorative).
    private var visiblePosts: [PostView] { hideAdult ? posts.filter { !$0.isAdultContent } : posts }

    var body: some View {
        VStack(spacing: 0) {
            if network.isOffline { NBOfflineBanner() }
            if let errorMessage {
                NBErrorBanner(
                    message: errorMessage,
                    retry: { self.errorMessage = nil; performSearch() },
                    onDismiss: { self.errorMessage = nil }
                )
            }
            resultsList
        }
        .nbNavBar(title: "SEARCH", leading: { NBHamburger() })
        .toolbar {
            // Stream what you searched for: a topic or #hashtag, one post at a time (§11).
            if !query.trimmingCharacters(in: .whitespaces).isEmpty {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Stream This", systemImage: "play.rectangle") {
                        StreamSession.shared.play(.search(query.trimmingCharacters(in: .whitespaces)))
                    }
                }
            }
            // Keyboard dismiss button — shown above keyboard when TextField is focused
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") {
                    UIApplication.shared.sendAction(
                        #selector(UIResponder.resignFirstResponder),
                        to: nil, from: nil, for: nil
                    )
                }
                .font(.inter(15, weight: .semibold))
                .foregroundStyle(Color.nbBlack)
            }
        }
        .onAppear {
            if navColumn == .primary, store.pendingChannelQuery != nil {
                // handled below: a channel tap always runs its search
            } else if query.isEmpty, restoreSnapshot() {
                // Rebuilt (second column, More): back to the same search and results (§1.8).
                return
            }
            if !initialQuery.isEmpty {
                // Only the first time: onAppear fires again on coming Back from a post,
                // and re-searching then threw away the results and your place in them.
                guard query.isEmpty else { return }
                query = initialQuery
                performSearch()
            } else if navColumn == .primary, let q = store.pendingChannelQuery {
                query = q
                performSearch()
                store.pendingChannelQuery = nil
            }
        }
        .onChange(of: store.pendingChannelQuery) { _, newQuery in
            if navColumn == .primary, let q = newQuery {   // sidebar channels target the primary column
                query = q
                performSearch()
                store.pendingChannelQuery = nil
            }
        }
        .alert("Save Channel", isPresented: $showSaveChannelAlert) {
            TextField("Channel name", text: $newChannelName)
            Button("Save") { saveChannel() }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Save \"\(query)\" as a channel")
        }
    }

    private var savedChannelsRow: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(savedSearches) { channel in
                    Button {
                        query = channel.query
                        performSearch()
                    } label: {
                        HStack(spacing: 4) {
                            let active = query == channel.query
                            // On the lime of the active chip, fixed ink: nbBlack is near-white in dark.
                            Text("#")
                                .font(.syne(11, weight: .bold))
                                .foregroundStyle(active ? Color.nbLabel(on: .nbLime) : Color.nbLinkColor)
                            Text(channel.name)
                                .font(.inter(13, weight: .semibold))
                                .foregroundStyle(active ? Color.nbLabel(on: .nbLime) : Color.nbBlack)
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(query == channel.query ? Color.nbLime : Color.nbWhite)
                        .nbBorder()
                    }
                    .buttonStyle(.plain)
                    .contextMenu {
                        Button("Delete Channel", role: .destructive) {
                            modelContext.delete(channel)
                        }
                    }
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
        }
        .overlay(alignment: .bottom) { Divider().background(Color.nbBorder) }
    }

    private func saveChannel() {
        guard !newChannelName.isEmpty else { return }
        // Avoid duplicates
        guard !savedSearches.contains(where: { $0.query.lowercased() == query.lowercased() }) else { return }
        let channel = SavedSearch(name: newChannelName, query: query)
        modelContext.insert(channel)
        Haptics.success()
    }

    private var searchBar: some View {
        HStack(spacing: 8) {
            HStack {
                Image(systemName: "magnifyingglass")
                    .foregroundStyle(Color.nbTextTertiary)
                TextField("Search Bluesky", text: $query)
                    .font(.inter(15))
                    .submitLabel(.search)
                    .onSubmit { performSearch() }
                if !query.isEmpty {
                    Button {
                        searchTask?.cancel()
                        query = ""; posts = []; actors = []; cursor = nil
                        searched = nil; isLoading = false; errorMessage = nil
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .foregroundStyle(Color.nbTextTertiary)
                    }
                    .accessibilityLabel("Clear search")
                }
            }
            .padding(.horizontal, 12)
            .frame(height: searchControlHeight)
            // The system's search-field look (§12): a filled rounded field, no outline.
            .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 12, style: .continuous))

            Button(action: performSearch) {
                Text("Search")
                    .font(.headline)
                    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
                    .foregroundStyle(Color.nbLabel(on: .nbAccent))
                    .padding(.horizontal, 14)
                    .frame(minHeight: searchControlHeight)
                    .background(Color.nbAccent, in: Capsule())
            }
            .buttonStyle(.plain)

            if !query.isEmpty {
                Button {
                    newChannelName = query
                    showSaveChannelAlert = true
                } label: {
                    Image(systemName: "bookmark")
                        .foregroundStyle(Color.nbAccentLegible)
                        .frame(width: searchControlHeight, height: searchControlHeight)
                        .background(Color(.tertiarySystemFill), in: Circle())
                }
                .accessibilityLabel("Save as channel")
            }

            Button {
                Haptics.selection()
                showFilters.toggle()
            } label: {
                Image(systemName: "slider.horizontal.3")
                    .foregroundStyle(showFilters ? Color.nbLabel(on: .nbAccent) : Color.nbAccentLegible)
                    .frame(width: searchControlHeight, height: searchControlHeight)
                    .background(showFilters ? Color.nbAccent : Color(.tertiarySystemFill), in: Circle())
            }
            .accessibilityLabel(showFilters ? "Hide filters" : "Show filters")
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
    }

    private var resultsList: some View {
        ScrollViewReader { proxy in
        ScrollView {
            LazyVStack(spacing: 0) {
                Color.clear.frame(height: 0).id("search-top")

                // Search bar scrolls with results
                searchBar

                // Filters panel (when expanded)
                if showFilters { filtersPanel }

                // Posts / People, and Latest / Top: system segmented pickers (§12).
                HStack(spacing: 10) {
                    Picker("Search for", selection: Binding(
                        get: { mode },
                        set: { m in if mode != m { Haptics.selection(); mode = m; performSearch() } }
                    )) {
                        ForEach(AppStore.SearchMode.allCases, id: \.self) { m in
                            Text(m.rawValue).tag(m)
                        }
                    }
                    .pickerStyle(.segmented)
                    if mode == .posts {
                        Picker("Sort", selection: Binding(
                            get: { sort },
                            set: { v in if sort != v { Haptics.selection(); sort = v; performSearch() } }
                        )) {
                            Text("Latest").tag("latest")
                            Text("Top").tag("top")
                        }
                        .pickerStyle(.segmented)
                        .frame(maxWidth: 180)
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)

                switch SearchState.of(query: query, searched: searched, isLoading: isLoading,
                                      hasResults: !posts.isEmpty || !actors.isEmpty,
                                      hasError: errorMessage != nil) {
                case .loading:
                    ProgressView("Searching...")
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 40)
                case .prompt:
                    NBEmptyState(
                        icon: "magnifyingglass",
                        title: "Search Bluesky",
                        message: "Find posts and folks from all over Bluesky."
                    )
                    .padding(.top, 40)
                case .nothing:
                    NBEmptyState(
                        icon: "magnifyingglass",
                        title: "Nothing turned up",
                        message: "No \(mode == .posts ? "posts" : "people") found for \u{201C}\(query)\u{201D}."
                    )
                    .padding(.top, 40)
                case .failed:
                    EmptyView()   // the banner above says what happened and offers Retry
                case .results:
                    // Results
                    if mode == .posts {
                        ForEach(visiblePosts) { post in
                            PostCardView(post: post)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 7)
                                .onAppear {
                                    if post.uri == visiblePosts.last?.uri {
                                        Task { await searchMore() }
                                    }
                                }
                        }
                    } else {
                        ForEach(actors) { actor in
                            Button {
                                store.push(ProfileDestination(actor: actor.did), column: navColumn)
                            } label: {
                                ActorRowView(actor: actor)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(.horizontal, 12)
                                    .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            Divider().padding(.horizontal, 12)
                        }
                    }
                    if isLoading && (!posts.isEmpty || !actors.isEmpty) {
                        ProgressView().frame(maxWidth: .infinity).padding()
                    }
                }
            }
            .scrollTargetLayout()
            .nbReadableWidth()
        }
        .nbRemembersScroll("\(memoryKey).\(mode.rawValue).\(sort).\(query)",
                           ready: !posts.isEmpty || !actors.isEmpty)
        .onChange(of: posts.count) { _, _ in saveSnapshot() }
        .onChange(of: actors.count) { _, _ in saveSnapshot() }
        .scrollIndicators(.hidden)
        .scrollDismissesKeyboard(.interactively)
        .refreshable { performSearch() }
        }
    }

    private var filtersPanel: some View {
        VStack(spacing: 8) {
            Text("ADVANCED FILTERS")
                .font(.syne(10, weight: .bold))
                .tracking(2)
                .foregroundStyle(Color.nbTextTertiary)
                .frame(maxWidth: .infinity, alignment: .leading)

            NBTextField(placeholder: "handle.bsky.social", text: $filterAuthor, label: "Author")
                .textInputAutocapitalization(.never)
            HStack {
                NBTextField(placeholder: "YYYY-MM-DD", text: $filterSince, label: "Since")
                NBTextField(placeholder: "YYYY-MM-DD", text: $filterUntil, label: "Until")
            }
            NBTextField(placeholder: "en", text: $filterLang, label: "Language")

            // Hide adult content toggle
            Toggle(isOn: $hideAdult) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Hide adult content")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Color.nbBlack)
                    Text("Skips posts labeled explicit or adult.")
                        .font(.footnote)
                        .foregroundStyle(Color.nbTextSecondary)
                }
            }
            .tint(Color.nbAccent)
            .padding(10)
            .background(Color.nbWhite)
            .nbBorder()
        }
        .padding(12)
        .background(Color.nbBorder.opacity(0.2))
    }

    // MARK: Where you were (§1.8)

    private struct Snapshot {
        var query: String
        var mode: AppStore.SearchMode
        var sort: String
        var posts: [PostView]
        var actors: [ActorProfile]
        var cursor: String?
    }
    private var memoryKey: String {
        "search.\(navColumn.memoryKey)" + (initialQuery.isEmpty ? "" : ".\(initialQuery)")
    }

    private func saveSnapshot() {
        guard let searched, !posts.isEmpty || !actors.isEmpty else { return }
        ViewMemory.shared.save(Snapshot(query: searched.query, mode: mode, sort: sort, posts: posts,
                                        actors: actors, cursor: cursor), for: memoryKey)
    }

    private func restoreSnapshot() -> Bool {
        guard let snap = ViewMemory.shared.restore(Snapshot.self, for: memoryKey),
              !snap.posts.isEmpty || !snap.actors.isEmpty else { return false }
        query = snap.query; mode = snap.mode; sort = snap.sort
        searched = SearchState.Request(query: snap.query, mode: snap.mode.rawValue, sort: snap.sort)
        posts = snap.posts; actors = snap.actors; cursor = snap.cursor
        return true
    }

    private func performSearch() {
        guard !query.isEmpty else { return }
        searchTask?.cancel()
        posts = []
        actors = []
        cursor = nil
        errorMessage = nil
        let request = SearchState.Request(query: query, mode: mode.rawValue, sort: sort)
        searched = request
        isLoading = true
        searchTask = Task { await fetch(request, after: nil) }
    }

    private func searchMore() async {
        guard !isLoading, let cursor, let request = searched else { return }
        isLoading = true
        searchTask = Task { await fetch(request, after: cursor) }
    }

    /// Results count only while their query, mode, and sort are still the chosen ones.
    private func fetch(_ request: SearchState.Request, after: String?) async {
        let cleanQuery = request.query.hasPrefix("@") ? String(request.query.dropFirst()) : request.query
        let cleanAuthor = filterAuthor.hasPrefix("@") ? String(filterAuthor.dropFirst()) : filterAuthor
        func current() -> Bool { !Task.isCancelled && searched == request }
        do {
            if request.mode == AppStore.SearchMode.posts.rawValue {
                let result = try await ATProtocolClient.shared.searchPosts(
                    q: cleanQuery, sort: request.sort, cursor: after,
                    author: cleanAuthor.isEmpty ? nil : cleanAuthor,
                    since: filterSince.isEmpty ? nil : filterSince,
                    until: filterUntil.isEmpty ? nil : filterUntil,
                    lang: filterLang.isEmpty ? nil : filterLang.lowercased()
                )
                guard current() else { return }
                if after != nil {
                    let existingUris = Set(posts.map { $0.uri })
                    posts.append(contentsOf: result.posts.filter { !existingUris.contains($0.uri) })
                } else {
                    var seen = Set<String>()
                    posts = result.posts.filter { seen.insert($0.uri).inserted }
                }
                cursor = result.cursor
            } else {
                let result = try await ATProtocolClient.shared.searchActors(q: cleanQuery)
                guard current() else { return }
                actors = result.actors
            }
        } catch {
            guard current() else { return }
            Haptics.error()
            errorMessage = "Search failed. \(error.localizedDescription)"
        }
        isLoading = false
    }
}

// MARK: - Actor Row

struct ActorRowView: View {
    let actor: ActorProfile

    var body: some View {
        HStack(spacing: 12) {
            AvatarView(url: actor.avatar, size: 48)
            VStack(alignment: .leading, spacing: 3) {
                Text(actor.name)
                    .scaledSystemFont(15, weight: .semibold)
                Text("@\(actor.handle)")
                    .scaledSystemFont(13)
                    .foregroundStyle(Color.nbTextSecondary)
                if let desc = actor.description, !desc.isEmpty {
                    Text(desc)
                        .scaledSystemFont(12)
                        .foregroundStyle(Color.nbTextSecondary)
                        .lineLimit(1)
                }
            }
        }
        .padding(.vertical, 4)
    }
}
