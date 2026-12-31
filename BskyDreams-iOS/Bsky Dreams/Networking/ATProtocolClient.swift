import Foundation

// MARK: - AT Protocol HTTP Client

@MainActor
final class ATProtocolClient {
    static let shared = ATProtocolClient()

    #if SHOTS
    let baseURL = URL(string: "https://shots.invalid/xrpc/")!
    #else
    let baseURL = URL(string: "https://bsky.social/xrpc/")!
    #endif
    #if SHOTS
    let chatBaseURL = URL(string: "https://shots.invalid/xrpc/")!
    #else
    let chatBaseURL = URL(string: "https://api.bsky.chat/xrpc/")!
    #endif

    private var authManager: AuthManager?
    private(set) var likes = ToggleLedger()
    private(set) var reposts = ToggleLedger()
    private let session: URLSession

    private init() {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 30
        #if SHOTS
        config.protocolClasses = [ShotsURLProtocol.self]   // the capture build answers itself
        #endif
        session = URLSession(configuration: config)
    }

    /// Forget everything tied to the signed-in account.
    func resetAccountState() {
        cachedPdsDid = nil
        subscribedLabelers = []
        // New ledgers, so a write still in flight finishes into the old one.
        likes = ToggleLedger()
        reposts = ToggleLedger()
    }

    func configure(authManager: AuthManager) {
        self.authManager = authManager
    }

    // MARK: - Core Request Methods

    func get<T: Decodable>(
        _ lexicon: String,
        params: [String: String] = [:],
        useChat: Bool = false,
        authenticated: Bool = true
    ) async throws -> T {
        let base = useChat ? chatBaseURL : baseURL
        var components = URLComponents(url: base.appendingPathComponent(lexicon), resolvingAgainstBaseURL: false)!
        if !params.isEmpty {
            components.queryItems = params.map { URLQueryItem(name: $0.key, value: $0.value) }
        }
        var req = URLRequest(url: components.url!)
        if authenticated {
            req = try await authorizedRequest(req)
        }
        return try await perform(req)
    }

    /// Overload that accepts a pre-built [URLQueryItem] list, allowing repeated
    /// keys such as `?members=did1&members=did2` required by getConvoForMembers.
    func get<T: Decodable>(
        _ lexicon: String,
        queryItems: [URLQueryItem],
        useChat: Bool = false,
        authenticated: Bool = true
    ) async throws -> T {
        let base = useChat ? chatBaseURL : baseURL
        var components = URLComponents(url: base.appendingPathComponent(lexicon), resolvingAgainstBaseURL: false)!
        components.queryItems = queryItems
        var req = URLRequest(url: components.url!)
        if authenticated {
            req = try await authorizedRequest(req)
        }
        return try await perform(req)
    }

    func post<T: Decodable>(
        _ lexicon: String,
        body: some Encodable,
        useChat: Bool = false,
        authenticated: Bool = true
    ) async throws -> T {
        let base = useChat ? chatBaseURL : baseURL
        var req = URLRequest(url: base.appendingPathComponent(lexicon))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONEncoder().encode(body)
        if authenticated {
            req = try await authorizedRequest(req)
        }
        return try await perform(req)
    }

    func postVoid(
        _ lexicon: String,
        body: some Encodable,
        useChat: Bool = false
    ) async throws {
        let base = useChat ? chatBaseURL : baseURL
        var req = URLRequest(url: base.appendingPathComponent(lexicon))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONEncoder().encode(body)
        req = try await authorizedRequest(req)
        _ = try await perform(req) as EmptyResponse
    }

    /// The one way a picture goes up, so none can be over the limit.
    func uploadPicture(_ data: Data) async throws -> BlobResponse {
        guard let picture = await Task.detached(priority: .userInitiated, operation: { PictureFit.forUpload(data) }).value
        else { throw APIError.pictureTooBig }
        return try await uploadBlob(data: picture, mimeType: "image/jpeg")
    }

    private func uploadBlob(data: Data, mimeType: String) async throws -> BlobResponse {
        var req = URLRequest(url: baseURL.appendingPathComponent("com.atproto.repo.uploadBlob"))
        req.httpMethod = "POST"
        req.setValue(mimeType, forHTTPHeaderField: "Content-Type")
        req.httpBody = data
        req = try await authorizedRequest(req)
        return try await perform(req)
    }

    // MARK: - Video Upload (video.bsky.app)

    #if SHOTS
    private let videoBaseURL = URL(string: "https://shots.invalid/xrpc/")!
    #else
    private let videoBaseURL = URL(string: "https://video.bsky.app/xrpc/")!
    #endif

    /// Cached PDS DID for the current session (e.g. "did:web:porcini.us-east.host.bsky.network").
    /// Resolved once from the PLC directory and reused for the session lifetime.
    private var cachedPdsDid: (user: String, pds: String)? = nil

    /// Resolve the user's PDS DID by fetching their DID document from the PLC directory.
    /// video.bsky.app requires a service-scoped JWT whose audience is the user's PDS DID,
    /// not did:web:video.bsky.app.
    private func resolvePdsDid(userDid: String) async throws -> String {
        if let cached = cachedPdsDid, cached.user == userDid { return cached.pds }
        struct DidDoc: Decodable {
            struct Service: Decodable {
                let id: String
                let serviceEndpoint: String
            }
            let service: [Service]?
        }
        #if SHOTS
        let url = URL(string: "https://shots.invalid/plc/\(userDid)")!
        #else
        let url = URL(string: "https://plc.directory/\(userDid)")!
        #endif
        let (data, response) = try await session.data(from: url)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
            throw APIError.serverError(0, "Could not resolve DID document")
        }
        let doc = try decoder.decode(DidDoc.self, from: data)
        guard let pdsService = doc.service?.first(where: { $0.id == "#atproto_pds" }),
              let host = URL(string: pdsService.serviceEndpoint)?.host else {
            throw APIError.serverError(0, "No PDS service in DID document")
        }
        let pdsDid = "did:web:\(host)"
        cachedPdsDid = (userDid, pdsDid)
        print("[VideoUpload] Resolved PDS DID: \(pdsDid)")
        return pdsDid
    }

    /// Fetch a service-scoped JWT for the given audience DID and lexicon method.
    private func getServiceAuth(aud: String, lxm: String? = nil) async throws -> String {
        struct ServiceAuthResp: Decodable { let token: String }
        var params = ["aud": aud]
        if let lxm { params["lxm"] = lxm }
        let result: ServiceAuthResp = try await get(
            "com.atproto.server.getServiceAuth",
            params: params
        )
        return result.token
    }

    func uploadVideo(data: Data, mimeType: String = "video/mp4", did: String) async throws -> VideoJobStatus {
        let pdsDid = try await resolvePdsDid(userDid: did)
        let serviceToken = try await getServiceAuth(aud: pdsDid, lxm: "com.atproto.repo.uploadBlob")

        var components = URLComponents(url: videoBaseURL.appendingPathComponent("app.bsky.video.uploadVideo"), resolvingAgainstBaseURL: false)!
        let videoName = "video_\(Int(Date().timeIntervalSince1970)).mp4"
        components.queryItems = [
            URLQueryItem(name: "did", value: did),
            URLQueryItem(name: "name", value: videoName)
        ]
        var req = URLRequest(url: components.url!)
        req.httpMethod = "POST"
        req.setValue(mimeType, forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(serviceToken)", forHTTPHeaderField: "Authorization")
        req.httpBody = data
        req.timeoutInterval = 120  // video uploads can be large
        let (respData, response) = try await session.data(for: req)
        let statusCode = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard statusCode == 200 else {
            let err = try? decoder.decode(ATError.self, from: respData)
            throw APIError.serverError(statusCode, err?.message ?? "Video upload failed")
        }
        return try decoder.decode(VideoJobStatus.self, from: respData)
    }

    func getVideoJobStatus(jobId: String) async throws -> VideoJobStatus {
        struct Response: Decodable { let jobStatus: VideoJobStatus }
        var components = URLComponents(url: videoBaseURL.appendingPathComponent("app.bsky.video.getJobStatus"), resolvingAgainstBaseURL: false)!
        components.queryItems = [URLQueryItem(name: "jobId", value: jobId)]
        var req = URLRequest(url: components.url!)
        req = try await authorizedRequest(req)
        let response: Response = try await perform(req)
        return response.jobStatus
    }

    /// Upload a video blob and poll until server processing completes.
    /// Returns the final `UploadedBlob` ready for embedding in a post.
    func uploadVideoAndWait(data: Data, mimeType: String = "video/mp4", did: String) async throws -> UploadedBlob {
        let job = try await uploadVideo(data: data, mimeType: mimeType, did: did)
        if job.state == "JOB_STATE_COMPLETED", let blob = job.blob { return blob }
        if job.state == "JOB_STATE_FAILED" {
            throw APIError.serverError(0, job.error ?? "Video processing failed")
        }
        // Poll up to 90 seconds
        for _ in 0..<90 {
            try await Task.sleep(for: .seconds(1))
            let status = try await getVideoJobStatus(jobId: job.jobId)
            if status.state == "JOB_STATE_COMPLETED", let blob = status.blob { return blob }
            if status.state == "JOB_STATE_FAILED" {
                throw APIError.serverError(0, status.error ?? "Video processing failed")
            }
        }
        throw APIError.serverError(0, "The video took too long to process. A shorter clip usually works.")
    }

    /// Post a `[String: Any]` body via JSONSerialization (for dynamic AT Protocol records).
    func postDict<T: Decodable>(
        _ lexicon: String,
        body: [String: Any],
        useChat: Bool = false,
        headers: [String: String] = [:]
    ) async throws -> T {
        let base = useChat ? chatBaseURL : baseURL
        var req = URLRequest(url: base.appendingPathComponent(lexicon))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        for (field, value) in headers { req.setValue(value, forHTTPHeaderField: field) }
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        req = try await authorizedRequest(req)
        return try await perform(req)
    }

    func postDictVoid(_ lexicon: String, body: [String: Any], useChat: Bool = false,
                      headers: [String: String] = [:]) async throws {
        _ = try await postDict(lexicon, body: body, useChat: useChat, headers: headers) as EmptyResponse
    }

    // MARK: - Seen Posts Sync (app.bsky-dreams.seen)

    private static let seenCollection = "app.bsky-dreams.seen"
    private static let seenRkey = "recent"

    /// The seen-posts record. It holds `uris` with a parallel `times` (ms); records
    /// written before `times` count from `syncedAt`. Throws when the read fails, so a
    /// caller never mistakes a failure for an empty history.
    func getSeenRecord(repo: String) async throws -> [SeenEntry] {
        struct SeenRecordResponse: Decodable {
            let value: Value
            struct Value: Decodable {
                let uris: [String]
                let times: [Double]?
                let syncedAt: Double?
            }
        }
        do {
            let result: SeenRecordResponse = try await get(
                "com.atproto.repo.getRecord",
                params: [
                    "repo": repo,
                    "collection": ATProtocolClient.seenCollection,
                    "rkey": ATProtocolClient.seenRkey
                ]
            )
            let value = result.value
            return value.uris.enumerated().map { i, uri in
                let ms = value.times.flatMap { i < $0.count ? $0[i] : nil } ?? value.syncedAt ?? 0
                return SeenEntry(uri: uri, at: Date(timeIntervalSince1970: ms / 1000))
            }
        } catch APIError.serverError(400, let detail) where detail.hasPrefix("RecordNotFound") {
            return []
        }
    }

    /// Write (upsert) the seen-posts record to the user's AT Protocol repo.
    func putSeenRecord(repo: String, entries: [SeenEntry]) async throws {
        let record: [String: Any] = [
            "$type": ATProtocolClient.seenCollection,
            "uris": entries.map(\.uri),
            "times": entries.map { Int($0.at.timeIntervalSince1970 * 1000) },
            "syncedAt": Int(Date().timeIntervalSince1970 * 1000)
        ]
        let body: [String: Any] = [
            "repo": repo,
            "collection": ATProtocolClient.seenCollection,
            "rkey": ATProtocolClient.seenRkey,
            "record": record
        ]
        try await postDictVoid("com.atproto.repo.putRecord", body: body)
    }

    // MARK: - Preferences Sync (app.bsky-dreams.prefs)

    /// The record as the website wrote it, unknown fields included. Nil when there is
    /// none; throws when the read fails.
    func getPrefsRecord(repo: String) async throws -> [String: Any]? {
        struct Response: Decodable { let value: [String: JSONValue] }
        do {
            let result: Response = try await get(
                "com.atproto.repo.getRecord",
                params: ["repo": repo, "collection": "app.bsky-dreams.prefs", "rkey": "self"]
            )
            return result.value.mapValues(\.any)
        } catch APIError.serverError(400, let detail) where detail.hasPrefix("RecordNotFound") {
            return nil
        }
    }

    func putPrefsRecord(repo: String, record: [String: Any]) async throws {
        try await postDictVoid("com.atproto.repo.putRecord", body: [
            "repo": repo, "collection": "app.bsky-dreams.prefs", "rkey": "self", "record": record
        ])
    }

    // MARK: - Reply and quote settings

    func applyGate(_ gate: PostGate, post uri: String, did: String) async throws {
        for write in gate.writes(post: uri, now: Date()) {
            try await postDictVoid("com.atproto.repo.putRecord", body: [
                "repo": did, "collection": write.collection, "rkey": write.rkey, "record": write.record
            ])
        }
    }

    // MARK: - Private

    /// Bluesky's official moderation labeler — always included so adult/violence
    /// labels are attached. Additional labelers the user subscribed to are appended
    /// from their preferences (set via `setAcceptLabelers`).
    static let bskyModerationLabeler = "did:plc:ar7c4by46qjdydhdevvrndac"
    private var subscribedLabelers: [String] = []

    /// Update the labelers sent on every request (from the user's preferences).
    func setAcceptLabelers(_ dids: [String]) {
        subscribedLabelers = dids
    }

    private func authorizedRequest(_ req: URLRequest) async throws -> URLRequest {
        guard let auth = authManager, let session = auth.session else {
            throw AuthError.notLoggedIn
        }
        var req = req
        req.setValue("Bearer \(session.accessJwt)", forHTTPHeaderField: "Authorization")
        // Tell the AppView which labelers to apply. Without this header it only applies
        // its built-in defaults; with it, the user's subscribed moderation labelers
        // attach their labels (e.g. stricter adult-content labelers). Max 20.
        //
        // IMPORTANT: labelers are an AppView concept ONLY. Never send this header to the
        // chat service (api.bsky.chat) — it's meaningless there and can cause the chat
        // backend to reject the request (this regressed group/DM sends).
        if req.url?.host?.contains("bsky.chat") != true {
            var labelers = [Self.bskyModerationLabeler]
            labelers.append(contentsOf: subscribedLabelers.filter { $0 != Self.bskyModerationLabeler })
            req.setValue(labelers.prefix(20).joined(separator: ","), forHTTPHeaderField: "atproto-accept-labelers")
        }
        return req
    }

    private func perform<T: Decodable>(_ req: URLRequest) async throws -> T {
        let (data, response) = try await session.data(for: req)
        guard let httpResponse = response as? HTTPURLResponse else {
            throw APIError.invalidResponse
        }

        // An expired access token is 401 — or 400 `ExpiredToken` from the PDS.
        let tokenExpired = httpResponse.statusCode == 401
            || (httpResponse.statusCode == 400
                && (try? decoder.decode(ATError.self, from: data))?.error == "ExpiredToken")
        if tokenExpired {
            // Refresh and retry once
            await authManager?.refreshSession()
            guard let auth = authManager, let newSession = auth.session else {
                throw AuthError.notLoggedIn
            }
            var retryReq = req
            retryReq.setValue("Bearer \(newSession.accessJwt)", forHTTPHeaderField: "Authorization")
            let (retryData, retryResponse) = try await session.data(for: retryReq)
            guard let retryHTTP = retryResponse as? HTTPURLResponse,
                  retryHTTP.statusCode == 200 else {
                throw AuthError.refreshFailed
            }
            return try decoder.decode(T.self, from: retryData)
        }

        guard httpResponse.statusCode == 200 else {
            let err = try? decoder.decode(ATError.self, from: data)
            // Surface the XRPC error CODE (e.g. "ConvoLocked") plus message — the code is
            // often the only useful detail and is sometimes the only field present.
            let detail = [err?.error, err?.message].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ". ")
            throw APIError.serverError(httpResponse.statusCode, detail.isEmpty ? "Unknown error" : detail)
        }

        // HTTP 200: the request SUCCEEDED. If we still can't decode the body, that's a
        // client model mismatch, NOT a failed operation — throw a distinct error so the
        // caller can decide (e.g. sendMessage keeps the optimistic bubble since the
        // message was actually sent). Includes the missing key path for diagnosis.
        do {
            return try decoder.decode(T.self, from: data)
        } catch let e as DecodingError {
            throw APIError.responseUnreadable(Self.describeDecodingError(e))
        }
    }

    private static func describeDecodingError(_ error: DecodingError) -> String {
        func path(_ ctx: DecodingError.Context) -> String {
            ctx.codingPath.map { $0.stringValue }.joined(separator: ".")
        }
        switch error {
        case .keyNotFound(let key, let ctx):   return "missing key '\(key.stringValue)' at [\(path(ctx))]"
        case .valueNotFound(let type, let ctx): return "null \(type) at [\(path(ctx))]"
        case .typeMismatch(let type, let ctx):  return "type mismatch \(type) at [\(path(ctx))]"
        case .dataCorrupted(let ctx):           return "corrupted at [\(path(ctx))]"
        @unknown default:                       return "decode error"
        }
    }

    private var decoder: JSONDecoder {
        let d = JSONDecoder()
        d.keyDecodingStrategy = .useDefaultKeys
        return d
    }
}

// MARK: - Response Models

struct BlobResponse: Codable {
    let blob: UploadedBlob
}

/// The blob object returned by com.atproto.repo.uploadBlob.
/// Structure: { "$type": "blob", "ref": { "$link": "..." }, "mimeType": "...", "size": ... }
struct UploadedBlob: Codable {
    let ref: BlobRef
    let mimeType: String?
    let size: Int?
}

/// Job status returned by app.bsky.video.uploadVideo and app.bsky.video.getJobStatus.
struct VideoJobStatus: Codable {
    let jobId: String
    let did: String
    let state: String
    let blob: UploadedBlob?
    let error: String?
    let message: String?
}

struct EmptyResponse: Codable {}

/// Any JSON value, for records whose unknown fields must survive a rewrite.
enum JSONValue: Decodable {
    case null, bool(Bool), int(Int), double(Double), string(String)
    case array([JSONValue]), object([String: JSONValue])

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null }
        else if let v = try? c.decode(Bool.self) { self = .bool(v) }
        else if let v = try? c.decode(Int.self) { self = .int(v) }
        else if let v = try? c.decode(Double.self) { self = .double(v) }
        else if let v = try? c.decode(String.self) { self = .string(v) }
        else if let v = try? c.decode([JSONValue].self) { self = .array(v) }
        else { self = .object(try c.decode([String: JSONValue].self)) }
    }

    var any: Any {
        switch self {
        case .null: NSNull()
        case .bool(let v): v
        case .int(let v): v
        case .double(let v): v
        case .string(let v): v
        case .array(let v): v.map(\.any)
        case .object(let v): v.mapValues(\.any)
        }
    }
}

struct CreateRecordResponse: Codable {
    let uri: String
    let cid: String
}

enum APIError: LocalizedError {
    case invalidResponse
    case serverError(Int, String)
    case decodingFailed
    case pictureTooBig
    /// HTTP 200 but the response body didn't match our model. The operation SUCCEEDED;
    /// only the echo couldn't be parsed. Carries the missing-key path for diagnosis.
    case responseUnreadable(String)

    var errorDescription: String? {
        switch self {
        case .invalidResponse: "Bluesky sent back something unexpected."
        // Status 0 is this app's own wording, or the video service's.
        case .serverError(let code, let msg): code == 0 ? msg : PlainWords.refusal(code, msg)
        case .pictureTooBig: PlainWords.pictureTooBig
        case .decodingFailed: "Bluesky sent back something unexpected."
        case .responseUnreadable(let detail): "Response not readable (\(detail))"
        }
    }
}
