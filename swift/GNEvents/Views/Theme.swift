import SwiftUI

// Black like the icon, light teal from the logo. Posters supply the other colors.
extension Color {
    static let bg = Color.black
    static let card = Color(hex: 0x131B1D)
    static let line = Color(hex: 0x1C2729)
    static let ink = Color(hex: 0xF2F8F9)
    static let sub = Color(hex: 0x8FA9AE)
    static let teal = Color(hex: 0xA5D4DA)
    static let deep = Color(hex: 0x4A9DA8)
    static let coral = Color(hex: 0xFF8A6B)
    static let danger = Color(hex: 0xE5736E)
    static let onTeal = Color(hex: 0x1D4A50)

    init(hex: UInt32, alpha: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: alpha)
    }

    /// "#add8e6" from gnzmanim.com
    init(css: String) {
        let s = css.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        var v: UInt64 = 0
        Scanner(string: s.count == 3 ? s.map { "\($0)\($0)" }.joined() : String(s.prefix(6))).scanHexInt64(&v)
        self.init(hex: UInt32(v))
    }
}

// Hebrew text uses Noto Serif Hebrew (bundled); everything else is Apple's own font.
extension Font {
    static func he(_ size: CGFloat, bold: Bool = false) -> Font {
        .custom(bold ? "NotoSerifHebrew-Bold" : "NotoSerifHebrew-Medium", size: size)
    }
    static func display(_ size: CGFloat) -> Font { .system(size: size, weight: .bold) }
}

/// Small uppercase heading above a group, like iOS Settings.
struct Eyebrow: View {
    let text: String
    var color: Color = .sub
    var body: some View {
        Text(text.uppercased())
            .font(.caption.weight(.bold))
            .tracking(1.2)
            .foregroundStyle(color)
    }
}

/// A dark rounded card. No outline unless asked for one: the lighter fill is enough.
struct CardBackground: ViewModifier {
    var radius: CGFloat = 22
    var stroke: Color = .clear
    func body(content: Content) -> some View {
        content
            .background(Color.card, in: .rect(cornerRadius: radius, style: .continuous))
            .overlay { if stroke != .clear { RoundedRectangle(cornerRadius: radius, style: .continuous).strokeBorder(stroke, lineWidth: 1) } }
    }
}

extension View {
    func card(radius: CGFloat = 22, stroke: Color = .clear) -> some View { modifier(CardBackground(radius: radius, stroke: stroke)) }

    /// Real Liquid Glass on iOS 26 and later; a frosted material before that.
    @ViewBuilder func glass(radius: CGFloat) -> some View {
        if #available(iOS 26.0, *) {
            self.glassEffect(.regular, in: .rect(cornerRadius: radius))
        } else {
            self.background(.ultraThinMaterial, in: .rect(cornerRadius: radius))
        }
    }
}

/// Pill-shaped tag.
struct Pill: View {
    let text: String
    var color: Color = .teal
    var filled = false
    var body: some View {
        Text(text)
            .font(.footnote.weight(.bold))
            .foregroundStyle(filled ? .black : color)
            .padding(.horizontal, 11)
            .padding(.vertical, 5)
            .background(filled ? color : color.opacity(0.14), in: .capsule)
    }
}

/// Wrapping row of views (chips).
struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, row: CGFloat = 0, widest: CGFloat = 0
        for v in subviews {
            let s = v.sizeThatFits(.unspecified)
            if x > 0 && x + s.width > width { x = 0; y += row + spacing; row = 0 }
            x += s.width + spacing
            row = max(row, s.height)
            widest = max(widest, x - spacing)
        }
        return CGSize(width: min(widest, width), height: y + row)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, row: CGFloat = 0
        for v in subviews {
            let s = v.sizeThatFits(.unspecified)
            if x > bounds.minX && x + s.width > bounds.maxX { x = bounds.minX; y += row + spacing; row = 0 }
            v.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(s))
            x += s.width + spacing
            row = max(row, s.height)
        }
    }
}

/// "by Dana Cohen" under a post. An admin's name is in bold.
struct Byline: View {
    let post: Post
    var font: Font = .footnote
    var body: some View {
        if let a = post.author, !a.isEmpty {
            (Text("by ").foregroundStyle(Color.sub)
             + Text(a).fontWeight(post.authorAdmin == true ? .bold : .regular).foregroundStyle(post.authorAdmin == true ? Color.ink : Color.sub))
                .font(font)
                .lineLimit(1)
        }
    }
}

/// An admin starred the post: it matters.
struct StarTag: View {
    var body: some View {
        Label("Important", systemImage: "star.fill")
            .font(.footnote.weight(.bold))
            .foregroundStyle(.black)
            .padding(.horizontal, 10).padding(.vertical, 5)
            .background(Color(hex: 0xFFC95C), in: .capsule)
    }
}

extension Array where Element == Post {
    /// Starred posts first, then the newest.
    var starredFirst: [Post] {
        sorted { a, b in a.isStarred != b.isStarred ? a.isStarred : a.createdAt > b.createdAt }
    }
}
