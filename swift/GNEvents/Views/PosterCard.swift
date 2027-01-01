import ImageIO
import SwiftUI

/// Feed card. Events show the whole flyer (never cropped); announcements are a compact notice.
struct PosterCard: View {
    let post: Post
    /// A picture picked on this phone that is not uploaded yet (the preview before posting).
    var picture: UIImage? = nil
    /// Home's list: announcements as one short row with a small picture; tapping opens the whole flyer.
    var compact = false
    /// The News page: every post, announcements too, as its whole flyer with the text under it.
    var full = false

    var body: some View {
        if post.isEvent || full { event } else if compact && picture == nil { row } else { notice }
    }

    private var row: some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    Text("Announcement\(post.host.map { " · \($0)" } ?? "")")
                        .font(.caption.weight(.semibold)).foregroundStyle(Color.teal).lineLimit(1)
                    if post.isNew { Text("New").font(.caption.weight(.bold)).foregroundStyle(Color.coral) }
                }
                HStack(spacing: 6) {
                    if post.isStarred { Image(systemName: "star.fill").font(.footnote).foregroundStyle(Color(hex: 0xFFC95C)) }
                    Text(post.title).font(.headline).foregroundStyle(Color.ink).lineLimit(2)
                }
                if !post.text.isEmpty { Text(post.text).font(.subheadline).foregroundStyle(Color.sub).lineLimit(2) }
                Byline(post: post).padding(.top, 2)
            }
            Spacer(minLength: 0)
            if let url = post.imageURL { Thumb(url: url, tint: post.tint, size: 76) }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .card()
        .contentShape(.rect)
    }

    private var event: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let picture {
                Image(uiImage: picture).resizable().scaledToFit().clipShape(.rect(cornerRadius: 24))
            } else if let url = post.imageURL {
                Flyer(url: url, ratio: post.ratio ?? 0.82).clipShape(.rect(cornerRadius: 24))
            } else {
                Text(post.title)
                    .font(.system(size: 34, weight: .bold))
                    .foregroundStyle(.white)
                    .multilineTextAlignment(.leading)
                    .padding(22)
                    .frame(maxWidth: .infinity, minHeight: 220, alignment: .bottomLeading)
                    .background(Color(hex: post.tint), in: .rect(cornerRadius: 24))
            }
            if full && !post.isEvent {
                Text("ANNOUNCEMENT\(post.host.map { " · \($0.uppercased())" } ?? "")")
                    .font(.caption2.weight(.bold)).tracking(1.3).foregroundStyle(Color.teal).lineLimit(1).padding(.top, 14).padding(.horizontal, 2)
            }
            FlowLayout(spacing: 8) {
                if post.isStarred { StarTag() }
                if !post.whenLabel.isEmpty { Pill(text: post.whenLabel, filled: true) }
                if post.signup == true { Pill(text: "Sign-up needed") }
                if let c = post.cost, !c.isEmpty { Pill(text: c) }
                if post.isNew { Text("New").font(.footnote.weight(.bold)).foregroundStyle(Color.coral).padding(.vertical, 5) }
            }
            .padding(.top, 12)
            .padding(.horizontal, 2)
            if post.imageURL != nil || picture != nil { Text(post.title).font(.headline).foregroundStyle(Color.ink).padding(.top, 8).padding(.horizontal, 2) }
            if let l = post.location, !l.isEmpty { Text(l).font(.subheadline).foregroundStyle(Color.sub).padding(.top, 3).padding(.horizontal, 2) }
            if full && !post.text.isEmpty { Text(post.text).font(.subheadline).foregroundStyle(Color.sub).lineLimit(4).multilineTextAlignment(.leading).padding(.top, 4).padding(.horizontal, 2) }
            Byline(post: post).padding(.top, 4).padding(.horizontal, 2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(.rect)
    }

    private var notice: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text("ANNOUNCEMENT\(post.host.map { " · \($0.uppercased())" } ?? "")")
                    .font(.caption2.weight(.bold)).tracking(1.3).foregroundStyle(Color.teal).lineLimit(1)
                Spacer()
                if post.isNew { Text("New").font(.footnote.weight(.bold)).foregroundStyle(Color.coral) }
            }
            if let picture { Image(uiImage: picture).resizable().scaledToFit().clipShape(.rect(cornerRadius: 16)).padding(.top, 12) }
            else if let url = post.imageURL { Flyer(url: url, ratio: post.ratio ?? 1.5).clipShape(.rect(cornerRadius: 16)).padding(.top, 12) }
            Text(post.title).font(.system(size: 22, weight: .bold)).foregroundStyle(Color.ink).padding(.top, 8)
            if !post.text.isEmpty { Text(post.text).font(.subheadline).foregroundStyle(Color.sub).lineLimit(3).padding(.top, 6) }
            Byline(post: post).padding(.top, 8)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .card(radius: 24)
        .contentShape(.rect)
    }
}

/// A poster picture at its own shape, with a calm placeholder while it loads.
struct Flyer: View {
    let url: URL
    let ratio: Double
    @State private var image: UIImage?
    @State private var failed = false
    var body: some View {
        let shown = image ?? FlyerImages.cached(url)
        Color.card
            // The picture's own shape once it has loaded: the whole flyer shows, with nothing cut off.
            .aspectRatio(shown.map { $0.size.width / $0.size.height } ?? ratio, contentMode: .fit)
            .overlay {
                if let shown { Image(uiImage: shown).resizable().scaledToFill().transition(.opacity) }
                else if failed { Image(systemName: "photo").foregroundStyle(Color.sub) }
                else { ProgressView() }
            }
            .clipped()
            .task(id: url) {
                failed = false
                let got = await FlyerImages.load(url)
                guard !Task.isCancelled else { return }
                withAnimation(.easeOut(duration: 0.2)) { image = got; failed = got == nil }
            }
    }
}

/// Flyers, made small enough for the screen: some are 15 megapixels, and a page of those fills the phone's memory.
enum FlyerImages {
    private static let memory: NSCache<NSURL, UIImage> = { let c = NSCache<NSURL, UIImage>(); c.totalCostLimit = 120 << 20; return c }()
    static func cached(_ url: URL) -> UIImage? { memory.object(forKey: url as NSURL) }

    static func load(_ url: URL) async -> UIImage? {
        if let hit = cached(url) { return hit }
        guard let (data, r) = try? await URLSession.shared.data(from: url), (r as? HTTPURLResponse)?.statusCode ?? 200 == 200 else { return nil }
        let img = await Task.detached(priority: .userInitiated) { () -> UIImage? in
            guard let src = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary),
                  let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, [
                    kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
                    kCGImageSourceShouldCacheImmediately: true, kCGImageSourceThumbnailMaxPixelSize: 2000,
                  ] as CFDictionary) else { return nil }
            return UIImage(cgImage: cg)
        }.value
        if let img, let cg = img.cgImage { memory.setObject(img, forKey: url as NSURL, cost: cg.bytesPerRow * cg.height) }
        return img
    }
}

struct Thumb: View {
    let url: URL?
    var tint: UInt32 = 0x1F5E6B
    var size: CGFloat = 64
    var body: some View {
        Group {
            if let url {
                AsyncImage(url: url) { $0.resizable().scaledToFill() } placeholder: { Color.card }
            } else {
                Color(hex: tint)
            }
        }
        .frame(width: size, height: size)
        .clipShape(.rect(cornerRadius: 12))
    }
}
