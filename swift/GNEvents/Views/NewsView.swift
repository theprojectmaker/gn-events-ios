import SwiftUI

/// The announcements library: what's new since your last visit, then older ones, then events that
/// already happened.
struct NewsView: View {
    @Environment(Store.self) private var store
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    /// Kept for this visit, so the "New" marks stay while you read.
    @State private var since: String?

    var body: some View {
        let ann = store.live.filter { !$0.isEvent }.starredFirst
        let fresh = since.map { s in ann.filter { $0.createdAt > s } } ?? []
        let older = ann.filter { p in !fresh.contains(p) }
        let past = store.live.filter { $0.isEvent && $0.isPast }.sorted { ($0.lastDay ?? "") > ($1.lastDay ?? "") }

        List {
            if !fresh.isEmpty {
                Section {
                    ForEach(fresh) { row($0, new: true) }
                } header: { Eyebrow(text: "New since your last visit · \(fresh.count)", color: .coral) }
            }
            if !older.isEmpty {
                Section { ForEach(older) { row($0, new: false) } } header: { Eyebrow(text: fresh.isEmpty ? "Announcements" : "Earlier") }
            }
            if !past.isEmpty {
                Section {
                    ForEach(past) { p in
                        NavigationLink(value: Route.post(p.id)) {
                            HStack(spacing: 12) {
                                Text(p.dateRange).font(.footnote.weight(.semibold)).foregroundStyle(Color.sub).frame(width: 92, alignment: .leading)
                                Text(p.title).font(.subheadline.weight(.semibold)).foregroundStyle(Color.sub).lineLimit(1)
                            }
                        }
                        .listRowBackground(Color.card)
                    }
                } header: { Eyebrow(text: "Past events") }
            }
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Color.bg)
        .overlay {
            if ann.isEmpty && past.isEmpty {
                ContentUnavailableView(store.ready ? "No announcements yet" : "Loading…", systemImage: "megaphone",
                                       description: Text(store.ready ? "When someone posts one, it shows up here." : ""))
            }
        }
        .refreshable { await store.refresh() }
        .navigationTitle("News")
        .toolbar { SettingsButton() }
        .onAppear {
            if since == nil { since = local.seenAt }
            local.markSeen(newest: ann.first?.createdAt)
        }
        .onDisappear { since = nil }
        .onChange(of: store.posts) { _, _ in
            if router.tab == .news { local.markSeen(newest: store.live.filter { !$0.isEvent }.map(\.createdAt).max()) }
        }
    }

    private func row(_ p: Post, new: Bool) -> some View {
        NavigationLink(value: Route.post(p.id)) {
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        if new { Circle().fill(Color.coral).frame(width: 8, height: 8) }
                        Text([ago(p.createdAt), p.host ?? ""].filter { !$0.isEmpty }.joined(separator: " · "))
                            .font(.caption.weight(.semibold)).foregroundStyle(Color.sub).lineLimit(1)
                    }
                    HStack(spacing: 6) {
                        if p.isStarred { Image(systemName: "star.fill").font(.footnote).foregroundStyle(Color(hex: 0xFFC95C)) }
                        Text(p.title).font(.headline).foregroundStyle(Color.ink)
                    }
                    if !p.text.isEmpty { Text(p.text).font(.subheadline).foregroundStyle(Color.sub).lineLimit(2) }
                    Byline(post: p, font: .caption)
                }
                Spacer(minLength: 0)
                if let u = p.imageURL { Thumb(url: u, size: 64) }
            }
            .padding(.vertical, 4)
        }
        .listRowBackground(Color.card)
    }
}

func ago(_ stamp: String) -> String {
    let d = Int(Date().timeIntervalSince(Day.stamp(stamp)) / 86400)
    if d <= 0 { return "Today" }
    if d == 1 { return "Yesterday" }
    if d < 7 { return "\(d) days ago" }
    return Day.fmt(Day.stamp(stamp), "MMMd")
}
