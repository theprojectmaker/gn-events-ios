import SwiftUI

/// Feed card. Events show the whole flyer (never cropped); announcements are a compact notice.
struct PosterCard: View {
    let post: Post
    /// A picture picked on this phone that is not uploaded yet (the preview before posting).
    var picture: UIImage? = nil
    /// Home's list: announcements as one short row with a small picture; tapping opens the whole flyer.
    var compact = false

    var body: some View {
        if post.isEvent { event } else if compact && picture == nil { row } else { notice }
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
                    .frame(maxWidth: .infinity, alignment: .bottomLeading)
                    .padding(22)
                    .aspectRatio(1.3, contentMode: .fit)
                    .background(Color(hex: post.tint), in: .rect(cornerRadius: 24))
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
    var body: some View {
        Color.card
            .aspectRatio(ratio, contentMode: .fit)
            .overlay {
                AsyncImage(url: url, transaction: Transaction(animation: .easeOut(duration: 0.2))) { phase in
                    if let img = phase.image { img.resizable().scaledToFill() }
                    else if phase.error != nil { Image(systemName: "photo").foregroundStyle(Color.sub) }
                    else { ProgressView() }
                }
            }
            .clipped()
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
