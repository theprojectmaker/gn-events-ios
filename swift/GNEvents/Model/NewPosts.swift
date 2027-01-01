import BackgroundTasks
import Foundation
import UIKit
import UserNotifications
import os

private let log = Logger(subsystem: "com.solyapps.gnevents", category: "newposts")

/// A notification for each new post, made on the phone itself like the reminders: no push setup.
/// Every so often iOS wakes the app in the background; it asks the server for the posts and
/// notifies about any it hasn't seen, with the flyer attached (press and hold to see it big).
/// iOS picks when that happens (usually within the hour, sooner for apps opened often).
enum NewPosts {
    static let taskId = "com.solyapps.gnevents.newposts"
    private static let knownKey = "knownPosts"

    private static var on: Bool { UserDefaults.standard.object(forKey: "newPosts") as? Bool ?? true }

    /// Ask for permission (once, after the welcome screen) and book the next background check.
    @MainActor static func start() async {
        guard Local.shared.newPosts, Local.shared.welcomed else { return }
        let c = UNUserNotificationCenter.current()
        if await c.notificationSettings().authorizationStatus == .notDetermined {
            _ = try? await c.requestAuthorization(options: [.alert, .sound])
        }
        schedule()
    }

    /// Settings toggle. Returns false when notifications are turned off for the app in iOS Settings.
    @MainActor static func set(_ value: Bool) async -> Bool {
        Local.shared.newPosts = value
        guard value else { BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: taskId); return true }
        let c = UNUserNotificationCenter.current()
        switch await c.notificationSettings().authorizationStatus {
        case .denied: return false
        case .notDetermined: guard (try? await c.requestAuthorization(options: [.alert, .sound])) == true else { return false }
        default: break
        }
        schedule()
        return true
    }

    static func schedule() {
        let r = BGAppRefreshTaskRequest(identifier: taskId)
        r.earliestBeginDate = Date().addingTimeInterval(15 * 60)
        try? BGTaskScheduler.shared.submit(r)
    }

    /// Called from the app delegate at launch.
    static func register() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: taskId, using: nil) { task in
            schedule()
            let work = Task {
                await check()
                // Also keep the week's times and the daily reminders going if the app isn't opened for days.
                await Site.refreshWeek()
                await Reminders.shared.topUp()
                task.setTaskCompleted(success: true)
            }
            task.expirationHandler = { work.cancel() }
        }
    }

    /// The posts you can see in the app count as seen: no notification for those.
    static func seen(_ live: [Post]) { remember(live.map(\.id)) }

    /// Kept even when a post is missing from one answer, so a slow server never makes it "new" twice.
    private static func remember(_ ids: [String]) {
        let old = UserDefaults.standard.stringArray(forKey: knownKey) ?? []
        UserDefaults.standard.set(Array((ids + old.filter { !ids.contains($0) }).prefix(400)), forKey: knownKey)
    }

    /// Ask the server and notify about every post not seen before. Returns how many were new.
    @discardableResult static func check() async -> Int {
        var r = URLRequest(url: URL(string: API.base + "/posts")!)
        r.cachePolicy = .reloadIgnoringLocalCacheData
        r.timeoutInterval = 20
        guard on, let (data, resp) = try? await URLSession.shared.data(for: r),
              (resp as? HTTPURLResponse)?.statusCode == 200,
              let list = try? JSONDecoder().decode([Post].self, from: data) else { return 0 }
        let live = list.filter { !$0.isPending }
        guard let known = UserDefaults.standard.stringArray(forKey: knownKey) else { seen(live); return 0 } // first time: just remember what's there
        let fresh = live.filter { !known.contains($0.id) }.sorted { $0.createdAt < $1.createdAt }
        for p in fresh {
            // Remembered one by one, so if iOS stops the check halfway the rest still come next time.
            guard !Task.isCancelled else { break }
            remember([p.id])
            await notify(p)
        }
        return fresh.count
    }

    private static func notify(_ p: Post) async {
        let c = UNMutableNotificationContent()
        c.title = p.title
        c.subtitle = [p.isEvent ? "New event" : "New announcement", p.date != nil ? p.whenLabel : ""].filter { !$0.isEmpty }.joined(separator: " · ")
        let text = p.text.replacingOccurrences(of: "\n", with: " ").trimmingCharacters(in: .whitespaces)
        c.body = text.isEmpty ? [p.location, p.host, p.author.map { "by \($0)" }].compactMap { $0 }.joined(separator: " · ") : String(text.prefix(180))
        c.sound = .default
        c.userInfo = ["postId": p.id]
        if let url = p.imageURL, let file = await flyer(url, id: p.id) {
            do { c.attachments = [try UNNotificationAttachment(identifier: "flyer", url: file, options: [UNNotificationAttachmentOptionsTypeHintKey: "public.jpeg"])] }
            catch { log.error("attach failed: \(error.localizedDescription, privacy: .public)") }
        }
        try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "post-new-\(p.id)", content: c, trigger: nil))
    }

    /// A small JPEG copy of the flyer (the originals are phone photos, several MB).
    private static func flyer(_ url: URL, id: String) async -> URL? {
        guard let (data, _) = try? await URLSession.shared.data(from: url), let img = UIImage(data: data) else {
            log.error("flyer download failed"); return nil
        }
        let side: CGFloat = 900, k = min(1, side / max(img.size.width, img.size.height))
        let size = CGSize(width: img.size.width * k, height: img.size.height * k)
        let small = UIGraphicsImageRenderer(size: size, format: { let f = UIGraphicsImageRendererFormat(); f.scale = 1; return f }()).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
        guard let jpg = small.jpegData(compressionQuality: 0.8) else { return nil }
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("flyers", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let dest = dir.appendingPathComponent("\(id)-\(UUID().uuidString.prefix(6)).jpg")
        do { try jpg.write(to: dest); return dest } catch { log.error("flyer write failed"); return nil }
    }

    static func postId(_ info: [AnyHashable: Any]) -> String? { info["postId"] as? String }
}
