import Foundation
import UIKit
import UserNotifications

/// A notification for every new post. Apple gives the phone an address; Expo's push service (which
/// the server sends through) turns it into a token, and the server keeps the list of tokens.
/// The picture is added to the notification by the NotificationService extension.
@MainActor
final class Push {
    static let shared = Push()
    private let d = UserDefaults.standard
    private let projectId = "f32e13a1-cd3c-4d50-aced-167f72b578a5" // the Expo project, see app.json

    /// Ask once (after the welcome screen), then sign this phone up. Does nothing when turned off.
    func start() async {
        guard Local.shared.newPosts, Local.shared.welcomed else { return }
        let c = UNUserNotificationCenter.current()
        let s = await c.notificationSettings()
        if s.authorizationStatus == .notDetermined {
            guard (try? await c.requestAuthorization(options: [.alert, .sound, .badge])) == true else { return }
        } else if s.authorizationStatus == .denied {
            return
        }
        UIApplication.shared.registerForRemoteNotifications()
    }

    /// Settings toggle.
    func set(_ on: Bool) async -> Bool {
        Local.shared.newPosts = on
        if on {
            let s = await UNUserNotificationCenter.current().notificationSettings()
            if s.authorizationStatus == .denied { return false }
            await start()
        } else if let t = d.string(forKey: "pushToken") {
            await send("DELETE", ["token": t])
            d.removeObject(forKey: "pushToken")
        }
        return true
    }

    /// Apple gave the phone its notification address.
    func registered(_ deviceToken: Data) async {
        let hex = deviceToken.map { String(format: "%02x", $0) }.joined()
        guard Local.shared.newPosts, let token = await expoToken(hex) else { return }
        let old = d.string(forKey: "pushToken")
        if old == token, d.string(forKey: "pushTokenSent") == Day.iso() { return } // already sent today
        var body = ["token": token]
        if let old, old != token { body["old"] = old }
        if await send("POST", body) {
            d.set(token, forKey: "pushToken")
            d.set(Day.iso(), forKey: "pushTokenSent")
        }
    }

    private func expoToken(_ hex: String) async -> String? {
        var r = URLRequest(url: URL(string: "https://exp.host/--/api/v2/push/getExpoPushToken")!)
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "content-type")
        #if DEBUG
        let development = true
        #else
        let development = false
        #endif
        let body: [String: Any] = [
            "type": "apns", "deviceToken": hex, "development": development,
            "appId": Bundle.main.bundleIdentifier ?? "com.solyapps.gnevents", "projectId": projectId,
            "deviceId": UIDevice.current.identifierForVendor?.uuidString ?? UUID().uuidString,
        ]
        r.httpBody = try? JSONSerialization.data(withJSONObject: body)
        guard let (data, resp) = try? await URLSession.shared.data(for: r), (resp as? HTTPURLResponse)?.statusCode == 200,
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let t = (json["data"] as? [String: Any])?["expoPushToken"] as? String else { return nil }
        return t
    }

    @discardableResult
    private func send(_ method: String, _ body: [String: String]) async -> Bool {
        var r = URLRequest(url: URL(string: API.base + "/devices")!)
        r.httpMethod = method
        r.setValue("application/json", forHTTPHeaderField: "content-type")
        r.httpBody = try? JSONSerialization.data(withJSONObject: body)
        guard let (_, resp) = try? await URLSession.shared.data(for: r) else { return false }
        return (resp as? HTTPURLResponse)?.statusCode == 200
    }

    /// The post a notification is about. Expo puts the data under "body".
    nonisolated static func postId(_ info: [AnyHashable: Any]) -> String? {
        if let b = info["body"] as? [String: Any], let id = b["postId"] as? String { return id }
        if let s = info["body"] as? String, let d = s.data(using: .utf8),
           let b = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let id = b["postId"] as? String { return id }
        return info["postId"] as? String
    }
}
