import SwiftUI

/// Shown once, the first time the app opens.
struct WelcomeView: View {
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    @State private var candles = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Image("Logo").resizable().frame(width: 72, height: 72).clipShape(.rect(cornerRadius: 18)).padding(.top, 40)
            Text("Welcome to GN Events").font(.display(34)).foregroundStyle(Color.ink).padding(.top, 20)
            Text("What's happening in Great Neck, and the times you need, in one app.").font(.title3).foregroundStyle(Color.sub).padding(.top, 6)
            VStack(alignment: .leading, spacing: 18) {
                row("calendar", "Events and announcements", "Flyers from shuls and groups in Great Neck, all in one feed.")
                row("clock", "Every minyan in town", "Shacharit, Mincha and Maariv times for each shul, updated daily.")
                row("sun.horizon", "Zmanim and candle lighting", "Today's times on the Home screen, and on the calendar for Shabbat and Yom Tov.")
                row("book", "A Siddur that knows the day", "Al Hanisim, Yaaleh Veyavo and the rest are marked when you say them.")
            }
            .padding(.top, 32)
            Spacer()
            Toggle(isOn: $candles) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Candle-lighting reminders").font(.headline).foregroundStyle(Color.ink)
                    Text("A note before Shabbat and each Chanukah night.").font(.footnote).foregroundStyle(Color.sub)
                }
            }
            .padding(16).card(radius: 20)
            Button {
                Task {
                    if candles { _ = await Reminders.shared.setCandles(true) }
                    local.welcomed = true
                }
            } label: { Text("Get started").font(.headline).frame(maxWidth: .infinity) }
            .buttonStyle(.borderedProminent).foregroundStyle(.black).controlSize(.large).padding(.top, 16)
            Button("Run a shul or group? Sign up to post") {
                local.welcomed = true
                router.settings = true
            }
            .font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity).padding(.top, 14).padding(.bottom, 10)
        }
        .padding(.horizontal, 24)
        .background(Color.bg)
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

/// The day's Mishnah drops in once a day. Swipe it away, or tap to read it in the Siddur.
struct MishnahBanner: View {
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    @State private var m: DailyMishnah?
    @State private var shown = false
    @State private var drag: CGFloat = 0

    var body: some View {
        ZStack {
            if shown, let m {
                Button {
                    close()
                    router.tab = .siddur
                    router.mishnahRequested = true
                } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "book.pages").font(.title3).foregroundStyle(Color.teal)
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Mishnah of the day · \(m.title)").font(.subheadline.weight(.bold)).foregroundStyle(Color.ink)
                            Text(m.preview(90)).font(.caption).foregroundStyle(Color.sub).lineLimit(2)
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(14)
                    .glass(radius: 22)
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .padding(.horizontal, 12)
                .offset(y: min(0, drag))
                .gesture(DragGesture().onChanged { drag = $0.translation.height }.onEnded { v in
                    if v.translation.height < -30 { close() } else { withAnimation(.snappy) { drag = 0 } }
                })
                .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .task {
            let key = "mishnahShown", today = Day.iso()
            guard local.mishnahBanner, UserDefaults.standard.string(forKey: key) != today else { return }
            try? await Task.sleep(for: .seconds(2.5))
            guard local.welcomed, let got = await DailyMishnah.load() else { return }
            m = got
            UserDefaults.standard.set(today, forKey: key)
            withAnimation(.spring(duration: 0.5)) { shown = true }
            try? await Task.sleep(for: .seconds(30))
            close()
        }
    }

    private func close() { withAnimation(.snappy) { shown = false } }
}
