import SwiftUI
import AVKit
import AVFoundation
import Photos
import WebKit

// MARK: - Media layout (iOS-DESIGN §7.4)
//
// Every piece of post media is laid out from its own aspect ratio, which the API sends
// with the post, so the space is right BEFORE the pixels arrive: no fixed heights, no
// jump when an image loads, no jump when a video starts. Owner (2026-11-28): "improve the
// way that images, videos, gifs, and other media display."

enum MediaAspect {
    /// The frame is the media's own shape between 1:2 and 3:1. Taller (long screenshots)
    /// is cropped from the top; wider is cropped from the centre; the lightbox has it all.
    /// (A first pass framed everything taller than 4:5 in a full-width 4:5 box over a blur:
    /// on device a screenshot became a sliver between two blurry bands, owner 2026-11-28.)
    static func clamp(_ ratio: CGFloat) -> CGFloat { min(max(ratio, 0.5), 3) }

    static func of(_ r: EmbedImage.AspectRatio?) -> CGFloat? {
        guard let r, r.width > 0, r.height > 0 else { return nil }
        return CGFloat(r.width) / CGFloat(r.height)
    }

    /// The tallest a post's media may be in a column this tall: about two thirds of what
    /// you can see, so the words around it stay on screen. Fixed fallback when unknown
    /// (a sheet, a cover).
    static func maxHeight(column h: CGFloat, share: CGFloat = 0.66, fallback: CGFloat = 520) -> CGFloat {
        guard h > 100 else { return fallback }
        return min(max(h * share, 220), 680)
    }
}

/// Lays media out at `aspect`. Full width when that fits under `maxHeight`; when it
/// doesn't and `shrinks` is on (photos, video, GIFs), the height stops at the cap and the
/// WIDTH follows the shape, so tall media is narrower rather than barred or cropped. With
/// `shrinks` off (link and article images, grids), the width stays and the cap crops.
/// A Layout, so nothing is measured after the fact and there's no feedback loop.
struct AspectBox: Layout {
    var aspect: CGFloat
    var maxHeight: CGFloat = .infinity
    var shrinks: Bool = false

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        var w = proposal.width ?? 340
        if !w.isFinite { w = 340 }
        let a = max(aspect, 0.01)
        let h = w / a
        if h <= maxHeight { return CGSize(width: w, height: h) }
        return CGSize(width: shrinks ? maxHeight * a : w, height: maxHeight)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for s in subviews { s.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size)) }
    }
}

/// A soft, darkened blur of the media itself. Fills the sides of anything shown whole in
/// a frame of a different shape (tall photos, vertical video), so there are no bars.
struct MediaBackdrop: View {
    let url: URL?
    var body: some View {
        // In an overlay of Color.clear: a scaled-to-fill image reports its FILLED size,
        // which stretched the ZStack it sat in and pushed the play button and poster off
        // centre (seen on device with a 9:16 video). The clear colour takes the frame.
        Color.clear
            .overlay {
                CachedImage(url: url, maxPixelSize: 48) { phase in
                    if case .success(let img) = phase {
                        img.resizable().scaledToFill()
                            .blur(radius: 28)
                            .overlay(Color.black.opacity(0.18))
                    } else {
                        Color.nbBorder.opacity(0.25)
                    }
                }
            }
            .clipped()
            .accessibilityHidden(true)
    }
}

/// A small glass label in a media corner: ALT, GIF.
struct MediaBadge: View {
    let text: String
    var systemImage: String? = nil
    var body: some View {
        HStack(spacing: 3) {
            if let systemImage { Image(systemName: systemImage).font(.system(size: 8, weight: .black)) }
            Text(text).font(.system(size: 11, weight: .heavy, design: .rounded))
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 7)
        .padding(.vertical, 4)
        .background(Color.black.opacity(0.55), in: Capsule())
        .padding(8)
    }
}

struct ImageGridView: View {
    let images: [EmbedImage]
    /// Share of the column's height the media may take (quoted posts pass less).
    var heightShare: CGFloat = 0.66
    /// Rounded frame + hairline. Off where the media is the top of a card (Gallery).
    var framed = true
    @State private var lightboxIndex: Int? = nil
    /// A single image with no aspect ratio in the post (older posts): its real shape,
    /// learned once it has loaded.
    @State private var measuredAspect: CGFloat? = nil
    @Environment(\.nbColumnHeight) private var columnHeight

    private let gap: CGFloat = 3
    private var maxHeight: CGFloat { MediaAspect.maxHeight(column: columnHeight, share: heightShare) }

    var body: some View {
        grid
            .clipShape(RoundedRectangle(cornerRadius: framed ? NBMetrics.corner : 0, style: .continuous))
            .overlay {
                if framed {
                    RoundedRectangle(cornerRadius: NBMetrics.corner, style: .continuous)
                        .strokeBorder(Color.nbBorder, lineWidth: 1)
                }
            }
            .fullScreenCover(item: Binding(
                get: { lightboxIndex.map { LightboxItem(index: $0) } },
                set: { lightboxIndex = $0?.index }
            )) { item in
                LightboxView(images: images, startIndex: item.index)
            }
    }

    /// Bluesky's own arrangements, so a post looks the way its author saw it: one image
    /// at its own shape; two side by side; three as one tall plus two stacked; four in a
    /// grid. A single tall image is narrower, not barred (§7.4).
    @ViewBuilder
    private var grid: some View {
        switch images.count {
        case 0:
            EmptyView()
        case 1:
            AspectBox(aspect: MediaAspect.clamp(MediaAspect.of(images[0].aspectRatio) ?? measuredAspect ?? 4/3),
                      maxHeight: maxHeight, shrinks: true) {
                MediaImageCell(image: images[0], single: true,
                               onMeasured: MediaAspect.of(images[0].aspectRatio) == nil
                                   ? { measuredAspect = $0 } : nil) {
                    lightboxIndex = 0
                }
            }
        case 2:
            AspectBox(aspect: 2, maxHeight: maxHeight) {
                HStack(spacing: gap) { cell(0); cell(1) }
            }
        case 3:
            AspectBox(aspect: 3/2, maxHeight: maxHeight) {
                HStack(spacing: gap) {
                    cell(0)
                    VStack(spacing: gap) { cell(1); cell(2) }
                }
            }
        default:
            AspectBox(aspect: 3/2, maxHeight: maxHeight) {
                VStack(spacing: gap) {
                    HStack(spacing: gap) { cell(0); cell(1) }
                    HStack(spacing: gap) { cell(2); cell(3) }
                }
            }
        }
    }

    private func cell(_ index: Int) -> some View {
        MediaImageCell(image: images[index],
                       position: images.count > 1 ? "Image \(index + 1) of \(images.count)" : nil) {
            lightboxIndex = index
        }
    }

    struct LightboxItem: Identifiable {
        var id: Int { index }
        let index: Int
    }
}

/// One image in a post. A single image's frame is its own shape, so it fills it exactly
/// (an image taller than 1:2 is cropped from the top, where a screenshot's start is). In
/// a grid each cell is filled and cropped from the centre, as every client does. Grid
/// cells used to decode the thumbnail at 200pt and looked soft at 3x; now they ask for
/// what a cell can actually show.
struct MediaImageCell: View {
    let image: EmbedImage
    var single = false
    var position: String? = nil
    /// Single images without an aspect ratio report their real one once loaded.
    var onMeasured: ((CGFloat) -> Void)? = nil
    let onTap: () -> Void
    @Environment(\.displayScale) private var displayScale

    @State private var showAlt = false
    @State private var retry = 0

    private var hasAlt: Bool { !image.alt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        Color.clear
            .overlay {
                if single {
                    CachedImage(url: URL(string: image.fullsize), maxPixelSize: 800) { phase in
                        switch phase {
                        case .success(let img):
                            Color.clear.overlay(alignment: .top) {
                                img.resizable().scaledToFill()
                            }
                        case .failure: retryButton
                        case .empty: Color.nbBorder.opacity(0.25)
                        }
                    }
                    .id(retry)
                    .task(id: image.fullsize) {
                        guard let onMeasured, let url = URL(string: image.fullsize),
                              let ui = await NBImageLoader.load(url, maxPixel: 800, scale: displayScale),
                              ui.size.height > 0 else { return }
                        onMeasured(ui.size.width / ui.size.height)
                    }
                } else {
                    CachedImage(url: URL(string: image.thumb), maxPixelSize: 500) { phase in
                        switch phase {
                        case .success(let img): img.resizable().scaledToFill()
                        case .failure: retryButton
                        case .empty: Color.nbBorder.opacity(0.25)
                        }
                    }
                    .id(retry)
                }
            }
            .clipped()
            .contentShape(Rectangle())
            .onTapGesture(perform: onTap)
            .overlay(alignment: .bottom) {
                if showAlt {
                    ScrollView {
                        Text(image.alt)
                            .font(.subheadline)
                            .foregroundStyle(.white)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(12)
                    }
                    .frame(maxHeight: 140)
                    .fixedSize(horizontal: false, vertical: true)
                    .background(.black.opacity(0.72))
                    .onTapGesture { showAlt = false }
                    .transition(.opacity)
                }
            }
            .overlay(alignment: .bottomLeading) {
                if hasAlt && !showAlt {
                    Button { withAnimation(.easeOut(duration: 0.15)) { showAlt = true } } label: {
                        MediaBadge(text: "ALT")
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Show the image description")
                }
            }
            .accessibilityElement(children: .combine)
            .accessibilityLabel([position, hasAlt ? image.alt : "Image, no description"]
                .compactMap { $0 }.joined(separator: ". "))
            .accessibilityAddTraits([.isImage, .isButton])
            .accessibilityHint("Opens full screen")
    }

    private var retryButton: some View {
        Color.nbBorder.opacity(0.2)
            .overlay(
                Button { retry += 1 } label: {
                    Image(systemName: "arrow.clockwise").foregroundStyle(Color.nbTextTertiary)
                }
                .accessibilityLabel("Try loading the image again")
            )
    }
}

// MARK: - Lightbox
//
// Gesture architecture (v4 — TabView + UIScrollView zoom + UIKit dismiss):
//   • TabView with .page style handles horizontal paging natively.
//   • ZoomScrollImage (UIViewRepresentable) wraps ZoomScrollView (UIScrollView)
//     for UIKit-native pinch-to-zoom anchored at the pinch centroid.
//   • ZoomScrollView.gestureRecognizerShouldBegin returns false for the built-in
//     panGestureRecognizer at minimum zoom — passes touches to TabView for paging.
//   • Vertical dismiss: UIPanGestureRecognizer with DismissGestureDelegate, only
//     activates when |vy| > |vx| * 1.5 and always fires simultaneously.
//   • Chrome: .overlay(alignment: .top/.bottom) — sized to content only,
//     never blocks the image interaction area.
//   • Smooth animated dismiss: dismissOffset animates to ±900pt, then dismiss().

struct LightboxView: View {
    let images: [EmbedImage]
    let startIndex: Int
    @Environment(\.dismiss) private var dismiss
    @State private var selectedPage: Int
    @State private var isZoomed: Bool = false
    @State private var dismissOffset: CGFloat = 0
    @State private var isDismissGesture: Bool = false
    @State private var isSaving: Bool = false
    @State private var saveResult: SaveResult? = nil
    @State private var showSettingsAlert: Bool = false
    @State private var zoomResets: [Int: UUID] = [:]

    enum SaveResult: Equatable { case success, failure }

    init(images: [EmbedImage], startIndex: Int) {
        self.images = images
        self.startIndex = startIndex
        _selectedPage = State(initialValue: startIndex)
    }

    private var backgroundOpacity: Double {
        isDismissGesture ? max(0, 1.0 - abs(Double(dismissOffset)) / 300.0) : 1.0
    }

    var body: some View {
        ZStack {
            // The photo's own colors behind it (§11), fading as you swipe it away.
            ZStack {
                Color.black
                NBContentField(url: images[safe: selectedPage].flatMap { URL(string: $0.thumb) }, tone: .deep)
                    .animation(.easeInOut(duration: 0.6), value: selectedPage)
            }
            .opacity(backgroundOpacity)
            .ignoresSafeArea()

            TabView(selection: $selectedPage) {
                ForEach(Array(images.enumerated()), id: \.offset) { i, img in
                    ZoomScrollImage(
                        url: URL(string: img.fullsize),
                        resetID: zoomResets[i] ?? UUID(),
                        onZoomChange: { zoomed in
                            if i == selectedPage { isZoomed = zoomed }
                        },
                        onDismissChanged: { offset in
                            isDismissGesture = true
                            dismissOffset = offset
                        },
                        onDismissEnded: { translation, velocityY in
                            if abs(translation) > 80 || abs(velocityY) > 600 {
                                performDismiss(goingUp: translation < 0)
                            } else {
                                isDismissGesture = false
                                withAnimation(.spring(duration: 0.3)) { dismissOffset = 0 }
                            }
                        },
                        onDismissCancelled: {
                            isDismissGesture = false
                            withAnimation(.spring(duration: 0.3)) { dismissOffset = 0 }
                        }
                    )
                    .offset(y: dismissOffset)
                    .tag(i)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .ignoresSafeArea()
            // safeAreaInset reserves space for bottomChrome so the image content
            // is always constrained ABOVE it — the alt text never overlaps the photo.
            .safeAreaInset(edge: .bottom, spacing: 0) {
                bottomChrome
                    .opacity(backgroundOpacity)
            }
        }
        .overlay(alignment: .top) { headerBar }
        .onChange(of: selectedPage) { old, _ in
            isZoomed = false
            dismissOffset = 0
            isDismissGesture = false
            zoomResets[old] = UUID()
            Haptics.selection()
        }
        .alert("Photos Access Required", isPresented: $showSettingsAlert) {
            Button("Open Settings") {
                if let url = URL(string: UIApplication.openSettingsURLString) {
                    UIApplication.shared.open(url)
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("To save pictures, Bsky Dreams needs permission to add to your photo library. You can turn that on in Settings.")
        }
    }

    private func performDismiss(goingUp: Bool) {
        isDismissGesture = true
        withAnimation(.easeOut(duration: 0.25)) {
            dismissOffset = goingUp ? -900 : 900
        }
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(0.26))
            dismiss()
        }
    }

    private var headerBar: some View {
        HStack(spacing: 0) {
            Button {
                Task { await saveCurrentImage() }
            } label: {
                Group {
                    if isSaving {
                        ProgressView().tint(.white).scaleEffect(0.8)
                    } else if saveResult == .success {
                        Image(systemName: "checkmark.circle.fill")
                            .foregroundStyle(.green)
                    } else if saveResult == .failure {
                        Image(systemName: "xmark.circle.fill")
                            .foregroundStyle(.red)
                    } else {
                        Image(systemName: "arrow.down.to.line")
                            .foregroundStyle(.white)
                    }
                }
                .font(.system(size: 18, weight: .semibold))
                .frame(width: 48, height: 48)
                .contentShape(Circle())
            }
            .buttonStyle(.plain)
            .nbGlass(in: Circle())
            .disabled(isSaving)
            .accessibilityLabel("Save image")
            .padding(.leading, 16)

            Spacer()

            NBGlassButton(label: "Close", systemImage: "xmark", size: 48) { dismiss() }
                .padding(.trailing, 16)
        }
        .padding(.top, 8)
        .opacity(backgroundOpacity)
    }

    private var bottomChrome: some View {
        VStack(spacing: 0) {
            // Alt text — always at bottom, never overlapping the image
            if let alt = images[safe: selectedPage]?.alt, !alt.isEmpty {
                Divider().background(Color.white.opacity(0.15))
                ScrollView {
                    Text(alt)
                        .nbReadingFont(15)
                        .foregroundStyle(.white.opacity(0.88))
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 10)
                }
                .frame(maxHeight: 80)
            }

            // Dot indicator — centered, each dot tappable
            if images.count > 1 {
                HStack(spacing: 7) {
                    ForEach(0..<images.count, id: \.self) { i in
                        Circle()
                            .fill(i == selectedPage
                                  ? Color.white
                                  : Color.white.opacity(0.35))
                            .frame(
                                width: i == selectedPage ? 8 : 6,
                                height: i == selectedPage ? 8 : 6
                            )
                            .animation(.spring(duration: 0.2), value: selectedPage)
                            .onTapGesture { selectedPage = i }
                    }
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 14)
            }
        }
    }

    // MARK: Save image

    @MainActor
    private func saveCurrentImage() async {
        guard let urlStr = images[safe: selectedPage]?.fullsize,
              let url = URL(string: urlStr) else { return }
        isSaving = true
        defer { isSaving = false }

        let currentStatus = PHPhotoLibrary.authorizationStatus(for: .addOnly)
        if currentStatus == .denied || currentStatus == .restricted {
            showSettingsAlert = true
            return
        }

        let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        guard status == .authorized || status == .limited else {
            if status == .denied { showSettingsAlert = true } else {
                saveResult = .failure
                try? await Task.sleep(for: .seconds(2))
                saveResult = nil
            }
            return
        }

        do {
            let (data, _) = try await URLSession.shared.data(from: url)
            guard let uiImage = UIImage(data: data) else {
                saveResult = .failure
                try? await Task.sleep(for: .seconds(2))
                saveResult = nil
                return
            }
            // Bluesky CDN serves WebP — PHAssetCreationRequest fails on WebP
            // (PHPhotosErrorDomain 3302). Convert to JPEG first.
            guard let jpegData = uiImage.jpegData(compressionQuality: 0.95) else {
                saveResult = .failure
                try? await Task.sleep(for: .seconds(2))
                saveResult = nil
                return
            }
            try await PHPhotoLibrary.shared().performChanges {
                let request = PHAssetCreationRequest.forAsset()
                request.addResource(with: .photo, data: jpegData, options: nil)
            }
            saveResult = .success
            try? await Task.sleep(for: .seconds(2))
            saveResult = nil
        } catch {
            saveResult = .failure
            try? await Task.sleep(for: .seconds(2))
            saveResult = nil
        }
    }
}

// MARK: - ZoomScrollImage (UIViewRepresentable)

/// UIKit-backed zoomable image page.
/// UIScrollView handles pinch-to-zoom anchored at the pinch centroid via viewForZooming.
/// A single-touch UIPanGestureRecognizer handles vertical swipe-to-dismiss without
/// conflicting with two-finger pinch, zoom pan, or TabView horizontal paging.
struct ZoomScrollImage: UIViewRepresentable {
    let url: URL?
    let resetID: UUID
    let onZoomChange: (Bool) -> Void
    var onDismissChanged: ((CGFloat) -> Void)? = nil
    var onDismissEnded: ((CGFloat, CGFloat) -> Void)? = nil
    var onDismissCancelled: (() -> Void)? = nil

    func makeUIView(context: Context) -> ZoomScrollView {
        let sv = ZoomScrollView()
        sv.onZoomChange = onZoomChange
        sv.onDismissChanged = onDismissChanged
        sv.onDismissEnded = onDismissEnded
        sv.onDismissCancelled = onDismissCancelled
        return sv
    }

    func updateUIView(_ sv: ZoomScrollView, context: Context) {
        sv.onZoomChange = onZoomChange
        sv.onDismissChanged = onDismissChanged
        sv.onDismissEnded = onDismissEnded
        sv.onDismissCancelled = onDismissCancelled

        if sv.lastURL != url {
            // URL changed — full reload: clear image then fetch.
            sv.lastURL = url
            sv.lastResetID = resetID
            sv.clearAndResetZoom()
            guard let url = url else { return }
            // URLSession (cached, cancellable) rather than synchronous Data(contentsOf:);
            // after the await, drop the result if the user has already paged on.
            Task {
                guard let (data, _) = try? await URLSession.shared.data(from: url),
                      let img = await Task.detached(priority: .userInitiated, operation: {
                          UIImage(data: data)?.preparingForDisplay()
                      }).value,
                      sv.lastURL == url else { return }
                sv.setImage(img)
            }
        } else if sv.lastResetID != resetID {
            // resetID changed (navigated away and back) — reset zoom only, keep image.
            // Keeping the image prevents a flash while the old page swipes out.
            sv.lastResetID = resetID
            sv.resetZoomOnly()
        }
    }
}

// MARK: - ZoomScrollView

final class ZoomScrollView: UIScrollView {
    var onZoomChange: ((Bool) -> Void)?
    var onDismissChanged: ((CGFloat) -> Void)?
    var onDismissEnded: ((CGFloat, CGFloat) -> Void)?
    var onDismissCancelled: (() -> Void)?

    var lastURL: URL? = nil
    var lastResetID: UUID = UUID()

    private let imageView = UIImageView()
    private var dismissDelegate: DismissGestureDelegate?
    /// True during an active pinch gesture. Prevents layoutSubviews from
    /// resetting zoomScale to 1 while UIKit is mid-zoom.
    private var isActivelyZooming = false

    override init(frame: CGRect) {
        super.init(frame: frame)
        configure()
    }

    required init?(coder: NSCoder) {
        super.init(coder: coder)
        configure()
    }

    private func configure() {
        delegate = self
        minimumZoomScale = 1.0
        maximumZoomScale = 5.0
        showsHorizontalScrollIndicator = false
        showsVerticalScrollIndicator = false
        contentInsetAdjustmentBehavior = .never
        backgroundColor = .clear
        bouncesZoom = true

        imageView.contentMode = .scaleAspectFit
        imageView.clipsToBounds = true
        addSubview(imageView)

        let doubleTap = UITapGestureRecognizer(target: self, action: #selector(handleDoubleTap(_:)))
        doubleTap.numberOfTapsRequired = 2
        addGestureRecognizer(doubleTap)

        let delegate = DismissGestureDelegate()
        delegate.scrollView = self          // lets delegate check zoom state
        dismissDelegate = delegate
        let dismissPan = UIPanGestureRecognizer(target: self, action: #selector(handleDismissPan(_:)))
        dismissPan.delegate = delegate
        dismissPan.maximumNumberOfTouches = 1   // never fires during two-finger pinch
        addGestureRecognizer(dismissPan)
    }

    func setImage(_ image: UIImage) {
        imageView.image = image
        fitImageToView()
    }

    /// Full reset: clears the image and snaps zoom to 1. Use for URL changes.
    func clearAndResetZoom() {
        isActivelyZooming = false
        imageView.image = nil
        if zoomScale != 1.0 { setZoomScale(1.0, animated: false) }
        fitImageToView()
        onZoomChange?(false)
    }

    /// Zoom-only reset: keeps the loaded image, just snaps zoom back to 1.
    /// Avoids a blank-frame flash when the old page is still visible during swipe.
    func resetZoomOnly() {
        guard zoomScale > minimumZoomScale + 0.01 else { return }
        isActivelyZooming = false
        setZoomScale(minimumZoomScale, animated: false)
        onZoomChange?(false)
    }

    private func fitImageToView() {
        guard bounds.width > 0, bounds.height > 0 else { return }
        let size = imageView.image?.size ?? CGSize(width: bounds.width, height: bounds.height)
        let scale = min(bounds.width / size.width, bounds.height / size.height)
        let fittedSize = CGSize(width: size.width * scale, height: size.height * scale)
        // (0,0) origin required: UIScrollView zoom anchors at viewForZooming's origin.
        imageView.frame = CGRect(origin: .zero, size: fittedSize)
        contentSize = fittedSize
        updateCentering()
    }

    /// Centers the image via contentInset — does not touch imageView.frame or transform,
    /// so it is safe to call at any zoom level.
    private func updateCentering() {
        let offsetX = max((bounds.width - contentSize.width) / 2, 0)
        let offsetY = max((bounds.height - contentSize.height) / 2, 0)
        contentInset = UIEdgeInsets(top: offsetY, left: offsetX, bottom: offsetY, right: offsetX)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        // UIScrollView calls layoutSubviews on every zoom frame. Calling fitImageToView
        // (which resets zoomScale = 1) mid-pinch would instantly snap zoom back to 1.
        // Guard: only refit when not actively zooming AND already at minimum scale.
        if !isActivelyZooming && zoomScale <= minimumZoomScale + 0.01 {
            fitImageToView()
        } else {
            updateCentering()
        }
    }

    @objc private func handleDoubleTap(_ recognizer: UITapGestureRecognizer) {
        if zoomScale > minimumZoomScale + 0.01 {
            setZoomScale(minimumZoomScale, animated: true)
        } else {
            let point = recognizer.location(in: imageView)
            let newScale: CGFloat = 2.5
            let zoomWidth = imageView.bounds.width / newScale
            let zoomHeight = imageView.bounds.height / newScale
            let zoomRect = CGRect(
                x: point.x - zoomWidth / 2,
                y: point.y - zoomHeight / 2,
                width: zoomWidth,
                height: zoomHeight
            )
            zoom(to: zoomRect, animated: true)
        }
    }

    @objc private func handleDismissPan(_ recognizer: UIPanGestureRecognizer) {
        // Secondary guard: should not fire while zoomed (DismissGestureDelegate
        // handles the primary check at gesture-begin time).
        guard zoomScale <= minimumZoomScale + 0.01 else {
            recognizer.isEnabled = false
            recognizer.isEnabled = true
            return
        }
        let t = recognizer.translation(in: self)
        let v = recognizer.velocity(in: self)
        switch recognizer.state {
        case .changed: onDismissChanged?(t.y)
        case .ended:   onDismissEnded?(t.y, v.y)
        case .cancelled, .failed: onDismissCancelled?()
        default: break
        }
    }

    /// At minimum zoom, suppress the built-in panGestureRecognizer so horizontal
    /// swipes pass to TabView's UIScrollView for page navigation.
    override func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        if gestureRecognizer === panGestureRecognizer && zoomScale <= minimumZoomScale + 0.01 {
            return false
        }
        return super.gestureRecognizerShouldBegin(gestureRecognizer)
    }
}

extension ZoomScrollView: UIScrollViewDelegate {
    func viewForZooming(in scrollView: UIScrollView) -> UIView? { imageView }

    func scrollViewWillBeginZooming(_ scrollView: UIScrollView, with view: UIView?) {
        isActivelyZooming = true
    }

    func scrollViewDidZoom(_ scrollView: UIScrollView) {
        updateCentering()
        onZoomChange?(scrollView.zoomScale > scrollView.minimumZoomScale + 0.01)
    }

    func scrollViewDidEndZooming(_ scrollView: UIScrollView, with view: UIView?, atScale scale: CGFloat) {
        isActivelyZooming = false
        // bouncesZoom = true already snaps to minimumZoomScale automatically;
        // no need to call setZoomScale here — that would cause a redundant layout cycle.
        onZoomChange?(scale > minimumZoomScale + 0.01)
        updateCentering()
    }
}

// MARK: - DismissGestureDelegate

/// Begins only for clearly vertical single-finger pans (|vy| > |vx| * 1.5)
/// and only when the image is not zoomed. Always fires simultaneously with other recognizers.
private final class DismissGestureDelegate: NSObject, UIGestureRecognizerDelegate {
    weak var scrollView: ZoomScrollView?

    func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        // Never dismiss while zoomed in — user is panning around the image.
        if let sv = scrollView, sv.zoomScale > sv.minimumZoomScale + 0.01 { return false }
        guard let pan = gestureRecognizer as? UIPanGestureRecognizer,
              let view = pan.view else { return false }
        let vel = pan.velocity(in: view)
        return abs(vel.y) > abs(vel.x) * 1.5
    }

    func gestureRecognizer(
        _ gestureRecognizer: UIGestureRecognizer,
        shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
    ) -> Bool { true }
}

// MARK: - GIF Embed View (animated)

/// An animated GIF, decoded natively (ImageIO → animated UIImage, downsampled) and shown in a
/// UIImageView. It used to be a WKWebView per GIF, which drew blank in feeds: many web views
/// created and recycled in a lazy list (owner, 2026-11-16: "blank images unless I tap into
/// that individual post"). Decoded GIFs are cached, so scrolling back is instant.
struct GifEmbedView: View {
    let url: URL
    /// The GIF's description (the card title), read to VoiceOver.
    var alt: String = ""
    var heightShare: CGFloat = 0.66
    @Environment(\.nbColumnHeight) private var columnHeight
    @State private var image: UIImage? = nil
    @State private var failed = false
    @State private var paused = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// Strip any query string (e.g. Klipy's `?hh=&ww=&mp4=&webm=` animation params)
    /// so the bare `.gif` file is fetched.
    private var bareURL: URL {
        var components = URLComponents(url: url, resolvingAgainstBaseURL: false)
        components?.query = nil
        return components?.url ?? url
    }

    /// The GIF's own shape: from the `hh`/`ww` the URL carries (Klipy and Tenor both send
    /// it), else from the decoded frames. It used to sit in a fixed 220pt black box.
    private var aspect: CGFloat {
        if let a = gifAspect(from: url) { return MediaAspect.clamp(a) }
        if let image, image.size.height > 0 { return MediaAspect.clamp(image.size.width / image.size.height) }
        return 1
    }

    var body: some View {
        AspectBox(aspect: aspect, maxHeight: MediaAspect.maxHeight(column: columnHeight, share: heightShare),
                  shrinks: true) {
            ZStack {
                Color.nbBorder.opacity(0.2)
                if let image {
                    // Capped by height, a GIF is narrower than its box: fill the sides
                    // with a blur of its first frame, as photos do (seen on device).
                    Color.clear
                        .overlay {
                            Image(uiImage: image.images?.first ?? image)
                                .resizable().scaledToFill()
                                .blur(radius: 28)
                                .overlay(Color.black.opacity(0.18))
                        }
                        .clipped()
                        .accessibilityHidden(true)
                    AnimatedImageView(image: image, animating: !paused)
                } else if failed {
                    Image(systemName: "photo").foregroundStyle(.secondary)
                } else {
                    ProgressView()
                }
            }
        }
        .contentShape(Rectangle())
        // Tap pauses and plays, as in Bluesky: a looping GIF beside text you're trying to
        // read is a lot. Reduce Motion starts them paused.
        .onTapGesture {
            guard image != nil else { return }
            paused.toggle()
            Haptics.selection()
        }
        .overlay(alignment: .bottomLeading) {
            MediaBadge(text: "GIF", systemImage: paused ? "play.fill" : nil)
                .allowsHitTesting(false)
        }
        .nbBorder()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(alt.isEmpty ? "Animated GIF" : "Animated GIF: \(alt)")
        .accessibilityValue(paused ? "Paused" : "Playing")
        .accessibilityAddTraits(.isButton)
        .accessibilityHint(paused ? "Plays it" : "Pauses it")
        .accessibilityIdentifier("gif")
        .task(id: bareURL) {
            paused = reduceMotion
            if let hit = GifDecoder.cache.object(forKey: bareURL as NSURL) { image = hit; return }
            if let decoded = await GifDecoder.load(bareURL) { image = decoded } else { failed = true }
        }
    }
}

/// Width ÷ height from a GIF URL's `ww`/`hh` query (Klipy, Tenor-via-Bluesky).
func gifAspect(from url: URL) -> CGFloat? {
    let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
    guard let w = items.first(where: { $0.name == "ww" })?.value.flatMap(Double.init),
          let h = items.first(where: { $0.name == "hh" })?.value.flatMap(Double.init),
          w > 0, h > 0 else { return nil }
    return CGFloat(w / h)
}

private struct AnimatedImageView: UIViewRepresentable {
    let image: UIImage
    var animating = true
    func makeUIView(context: Context) -> UIImageView {
        let v = UIImageView()
        v.contentMode = .scaleAspectFit
        v.clipsToBounds = true
        v.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        v.setContentCompressionResistancePriority(.defaultLow, for: .vertical)
        v.setContentHuggingPriority(.defaultLow, for: .horizontal)
        v.setContentHuggingPriority(.defaultLow, for: .vertical)
        return v
    }
    func updateUIView(_ v: UIImageView, context: Context) {
        // Paused = the first frame, which reliably stops an animated UIImage.
        let shown = animating ? image : (image.images?.first ?? image)
        if v.image !== shown { v.image = shown }
    }
}

enum GifDecoder {
    nonisolated(unsafe) static let cache: NSCache<NSURL, UIImage> = {
        let c = NSCache<NSURL, UIImage>()
        c.countLimit = 40
        return c
    }()

    /// Downloads and decodes off the main actor; frames downsampled to `maxPixel`.
    static func load(_ url: URL, maxPixel: CGFloat = 600) async -> UIImage? {
        guard let (data, _) = try? await URLSession.shared.data(from: url) else { return nil }
        let image = await Task.detached(priority: .userInitiated) { () -> UIImage? in
            guard let src = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
            let count = min(CGImageSourceGetCount(src), 150)
            guard count > 0 else { return nil }
            let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                                         kCGImageSourceThumbnailMaxPixelSize: maxPixel,
                                         kCGImageSourceCreateThumbnailWithTransform: true]
            var frames: [UIImage] = []
            var duration: Double = 0
            for i in 0..<count {
                guard let cg = CGImageSourceCreateThumbnailAtIndex(src, i, opts as CFDictionary) else { continue }
                frames.append(UIImage(cgImage: cg))
                let props = CGImageSourceCopyPropertiesAtIndex(src, i, nil) as? [CFString: Any]
                let gif = props?[kCGImagePropertyGIFDictionary] as? [CFString: Any]
                let d = (gif?[kCGImagePropertyGIFUnclampedDelayTime] as? Double)
                    ?? (gif?[kCGImagePropertyGIFDelayTime] as? Double) ?? 0.1
                duration += d < 0.02 ? 0.1 : d
            }
            guard !frames.isEmpty else { return nil }
            return frames.count == 1 ? frames[0] : UIImage.animatedImage(with: frames, duration: duration)
        }.value
        if let image { cache.setObject(image, forKey: url as NSURL) }
        return image
    }
}

func isGifExternalCard(_ card: ExternalCard) -> Bool {
    let uri = card.uri.lowercased()
    if uri.hasSuffix(".gif") { return true }
    if let host = URL(string: card.uri)?.host?.lowercased() {
        let gifHosts = ["media.tenor.com", "c.tenor.com", "media.giphy.com",
                        "media0.giphy.com", "media1.giphy.com", "media2.giphy.com",
                        "media3.giphy.com", "i.giphy.com",
                        "media.klipy.com", "cdn.klipy.com", "i.klipy.com",
                        "static.klipy.com"]
        if gifHosts.contains(where: { host == $0 || host.hasSuffix("." + $0) }) { return true }
    }
    return false
}

// MARK: - Link Card (matches web app vertical neubrutalist layout)

struct LinkCardView: View {
    let card: ExternalCard
    /// A small row (thumbnail beside the words), for a link inside a quoted post.
    var compact = false
    @State private var showReader = false
    @State private var imageFailed = false
    /// The post this card belongs to (set by PostCardView) — the article opens with its
    /// discussion beside it on the open Duo.
    @Environment(\.embedPost) private var post
    @Environment(AppStore.self) private var store

    private var thumbURL: URL? { card.thumb.flatMap { URL(string: $0) } }
    private var host: String {
        let h = URL(string: card.uri)?.host?.lowercased() ?? ""
        return h.hasPrefix("www.") ? String(h.dropFirst(4)) : h
    }
    private var title: String {
        let t = card.title.trimmingCharacters(in: .whitespacesAndNewlines)
        return t.isEmpty ? host : t
    }

    /// One article tile everywhere a link appears (posts, quotes, conversations, the
    /// Reader), iOS-DESIGN §7.5: the site's image at the share-image shape; the site as a
    /// small accent kicker; the headline in the reading face; one or two lines of what
    /// it's about. No image, or one that won't load: the site's initial stands in, so the
    /// tile is still a tile and not a stray line of text.
    var body: some View {
        Group {
            if compact { compactTile } else { fullTile }
        }
        .contentShape(Rectangle())
        .onTapGesture { showReader = true }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Article from \(host): \(title)")
        .accessibilityAddTraits(.isLink)
        // Open Duo: full screen so the article and its discussion each get a page.
        .sheet(isPresented: Binding(get: { showReader && !store.splitLayoutActive },
                                    set: { showReader = $0 })) {
            ArticleReaderSheet(card: card, post: post)
        }
        .fullScreenCover(isPresented: Binding(get: { showReader && store.splitLayoutActive },
                                              set: { showReader = $0 })) {
            ArticleReaderSheet(card: card, post: post)
        }
    }

    private var hasImage: Bool { thumbURL != nil && !imageFailed }

    private var fullTile: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let thumbURL, !imageFailed {
                ArticleImage(url: thumbURL, maxHeight: 300) { imageFailed = true }
            }
            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 8) {
                    if !hasImage { SiteInitial(host: host, size: 28) }
                    ArticleKicker(host: host)
                }
                Text(title)
                    .nbReadingFont(17, weight: .semibold)
                    .foregroundStyle(Color.nbBlack)
                    .lineLimit(3)
                    .fixedSize(horizontal: false, vertical: true)
                if !card.description.isEmpty {
                    Text(card.description)
                        .nbReadingFont(14)
                        .foregroundStyle(Color.nbTextSecondary)
                        .lineLimit(2)
                }
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .background(Color.nbBorder.opacity(0.06))
        .nbBorder()
    }

    private var compactTile: some View {
        HStack(spacing: 10) {
            if let thumbURL, !imageFailed {
                Color.clear
                    .frame(width: 64, height: 64)
                    .overlay {
                        CachedImage(url: thumbURL, maxPixelSize: 160) { phase in
                            switch phase {
                            case .success(let img): img.resizable().scaledToFill()
                            case .failure: Color.clear.onAppear { imageFailed = true }
                            case .empty: Color.nbBorder.opacity(0.2)
                            }
                        }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
            } else {
                SiteInitial(host: host, size: 44)
            }
            VStack(alignment: .leading, spacing: 3) {
                ArticleKicker(host: host)
                Text(title)
                    .nbReadingFont(14, weight: .semibold)
                    .foregroundStyle(Color.nbBlack)
                    .lineLimit(2)
            }
            Spacer(minLength: 0)
        }
        .padding(8)
        .background(Color.nbBorder.opacity(0.06))
        .nbBorder()
    }
}

/// The site, as a small accent kicker (Syne small caps, like the Reader's).
struct ArticleKicker: View {
    let host: String
    var body: some View {
        Text(host.uppercased())
            .font(.syne(10))
            .tracking(1)
            .foregroundStyle(Color.nbAccentLegible)
            .lineLimit(1)
    }
}

/// A site's first letter in a soft accent square: the stand-in when a link has no image.
struct SiteInitial: View {
    let host: String
    var size: CGFloat = 32
    var body: some View {
        Text(String(host.first ?? "•").uppercased())
            .font(.syne(size * 0.5))
            .foregroundStyle(Color.nbAccentLegible)
            .frame(width: size, height: size)
            .background(Color.nbAccent.opacity(0.14),
                        in: RoundedRectangle(cornerRadius: size * 0.28, style: .continuous))
            .accessibilityHidden(true)
    }
}

/// An article's image, always at the share-image shape (1.91:1) so every tile lines up.
/// A real picture fills it. A logo or small square (sites without a share image send
/// their icon) is shown whole and centred on a soft wash of its own colours, instead of
/// being cropped to an unreadable strip of the middle (owner, 2026-11-28: "article
/// previews show correctly as a well designed tile").
struct ArticleImage: View {
    let url: URL
    var maxHeight: CGFloat = 300
    var onFailure: () -> Void = {}
    @State private var image: UIImage? = nil
    @Environment(\.displayScale) private var displayScale

    /// Wide enough and big enough to be a picture rather than an icon.
    private var isPicture: Bool {
        guard let image, image.size.height > 0 else { return true }
        return image.size.width / image.size.height >= 1.3 && image.size.width >= 400
    }

    var body: some View {
        AspectBox(aspect: 1.91, maxHeight: maxHeight) {
            ZStack {
                if let image {
                    if isPicture {
                        Color.clear.overlay { Image(uiImage: image).resizable().scaledToFill() }
                    } else {
                        Color.clear.overlay {
                            Image(uiImage: image).resizable().scaledToFill()
                                .blur(radius: 36)
                                .overlay(Color.nbWhite.opacity(0.35))
                        }
                        Color.clear.overlay {
                            Image(uiImage: image).resizable().scaledToFit()
                                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                                .shadow(color: .black.opacity(0.15), radius: 8, y: 3)
                                .padding(22)
                        }
                    }
                } else {
                    Color.nbBorder.opacity(0.2)
                }
            }
            .clipped()
        }
        .task(id: url) {
            if let hit = NBImageLoader.cached(url, maxPixel: 700) { image = hit; return }
            if let loaded = await NBImageLoader.load(url, maxPixel: 700, scale: displayScale) {
                image = loaded
            } else {
                onFailure()
            }
        }
        .accessibilityHidden(true)
    }
}

// MARK: - YouTube Helpers

func youtubeVideoID(from urlString: String) -> String? {
    guard let url = URL(string: urlString) else { return nil }
    let host = url.host ?? ""
    guard host.contains("youtube.com") || host.contains("youtu.be") else { return nil }
    if host.contains("youtu.be") {
        let id = url.pathComponents.dropFirst().first ?? ""
        return id.isEmpty ? nil : String(id)
    }
    if let components = URLComponents(url: url, resolvingAgainstBaseURL: false) {
        if let v = components.queryItems?.first(where: { $0.name == "v" })?.value, !v.isEmpty {
            return v
        }
        if url.pathComponents.contains("shorts"), let id = url.pathComponents.last, !id.isEmpty {
            return id
        }
    }
    return nil
}

/// Link card for YouTube posts — opens YouTube app (or Safari fallback).
/// Never routes through ArticleReaderSheet which is for news/articles only.
struct YouTubeLinkCardView: View {
    let videoID: String
    let card: ExternalCard

    private var thumbnailURL: URL? {
        URL(string: "https://img.youtube.com/vi/\(videoID)/hqdefault.jpg")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Thumbnail
            ZStack {
                AspectBox(aspect: 16/9, maxHeight: 320) {
                    Color.clear.overlay {
                        CachedImage(url: thumbnailURL, maxPixelSize: 700) { phase in
                            switch phase {
                            case .success(let img): img.resizable().scaledToFill()
                            default: Color.black
                            }
                        }
                    }
                    .clipped()
                }

                Image(systemName: "play.circle.fill")
                    .font(.system(size: 44))
                    .foregroundStyle(.white.shadow(.drop(color: .black.opacity(0.5), radius: 4)))
            }

            // Info row
            HStack(spacing: 8) {
                Text("▶")
                    .font(.system(size: 11, weight: .bold))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 5)
                    .padding(.vertical, 3)
                    .background(Color.red)
                    .clipShape(RoundedRectangle(cornerRadius: 3))

                VStack(alignment: .leading, spacing: 2) {
                    Text(card.title.isEmpty ? "YouTube Video" : card.title)
                        .font(.inter(13, weight: .semibold))
                        .foregroundStyle(Color.nbBlack)
                        .lineLimit(2)
                    Text("youtube.com · Tap to watch")
                        .font(.inter(11))
                        .foregroundStyle(Color.nbTextTertiary)
                }

                Spacer()

                Image(systemName: "arrow.up.right.square")
                    .font(.system(size: 13))
                    .foregroundStyle(Color.nbTextTertiary)
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 8)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.nbBorder.opacity(0.06))
        }
        .nbBorder()
        .contentShape(Rectangle())
        .onTapGesture { openYouTube() }
    }

    private func openYouTube() {
        let appURL = URL(string: "youtube://watch?v=\(videoID)")!
        let webURL = URL(string: "https://www.youtube.com/watch?v=\(videoID)")!
        if UIApplication.shared.canOpenURL(appURL) {
            UIApplication.shared.open(appURL)
        } else {
            UIApplication.shared.open(webURL)
        }
    }
}

// MARK: - Quoted Post

struct QuotedPostView: View {
    let post: PostView
    @Environment(\.nbColumnHeight) private var columnHeight
    @Environment(AppStore.self) private var store
    @Environment(\.navColumn) private var navColumn

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                AvatarView(url: post.author.avatar, size: 20)
                Text(post.author.name)
                    .font(.inter(13, weight: .semibold))
                Text("@\(post.author.handle)")
                    .font(.inter(12))
                    .foregroundStyle(Color.nbTextSecondary)
            }
            if !post.record.text.isEmpty {
                // Collapse line breaks: in a 3-line preview a blank "\n\n" line ate a
                // whole line and hid the ellipsis (device review, 2026-10-08).
                Text(post.record.text.replacingOccurrences(of: "\\s*\n+\\s*", with: " ", options: .regularExpression))
                    .font(.inter(13))
                    .lineLimit(3)
            }
            // The quoted post's media in the same layouts as a post's own, smaller: its
            // images (tap one for the lightbox), its video's still at the video's shape,
            // its GIF playing. Was a 100pt crop, an 80pt strip, or just the word "GIF".
            if let images = post.embed?.images, !images.isEmpty {
                ImageGridView(images: images, heightShare: 0.36)
                    .frame(maxWidth: .infinity)
            } else if let vid = quotedVideo {
                quotedVideoThumbnail(vid)
                    .frame(maxWidth: .infinity)
            } else if let card = post.embed?.external, isGifExternalCard(card),
                      let gifURL = URL(string: card.uri) {
                GifEmbedView(url: gifURL, alt: card.title, heightShare: 0.36)
                    .frame(maxWidth: .infinity)
            } else if let card = post.embed?.external {
                // The quoted link as a small article tile, not a bare domain (§7.5).
                LinkCardView(card: card, compact: true)
            }
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.nbBorder.opacity(0.3))
        .nbBorder()
        .contentShape(Rectangle())
        .onTapGesture {
            store.openPost(uri: post.uri, post: post, column: navColumn)
        }
    }

    private var quotedVideo: VideoEmbed? {
        switch post.embed {
        case .video(let v): v
        case .recordWithMedia(let rwm): if case .video(let v) = rwm.media { v } else { nil }
        default: nil
        }
    }

    /// The still, at the video's shape; tapping the quote opens the post to play it.
    @ViewBuilder
    private func quotedVideoThumbnail(_ vid: VideoEmbed) -> some View {
        let thumbURL = vid.thumbnail.flatMap { URL(string: $0) }
        AspectBox(aspect: MediaAspect.clamp(MediaAspect.of(vid.aspectRatio) ?? 16/9),
                  maxHeight: MediaAspect.maxHeight(column: columnHeight, share: 0.36), shrinks: true) {
            ZStack {
                MediaBackdrop(url: thumbURL)
                CachedImage(url: thumbURL, maxPixelSize: 500) { phase in
                    // Never an empty branch: a CachedImage that draws nothing never starts its load.
                if case .success(let img) = phase { img.resizable().scaledToFit() } else { Color.clear }
                }
                Image(systemName: "play.fill")
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(.white)
                    .frame(width: 40, height: 40)
                    .background(Color.black.opacity(0.5), in: Circle())
            }
        }
        .nbBorder()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(vid.alt.map { "Video: \($0)" } ?? "Video")
    }

}

// MARK: - Video Thumbnail / Inline Player

struct VideoThumbnailView: View {
    let video: VideoEmbed
    var heightShare: CGFloat = 0.66
    @Environment(\.nbColumnHeight) private var columnHeight
    @State private var player: AVPlayer? = nil
    @State private var isPlaying = false

    private var hasPlayableURL: Bool { video.playlist != nil }
    private var thumbURL: URL? { video.thumbnail.flatMap { URL(string: $0) } }
    /// Bluesky stores an uploaded GIF as a video marked `presentation: "gif"`: it should
    /// loop silently in place like a GIF, not wait behind a play button.
    private var isGif: Bool { video.presentation == "gif" }

    /// The box is the video's own shape from the start, so the post doesn't jump when it
    /// plays (it used to swap a ≤300pt crop for a fixed 300pt player). A vertical video is
    /// as tall as the cap allows and as wide as its shape, never cropped to a strip.
    private var aspect: CGFloat { MediaAspect.clamp(MediaAspect.of(video.aspectRatio) ?? 16/9) }

    var body: some View {
        AspectBox(aspect: aspect, maxHeight: MediaAspect.maxHeight(column: columnHeight, share: heightShare),
                  shrinks: true) {
            ZStack {
                Color.black
                MediaBackdrop(url: thumbURL)
                if isGif, let playlist = video.playlist, let url = URL(string: playlist) {
                    LoopingVideoView(url: url, poster: thumbURL)
                } else if isPlaying, let player {
                    VideoPlayer(player: player)
                } else {
                    poster
                }
            }
        }
        .overlay(alignment: .topTrailing) {
            if isPlaying, let player {
                // Fullscreen button — presents AVPlayerViewController natively via UIKit
                Button {
                    presentFullscreen(player: player)
                } label: {
                    Image(systemName: "arrow.up.left.and.arrow.down.right")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(width: 34, height: 34)
                        .nbGlass(in: Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Full screen")
                .padding(10)
            }
        }
        .overlay(alignment: .bottomLeading) {
            if isGif { MediaBadge(text: "GIF").allowsHitTesting(false) }
        }
        // Prevent SwiftUI animation propagation into AVPlayerViewController.
        // Without this, animated layout changes (e.g. inline reply opening in ThreadView)
        // crash because AVKit doesn't support CoreAnimation implicit frame animations.
        .transaction { $0.animation = nil }
        .nbBorder()
        .onDisappear {
            player?.pause()
            player = nil
            isPlaying = false
        }
    }

    private var poster: some View {
        ZStack {
            CachedImage(url: thumbURL, maxPixelSize: 800) { phase in
                // Never an empty branch: a CachedImage that draws nothing never starts its load.
                if case .success(let img) = phase { img.resizable().scaledToFit() } else { Color.clear }
            }
            if hasPlayableURL {
                Image(systemName: "play.fill")
                    .font(.system(size: 24, weight: .bold))
                    .foregroundStyle(.white)
                    .frame(width: 64, height: 64)
                    .nbGlass(in: Circle())
            } else {
                VStack(spacing: 6) {
                    Image(systemName: "video.slash")
                        .font(.system(size: 28))
                    Text("This video isn't available")
                        .font(.inter(12))
                }
                .foregroundStyle(.white.opacity(0.8))
                .padding(12)
                .background(Color.black.opacity(0.5), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
        }
        .contentShape(Rectangle())
        .onTapGesture {
            if hasPlayableURL { startPlaying() }
        }
        // A tap-gesture ZStack is invisible to VoiceOver without this.
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(hasPlayableURL
            ? (video.alt.flatMap { $0.isEmpty ? nil : "Play video: \($0)" } ?? "Play video")
            : "Video unavailable")
        .accessibilityAddTraits(hasPlayableURL ? .isButton : [])
    }

    private func startPlaying() {
        guard let playlist = video.playlist, let url = URL(string: playlist) else { return }
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
        try? AVAudioSession.sharedInstance().setActive(true)
        let p = AVPlayer(url: url)
        p.play()
        player = p
        isPlaying = true
    }

    /// Present the native AVPlayerViewController directly via UIKit.
    /// Reuses the existing AVPlayer so playback continues from the current position.
    /// Dismissal is handled entirely by AVKit — no intermediate SwiftUI layer.
    private func presentFullscreen(player: AVPlayer) {
        guard let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene,
              let root = scene.keyWindow?.rootViewController else { return }
        var top = root
        while let presented = top.presentedViewController { top = presented }

        // Capture current position before the handoff
        let currentTime = player.currentTime()

        // Hide the inline SwiftUI VideoPlayer so it releases the AVPlayer.
        // Two controllers attached to the same AVPlayer causes the pause.
        isPlaying = false
        self.player = nil

        // Create a fresh player from the same URL at the same position
        guard let playlist = video.playlist, let url = URL(string: playlist) else { return }
        let fsPlayer = AVPlayer(url: url)
        let vc = AVPlayerViewController()
        vc.player = fsPlayer
        vc.allowsPictureInPicturePlayback = true

        top.present(vc, animated: true) {
            fsPlayer.seek(to: currentTime, toleranceBefore: .zero, toleranceAfter: .zero) { _ in
                fsPlayer.play()
            }
        }
    }
}

// MARK: - Looping silent video (GIF-presented videos)

/// A muted, looping video that plays while on screen, for videos Bluesky marks as GIFs.
/// Tap pauses and plays; Reduce Motion starts it paused, like `GifEmbedView`.
struct LoopingVideoView: View {
    let url: URL
    var poster: URL? = nil
    @State private var paused = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            CachedImage(url: poster, maxPixelSize: 600) { phase in
                // Never an empty branch: a CachedImage that draws nothing never starts its load.
                if case .success(let img) = phase { img.resizable().scaledToFit() } else { Color.clear }
            }
            LoopingPlayerLayerView(url: url, playing: !paused)
        }
        .contentShape(Rectangle())
        .onTapGesture { paused.toggle(); Haptics.selection() }
        .onAppear { paused = reduceMotion }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Animated GIF")
        .accessibilityValue(paused ? "Paused" : "Playing")
        .accessibilityAddTraits(.isButton)
    }
}

private struct LoopingPlayerLayerView: UIViewRepresentable {
    let url: URL
    let playing: Bool

    final class PlayerView: UIView {
        override static var layerClass: AnyClass { AVPlayerLayer.self }
        var playerLayer: AVPlayerLayer { layer as! AVPlayerLayer }
        var looper: AVPlayerLooper?
        var queue: AVQueuePlayer?
    }

    func makeUIView(context: Context) -> PlayerView {
        let v = PlayerView()
        let queue = AVQueuePlayer()
        queue.isMuted = true
        // Silent, so it must not stop the person's music or keep the screen awake.
        queue.preventsDisplaySleepDuringVideoPlayback = false
        queue.audiovisualBackgroundPlaybackPolicy = .pauses
        v.looper = AVPlayerLooper(player: queue, templateItem: AVPlayerItem(url: url))
        v.queue = queue
        v.playerLayer.player = queue
        v.playerLayer.videoGravity = .resizeAspect
        v.backgroundColor = .clear
        return v
    }

    func updateUIView(_ v: PlayerView, context: Context) {
        if playing { v.queue?.play() } else { v.queue?.pause() }
    }

    static func dismantleUIView(_ v: PlayerView, coordinator: ()) {
        v.queue?.pause()
        v.looper?.disableLooping()
        v.playerLayer.player = nil
    }
}

// MARK: - Retry-capable Image loader

/// CachedImage wrapper with one automatic retry followed by a manual retry button.
/// The single auto-retry fires after 1.5 s (not on scroll) to avoid Task stutter.
/// Backs the single-image feed post — the highest-churn image in the app — so it uses
/// CachedImage (off-main downsample, URL-bound) per design rule 7.1, not AsyncImage.
struct RetryAsyncImage: View {
    let url: URL?
    var contentMode: ContentMode = .fill
    /// Longest side in points; a feed image is at most ~screen width.
    var maxPixelSize: CGFloat = 800

    @State private var retryCount = 0
    @State private var autoRetried = false

    var body: some View {
        CachedImage(url: url, maxPixelSize: maxPixelSize) { phase in
            switch phase {
            case .success(let image):
                if contentMode == .fill {
                    image.resizable().scaledToFill()
                } else {
                    image.resizable().scaledToFit()
                }
            case .failure:
                if autoRetried {
                    // Auto-retry already attempted — show manual button
                    Color.nbBorder.opacity(0.2)
                        .overlay(
                            Button {
                                retryCount += 1
                            } label: {
                                Image(systemName: "arrow.clockwise")
                                    .foregroundStyle(Color.nbTextTertiary)
                            }
                            .accessibilityLabel("Retry loading image")
                        )
                } else {
                    // First failure — auto-retry once after a short delay
                    Color.nbBorder.opacity(0.15)
                        .task {
                            try? await Task.sleep(for: .milliseconds(1500))
                            autoRetried = true
                            retryCount += 1
                        }
                }
            case .empty:
                Color.nbBorder.opacity(0.15)
            }
        }
        .id(retryCount)
    }
}

// MARK: - Image Prefetching
//
// Pre-warms URLCache.shared with upcoming feed images so AsyncImage gets a cache hit
// instead of a network request when cells scroll into view. Tasks run at .background
// priority to avoid competing with visible content downloads.

nonisolated func feedItemImageURLs(for post: PostView) -> [URL] {
    var urls: [URL] = []

    if let avatar = post.author.avatar, let url = URL(string: avatar) {
        urls.append(url)
    }

    switch post.embed {
    case .images(let imgs):
        urls += imgs.images.compactMap { URL(string: $0.thumb) }
    case .video(let vid):
        if let thumb = vid.thumbnail, let url = URL(string: thumb) { urls.append(url) }
    case .external(let ext):
        if let thumb = ext.external.thumb, let url = URL(string: thumb) { urls.append(url) }
    case .recordWithMedia(let rwm):
        if case .images(let imgs) = rwm.media {
            urls += imgs.images.compactMap { URL(string: $0.thumb) }
        }
        if case .video(let vid) = rwm.media,
           let thumb = vid.thumbnail, let url = URL(string: thumb) { urls.append(url) }
    default:
        break
    }

    return urls
}

nonisolated func prefetchImageURLs(_ urls: [URL]) {
    let session = URLSession.shared
    for url in urls {
        let request = URLRequest(url: url, cachePolicy: .returnCacheDataElseLoad, timeoutInterval: 30)
        guard URLCache.shared.cachedResponse(for: request) == nil else { continue }
        let task = session.dataTask(with: request) { _, _, _ in }
        task.priority = URLSessionTask.lowPriority
        task.resume()
    }
}

// MARK: - Safe Array Access

extension Array {
    subscript(safe index: Int) -> Element? {
        guard index >= 0, index < count else { return nil }
        return self[index]
    }
}
