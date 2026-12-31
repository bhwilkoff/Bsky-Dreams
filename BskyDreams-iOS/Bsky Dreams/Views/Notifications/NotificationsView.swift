import SwiftUI
import UserNotifications

// MARK: - Notification Group
// Groups consecutive likes/reposts that share the same subject URI

struct NotificationGroup: Identifiable {
    let id: String
    let notifications: [BskyNotification]
    var subjectText: String? = nil

    var primary: BskyNotification { notifications[0] }

    var displayText: String {
        guard notifications.count > 1 else { return "" }
        let extra = notifications.count - 1
        return "+\(extra) more"
    }

    var isGrouped: Bool { notifications.count > 1 }
}

struct NotificationsView: View {
    @State private var mastheadVisible = true   // bar title shows only once it scrolls away (§13.11)
    @Environment(AuthManager.self) private var auth
    @Environment(AppStore.self) private var store
    @Environment(NetworkMonitor.self) private var network

    @State private var notifications: [BskyNotification] = []
    @State private var groups: [NotificationGroup] = []
    @State private var cursor: String?
    @State private var isLoading = false
    @State private var errorMessage: String?
    /// The first load has finished. Until then an empty list means nothing.
    @State private var hasLoaded = false

    var body: some View {
        VStack(spacing: 0) {
            if network.isOffline { NBOfflineBanner() }
            if let errorMessage {
                NBErrorBanner(
                    message: errorMessage,
                    retry: { self.errorMessage = nil; Task { await load() } },
                    onDismiss: { self.errorMessage = nil }
                )
            }
            Group {
                if (isLoading || !hasLoaded) && notifications.isEmpty && errorMessage == nil {
                    ProgressView("Loading notifications...")
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else if groups.isEmpty && errorMessage != nil {
                    Color.clear   // the banner above says what happened and offers Retry
                } else if groups.isEmpty {
                    NBEmptyState(
                        icon: "bell.slash",
                        title: "Nothing new",
                        message: "You're all caught up."
                    )
                } else {
                    notificationList
                }
            }
        }
        .nbNavBar(title: mastheadVisible ? "" : "Notifications", leading: { NBHamburger() }, trailing: {
            Button("Mark All Read", systemImage: "checkmark.circle") { markAllRead() }
        })
        .task {
            // Ask for notification permission HERE, in context (HIG): the person has
            // just opened Notifications, so the prompt explains itself. It used to fire
            // seconds after first sign-in, before the app had shown any reason.
            // Load FIRST — requestAuthorization awaits the person's answer.
            await load()
            let center = UNUserNotificationCenter.current()
            if await center.notificationSettings().authorizationStatus == .notDetermined {
                #if !SHOTS   // a system prompt would cover the picture
                _ = try? await center.requestAuthorization(options: [.alert, .badge, .sound])
                #endif
            }
        }
    }

    private var notificationList: some View {
        ScrollViewReader { proxy in
        ScrollView {
            LazyVStack(spacing: 0) {
                Color.clear.frame(height: 0).id("notif-top")
                NBMasthead(kicker: "Notifications", headline: "What's new with you",
                           deck: "Replies, follows and likes, newest first.",
                           onVisibleChange: { mastheadVisible = $0 })
                    .padding(.bottom, 6)
                ForEach(groups) { group in
                    NotificationGroupRowView(group: group)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)
                        // Unread: the accent dash at the leading edge (§13.9).
                        .overlay(alignment: .topLeading) {
                            if !group.primary.isRead {
                                NBUnreadMark().padding(.top, 20).padding(.leading, 3)
                            }
                        }
                        .onAppear {
                            if group.id == groups.last?.id {
                                Task { await loadMore() }
                            }
                        }
                    // Items in a sequence: the dotted list rule, from where the text starts.
                    NBListRule()
                        .padding(.leading, 68)
                        .padding(.trailing, 12)
                }
                if isLoading {
                    ProgressView().frame(maxWidth: .infinity).padding()
                } else if cursor == nil && !groups.isEmpty {
                    // End-of-list cue: a short list otherwise just ends in blank space.
                    Text("You're all caught up")
                        .font(.inter(12))
                        .foregroundStyle(Color.nbTextSecondary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 20)
                }
            }
            .nbReadableWidth()
        }
        .scrollIndicators(.hidden)
        .refreshable { await load() }
        }
    }

    // MARK: - Grouping

    private func buildGroups(from notifs: [BskyNotification]) -> [NotificationGroup] {
        var result: [NotificationGroup] = []
        var i = 0
        while i < notifs.count {
            let n = notifs[i]
            // Group likes/reposts (including via-repost variants) that share the same reasonSubject
            let isGroupable = [.like, .repost, .likeViaRepost, .repostViaRepost].contains(n.reason)
            if isGroupable, let subject = n.reasonSubject {
                var grouped = [n]
                var j = i + 1
                while j < notifs.count {
                    let m = notifs[j]
                    if m.reason == n.reason && m.reasonSubject == subject {
                        grouped.append(m)
                        j += 1
                    } else {
                        break
                    }
                }
                result.append(NotificationGroup(id: n.uri, notifications: grouped))
                i = j
            } else {
                result.append(NotificationGroup(id: n.uri, notifications: [n]))
                i += 1
            }
        }
        return result
    }

    // MARK: - Subject text fetching

    private func enrichGroupsWithSubjectText(_ groups: inout [NotificationGroup]) async {
        let subjectReasons: Set<BskyNotification.NotificationReason> = [.like, .repost, .likeViaRepost, .repostViaRepost]
        let subjectURIs = groups
            .compactMap { g -> String? in
                guard subjectReasons.contains(g.primary.reason) else { return nil }
                return g.primary.reasonSubject
            }
        guard !subjectURIs.isEmpty else { return }
        let uniqueURIs = Array(Set(subjectURIs))
        guard let posts = try? await ATProtocolClient.shared.getPosts(uris: uniqueURIs) else { return }
        let textMap = Dictionary(posts.map { ($0.uri, $0.record.text) }, uniquingKeysWith: { a, _ in a })
        for i in groups.indices {
            if let subject = groups[i].primary.reasonSubject,
               let text = textMap[subject], !text.isEmpty {
                groups[i].subjectText = text
            }
        }
    }

    // MARK: - Data Loading

    private func load() async {
        isLoading = true
        defer { isLoading = false; hasLoaded = true }
        do {
            let resp = try await ATProtocolClient.shared.listNotifications()
            // Merge: prepend genuinely new notifications, preserve cached older ones
            let existingURIs = Set(notifications.map { $0.uri })
            let freshOnly = resp.notifications.filter { !existingURIs.contains($0.uri) }
            let merged = freshOnly + notifications
            var newGroups = buildGroups(from: merged)
            await enrichGroupsWithSubjectText(&newGroups)
            notifications = merged
            cursor = resp.cursor
            groups = newGroups
            store.unreadNotificationCount = 0
            UNUserNotificationCenter.current().setBadgeCount(0) { _ in }
            try? await ATProtocolClient.shared.updateNotificationsSeen()
            errorMessage = nil
        } catch {
            errorMessage = "Couldn't load notifications. \(error.localizedDescription)"
        }
    }

    private func loadMore() async {
        guard !isLoading, cursor != nil else { return }   // nil cursor = end (or not loaded): don't refetch page 1
        isLoading = true
        defer { isLoading = false }
        do {
            let resp = try await ATProtocolClient.shared.listNotifications(cursor: cursor)
            let existingURIs = Set(notifications.map { $0.uri })
            let newOnes = resp.notifications.filter { !existingURIs.contains($0.uri) }
            notifications.append(contentsOf: newOnes)
            cursor = resp.cursor
            var newGroups = buildGroups(from: notifications)
            await enrichGroupsWithSubjectText(&newGroups)
            groups = newGroups
        } catch {
            errorMessage = "Couldn't load more notifications. \(error.localizedDescription)"
        }
    }

    private func markAllRead() {
        Haptics.success()
        notifications = notifications.map { var n = $0; n.isRead = true; return n }
        groups = groups.map { g in
            var updated = g
            updated = NotificationGroup(
                id: g.id,
                notifications: g.notifications.map { var n = $0; n.isRead = true; return n },
                subjectText: g.subjectText
            )
            return updated
        }
        store.unreadNotificationCount = 0
        UNUserNotificationCenter.current().setBadgeCount(0) { _ in }
        Task { try? await ATProtocolClient.shared.updateNotificationsSeen() }
    }
}

// MARK: - Notification Group Row

struct NotificationGroupRowView: View {
    let group: NotificationGroup
    @Environment(AppStore.self) private var store
    @Environment(\.navColumn) private var navColumn

    private var notification: BskyNotification { group.primary }

    var accentColor: Color {
        switch notification.reason {
        case .like, .likeViaRepost: return .nbAccent
        case .repost, .repostViaRepost: return .nbLime
        // Follows: a quiet neutral, so like (accent) and follow don't share a colour
        // when the accent is blue (audit 2026-11-28).
        case .follow, .starterpackJoined: return Color(.systemGray)
        default: return .nbBlack
        }
    }

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            // Avatar stack — show up to 3 avatars for grouped notifications
            avatarStack

            VStack(alignment: .leading, spacing: 4) {
                // Author names + reason
                authorLine

                // Subject post text (for likes/reposts) or reply text
                if let subjectText = group.subjectText, !subjectText.isEmpty {
                    Text(subjectText)
                        .font(.inter(13))
                        .foregroundStyle(Color.nbTextSecondary)
                        .lineLimit(2)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(Color.nbBorder.opacity(0.2))
                } else if let text = notification.record?.text, !text.isEmpty {
                    Text(text)
                        .font(.inter(13))
                        .foregroundStyle(Color.nbTextSecondary)
                        .lineLimit(2)
                }

                let when = ATDate.relative(notification.indexedAt)
                if !when.isEmpty {
                    Text(when)
                        .font(.inter(12))
                        .foregroundStyle(Color.nbTextTertiary)
                }
            }

            Spacer()
        }
        .padding(.vertical, 6)
        .contentShape(Rectangle())
        .onTapGesture { navigate() }
        // One element: a button that opens the post, with the profile as a named action.
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spokenLabel)
        .accessibilityValue(notification.isRead ? "" : "Unread")
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { navigate() }
        .accessibilityAction(named: "View \(notification.author.name)'s profile") {
            store.openProfile(notification.author.did, column: navColumn)
        }
    }

    private var spokenLabel: String {
        let others = group.isGrouped ? " and \(group.notifications.count - 1) others" : ""
        let text = group.subjectText ?? notification.record?.text ?? ""
        return ["\(notification.author.name)\(others) \(notification.reason.displayName)",
                text, ATDate.relative(notification.indexedAt)]
            .filter { !$0.isEmpty }.joined(separator: ", ")
    }

    @ViewBuilder
    private var avatarStack: some View {
        let avatars = group.notifications.prefix(3)
        ZStack(alignment: .bottomTrailing) {
            if avatars.count > 1 {
                // Stacked avatars
                ZStack(alignment: .topLeading) {
                    ForEach(Array(avatars.enumerated().reversed()), id: \.element.id) { idx, notif in
                        Button {
                            store.openProfile(notif.author.did, column: navColumn)
                        } label: {
                            AvatarView(url: notif.author.avatar, size: 36)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("View \(notif.author.name)'s profile")
                        .offset(x: CGFloat(idx) * 10, y: CGFloat(idx) * 6)
                    }
                }
                .frame(width: 56, height: 50)
            } else {
                Button {
                    store.openProfile(notification.author.did, column: navColumn)
                } label: {
                    AvatarView(url: notification.author.avatar, size: 44)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("View \(notification.author.name)'s profile")
            }

            Image(systemName: notification.reason.icon)
                .font(.system(size: 12, weight: .bold))
                // White on lime is ~1.6:1 — lime badges get fixed near-black.
                .foregroundStyle(accentColor == .nbLime ? Color(hex: "#0A0A0A") : .white)
                .padding(4)
                .background(accentColor)
                .clipShape(.circle)
                .offset(x: 4, y: 4)
        }
    }

    @ViewBuilder
    private var authorLine: some View {
        if group.isGrouped {
            Group {
                Text(notification.author.name)
                    .font(.inter(14, weight: .semibold))
                + Text(" and \(group.notifications.count - 1) others")
                    .font(.inter(14))
                + Text(" \(notification.reason.displayName)")
                    .font(.inter(14))
            }
            .foregroundStyle(Color.nbBlack)
        } else {
            Group {
                Text(notification.author.name)
                    .font(.inter(14, weight: .semibold))
                + Text(" \(notification.reason.displayName)")
                    .font(.inter(14))
            }
            .foregroundStyle(Color.nbBlack)
        }
    }

    private func navigate() {
        switch notification.reason {
        case .follow, .starterpackJoined:
            store.openProfile(notification.author.did, column: navColumn)
        case .like, .repost, .likeViaRepost, .repostViaRepost:
            if let subject = notification.reasonSubject {
                store.openPost(uri: subject, post: nil, column: navColumn)
            }
        case .reply, .mention, .quote:
            store.openPost(uri: notification.uri, post: nil, column: navColumn)
        case .unknown:
            // Best-effort: try reasonSubject first, fall back to notification URI, then profile
            if let subject = notification.reasonSubject {
                store.openPost(uri: subject, post: nil, column: navColumn)
            } else {
                store.openPost(uri: notification.uri, post: nil, column: navColumn)
            }
        }
    }
}
