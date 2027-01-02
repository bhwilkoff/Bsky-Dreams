#!/usr/bin/env python3
"""The iPhone's preference sync, Reader history, feed filters and feed lessons, compiled and run.

The project has no unit test target, so this compiles the plain-Foundation part of
AppStore.swift (between the `sync-core` marks) with a driver, using `swiftc`. It
also checks the iPhone hides the same words as the website.
"""
import pathlib
import re
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
APP = ROOT / "BskyDreams-iOS" / "Bsky Dreams"

DRIVER = r'''
var failures = 0
func check(_ ok: Bool, _ what: String) {
    if !ok { failures += 1; print("FAIL: \(what)") }
}
let now = Date(timeIntervalSince1970: 2_000_000)

// A record as js/app.js writes it, plus a field this app has never heard of.
let web: [String: Any] = [
    "$type": "app.bsky-dreams.prefs",
    "savedChannels": [["id": "1700000000000", "name": "Art", "query": "#art",
                       "lastSeenAt": "2026-12-01T00:00:00Z", "unreadCount": 4] as [String: Any]],
    "channelsSavedAt": 1_000,
    "uiPrefs": ["hideAdult": false],
    "feedFilters": ["categories": ["sports"], "custom": ["nft"]],
    "somethingNew": "keep me",
]
let art = SyncedChannel(id: "1700000000000", name: "Art", query: "#art")
let mine = SyncedChannel(id: "IOS-1", name: "Birds", query: "birds", type: "timeline")

// A fresh iPhone takes what the website has, and writes nothing back.
let untouched = SyncedPrefs()
let first = PrefsMerge.merge(base: untouched, local: untouched,
                             cloud: PrefsMerge.parse(web, fallback: untouched))
check(first == SyncedPrefs(channels: [art], hideAdult: false, categories: ["sports"], keywords: ["nft"]),
      "a fresh iPhone takes the website's preferences")
check(!PrefsMerge.needsWrite(first, over: web), "nothing to write when nothing differs")

// Channels saved on the phone before it ever synced reach the website; nothing is lost.
let union = PrefsMerge.merge(base: untouched, local: SyncedPrefs(channels: [mine]),
                             cloud: PrefsMerge.parse(web, fallback: untouched))
check(union.channels == [art, mine], "first sync keeps both devices' channels")
let written = PrefsMerge.record(union, over: web, now: now)
let rows = written["savedChannels"] as? [[String: Any]] ?? []
check(rows.count == 2, "both channels are written")
check(rows.first?["unreadCount"] as? Int == 4 && rows.first?["lastSeenAt"] as? String == "2026-12-01T00:00:00Z",
      "the website's own channel fields survive")
check(rows.last?["type"] as? String == "timeline", "the website opens it as a timeline")
check(rows.first?["type"] == nil, "a search channel carries no type, as on the website")
check(PrefsMerge.parse(["savedChannels": [["id": "1", "name": "Then", "query": "moon", "type": "timeline"]]],
                       fallback: untouched).channels.first?.type == "timeline",
      "a website timeline arrives as a timeline")
check(written["somethingNew"] as? String == "keep me", "unknown fields survive")
check(written["channelsSavedAt"] as? Int == 2_000_000_000, "new channels are dated so the website takes them")

// The same search saved on both before the first sync is one channel.
let twin = SyncedChannel(id: "IOS-2", name: "My art", query: "#ART")
check(PrefsMerge.merge(base: untouched, local: SyncedPrefs(channels: [twin]),
                       cloud: SyncedPrefs(channels: [art])).channels == [art],
      "one channel per search")

// Deletions travel both ways after a sync.
let agreed = SyncedPrefs(channels: [art, mine])
check(PrefsMerge.merge(base: agreed, local: agreed, cloud: SyncedPrefs(channels: [mine])).channels == [mine],
      "deleted on the website, gone here")
check(PrefsMerge.merge(base: agreed, local: SyncedPrefs(channels: [art]), cloud: agreed).channels == [art],
      "deleted here, gone from the record")

// A rename on the website arrives; a change made here while offline is not undone.
var renamed = art; renamed.name = "Painting"
check(PrefsMerge.merge(base: agreed, local: agreed, cloud: SyncedPrefs(channels: [renamed, mine])).channels
        == [renamed, mine], "a website rename arrives")
var off = agreed; off.keywords = ["crypto"]
check(PrefsMerge.merge(base: agreed, local: off, cloud: agreed).keywords == ["crypto"],
      "an offline change beats the old record")

// Changing only filters must not make the website replace its channels.
var filtered = first; filtered.categories = ["news"]
check(PrefsMerge.needsWrite(filtered, over: web), "a filter change is written")
check(PrefsMerge.record(filtered, over: web, now: now)["channelsSavedAt"] as? Int == 1_000,
      "a filter change keeps the channels' date")

// A record missing a field changes nothing about it.
check(PrefsMerge.parse(["uiPrefs": ["hideAdult": false]], fallback: agreed).channels == agreed.channels,
      "a missing channel list is not an empty one")
check(!PrefsMerge.needsWrite(untouched, over: nil), "no record is created for untouched settings")

// Reader history.
check(ReaderHistory.adding(["c", "a", "d"], to: ["a", "b"], cap: 3) == ["b", "c", "d"],
      "read articles keep the newest, without repeats")
let cards = [("u1", 1, "first"), ("u2", 0, "other"), ("u1", 9, "popular")]
check(ReaderHistory.onePerArticle(cards, url: { $0.0 }, score: { $0.1 }).map { $0.2 } == ["popular", "other"],
      "one card per article, the busiest post, in first place")

// Feed filters.
let words = ["sports": ["nba"], "news": ["war"]]
check(FeedFilterRules.hides("The NBA tonight", categories: ["sports"], words: words, keywords: []),
      "a chosen category hides its words")
check(!FeedFilterRules.hides("The NBA tonight", categories: ["news"], words: words, keywords: []),
      "other categories do not")
check(FeedFilterRules.hides("New NFT drop", categories: [], words: words,
                            keywords: FeedFilterRules.list(" NFT, ,crypto ")), "keywords hide")

// Sharing is off until the person turns it on, per account: the record is public.
let defaults = UserDefaults(suiteName: "ios-sync-check")!
defaults.removePersistentDomain(forName: "ios-sync-check")
var reads = 0, writes = 0, applied = 0
@MainActor func exchange(_ record: [String: Any]?, local: SyncedPrefs, during: () -> Void = {}) async {
    try! await PrefsExchange.run(
        allowed: { PrefsShare.isOn("did:a", in: defaults) },
        read: { reads += 1; during(); return record },
        base: { SyncedPrefs() },
        local: { local },
        apply: { _ in applied += 1 },
        write: { _ in writes += 1 },
        agreed: { defaults.set(try JSONEncoder().encode($0), forKey: PrefsShare.base("did:a")) })
}
let onPhone = SyncedPrefs(channels: [mine], keywords: ["crypto"])
await exchange(nil, local: onPhone)
await exchange(web, local: onPhone)
check(reads == 0 && writes == 0 && applied == 0, "nothing on the phone is published before sharing is on")
PrefsShare.set(true, did: "did:a", in: defaults)
check(!PrefsShare.isOn("did:b", in: defaults), "one account's choice is not another's")
await exchange(web, local: onPhone)
check(writes == 1, "turning it on shares")
await exchange(web, local: onPhone, during: { PrefsShare.set(false, did: "did:a", in: defaults) })
check(writes == 1, "turned off while the record loads, nothing is written")
check(defaults.data(forKey: PrefsShare.base("did:a")) == nil,
      "turning it off forgets the agreement, so turning it on again deletes nothing")
await exchange(web, local: SyncedPrefs())
check(writes == 1, "turning it off writes nothing, so the website keeps its record")
defaults.removePersistentDomain(forName: "ios-sync-check")

// Who can reply: the defaults write nothing; a choice writes one record under the post's rkey.
let at = "at://did:plc:me/app.bsky.feed.post/3kabc"
check(PostGate().writes(post: at, now: now).isEmpty, "everyone may reply and quote writes no record")
let limited = PostGate(replies: .following).writes(post: at, now: now)
check(limited.count == 1 && limited.first?.collection == "app.bsky.feed.threadgate"
        && limited.first?.rkey == "3kabc" && limited.first?.record["post"] as? String == at,
      "a reply limit is one threadgate record with the post's rkey")
check((limited.first?.record["allow"] as? [[String: String]])?.first?["$type"]
        == "app.bsky.feed.threadgate#followingRule", "Following uses the following rule")
check(PostGate(allowQuotes: false).writes(post: at, now: now).map(\.collection) == ["app.bsky.feed.postgate"],
      "no quotes is one postgate record")

// Search says "nothing" only about a finished search for the words in the field.
let moon = SearchState.Request(query: "moon", mode: "Posts", sort: "latest")
func state(_ query: String, _ searched: SearchState.Request?, loading: Bool = false,
           results: Bool = false, error: Bool = false) -> SearchState {
    SearchState.of(query: query, searched: searched, isLoading: loading, hasResults: results, hasError: error)
}
check(state("m", nil) == .prompt, "typing without submitting is not an empty result")
check(state("moons", moon) == .prompt, "edited words have not been searched")
check(state("moon", moon, loading: true) == .loading, "a search in flight is loading")
check(state("moon", moon) == .nothing, "a finished empty search says so")
check(state("moon", moon, error: true) == .failed, "a failure is not an empty result")
check(moon != SearchState.Request(query: "moon", mode: "People", sort: "latest"),
      "a late answer for the old mode no longer matches")

// What blocks and mutes teach the feeds: the cases the website runs too.
struct Cases: Decodable {
    struct Account: Decodable { let handle: String; let displayName: String?; let description: String?
        var bio: FeedLessons.Bio { .init(handle: handle, displayName: displayName, description: description) } }
    struct Learn: Decodable { let why: String; let expect: [String]; let removed: [String]?; let own: [String]?
        let follows: [Account]?; let blockedCount: Int? }
    struct Judge: Decodable { let why: String; let handle: String; let description: String?; let text: String
        let alt: String?; let following: Bool?; let repostedByFollowed: Bool?; let quotesBlocked: Bool?; let expect: String }
    let blocked: [Account]; let follows: [Account]; let learn: [Learn]; let terms: [String]; let judge: [Judge]
}
func load<T: Decodable>(_ path: String) -> T {
    try! JSONDecoder().decode(T.self, from: Data(contentsOf: URL(fileURLWithPath: path)))
}
let cases: Cases = load(CommandLine.arguments[1])
let lessonWords: [String: [String]] = load(CommandLine.arguments[2])
for c in cases.learn {
    let learned = FeedLessons.learn(
        blocked: cases.blocked.prefix(c.blockedCount ?? cases.blocked.count).map { $0.bio },
        follows: (c.follows ?? cases.follows).map { $0.bio },
        own: Set(c.own ?? []), removed: Set(c.removed ?? []), words: lessonWords)
    check(learned == c.expect, "\(c.why): learned \(learned)")
}
for c in cases.judge {
    let tags = c.text.lowercased().split(separator: " ").filter { $0.hasPrefix("#") }.map { String($0.dropFirst()) }
    let verdict = FeedLessons.verdict(
        of: .init(handle: c.handle, displayName: nil, description: c.description), tags: Set(tags),
        said: c.text + " " + (c.alt ?? ""), quotesHidden: c.quotesBlocked ?? false,
        familiar: c.following ?? c.repostedByFollowed ?? false, terms: cases.terms)
    check(verdict.rawValue == c.expect, "\(c.why): \(verdict.rawValue)")
}

// Pictures. SEEN RED: on the 1.53 code a 12 MP photo came out 4096 px wide and 4.7 MB.
var tried: [Int] = []
let never = PictureFit.firstFit(maxBytes: 100) { side, _ in tried.append(side); return Data(count: 101) }
check(never == nil, "a picture that will not fit is never handed back to be sent")
check(tried.min()! < 128, "it keeps shrinking until the picture is tiny")
check(PictureFit.firstFit(maxBytes: 1_000) { side, q in Data(count: Int(Double(side) * q)) }?.count ?? .max <= 1_000,
      "what is handed back is inside the limit")
check(PlainWords.refusal(400, "InvalidRequest. Invalid app.bsky.feed.post record: blob too big (maximum 2000000, got 2353166)")
      == PlainWords.pictureTooBig, "the owner's refusal reads as words")
check(PlainWords.refusal(400, "InvalidRequest. Invalid app.bsky.feed.post record: text too long")
      == "Bluesky didn't accept that. Change it, then try again.", "no protocol names on screen")
check(PlainWords.refusal(400, "ConvoLocked. This conversation is locked") == "This conversation is locked",
      "a readable sentence from Bluesky stays")
check(PlainWords.refusal(502, "Unknown error") == "Bluesky is having trouble. Try again in a few minutes.", "a server fault")

#if canImport(ImageIO)
// Real bytes: grain over color, 12 MP, which compresses about as badly as a photo can.
var pixels = [UInt8](repeating: 255, count: 4032 * 3024 * 4)
var seed: UInt64 = 0x9E3779B97F4A7C15
for i in 0..<pixels.count where i % 4 != 3 {
    seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17
    pixels[i] = UInt8(truncatingIfNeeded: seed)
}
let grain = CGContext(data: &pixels, width: 4032, height: 3024, bitsPerComponent: 8, bytesPerRow: 4032 * 4,
                      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!.makeImage()!
let big = NSMutableData()
let writer = CGImageDestinationCreateWithData(big, "public.jpeg" as CFString, 1, nil)!
// Held sideways, as a phone photo often is.
CGImageDestinationAddImage(writer, grain, [kCGImagePropertyOrientation: 6] as CFDictionary)
check(CGImageDestinationFinalize(writer) && big.length > 2_000_000, "the test photo is over the limit")
if let sent = PictureFit.forUpload(big as Data),
   let read = CGImageSourceCreateWithData(sent as CFData, nil),
   let info = CGImageSourceCopyPropertiesAtIndex(read, 0, nil) as? [CFString: Any],
   let w = info[kCGImagePropertyPixelWidth] as? Int, let h = info[kCGImagePropertyPixelHeight] as? Int {
    check(sent.count <= 950_000, "a detailed 12 MP photo goes up inside the limit, not \(sent.count) bytes")
    check(max(w, h) <= 2048 && h > w, "2048 pixels at most and upright, not \(w)x\(h)")
} else {
    check(false, "a large photo can be sent at all")
}
#endif

if failures > 0 { exit(1) }
print("ios sync: all checks passed")
'''


# MEASURES (design): Home's posts start under the feed picker, with no large header above them
# IF RED (2): hold the merge; the header the owner had removed is back on Home
# SEEN RED: BskyDreams-iOS/Bsky Dreams/Views/Feed/FeedView.swift: `feedModeToggle\n` -> `Text("x").font(.largeTitle)\n`
# EXPECTS: docs/iOS-DESIGN.md 13.1: "None on Home's three feeds"
# SOURCE RULE: the app has no test target, and no check here draws Home. It knows the masthead,
# its kicker, and title-sized or display type in FeedView, not a header built some other way.
def home_has_no_masthead() -> bool:
    home = (APP / "Views" / "Feed" / "FeedView.swift").read_text()
    home = home.split("struct FeedView: View {", 1)[1].split("// MARK: - Saved", 1)[0]
    return not re.search(r"NBMasthead\(|NBKicker\(|\.syne\(|\.font\((Font)?\.(largeTitle|title)", home)


def main() -> int:
    if not home_has_no_masthead():
        print("FAIL: a Home feed has a large header again (iOS-DESIGN 13.1; owner, 2027-01-01)")
        return 1
    # The app target copies what is in this folder; a file elsewhere never reaches the phone.
    for name in ("filter-words.json", "lesson-words.json"):
        if (ROOT / "js" / name).read_bytes() != (APP / "Bsky Dreams" / name).read_bytes():
            print(f"FAIL: the iPhone's {name} differs from js/{name}")
            return 1
    source = (APP / "Store" / "AppStore.swift").read_text()
    core = source.split("// sync-core:begin\n", 1)[1].split("// sync-core:end", 1)[0]
    core += source.split("// image-fit:begin\n", 1)[1].split("// image-fit:end", 1)[0]
    with tempfile.TemporaryDirectory() as tmp:
        program = pathlib.Path(tmp) / "main.swift"
        program.write_text("import Foundation\n#if canImport(ImageIO)\nimport ImageIO\n#endif\n" + core + DRIVER)
        binary = pathlib.Path(tmp) / "check"
        subprocess.run(["swiftc", "-swift-version", "5", str(program), "-o", str(binary)], check=True)
        return subprocess.run([str(binary), str(ROOT / "tools" / "lesson-cases.json"),
                               str(ROOT / "js" / "lesson-words.json")]).returncode


if __name__ == "__main__":
    sys.exit(main())
