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
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        Task { await Push.shared.registered(deviceToken) }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {}

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        if Push.postId(notification.request.content.userInfo) != nil { Task { @MainActor in await Store.shared.refresh() } }
        return [.banner, .list, .sound]
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        guard let id = Push.postId(response.notification.request.content.userInfo) else { return }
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
    var addPost: AddRequest?
    /// One-time requests from elsewhere in the app; the tab that handles one clears it.
    var zmanimRequested: String?  // Home's "All zmanim" was tapped: the day to show
    var mishnahRequested = false  // the Mishnah banner was tapped
    var minyanRequested: String?  // the Calendar's "Minyanim" was tapped: the day to show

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
