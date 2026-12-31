#if SHOTS
import AVFoundation
import Foundation
import UIKit

/// The capture build's whole server (tools/shots.json, docs/SCREEN-CAPTURE.md in the
/// template). Every account, post, message, picture, and video here is invented, the same
/// people as tools/shots_web.js. A build made with SHOTS is another app (its id ends in
/// .shots), holds no address of a real server, keeps nothing in the Keychain, and answers
/// every request here, so its pictures can show nobody's account.
nonisolated enum ShotsServer {
    static let base = "https://shots.invalid"
    static var env: [String: String] { ProcessInfo.processInfo.environment }
    static var signedOut: Bool { env["APP_SIGNED_OUT"] == "1" }

    static let myDid = "did:plc:shotssamrivera"
    static let anaDid = "did:plc:shotsana"
    static let joDid = "did:plc:shotsjo"
    static let leeDid = "did:plc:shotslee"

    @MainActor static var session: BskySession {
        BskySession(accessJwt: "shots", refreshJwt: "shots", handle: "samrivera.example",
                    did: myDid, email: nil, emailConfirmed: nil)
    }

    /// Call before anything reads a setting: a clean app every launch, tips off, and every
    /// request answered here.
    static func prepare() {
        if let id = Bundle.main.bundleIdentifier, id.hasSuffix(".shots") {
            UserDefaults.standard.removePersistentDomain(forName: id)
        }
        UserDefaults.standard.set(false, forKey: "bskydreams_hints_enabled")
        URLProtocol.registerClass(ShotsURLProtocol.self)
    }

    // MARK: - People

    static var people: [[String: Any]] {
        func person(_ did: String, _ handle: String, _ name: String, _ about: String,
                    _ followers: Int, _ follows: Int, _ posts: Int) -> [String: Any] {
            ["did": did, "handle": handle, "displayName": name, "description": about,
             "avatar": "\(base)/img/face-\(did.suffix(3)).png", "banner": "\(base)/img/hill-\(did.suffix(3)).png",
             "followersCount": followers, "followsCount": follows, "postsCount": posts,
             "viewer": did == myDid ? [:] : ["following": "at://\(myDid)/app.bsky.graph.follow/\(did.suffix(3))",
                                             "followedBy": "at://\(did)/app.bsky.graph.follow/me"]]
        }
        return [
            person(myDid, "samrivera.example", "Sam Rivera", "Teaches middle school science. Gardens badly, happily.", 214, 188, 96),
            person(anaDid, "anawhitfield.example", "Ana Whitfield", "Librarian. Asks better questions than answers.", 532, 301, 410),
            person(joDid, "jomarsh.example", "Jo Marsh", "Bird counts and field notes.", 87, 120, 54),
            person(leeDid, "leeokafor.example", "Lee Okafor", "Builds small radios and teaches others to.", 141, 97, 77),
        ]
    }

    static func person(_ actor: String?) -> [String: Any] {
        people.first { $0["did"] as? String == actor || $0["handle"] as? String == actor } ?? people[0]
    }

    // MARK: - Posts

    static func ago(_ hours: Double) -> String {
        ISO8601DateFormatter().string(from: Date(timeIntervalSinceNow: -hours * 3600))
    }

    static func uri(_ who: Int, _ key: String) -> String {
        "at://\(people[who]["did"]!)/app.bsky.feed.post/\(key)"
    }

    private static func image(_ name: String, _ alt: String) -> [String: Any] {
        ["alt": alt, "thumb": "\(base)/img/\(name).png", "fullsize": "\(base)/img/\(name).png",
         "aspectRatio": ["width": 4, "height": 3]]
    }

    static var articleCard: [String: Any] {
        ["uri": "\(base)/article/creek", "title": "What a creek remembers",
         "description": "Two years of weekly water levels, kept by one middle school class.",
         "thumb": "\(base)/img/hill-creek.png"]
    }

    static func post(_ who: Int, _ key: String, _ hours: Double, _ text: String,
                     embed: [String: Any]? = nil, facets: [[String: Any]]? = nil,
                     replyTo: [String: Any]? = nil) -> [String: Any] {
        var record: [String: Any] = ["$type": "app.bsky.feed.post", "text": text, "createdAt": ago(hours), "langs": ["en"]]
        if let facets { record["facets"] = facets }
        if let replyTo {
            let ref: [String: Any] = ["uri": replyTo["uri"]!, "cid": replyTo["cid"]!]
            record["reply"] = ["root": ref, "parent": ref]
        }
        let number = abs(key.unicodeScalars.reduce(0) { $0 + Int($1.value) })
        var out: [String: Any] = ["uri": uri(who, key), "cid": "cid-\(key)", "author": people[who], "record": record,
                                  "indexedAt": ago(hours), "replyCount": 2 + number % 5, "repostCount": 1 + number % 7,
                                  "likeCount": 12 + number % 61, "labels": [], "viewer": [:]]
        if let embed { out["embed"] = embed }
        return out
    }

    static var posts: [[String: Any]] {
        let creek = post(2, "p4", 9, "Field note: the creek is two inches lower than this day last June.",
                         embed: ["$type": "app.bsky.embed.external#view", "external": articleCard])
        return [
            post(1, "p0", 1, "My students argued for twenty minutes about whether a seed is alive. I did not interrupt once. #classroom",
                 facets: [["index": ["byteStart": 95, "byteEnd": 105],
                           "features": [["$type": "app.bsky.richtext.facet#tag", "tag": "classroom"]]]]),
            post(2, "p1", 3, "Counted eleven cedar waxwings on the serviceberry this morning. They pass berries along the branch.",
                 embed: ["$type": "app.bsky.embed.images#view", "images": [
                    image("hill-wax", "A green hillside under a wide blue sky"),
                    image("sun-berry", "The sun over a row of hills"),
                    image("hill-branch", "Rolling hills at midday")]]),
            post(0, "p2", 4, "What did you change your mind about this week? I will go first: homework comments are worth more than grades."),
            post(3, "p3", 6, "Built a crystal radio with the after-school group. Nine of us heard the same far-off voice at once.",
                 embed: ["$type": "app.bsky.embed.video#view", "playlist": video.absoluteString,
                         "thumbnail": "\(base)/img/sun-radio.png", "alt": "A radio on a workbench",
                         "aspectRatio": ["width": 9, "height": 16]]),
            creek,
            post(1, "p5", 12, "A patron asked for \u{201C}the book that is blue and sad.\u{201D} We found it. It was green."),
            post(0, "p6", 16, "Tomato seedlings, day forty. Three survivors. They have names now.",
                 embed: ["$type": "app.bsky.embed.images#view", "images": [image("sun-seed", "Seedlings in the evening sun")]]),
            post(3, "p7", 20, "Quoting this because it is exactly how a good class feels.",
                 embed: ["$type": "app.bsky.embed.record#view",
                         "record": ["$type": "app.bsky.embed.record#viewRecord", "uri": uri(1, "p0"), "cid": "cid-p0",
                                    "author": people[1], "indexedAt": ago(1), "labels": [],
                                    "value": ["$type": "app.bsky.feed.post", "createdAt": ago(1),
                                              "text": "My students argued for twenty minutes about whether a seed is alive."]]]),
        ]
    }

    static func feed(_ list: [[String: Any]]) -> [String: Any] { ["feed": list.map { ["post": $0] }] }

    static func thread(_ uri: String?) -> [String: Any] {
        let root = posts.first { $0["uri"] as? String == uri } ?? posts[2]
        let replies = [
            post(1, "r1", 2, "Mine: that a quiet room means nobody is thinking.", replyTo: root),
            post(2, "r2", 1, "That field notes can be short.", replyTo: root),
            post(3, "r3", 0.5, "That I needed a bigger antenna. I did not.", replyTo: root),
        ]
        return ["thread": ["$type": "app.bsky.feed.defs#threadViewPost", "post": root,
                           "replies": replies.map { ["$type": "app.bsky.feed.defs#threadViewPost", "post": $0, "replies": []] }]]
    }

    // MARK: - Notifications

    static var notifications: [[String: Any]] {
        func note(_ n: Int, _ who: Int, _ reason: String, _ hours: Double, _ text: String? = nil,
                  subject: Bool = true, read: Bool = true) -> [String: Any] {
            var out: [String: Any] = ["uri": "at://\(people[who]["did"]!)/app.bsky.feed.like/n\(n)", "cid": "n\(n)",
                                      "author": people[who], "reason": reason, "isRead": read, "indexedAt": ago(hours),
                                      "record": text.map { ["text": $0] } ?? [:]]
            if subject { out["reasonSubject"] = uri(0, "p2") }
            return out
        }
        return [note(1, 1, "like", 1, read: false), note(2, 2, "follow", 5, subject: false),
                note(3, 3, "reply", 8, "That I needed a bigger antenna. I did not."), note(4, 2, "repost", 11),
                note(5, 1, "mention", 26, "You should hear what @samrivera.example's class said about seeds.")]
    }

    // MARK: - Chats

    static func message(_ n: Int, _ sender: String, _ text: String, _ hours: Double) -> [String: Any] {
        ["id": "m\(n)", "rev": "\(n)", "text": text, "sender": ["did": sender], "sentAt": ago(hours)]
    }

    static func convo(_ id: String) -> [String: Any] {
        switch id {
        case "group":
            return ["id": "group", "rev": "1", "unreadCount": 2, "muted": false, "status": "accepted",
                    "members": [people[0], people[1], people[2]],
                    "kind": ["$type": "chat.bsky.convo.defs#groupConvo", "name": "Saturday bird walk",
                             "memberCount": 3, "memberLimit": 50],
                    "lastMessage": message(5, joDid, "Meet at the north gate at seven.", 3)]
        case "request":
            return ["id": "request", "rev": "1", "unreadCount": 1, "muted": false, "status": "request",
                    "members": [people[0], people[3]],
                    "lastMessage": message(9, leeDid, "Would your class like to build radios?", 20)]
        default:
            return ["id": "ana", "rev": "1", "unreadCount": 0, "muted": false, "status": "accepted",
                    "members": [people[0], people[1]],
                    "lastMessage": message(1, anaDid, "The waxwings are back. Bring the binoculars.", 2)]
        }
    }

    static func messages(_ id: String?) -> [String: Any] {
        let list = id == "group"
            ? [message(5, joDid, "Meet at the north gate at seven.", 3),
               message(4, anaDid, "I will bring coffee and the good field guide.", 4),
               message(3, myDid, "Count me in. Can students come?", 5)]
            : [message(1, anaDid, "The waxwings are back. Bring the binoculars.", 2),
               message(2, myDid, "On my way after last period.", 3),
               message(6, anaDid, "Are they still on the serviceberry?", 4)]
        return ["messages": list]
    }

    /// Value of a JSON object as one of the app's own types, for the screens the Gallery opens.
    @MainActor static func decode<T: Decodable>(_ type: T.Type, _ object: Any) -> T {
        try! JSONDecoder().decode(T.self, from: JSONSerialization.data(withJSONObject: object))
    }

    // MARK: - GIFs

    private static var gifs: [String: Any] {
        let names = ["face-owl", "sun-wave", "hill-clap", "face-yes", "sun-cheer", "hill-nod", "face-wow", "sun-hi", "hill-ok"]
        let items: [[String: Any]] = names.enumerated().map { i, name in
            let url = "\(base)/img/\(name).png"
            let kinds: [String: Any] = ["gif": ["url": url, "width": 220, "height": 160],
                                        "jpg": ["url": url, "width": 220, "height": 160]]
            return ["id": i, "slug": name, "title": "An invented picture", "file": ["sm": kinds, "xs": kinds]]
        }
        return ["result": true, "data": ["data": items]]
    }

    // MARK: - The article

    private static let article = """
    <!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>What a creek remembers</title>
    <meta property="og:title" content="What a creek remembers"></head><body><article>
    <h1>What a creek remembers</h1>
    <p>For two years a middle school class has walked to the same bend in the creek every Friday and read a painted stake.</p>
    <p>The numbers are small and easy to distrust one at a time. Together they show a water line that falls two inches each June and recovers by the first snow.</p>
    <p>Nobody asked the students to care about hydrology. They were asked to write down one number and one thing they noticed, and the noticing did the rest.</p>
    <p>Last spring one of them asked why the stake itself had moved. That question took three weeks to answer and was the best part of the year.</p>
    </article></body></html>
    """

    // MARK: - Answering

    static func answer(_ url: URL, _ method: String) -> (Int, String, Data) {
        let parts = URLComponents(url: url, resolvingAgainstBaseURL: false)
        let query = parts?.queryItems ?? []
        func value(_ name: String) -> String? { query.first { $0.name == name }?.value }
        func json(_ object: Any, _ status: Int = 200) -> (Int, String, Data) {
            (status, "application/json", (try? JSONSerialization.data(withJSONObject: object)) ?? Data())
        }
        if url.path.hasPrefix("/img/") { return (200, "image/png", picture(url.lastPathComponent)) }
        if url.path.hasPrefix("/article/") { return (200, "text/html; charset=utf-8", Data(article.utf8)) }
        if url.path.contains("/gifs/") { return json(gifs) }
        guard url.path.contains("/xrpc/") else { return (404, "text/plain", Data()) }

        let mine = posts
        switch url.lastPathComponent {
        case "app.bsky.actor.getProfile": return json(person(value("actor")))
        case "app.bsky.actor.getProfiles":
            return json(["profiles": query.filter { $0.name == "actors" }.map { person($0.value) }])
        case "app.bsky.actor.getPreferences": return json(["preferences": []])
        case "app.bsky.actor.searchActors", "app.bsky.actor.getSuggestions":
            return json(["actors": Array(people.dropFirst())])
        case "app.bsky.feed.getTimeline", "app.bsky.feed.getFeed": return json(feed(mine))
        case "app.bsky.feed.getFeedGenerator":
            return json(["view": ["did": "did:web:shots.invalid", "acceptsInteractions": false]])
        case "app.bsky.feed.getAuthorFeed":
            let did = person(value("actor"))["did"] as? String
            return json(feed(mine.filter { ($0["author"] as? [String: Any])?["did"] as? String == did }))
        case "app.bsky.feed.searchPosts": return json(["posts": mine, "hitsTotal": mine.count])
        case "app.bsky.feed.getPosts":
            let asked = query.filter { $0.name == "uris" }.compactMap(\.value)
            return json(["posts": mine.filter { asked.contains($0["uri"] as? String ?? "") }])
        case "app.bsky.feed.getPostThread": return json(thread(value("uri")))
        case "app.bsky.notification.listNotifications": return json(["notifications": notifications])
        case "app.bsky.notification.getUnreadCount": return json(["count": 1])
        case "app.bsky.graph.getFollows": return json(["follows": Array(people.dropFirst())])
        case "app.bsky.graph.getFollowers": return json(["followers": Array(people.dropFirst())])
        case "app.bsky.graph.getBlocks": return json(["blocks": []])
        case "app.bsky.graph.getMutes": return json(["mutes": []])
        case "com.atproto.identity.resolveHandle": return json(["did": person(value("handle"))["did"]!])
        case "com.atproto.repo.listRecords": return json(["records": []])
        case "chat.bsky.convo.listConvos": return json(["convos": [convo("ana"), convo("group")]])
        case "chat.bsky.convo.listConvoRequests": return json(["requests": [convo("request")]])
        case "chat.bsky.convo.getConvo", "chat.bsky.convo.getConvoForMembers":
            return json(["convo": convo(value("convoId") ?? "ana")])
        case "chat.bsky.convo.getMessages": return json(messages(value("convoId")))
        case "chat.bsky.group.listJoinRequests": return json(["requests": []])
        default:
            if method == "POST" { return json(["uri": uri(0, "new"), "cid": "cid-new"]) }
            return json(["error": "RecordNotFound", "message": "Not found"], 400)
        }
    }

    // MARK: - Pictures and video, drawn here

    private static func tint(_ name: String, _ shift: CGFloat) -> UIColor {
        let seed = name.unicodeScalars.reduce(0) { $0 &+ Int($1.value) * 37 }
        return UIColor(hue: (CGFloat(seed % 360) / 360 + shift).truncatingRemainder(dividingBy: 1),
                       saturation: 0.55, brightness: 0.85, alpha: 1)
    }

    /// `face-*` is a round-friendly portrait; anything else is a landscape of hills.
    static func picture(_ name: String) -> Data {
        let size = name.hasPrefix("face") ? CGSize(width: 300, height: 300) : CGSize(width: 800, height: 600)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        return UIGraphicsImageRenderer(size: size, format: format).pngData { context in
            let w = size.width, h = size.height
            tint(name, 0).setFill()
            context.fill(CGRect(origin: .zero, size: size))
            if name.hasPrefix("face") {
                tint(name, 0.5).setFill()
                context.cgContext.fillEllipse(in: CGRect(x: w * 0.28, y: h * 0.18, width: w * 0.44, height: w * 0.44))
                context.cgContext.fillEllipse(in: CGRect(x: w * 0.12, y: h * 0.66, width: w * 0.76, height: h * 0.6))
                return
            }
            UIColor(white: 1, alpha: 0.85).setFill()
            context.cgContext.fillEllipse(in: CGRect(x: w * 0.68, y: h * 0.12, width: h * 0.18, height: h * 0.18))
            for (i, top) in [0.55, 0.68, 0.8].enumerated() {
                let hill = UIBezierPath()
                hill.move(to: CGPoint(x: 0, y: h * top))
                hill.addCurve(to: CGPoint(x: w, y: h * (top + 0.05)),
                              controlPoint1: CGPoint(x: w * 0.3, y: h * (top - 0.2 + 0.1 * Double(i))),
                              controlPoint2: CGPoint(x: w * 0.65, y: h * (top + 0.18 - 0.08 * Double(i))))
                hill.addLine(to: CGPoint(x: w, y: h))
                hill.addLine(to: CGPoint(x: 0, y: h))
                tint(name, 0.28 + 0.07 * CGFloat(i)).setFill()
                hill.fill()
            }
        }
    }

    /// A short silent clip made on the spot, so TV and Stream have something to play.
    static let video: URL = {
        let file = FileManager.default.temporaryDirectory.appendingPathComponent("shots-clip.mp4")
        try? FileManager.default.removeItem(at: file)
        guard let writer = try? AVAssetWriter(outputURL: file, fileType: .mp4) else { return file }
        let width = 360, height = 640
        let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: width, AVVideoHeightKey: height])
        let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
            kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height])
        writer.add(input)
        guard writer.startWriting() else { return file }
        writer.startSession(atSourceTime: .zero)
        for frame in 0..<60 {
            var buffer: CVPixelBuffer?
            CVPixelBufferCreate(nil, width, height, kCVPixelFormatType_32BGRA,
                                [kCVPixelBufferCGBitmapContextCompatibilityKey: true] as CFDictionary, &buffer)
            guard let buffer else { break }
            CVPixelBufferLockBaseAddress(buffer, [])
            if let draw = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height,
                                    bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
                                    space: CGColorSpaceCreateDeviceRGB(),
                                    bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue) {
                draw.setFillColor(red: 0.16, green: 0.33, blue: 0.45, alpha: 1)
                draw.fill(CGRect(x: 0, y: 0, width: width, height: height))
                draw.setFillColor(red: 0.95, green: 0.78, blue: 0.35, alpha: 1)
                draw.fillEllipse(in: CGRect(x: 110, y: 250, width: 140, height: 140))
            }
            CVPixelBufferUnlockBaseAddress(buffer, [])
            var waited = 0
            while !input.isReadyForMoreMediaData, waited < 200 { Thread.sleep(forTimeInterval: 0.005); waited += 1 }
            adaptor.append(buffer, withPresentationTime: CMTime(value: CMTimeValue(frame), timescale: 30))
        }
        input.markAsFinished()
        let done = DispatchSemaphore(value: 0)
        writer.finishWriting { done.signal() }
        _ = done.wait(timeout: .now() + 10)
        return file
    }()
}

/// Every http and https request the capture build makes stops here.
nonisolated final class ShotsURLProtocol: URLProtocol {
    override class func canInit(with request: URLRequest) -> Bool {
        ["http", "https"].contains(request.url?.scheme?.lowercased() ?? "")
    }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        guard let url = request.url else { return }
        let (status, type, data) = ShotsServer.answer(url, request.httpMethod ?? "GET")
        let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1",
                                       headerFields: ["Content-Type": type, "Content-Length": "\(data.count)"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: data)
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}
#endif
