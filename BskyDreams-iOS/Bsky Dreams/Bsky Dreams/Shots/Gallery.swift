#if DEBUG && SHOTS
import SwiftUI

/// The capture build's screens that no launch door reaches: each opens as the app presents
/// it, over the screen it opens from, with invented data (APP_SHOW, tools/shots.json). An
/// unknown name is said in full view, so a typing mistake is refused and never reads as Home.
struct Gallery: ViewModifier {
    @Environment(AppStore.self) private var store
    @State private var shown: Screen?
    @State private var cover: Screen?
    private static let name = ShotsServer.env["APP_SHOW"]

    func body(content: Content) -> some View {
        content
            .sheet(item: $shown) { screen($0.name) }
            .fullScreenCover(item: $cover) { screen($0.name) }
            .task { await open() }
    }

    private func open() async {
        UIView.setAnimationsEnabled(false)
        if ShotsServer.env["APP_LANDSCAPE"] == "1" {
            try? await Task.sleep(for: .milliseconds(300))
            (UIApplication.shared.connectedScenes.first as? UIWindowScene)?
                .requestGeometryUpdate(.iOS(interfaceOrientations: .landscapeRight))
        }
        guard let name = Self.name else { return }
        // After the launch doors (BSKY_START_VIEW) have chosen the screen underneath.
        try? await Task.sleep(for: .seconds(2.5))
        switch name {
        case "ComposeView":
            store.composeText = "Seeds are alive. Discuss."
            store.showComposeSheet = true
        case "ChatView":
            store.openChat(ShotsServer.decode(Conversation.self, ShotsServer.convo("group")))
        case "NBUndoBanner":
            store.undoNotice = AppStore.UndoNotice(message: "Muted @leeokafor.example", undo: {})
        case "LightboxView":
            cover = Screen(name: name)
        default:
            shown = Screen(name: name)
        }
    }

    private var me: String { ShotsServer.myDid }

    private func post(_ index: Int) -> PostView {
        ShotsServer.decode(PostView.self, ShotsServer.posts[index])
    }

    private func convo(_ id: String) -> Conversation {
        ShotsServer.decode(Conversation.self, ShotsServer.convo(id))
    }

    private var sample: ComposeImage {
        ComposeImage(imageData: ShotsServer.picture("hill-wax"))
    }

    @ViewBuilder
    private func screen(_ name: String) -> some View {
        switch name {
        case "AltTextSheet":
            AltTextSheet(image: sample) { _ in }
        case "GifPickerView":
            GifPickerView { _ in }
        case "ArticleReaderSheet":
            ArticleReaderSheet(card: ShotsServer.decode(ExternalCard.self, ShotsServer.articleCard), post: post(4))
        case "LightboxView":
            LightboxView(images: post(1).embed?.images ?? [], startIndex: 0)
        case "ReportSheet":
            ReportSheet(title: "Report Post") { _, _ in }
        case "ShareOptionsView":
            ShareOptionsView(post: post(0))
        case "ShareSheet":
            // Never on a real device: the system's share sheet names that device owner's
            // contacts, with their photos, and these pictures are public. A device run is
            // refused here, so only the simulator's picture is ever kept.
            #if targetEnvironment(simulator)
            ShareSheet(activityItems: [URL(string: "https://bskydreams.com")!])
                .presentationDetents([.medium, .large])
            #else
            Text("Taken on a simulator only").font(.largeTitle).padding()
            #endif
        case "NewConversationView":
            NewConversationView(myDid: me) { _ in }
        case "RequestsInboxView":
            RequestsInboxView(requests: [convo("request")], myDid: me, onAccept: { _ in }, onDecline: { _ in })
        case "GroupSheetView":
            GroupSheetView(convo: convo("group"), myDid: me, onConvoUpdated: { _ in }, onLeft: {})
        case "AddPeopleView":
            AddPeopleView(myDid: me, existingDids: [ShotsServer.anaDid]) { _ in }
        default:
            Text("NO SUCH SCREEN: \(name)").font(.largeTitle).padding()
        }
    }

    private struct Screen: Identifiable { let name: String; var id: String { name } }
}

extension View {
    func shotsGallery() -> some View { modifier(Gallery()) }
}
#endif
