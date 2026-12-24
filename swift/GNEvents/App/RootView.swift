import SwiftUI
import UserNotifications

struct RootView: View {
    @Environment(Store.self) private var store
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    @Environment(\.scenePhase) private var phase
    @State private var leftAt: Date?
    @State private var missedCheck = 1

    var body: some View {
        @Bindable var router = router
        TabView(selection: $router.tab) {
            SwiftUI.Tab("Home", systemImage: "house", value: Tab.home) {
                NavigationStack(path: $router.home) { HomeView().routes() }
            }
            SwiftUI.Tab("News", systemImage: "megaphone", value: Tab.news) {
                NavigationStack(path: $router.news) { NewsView().routes() }
            }
            .badge(store.missed.count)
            SwiftUI.Tab("Calendar", systemImage: "calendar", value: Tab.calendar) {
                NavigationStack(path: $router.calendar) { CalendarView().routes() }
            }
            SwiftUI.Tab("Minyan", systemImage: "clock", value: Tab.minyan) {
                NavigationStack(path: $router.minyan) { MinyanView().routes() }
            }
            SwiftUI.Tab("Siddur", systemImage: "book", value: Tab.siddur) {
                SiddurView()
            }
        }
        .onOpenURL { url in // from a widget
            guard url.scheme == "gnevents" else { return }
            router.settings = false
            // After nightfall the widget shows tomorrow's times, so open tomorrow.
            let today = Day.iso(), night = Schedule.zmanim(today)?.min("Tzet Hakokhavim")
            let late = night.map { Day.at(today, minutes: $0) < Date() } ?? false
            if url.host() == "zmanim" { router.zmanimRequested = late ? Day.add(today, 1) : today } else { router.minyanRequested = Day.iso() }
            router.tab = .minyan
        }
        .sheet(isPresented: $router.settings) { SettingsView() }
        .sheet(item: $router.addPost) { req in AddPostView(editId: req.editId) }
        .sheet(isPresented: missedShown) { MissedSheet() }
        .fullScreenCover(isPresented: Binding(get: { !local.welcomed }, set: { if !$0 { local.welcomed = true } })) { WelcomeView() }
        .task {
            #if DEBUG
            // Testing only: `xcrun simctl launch <device> com.solyapps.gnevents -addPost` opens the post form.
            if ProcessInfo.processInfo.arguments.contains("-addPost") { router.addPost = .init() }
            // `-testNewPost`: forget the newest post, then check, so its notification shows.
            if ProcessInfo.processInfo.arguments.contains("-testNewPost") {
                UNUserNotificationCenter.current().removeAllDeliveredNotifications()
                try? await Task.sleep(for: .seconds(3))
                var known = UserDefaults.standard.stringArray(forKey: "knownPosts") ?? []
                if !known.isEmpty { known.removeFirst() }
                UserDefaults.standard.set(known, forKey: "knownPosts")
                await NewPosts.check()
                return
            }
            #endif
            await Reminders.shared.reload() // so bells show at once, before anything loads
            await store.refresh()
            await store.refreshAccount()
            await NewPosts.start()
            await Site.refreshWeek()
            await Reminders.shared.topUp()
        }
        // Right after the welcome screen: ask about notifications for new posts.
        .onChange(of: local.welcomed) { _, on in if on { Task { await NewPosts.start() } } }
        .onChange(of: phase) { _, p in
            if p == .background { leftAt = Date(); NewPosts.schedule() }
            if p == .active {
                Task { await store.refresh(); await Site.refreshWeek(); await Reminders.shared.topUp() }
                // coming back after 20 minutes counts as opening the app again
                if let leftAt, Date().timeIntervalSince(leftAt) > 20 * 60 { missedCheck += 1 }
            }
        }
        .task(id: missedCheck) {
            try? await Task.sleep(for: .seconds(1.4))
            if local.missedBanner && local.welcomed && store.ready && !store.missed.isEmpty && router.tab != .news { showMissed = true }
        }
        .onChange(of: router.tab) { _, t in
            if t == .news { local.markSeen(newest: store.live.filter { !$0.isEvent }.map(\.createdAt).max()) }
        }
    }

    @State private var showMissed = false
    private var missedShown: Binding<Bool> {
        Binding(get: { showMissed && !store.missed.isEmpty }, set: { showMissed = $0 })
    }
}

extension View {
    /// Every tab's pages can open a post or a shul.
    func routes() -> some View {
        navigationDestination(for: Route.self) { r in
            switch r {
            case .post(let id): PostDetailView(id: id)
            case .shul(let slug): ShulView(slug: slug)
            }
        }
    }
}

/// The gear in the top corner of every tab. A dot means something needs you there.
struct SettingsButton: ToolbarContent {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    var body: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            Button { router.settings = true } label: {
                Image(systemName: "gearshape")
                    .overlay(alignment: .topTrailing) {
                        if (store.admin && !store.pending.isEmpty) || store.account?.app?.status == "denied" {
                            Circle().fill(Color.coral).frame(width: 9, height: 9).offset(x: 3, y: -3)
                        }
                    }
            }
            .accessibilityLabel("Settings")
        }
    }
}
