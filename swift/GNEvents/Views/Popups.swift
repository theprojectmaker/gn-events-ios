import SwiftUI

/// Shown once, the first time the app opens.
struct WelcomeView: View {
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    @State private var prayers = true
    @State private var candles = true

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ScrollView {
            VStack(alignment: .leading, spacing: 0) {
            Image("Logo").resizable().frame(width: 72, height: 72).clipShape(.rect(cornerRadius: 18)).padding(.top, 30)
            Text("Welcome to GN Events").font(.display(32)).foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.7).padding(.top, 20)
            Text("What's happening in Great Neck, and the times you need, in one app.").font(.title3).foregroundStyle(Color.sub).padding(.top, 6)
            VStack(alignment: .leading, spacing: 18) {
                row("calendar", "Events and announcements", "Flyers from shuls and groups in Great Neck.")
                row("clock", "Every minyan in town", "Each shul's times, updated daily.")
                row("sun.horizon", "Zmanim and candle lighting", "For today, Shabbat and Yom Tov.")
                row("book", "A Siddur that knows the day", "What to add today is already marked.")
            }
            .padding(.top, 32).padding(.bottom, 20)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            }
            .scrollBounceBehavior(.basedOnSize)
            VStack(spacing: 12) {
                Toggle(isOn: $prayers) { choice("Prayer and Shema reminders", "So you don't miss one.") }
                Rectangle().fill(Color.line).frame(height: 1)
                Toggle(isOn: $candles) { choice("Candle lighting", "Before Shabbat and on Chanukah.") }
            }
            .padding(16).card(radius: 20)
            Button {
                start()
            } label: { Text("Get started").font(.headline).frame(maxWidth: .infinity) }
            .buttonStyle(.borderedProminent).foregroundStyle(.black).controlSize(.large).padding(.top, 16)
            Button("Run a shul or group? Sign up to post") {
                start(signUp: true)
            }
            .font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity).padding(.top, 14).padding(.bottom, 10)
        }
        .padding(.horizontal, 24)
        .background(Color.bg)
    }

    private func start(signUp: Bool = false) {
        Task {
            if prayers || candles, await Reminders.shared.allow() {
                local.candles = candles
                if prayers { _ = await Reminders.shared.turnOnPrayers() } else { Task { await Reminders.shared.rebook() } }
            }
            local.welcomed = true
            guard signUp else { return }
            try? await Task.sleep(for: .seconds(0.7)) // after this screen has slid away
            router.settings = true
        }
    }

    private func choice(_ title: String, _ sub: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.headline).foregroundStyle(Color.ink)
            Text(sub).font(.footnote).foregroundStyle(Color.sub)
        }
    }

    private func row(_ icon: String, _ title: String, _ sub: String) -> some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: icon).font(.title3).foregroundStyle(Color.teal).frame(width: 30)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.headline).foregroundStyle(Color.ink)
                Text(sub).font(.subheadline).foregroundStyle(Color.sub)
            }
        }
    }
}

/// "You missed N announcements", when the app opens.
struct MissedSheet: View {
    @Environment(Store.self) private var store
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    @Environment(\.dismiss) private var dismiss
    @State private var list: [Post] = []

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(list.count == 1 ? "1 new announcement" : "\(list.count) new announcements").font(.display(24)).foregroundStyle(Color.ink)
            ForEach(list.prefix(3)) { p in
                Button { done(); router.open(post: p.id) } label: {
                    HStack(spacing: 12) {
                        Thumb(url: p.imageURL, tint: p.tint, size: 52)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(p.title).font(.headline).foregroundStyle(Color.ink).lineLimit(1)
                            Text([ago(p.createdAt), p.host ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")).font(.caption).foregroundStyle(Color.sub)
                        }
                        Spacer(minLength: 0)
                        Text("Open").font(.footnote.weight(.bold)).foregroundStyle(Color.teal)
                    }
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
            }
            HStack {
                if list.count > 3 { Button("See all") { done(); router.tab = .news }.buttonStyle(.bordered) }
                Spacer()
                Button("Got it") { done() }.buttonStyle(.borderedProminent).foregroundStyle(.black)
            }
            .padding(.top, 6)
        }
        .padding(22)
        .presentationDetents([.medium])
        .presentationBackground(.regularMaterial)
        .onAppear { list = store.missed.sorted { $0.createdAt > $1.createdAt } }
    }

    private func done() {
        local.markSeen(newest: list.map(\.createdAt).max())
        dismiss()
    }
}
