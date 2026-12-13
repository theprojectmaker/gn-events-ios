import UserNotifications

/// Runs on the phone when a new-post notification arrives, before it is shown: it downloads the
/// post's picture and attaches it, so the notification shows a small picture and, when you press
/// and hold it, the whole flyer with the post's text.
final class NotificationService: UNNotificationServiceExtension {
    private var handler: ((UNNotificationContent) -> Void)?
    private var content: UNMutableNotificationContent?

    override func didReceive(_ request: UNNotificationRequest, withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        handler = contentHandler
        let c = (request.content.mutableCopy() as? UNMutableNotificationContent) ?? UNMutableNotificationContent()
        content = c
        guard let s = Self.image(c.userInfo), let url = URL(string: s) else { contentHandler(c); return }
        URLSession.shared.downloadTask(with: url) { file, response, _ in
            defer { contentHandler(c) }
            guard let file else { return }
            let type = (response as? HTTPURLResponse)?.value(forHTTPHeaderField: "content-type") ?? ""
            let dest = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent(UUID().uuidString + (type.contains("png") ? ".png" : ".jpg"))
            try? FileManager.default.moveItem(at: file, to: dest)
            if let a = try? UNNotificationAttachment(identifier: "flyer", url: dest) { c.attachments = [a] }
        }.resume()
    }

    override func serviceExtensionTimeWillExpire() {
        if let handler, let content { handler(content) }
    }

    /// Expo puts the data under "body" (sometimes as text).
    private static func image(_ info: [AnyHashable: Any]) -> String? {
        if let b = info["body"] as? [String: Any] { return b["image"] as? String }
        if let s = info["body"] as? String, let d = s.data(using: .utf8),
           let b = try? JSONSerialization.jsonObject(with: d) as? [String: Any] { return b["image"] as? String }
        return info["image"] as? String
    }
}
