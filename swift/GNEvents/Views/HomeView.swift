import SwiftUI

struct HomeView: View {
    @Environment(Store.self) private var store
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    @State private var show: Show = .all
    @State private var query = ""

    enum Show: String, CaseIterable { case all = "All", event = "Events", announcement = "News", saved = "Saved" }

    private var hello: String? {
        guard let a = store.account else { return nil }
        let h = Calendar.current.component(.hour, from: Date())
        return "Good \(h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"), \(a.firstName)"
    }

    private var searching: Bool { !query.trimmed.isEmpty }

    /// Searching looks through everything, past events too; Saved shows your bookmarks.
    private var shown: [Post] {
        let q = query.trimmed.lowercased()
        return store.live.filter { p in
            if !q.isEmpty { return [p.title, p.body, p.host, p.location].contains { $0?.lowercased().contains(q) == true } }
            switch show {
            case .saved: return local.saved.contains(p.id)
            case .all: return !p.isPast
            case .event: return !p.isPast && p.isEvent
            case .announcement: return !p.isPast && !p.isEvent
            }
        }.sorted { $0.createdAt > $1.createdAt }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if !searching {
                    TodayCard().padding(.bottom, 18)
                    Picker("Show", selection: $show) {
                        ForEach(Show.allCases, id: \.self) { s in
                            Text(s == .saved && savedCount > 0 ? "Saved \(savedCount)" : s.rawValue).tag(s)
                        }
                    }
                    .pickerStyle(.segmented)
                    .padding(.bottom, 18)
                }
                if store.admin && !store.pending.isEmpty && !searching { PendingBox().padding(.bottom, 18) }
                if show == .all && !searching { ComingUp(posts: store.live).padding(.bottom, 22) }

                if shown.isEmpty {
                    Text(emptyText)
                        .font(.subheadline)
                        .foregroundStyle(Color.sub)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 40)
                } else {
                    VStack(spacing: 30) {
                        ForEach(shown) { p in
                            NavigationLink(value: Route.post(p.id)) { PosterCard(post: p) }.buttonStyle(.plain)
                        }
                    }
                }
                if store.ready && !store.online && !shown.isEmpty {
                    Text("Offline: showing the flyers saved on your phone.")
                        .font(.footnote).foregroundStyle(Color.sub).frame(maxWidth: .infinity).padding(.top, 20)
                }
                if store.ready && !searching { postCard.padding(.top, 30) }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 30)
        }
        .background(Color.bg)
        .refreshable { await store.refresh() }
        .searchable(text: $query, prompt: "Search events and announcements")
        .navigationTitle("GN Events")
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Image("Logo").resizable().frame(width: 32, height: 32).clipShape(.rect(cornerRadius: 9))
            }
            SettingsButton()
        }
        .safeAreaInset(edge: .top, spacing: 0) {
            if let hello {
                Text(hello).font(.subheadline).foregroundStyle(Color.sub).frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 20).padding(.bottom, 6)
            }
        }
    }

    private var savedCount: Int { store.live.filter { local.saved.contains($0.id) }.count }

    private var emptyText: String {
        if !store.ready { return "Loading…" }
        if searching { return "Nothing matches \"\(query.trimmed)\"." }
        if show == .saved { return "Nothing saved yet. Tap Save on any post to keep it here." }
        if !store.online { return "Can't reach the flyers right now. Pull down to try again." }
        switch show {
        case .event: return "No upcoming events."
        case .announcement: return "No announcements right now."
        default: return "Nothing coming up right now."
        }
    }

    private var postCard: some View {
        let can = store.canPost
        return Button {
            if can { router.addPost = .init() } else { router.settings = true }
        } label: {
            HStack(spacing: 14) {
                Image(systemName: "plus").font(.title2.weight(.bold)).foregroundStyle(.black)
                    .frame(width: 44, height: 44).background(Color.teal, in: .circle)
                VStack(alignment: .leading, spacing: 2) {
                    Text(can ? "Post an event or announcement" : "Have something to share?").font(.headline).foregroundStyle(Color.ink)
                    Text(can ? "An admin checks it before it goes up." : store.account?.app?.status == "pending" ? "Your request to post is waiting for an admin." : "Shuls and groups can sign up to post here.")
                        .font(.footnote).foregroundStyle(Color.sub)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").foregroundStyle(Color.sub)
            }
            .padding(16)
            .overlay(RoundedRectangle(cornerRadius: 24).strokeBorder(Color.deep, style: StrokeStyle(lineWidth: 1.5, dash: [6, 5])))
        }
        .buttonStyle(.plain)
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

/// A short agenda of the next dated events, so you see what's on without scrolling past every flyer.
struct ComingUp: View {
    let posts: [Post]
    var max = 4
    @Environment(Router.self) private var router

    var body: some View {
        let today = Day.iso(), tomorrow = Day.add(today, 1)
        let first = { (p: Post) in p.date! < today ? today : p.date! }
        let list = posts.filter { $0.isEvent && $0.date != nil && !$0.isPast }
            .sorted { a, b in first(a) != first(b) ? first(a) < first(b) : (Post.minutes(a.time) ?? -1) < (Post.minutes(b.time) ?? -1) }
        if !list.isEmpty {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Eyebrow(text: "Coming up")
                    Spacer()
                    Button("Calendar") { router.tab = .calendar }.font(.footnote.weight(.bold))
                }
                .padding(.bottom, 4)
                ForEach(Array(list.prefix(max).enumerated()), id: \.element.id) { i, p in
                    let d = first(p)
                    let label = d == today ? "Today" : d == tomorrow ? "Tomorrow" : Day.fmt(d, "EEEE")
                    NavigationLink(value: Route.post(p.id)) {
                        HStack(spacing: 12) {
                            VStack(spacing: 0) {
                                Text(Day.fmt(d, "MMM").uppercased()).font(.caption2.weight(.bold)).foregroundStyle(d == today ? .black : Color.coral)
                                Text(String(Day.cal.component(.day, from: Day.date(d)))).font(.display(20)).foregroundStyle(d == today ? .black : Color.ink)
                            }
                            .frame(width: 48, height: 52)
                            .background(d == today ? Color.teal : .black, in: .rect(cornerRadius: 14))
                            VStack(alignment: .leading, spacing: 1) {
                                Text(label).font(.caption.weight(.semibold)).foregroundStyle(Color.teal)
                                Text(p.title).font(.headline).foregroundStyle(Color.ink).lineLimit(1)
                                let where_ = [p.timeRange, p.location ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
                                if !where_.isEmpty { Text(where_).font(.footnote).foregroundStyle(Color.sub).lineLimit(1) }
                            }
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.sub)
                        }
                        .padding(.vertical, 10)
                        .overlay(alignment: .top) { if i > 0 { Rectangle().fill(Color.line).frame(height: 1) } }
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                }
                if list.count > max {
                    Text("+\(list.count - max) more below").font(.caption.weight(.semibold)).foregroundStyle(Color.sub).frame(maxWidth: .infinity).padding(.top, 6)
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .card()
        }
    }
}
