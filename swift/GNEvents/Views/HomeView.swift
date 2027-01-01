import SwiftUI

/// Home: the next minyan, what to daven, and what's on. Everything else has its own tab.
struct HomeView: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                TodayCard()
                if store.admin && !store.pending.isEmpty { PendingBox() }
                WhatsOn(posts: store.live)
            }
            .padding(.horizontal, 16)
            .padding(.top, 14)
            .padding(.bottom, 30)
        }
        .background(Color.bg)
        .refreshable { await store.refresh() }
        .topBar("Home") {
            if store.canPost { TopBarButton(icon: "plus", label: "New post") { router.addPost = .init() } }
        }
    }
}

/// Admins approve waiting posts right at the top of Home.
struct PendingBox: View {
    @Environment(Store.self) private var store
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Waiting for approval (\(store.pending.count))").font(.headline).foregroundStyle(Color.teal)
            ForEach(store.pending) { p in
                VStack(spacing: 8) {
                    NavigationLink(value: Route.post(p.id)) {
                        HStack(spacing: 12) {
                            Thumb(url: p.imageURL, tint: p.tint, size: 54)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(p.title).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink).lineLimit(2)
                                if let d = p.date { Text([d, p.time].compactMap { $0 }.joined(separator: " · ")).font(.caption).foregroundStyle(Color.sub) }
                            }
                            Spacer(minLength: 0)
                        }
                    }
                    .buttonStyle(.plain)
                    HStack(spacing: 8) {
                        Button("Approve") { Task { await store.approve(p.id) } }
                            .buttonStyle(.borderedProminent).tint(.teal).foregroundStyle(.black)
                        Button("Delete", role: .destructive) { Task { await store.remove(p.id) } }
                            .buttonStyle(.bordered)
                    }
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .padding(14)
        .card(radius: 22, stroke: .deep)
    }
}

/// The next few events; with fewer than three coming, the newest announcements fill the list.
/// Each opens its flyer on the News page, where all of them are.
struct WhatsOn: View {
    let posts: [Post]
    private let max = 3
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router

    var body: some View {
        let today = Day.iso(), tomorrow = Day.add(today, 1)
        let first = { (p: Post) in p.date! < today ? today : p.date! }
        let events = posts.filter { $0.isEvent && $0.date != nil && !$0.isPast }
            .sorted { a, b in first(a) != first(b) ? first(a) < first(b) : (Post.minutes(a.time) ?? -1) < (Post.minutes(b.time) ?? -1) }
            .prefix(max)
        let list = Array(events) + posts.filter { !$0.isEvent }.starredFirst.prefix(max - events.count)
        VStack(alignment: .leading, spacing: 6) {
            SectionHeader(title: "What's on", action: "All news") { router.tab = .news }
            if list.isEmpty {
                Text(!store.ready ? "Loading…" : store.online ? "Nothing new right now." : "Can't reach the news right now. Pull down to try again.")
                    .font(.subheadline).foregroundStyle(Color.sub).multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity).padding(24).card()
            } else {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(Array(list.enumerated()), id: \.element.id) { i, p in
                        let day = p.isEvent ? first(p) : nil
                        let when = day.map { $0 == today ? "Today" : $0 == tomorrow ? "Tomorrow" : Day.fmt($0, "EEEMMMd") }
                        row(p, [when ?? "Announcement", p.isEvent ? p.timeRange : p.host ?? ""].filter { !$0.isEmpty }.joined(separator: " · "))
                            .overlay(alignment: .top) { if i > 0 { Rectangle().fill(Color.line).frame(height: 1).padding(.leading, 18) } }
                    }
                }
                .card(radius: 24)
            }
        }
    }

    private func row(_ p: Post, _ line: String) -> some View {
        Button { router.flyer(p.id) } label: {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(line).font(.subheadline.weight(.semibold)).foregroundStyle(Color.teal)
                    HStack(spacing: 6) {
                        if p.isStarred { Image(systemName: "star.fill").font(.footnote).foregroundStyle(Color(hex: 0xFFC95C)).accessibilityLabel("Important") }
                        Text(p.title).font(.headline).foregroundStyle(Color.ink)
                    }
                    if p.isEvent, let l = p.location, !l.isEmpty { Text(l).font(.subheadline).foregroundStyle(Color.sub) }
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.sub).accessibilityHidden(true)
            }
            .padding(.horizontal, 18).padding(.vertical, 14)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityHint("Opens the flyer")
    }
}
