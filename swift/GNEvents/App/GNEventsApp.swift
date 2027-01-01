import BackgroundTasks
import SwiftUI
import UserNotifications

@main
struct GNEventsApp: App {
    @UIApplicationDelegateAdaptor private var delegate: AppDelegate

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(Store.shared)
                .environment(Local.shared)
                .environment(Reminders.shared)
                .environment(Router.shared)
                .preferredColorScheme(.dark)
                .tint(.teal)
        }
    }
}

/// Shows reminders and new-post notifications even while the app is open; tapping a new-post
/// notification opens that post.
final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        NewPosts.register()
        Reminders.registerActions()
        return true
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        if NewPosts.postId(notification.request.content.userInfo) != nil { Task { @MainActor in await Store.shared.refresh() } }
        return [.banner, .list, .sound]
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let info = response.notification.request.content.userInfo
        if let p = (info["prayer"] as? String).flatMap(Davening.init), let iso = info["day"] as? String {
            switch response.actionIdentifier {
            case "done": await Reminders.shared.setPrayed(p, iso, true)
            case "later": await Reminders.shared.later(p, iso)
            case UNNotificationDismissActionIdentifier: break
            default: await MainActor.run { Router.shared.settings = false; Router.shared.siddurRequested = p.siddur; Router.shared.tab = .siddur }
            }
            return
        }
        guard let id = NewPosts.postId(info) else { return }
        await MainActor.run {
            Task { await Store.shared.refresh(); Router.shared.open(post: id) }
        }
    }
}

enum Tab: Hashable { case home, news, calendar, minyan, siddur }

/// Where things are: the open tab, each tab's pages, and the sheets on top.
@Observable @MainActor
final class Router {
    static let shared = Router()
    var tab: Tab = .home
    var home = NavigationPath()
    var news = NavigationPath()
    var calendar = NavigationPath()
    var minyan = NavigationPath()
    var settings = false
    var reminders = false
    var addPost: AddRequest?
    /// One-time requests from elsewhere in the app; the tab that handles one clears it.
    // Both jump to the top of the Minyan tab, so a shul page left open there doesn't hide them.
    var zmanimRequested: String? { didSet { if zmanimRequested != nil { minyan = NavigationPath() } } }  // Home's "All zmanim" was tapped: the day to show
    var siddurRequested: String?  // Home opened a prayer: its id, or "mishnah"
    var minyanRequested: String? { didSet { if minyanRequested != nil { minyan = NavigationPath() } } }  // the Calendar's "Minyanim" was tapped: the day to show

    /// A flyer to jump to on the News page. Each tap is a new request, so the same one can be tapped twice.
    var newsRequested: FlyerRequest?
    struct FlyerRequest: Equatable { let id = UUID(); let post: String }

    /// Go to the News page, at this post's full flyer.
    func flyer(_ id: String) {
        news = NavigationPath()
        newsRequested = FlyerRequest(post: id)
        tab = .news
    }

    struct AddRequest: Identifiable { let id = UUID(); var editId: String? }

    /// Open a post from anywhere (the missed-announcements sheet, say), on the tab that is showing.
    func open(post id: String) {
        switch tab {
        case .news: news.append(Route.post(id))
        case .calendar: calendar.append(Route.post(id))
        case .minyan: minyan.append(Route.post(id))
        default: tab = .home; home.append(Route.post(id))
        }
    }
}

enum Route: Hashable {
    case post(String)
    case shul(String)
}
