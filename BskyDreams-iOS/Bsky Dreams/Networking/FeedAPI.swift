import ImageIO
import Foundation

// MARK: - Feed API

struct FeedResponse: Codable {
    let feed: [FeedItem]
    let cursor: String?
}

struct FeedItem: Codable, Identifiable {
    var id: String { post.uri }
    let post: PostView
    let reply: FeedReplyContext?
    let reason: RepostReason?
    /// What the feed service wants back with "show me less like this".
    var feedContext: String? = nil
    var reqId: String? = nil

    // Worked out on this iPhone by `AppStore.gateDiscovery`, never sent or received.
    /// The post mentions a word learned from blocks, so it comes later in the feed.
    var lowered = false
    /// Who you know among the author's followers; feeds leave this out of the author.
    var knownBy: KnownFollowers? = nil

    enum CodingKeys: String, CodingKey { case post, reply, reason, feedContext, reqId }

    struct RepostReason: Codable {
        let by: ActorProfile?
        let indexedAt: String?
    }

    /// "Reposted by X" when this item is in the feed because someone reposted it —
    /// without it, a profile or the Following feed shows a stranger's post unexplained.
    var repostAttribution: String? {
        guard let by = reason?.by else { return nil }
        let name = (by.displayName?.isEmpty == false) ? by.displayName! : "@\(by.handle)"
        return "Reposted by \(name)"
    }
}

/// A post a feed service picked, kept in case the person blocks or mutes its author.
struct FeedOrigin {
    let feed: String
    let uri: String
    let feedContext: String?
    let reqId: String?
}

struct PostSearchResponse: Codable {
    let posts: [PostView]
    let cursor: String?
    let hitsTotal: Int?
}

extension ATProtocolClient {

    // MARK: - Timeline

    func getTimeline(limit: Int = 50, cursor: String? = nil) async throws -> FeedResponse {
        var params: [String: String] = ["limit": "\(limit)"]
        if let cursor { params["cursor"] = cursor }
        return try await get("app.bsky.feed.getTimeline", params: params)
    }

    func getFeed(uri: String, limit: Int = 50, cursor: String? = nil) async throws -> FeedResponse {
        var params: [String: String] = ["feed": uri, "limit": "\(limit)"]
        if let cursor { params["cursor"] = cursor }
        return try await get("app.bsky.feed.getFeed", params: params)
    }

    /// The service that takes "show me less like this" for a feed; nil when it takes none.
    func feedbackService(for feed: String) async throws -> String? {
        struct Response: Codable {
            let view: View
            struct View: Codable { let did: String; let acceptsInteractions: Bool? }
        }
        let response: Response = try await get("app.bsky.feed.getFeedGenerator", params: ["feed": feed])
        return response.view.acceptsInteractions == true ? response.view.did : nil
    }

    /// Ask a feed's service for fewer posts like these.
    func requestLess(like posts: [FeedOrigin], from feed: String, service: String) async throws {
        let interactions = posts.map { post in
            var one = ["item": post.uri, "event": "app.bsky.feed.defs#requestLess"]
            one["feedContext"] = post.feedContext
            one["reqId"] = post.reqId
            return one
        }
        try await postDictVoid("app.bsky.feed.sendInteractions",
                               body: ["feed": feed, "interactions": interactions],
                               headers: ["atproto-proxy": "\(service)#bsky_fg"])
    }

    func getAuthorFeed(actor: String, limit: Int = 50, cursor: String? = nil, filter: String = "posts_no_replies") async throws -> FeedResponse {
        var params: [String: String] = ["actor": actor, "limit": "\(limit)", "filter": filter]
        if let cursor { params["cursor"] = cursor }
        return try await get("app.bsky.feed.getAuthorFeed", params: params)
    }

    func getPostThread(uri: String, depth: Int = 4) async throws -> ThreadResponse {
        return try await get("app.bsky.feed.getPostThread", params: ["uri": uri, "depth": "\(depth)"])
    }

    func searchPosts(
        q: String,
        sort: String = "latest",
        limit: Int = 25,
        cursor: String? = nil,
        author: String? = nil,
        since: String? = nil,
        until: String? = nil,
        lang: String? = nil,
        tag: String? = nil
    ) async throws -> PostSearchResponse {
        var params: [String: String] = ["q": q, "sort": sort, "limit": "\(limit)"]
        if let cursor { params["cursor"] = cursor }
        if let author { params["author"] = author }
        if let since { params["since"] = since }
        if let until { params["until"] = until }
        if let lang { params["lang"] = lang }
        if let tag { params["tag"] = tag }
        return try await get("app.bsky.feed.searchPosts", params: params)
    }

    /// getPosts accepts at most 25 URIs per call — more fails the whole request,
    /// so chunk (in parallel, order preserved).
    func getPosts(uris: [String]) async throws -> [PostView] {
        guard !uris.isEmpty else { return [] }
        nonisolated struct PostsResponse: Decodable, Sendable { let posts: [PostView] }
        let chunks = stride(from: 0, to: uris.count, by: 25).map { Array(uris[$0..<min($0 + 25, uris.count)]) }
        return try await withThrowingTaskGroup(of: (Int, [PostView]).self) { group in
            for (i, chunk) in chunks.enumerated() {
                group.addTask {
                    let items = chunk.map { URLQueryItem(name: "uris", value: $0) }
                    let resp: PostsResponse = try await self.get("app.bsky.feed.getPosts", queryItems: items)
                    return (i, resp.posts)
                }
            }
            var results = [[PostView]](repeating: [], count: chunks.count)
            for try await (i, posts) in group { results[i] = posts }
            return results.flatMap { $0 }
        }
    }

    // MARK: - Post Actions

    func likePost(uri: String, cid: String, did: String) async throws -> CreateRecordResponse {
        let record: [String: Any] = [
            "$type": "app.bsky.feed.like",
            "subject": ["uri": uri, "cid": cid],
            "createdAt": ISO8601DateFormatter().string(from: Date())
        ]
        let body: [String: Any] = ["repo": did, "collection": "app.bsky.feed.like", "record": record]
        return try await postDict("com.atproto.repo.createRecord", body: body)
    }

    func unlikePost(likeUri: String, did: String) async throws {
        let rkey = likeUri.components(separatedBy: "/").last ?? ""
        try await postVoid("com.atproto.repo.deleteRecord", body: [
            "repo": did,
            "collection": "app.bsky.feed.like",
            "rkey": rkey
        ])
    }

    func repost(uri: String, cid: String, did: String) async throws -> CreateRecordResponse {
        let record: [String: Any] = [
            "$type": "app.bsky.feed.repost",
            "subject": ["uri": uri, "cid": cid],
            "createdAt": ISO8601DateFormatter().string(from: Date())
        ]
        let body: [String: Any] = ["repo": did, "collection": "app.bsky.feed.repost", "record": record]
        return try await postDict("com.atproto.repo.createRecord", body: body)
    }

    /// Like (`on`) or unlike a post. Returns the like record URI (nil once unliked).
    /// `likes` remembers what this session did: `post.viewer` is a load-time snapshot,
    /// and an unlike tapped before the like returns has to wait for its record.
    func setLiked(_ on: Bool, post: PostView, recordURI: String?, did: String) async throws -> String? {
        try await likes.set(on, key: post.uri, known: recordURI,
                            create: { try await self.likePost(uri: post.uri, cid: post.cid, did: did).uri },
                            delete: { try await self.unlikePost(likeUri: $0, did: did) })
    }

    /// Repost counterpart of `setLiked`.
    func setReposted(_ on: Bool, post: PostView, recordURI: String?, did: String) async throws -> String? {
        try await reposts.set(on, key: post.uri, known: recordURI,
                              create: { try await self.repost(uri: post.uri, cid: post.cid, did: did).uri },
                              delete: { try await self.unrepost(repostUri: $0, did: did) })
    }

    /// AT Protocol rich-text facets for `text`, with UTF-8 BYTE offsets.
    /// Mirrors the official client's detection: links, `@handle.domain` mentions
    /// (skipped if the handle doesn't resolve), and `#tags` (trailing punctuation
    /// trimmed, no all-digit tags, ≤64 chars).
    func detectFacets(in text: String) async -> [[String: Any]] {
        let ns = text as NSString
        let whole = NSRange(location: 0, length: ns.length)
        func bytes(_ r: NSRange) -> (Int, Int) {
            let start = ns.substring(to: r.location).utf8.count
            return (start, start + ns.substring(with: r).utf8.count)
        }
        func facet(_ r: NSRange, _ feature: [String: Any]) -> [String: Any] {
            let (s, e) = bytes(r)
            return ["index": ["byteStart": s, "byteEnd": e], "features": [feature]]
        }
        var facets: [[String: Any]] = []

        if let detector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue) {
            for m in detector.matches(in: text, range: whole) {
                guard let url = m.url, url.scheme == "http" || url.scheme == "https" else { continue }
                facets.append(facet(m.range, ["$type": "app.bsky.richtext.facet#link", "uri": url.absoluteString]))
            }
        }

        if let re = try? NSRegularExpression(pattern: #"(?:^|[\s(])(@([a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+))"#) {
            for m in re.matches(in: text, range: whole) {
                var handle = ns.substring(with: m.range(at: 2))
                var range = m.range(at: 1)
                while handle.hasSuffix(".") || handle.hasSuffix("-") {   // "@ben.bsky.social." at sentence end
                    handle.removeLast(); range.length -= 1
                }
                guard let did = try? await resolveHandle(handle: handle) else { continue }
                facets.append(facet(range, ["$type": "app.bsky.richtext.facet#mention", "did": did]))
            }
        }

        if let re = try? NSRegularExpression(pattern: #"(?:^|\s)([#＃]([^\s#＃]+))"#) {
            for m in re.matches(in: text, range: whole) {
                var tag = ns.substring(with: m.range(at: 2))
                var range = m.range(at: 1)
                while let last = tag.unicodeScalars.last, CharacterSet.punctuationCharacters.contains(last) {
                    tag.unicodeScalars.removeLast(); range.length -= (String(last) as NSString).length
                }
                guard !tag.isEmpty, tag.count <= 64, !tag.allSatisfy(\.isNumber) else { continue }
                facets.append(facet(range, ["$type": "app.bsky.richtext.facet#tag", "tag": tag]))
            }
        }
        return facets
    }

    func unrepost(repostUri: String, did: String) async throws {
        let rkey = repostUri.components(separatedBy: "/").last ?? ""
        try await postVoid("com.atproto.repo.deleteRecord", body: [
            "repo": did,
            "collection": "app.bsky.feed.repost",
            "rkey": rkey
        ])
    }

    func createPost(
        text: String,
        did: String,
        reply: PostReplyRef? = nil,
        images: [UploadedBlob] = [],
        imageAlts: [String] = [],
        /// Pixel size of each image (same order). Without it, every client lays the post
        /// out blind until the picture loads (found posting from the app, 2026-11-28).
        imageSizes: [CGSize] = [],
        video: UploadedBlob? = nil,
        videoAlt: String = "",
        videoSize: CGSize? = nil,
        linkEmbed: ExternalCard? = nil,
        quoteUri: String? = nil,
        quoteCid: String? = nil,
        facets explicitFacets: [[String: Any]]? = nil
    ) async throws -> CreateRecordResponse {
        // Every compose surface gets links, @mentions (resolved to DIDs — without a
        // mention facet the person is NOT notified) and #hashtags for free.
        let facets: [[String: Any]]
        if let explicitFacets { facets = explicitFacets } else { facets = await detectFacets(in: text) }
        var record: [String: Any] = [
            "$type": "app.bsky.feed.post",
            "text": text,
            "createdAt": ISO8601DateFormatter().string(from: Date()),
            "langs": ["en"]
        ]

        if !facets.isEmpty { record["facets"] = facets }

        if let reply {
            record["reply"] = [
                "root": ["uri": reply.root.uri, "cid": reply.root.cid],
                "parent": ["uri": reply.parent.uri, "cid": reply.parent.cid]
            ]
        }

        var media: [String: Any]?
        if !images.isEmpty {
            let imageObjects = zip(images, imageAlts).enumerated().map { i, pair -> [String: Any] in
                let (blob, alt) = pair
                var obj: [String: Any] = [
                    "alt": alt,
                    "image": [
                        "$type": "blob",
                        "ref": ["$link": blob.ref.link],
                        "mimeType": blob.mimeType ?? "image/jpeg",
                        "size": blob.size ?? 0
                    ] as [String: Any]
                ]
                if i < imageSizes.count, let ar = Self.aspectRatio(imageSizes[i]) { obj["aspectRatio"] = ar }
                return obj
            }
            media = [
                "$type": "app.bsky.embed.images",
                "images": imageObjects
            ]
        } else if let videoBlob = video {
            media = [
                "$type": "app.bsky.embed.video",
                "video": [
                    "$type": "blob",
                    "ref": ["$link": videoBlob.ref.link],
                    "mimeType": videoBlob.mimeType ?? "video/mp4",
                    "size": videoBlob.size ?? 0
                ] as [String: Any],
                "alt": videoAlt
            ]
            if let videoSize, let ar = Self.aspectRatio(videoSize), var embed = media {
                embed["aspectRatio"] = ar
                media = embed
            }
        } else if let link = linkEmbed {
            var external: [String: Any] = [
                "uri": link.uri,
                "title": link.title,
                "description": link.description
            ]
            // Include thumb blob CID if one was uploaded
            if let thumbBlob = link.uploadedThumb {
                external["thumb"] = [
                    "$type": "blob",
                    "ref": ["$link": thumbBlob.ref.link],
                    "mimeType": thumbBlob.mimeType ?? "image/jpeg",
                    "size": thumbBlob.size ?? 0
                ] as [String: Any]
            }
            media = [
                "$type": "app.bsky.embed.external",
                "external": external
            ]
        }

        if let quoteUri, let quoteCid {
            let quoted: [String: Any] = ["$type": "app.bsky.embed.record",
                                         "record": ["uri": quoteUri, "cid": quoteCid]]
            // A quote with a photo, video, or link is one embed that holds both.
            if let media {
                record["embed"] = ["$type": "app.bsky.embed.recordWithMedia",
                                   "record": quoted, "media": media] as [String: Any]
            } else {
                record["embed"] = quoted
            }
        } else if let media {
            record["embed"] = media
        }

        let body: [String: Any] = ["repo": did, "collection": "app.bsky.feed.post", "record": record]
        return try await postDict("com.atproto.repo.createRecord", body: body)
    }

    /// `app.bsky.embed.defs#aspectRatio`: positive integers.
    nonisolated static func aspectRatio(_ size: CGSize) -> [String: Int]? {
        let w = Int(size.width.rounded()), h = Int(size.height.rounded())
        guard w > 0, h > 0 else { return nil }
        return ["width": w, "height": h]
    }

    /// Pixel size of encoded image data, read from its header (no decode).
    nonisolated static func pixelSize(of data: Data) -> CGSize? {
        guard let src = CGImageSourceCreateWithData(data as CFData, nil),
              let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
              var w = props[kCGImagePropertyPixelWidth] as? CGFloat,
              var h = props[kCGImagePropertyPixelHeight] as? CGFloat else { return nil }
        if let o = props[kCGImagePropertyOrientation] as? Int, (5...8).contains(o) { swap(&w, &h) }
        return CGSize(width: w, height: h)
    }

    func deletePost(uri: String, did: String) async throws {
        let rkey = uri.components(separatedBy: "/").last ?? ""
        try await postVoid("com.atproto.repo.deleteRecord", body: [
            "repo": did,
            "collection": "app.bsky.feed.post",
            "rkey": rkey
        ])
    }

    // MARK: - Actor Preferences (moderation: muted words, label visibility, labelers)

    /// Fetch the signed-in user's private Bluesky preferences. Carries the SAME
    /// moderation settings the official app uses — muted words, per-label visibility,
    /// adult-content toggle, and subscribed labelers — so Bsky Dreams can honor them.
    func getPreferences() async throws -> PreferencesResponse {
        try await get("app.bsky.actor.getPreferences")
    }
}

// MARK: - Preferences models
//
// getPreferences returns a heterogeneous array discriminated by `$type`. We decode
// each entry leniently into one struct with all possible fields optional, then sort
// them out by type when building the ModerationPrefs.

struct PreferencesResponse: Codable {
    let preferences: [PreferenceItem]
}

struct PreferenceItem: Codable {
    let type: String
    // adultContentPref
    let enabled: Bool?
    // contentLabelPref
    let label: String?
    let labelerDid: String?
    let visibility: String?     // "ignore" | "show" | "warn" | "hide"
    // mutedWordsPref
    let items: [MutedWordItem]?
    // labelersPref
    let labelers: [LabelerPrefItem]?

    enum CodingKeys: String, CodingKey {
        case type = "$type", enabled, label, labelerDid, visibility, items, labelers
    }
}

struct MutedWordItem: Codable {
    let value: String
    let targets: [String]?      // ["content", "tag"]
    let expiresAt: String?
}

struct LabelerPrefItem: Codable {
    let did: String
}

/// One kind of per-post toggle (likes, or reposts) as this session left it.
@MainActor
final class ToggleLedger {
    private var intents: [String: Bool] = [:]
    private var records: [String: String?] = [:]
    private var writes: [String: Task<String?, Error>] = [:]

    func isOn(_ key: String, loaded: String?) -> Bool { intents[key] ?? (loaded != nil) }
    func record(_ key: String, loaded: String?) -> String? { records[key] ?? loaded }
    /// The post's count, moved by one if this session changed the state it loaded with.
    func count(_ key: String, loaded: String?, base: Int) -> Int {
        base + (isOn(key, loaded: loaded) ? 1 : 0) - (loaded != nil ? 1 : 0)
    }

    /// Writes for one post run in order, so an undo waits for the record it deletes,
    /// and asking for the state it already has creates nothing.
    func set(_ on: Bool, key: String, known: String?,
             create: @escaping @MainActor () async throws -> String,
             delete: @escaping @MainActor (String) async throws -> Void) async throws -> String? {
        intents[key] = on
        let previous = writes[key]
        let task = Task<String?, Error> {
            var current = records[key] ?? known
            if let previous, case .success(let uri) = await previous.result { current = uri }
            if on {
                if current == nil { current = try await create() }
            } else if let uri = current {
                try await delete(uri)
                current = nil
            }
            records.updateValue(current, forKey: key)
            return current
        }
        writes[key] = task
        do {
            return try await task.value
        } catch {
            if writes[key] == task { intents[key] = !on }
            throw error
        }
    }
}
