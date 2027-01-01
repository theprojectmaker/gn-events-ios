import SwiftUI

/// Every flyer, full size: announcements you haven't seen, coming events (soonest first), the other
/// announcements, then events that already happened. A post tapped on Home or the Calendar lands here.
struct NewsView: View {
    @Environment(Store.self) private var store
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    /// Kept for this visit, so the "New" ones stay on top while you read.
    @State private var since: String?
    /// The flyer someone just jumped to: outlined for a moment.
    @State private var lit: String?

    var body: some View {
        let ann = store.live.filter { !$0.isEvent }.starredFirst
        let fresh = since.map { s in ann.filter { $0.createdAt > s } } ?? []
        let older = ann.filter { p in !fresh.contains(p) }
        let events = store.live.filter(\.isEvent)
        let coming = events.filter { !$0.isPast }.sorted { a, b in
            (a.date ?? "9999") != (b.date ?? "9999") ? (a.date ?? "9999") < (b.date ?? "9999") : (Post.minutes(a.time) ?? -1) < (Post.minutes(b.time) ?? -1)
        }
        let past = events.filter(\.isPast).sorted { ($0.lastDay ?? "") > ($1.lastDay ?? "") }

        ScrollViewReader { page in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 18) {
                    flyers("New since your last visit", fresh)
                    flyers("Upcoming events", coming)
                    flyers("Announcements", older)
                    flyers("Past events", past)
                }
                .padding(.horizontal, 16)
                .padding(.top, 18)
                .padding(.bottom, 30)
            }
            .task(id: router.newsRequested) {
                guard let want = router.newsRequested else { return }
                while !store.ready { // opened before the posts have loaded
                    do { try await Task.sleep(for: .seconds(0.2)) } catch { return }
                }
                if store.live.contains(where: { $0.id == want.post }) {
                    try? await Task.sleep(for: .seconds(0.1))
                    page.scrollTo(want.post, anchor: .top)
                    withAnimation { lit = want.post }
                    // Once more when the flyers above it have taken their real height.
                    try? await Task.sleep(for: .seconds(0.5))
                    guard !Task.isCancelled else { return }
                    withAnimation { page.scrollTo(want.post, anchor: .top) }
                    try? await Task.sleep(for: .seconds(1.2))
                    guard !Task.isCancelled else { return }
                    withAnimation { lit = nil }
                } else {
                    router.news.append(Route.post(want.post))
                }
                router.newsRequested = nil
            }
        }
        .background(Color.bg)
        .overlay {
            if ann.isEmpty && events.isEmpty {
                ContentUnavailableView(store.ready ? "No flyers yet" : "Loading…", systemImage: "megaphone",
                                       description: Text(store.ready ? "When someone posts one, it shows up here." : ""))
            }
        }
        .refreshable { await store.refresh() }
        .topBar("News") {
            if store.canPost { TopBarButton(icon: "plus", label: "New post") { router.addPost = .init() } }
        }
        .onAppear {
            if since == nil { since = local.seenAt }
            local.markSeen(newest: ann.first?.createdAt)
        }
        .onDisappear { since = nil }
        .onChange(of: store.posts) { _, _ in
            if router.tab == .news { local.markSeen(newest: store.live.filter { !$0.isEvent }.map(\.createdAt).max()) }
        }
    }

    @ViewBuilder private func flyers(_ title: String, _ posts: [Post]) -> some View {
        if !posts.isEmpty {
            SectionHeader(title: title).padding(.top, 8).padding(.bottom, -16)
            ForEach(posts) { p in
                NavigationLink(value: Route.post(p.id)) {
                    PosterCard(post: p, full: true)
                        .padding(8)
                        .overlay { RoundedRectangle(cornerRadius: 30, style: .continuous).strokeBorder(Color.teal, lineWidth: 3).opacity(lit == p.id ? 1 : 0) }
                        .padding(-8)
                }
                .buttonStyle(.plain)
                .padding(.top, 14) // room above the flyer when the page jumps to it
                .id(p.id)
            }
        }
    }
}

func ago(_ stamp: String) -> String {
    let d = Int(Date().timeIntervalSince(Day.stamp(stamp)) / 86400)
    if d <= 0 { return "Today" }
    if d == 1 { return "Yesterday" }
    if d < 7 { return "\(d) days ago" }
    return Day.fmt(Day.stamp(stamp), "MMMd")
}
