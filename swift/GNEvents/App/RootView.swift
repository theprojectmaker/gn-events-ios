import SwiftUI
import UserNotifications

struct RootView: View {
    @Environment(Store.self) private var store
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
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
        .transaction { if reduceMotion { $0.animation = nil } }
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
        .sheet(isPresented: $router.reminders) {
            NavigationStack {
                RemindersView().toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { router.reminders = false } } }
            }
        }
        .sheet(item: $router.addPost) { req in AddPostView(editId: req.editId) }
        .sheet(isPresented: missedShown) { MissedSheet() }
        .fullScreenCover(isPresented: Binding(get: { !local.welcomed }, set: { if !$0 { local.welcomed = true } })) { WelcomeView() }
        .task {
            #if DEBUG
            // `-testReminder`: a real reminder, booked like the others, that goes off in the next two minutes.
            if ProcessInfo.processInfo.arguments.contains("-testReminder") {
                _ = await Reminders.shared.remind("test", at: Date().addingTimeInterval(95), title: "Time for Mincha", body: "Test reminder")
            }
            // `-listReminders`: write every booked reminder to Documents/reminders.txt (after booking them).
            if ProcessInfo.processInfo.arguments.contains("-listReminders") {
                await Reminders.shared.topUp()
                let f = ISO8601DateFormatter(); f.timeZone = .current
                let all = await UNUserNotificationCenter.current().pendingNotificationRequests()
                    .compactMap { r in (r.trigger as? UNCalendarNotificationTrigger)?.nextTriggerDate().map { ($0, r) } }.sorted { $0.0 < $1.0 }
                    .map { "\(f.string(from: $0.0)) | \($0.1.identifier) | \($0.1.content.title) | \($0.1.content.body)" }
                try? all.joined(separator: "\n").write(to: URL.documentsDirectory.appendingPathComponent("reminders.txt"), atomically: true, encoding: .utf8)
            }
            // Testing only: `xcrun simctl launch <device> com.solyapps.gnevents -addPost` opens the post form.
            if ProcessInfo.processInfo.arguments.contains("-addPost") { router.addPost = .init() }
            if ProcessInfo.processInfo.arguments.contains("-parasha") { router.siddurRequested = "parasha"; router.tab = .siddur }
            if ProcessInfo.processInfo.arguments.contains("-settings") { router.settings = true }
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
            await store.sendReports()
            await NewPosts.start()
            await Site.refreshWeek()
            await Reminders.shared.topUp()
        }
        // Right after the welcome screen: ask about notifications for new posts.
        .onChange(of: local.welcomed) { _, on in if on { Task { await NewPosts.start() } } }
        .onChange(of: phase) { _, p in
            if p == .background { leftAt = Date(); NewPosts.schedule() }
            if p == .active {
                Task { await store.refresh(); await store.sendReports(); await Site.refreshWeek(); await Reminders.shared.topUp() }
                // coming back after 20 minutes counts as opening the app again
                if let leftAt, Date().timeIntervalSince(leftAt) > 20 * 60 { missedCheck += 1 }
            }
        }
        // While the app is open, look for new posts twice a minute: a new one shows a banner and is added to the page.
        .task(id: phase) {
            while phase == .active && !Task.isCancelled {
                try? await Task.sleep(for: .seconds(30))
                guard !Task.isCancelled else { return }
                if await NewPosts.check() > 0 { await store.refresh() }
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
