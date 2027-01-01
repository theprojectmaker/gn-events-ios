import SwiftUI

// Hebrew text uses Noto Serif Hebrew (bundled); everything else is Apple's own font.
extension Font {
    static func he(_ size: CGFloat, bold: Bool = false) -> Font {
        .custom(bold ? "NotoSerifHebrew-Bold" : "NotoSerifHebrew-Medium", size: size)
    }
    /// Bold, in the Apple text style nearest to this size, so it grows with the text size set on the iPhone.
    static func display(_ size: CGFloat) -> Font {
        let style: Font.TextStyle = size >= 32 ? .largeTitle : size >= 26 ? .title : size >= 21 ? .title2 : size >= 19 ? .title3 : size >= 15 ? .callout : .caption2
        return .system(style).weight(.bold)
    }
    /// Apple's font at a reader size, scaled with the iPhone's text size.
    static func reader(_ size: CGFloat, bold: Bool = false) -> Font {
        .system(size: UIFontMetrics.default.scaledValue(for: size), weight: bold ? .bold : .regular)
    }
}

/// A very large number (the next minyan's time) that still grows with the iPhone's text size.
private struct BigNumber: ViewModifier {
    @ScaledMetric private var size: CGFloat
    init(_ size: CGFloat) { _size = ScaledMetric(wrappedValue: size, relativeTo: .largeTitle) }
    func body(content: Content) -> some View { content.font(.system(size: size, weight: .bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.5) }
}

/// One line, except with the very large accessibility text sizes: then it may wrap, so nothing is cut off.
private struct OneLine: ViewModifier {
    @Environment(\.dynamicTypeSize) private var type
    func body(content: Content) -> some View { content.lineLimit(type.isAccessibilitySize ? nil : 1) }
}

/// Side by side; one under the other with the very large accessibility text sizes.
struct SideBySide<Content: View>: View {
    var align: VerticalAlignment = .center
    var spacing: CGFloat = 8
    @ViewBuilder var content: () -> Content
    @Environment(\.dynamicTypeSize) private var type
    var body: some View {
        if type.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 8) { content() }.frame(maxWidth: .infinity, alignment: .leading)
        } else {
            HStack(alignment: align, spacing: spacing) { content() }
        }
    }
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
            .accessibilityLabel(text)
            .accessibilityAddTraits(.isHeader)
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
    func bigNumber(_ size: CGFloat) -> some View { modifier(BigNumber(size)) }
    func oneLine() -> some View { modifier(OneLine()) }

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
