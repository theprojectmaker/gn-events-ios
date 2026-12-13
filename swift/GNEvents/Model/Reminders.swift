import Foundation
import Observation
import UserNotifications

/// Reminders are plain notifications scheduled on the phone itself: no account, no server.
@Observable @MainActor
final class Reminders {
    static let shared = Reminders()
    private let center = UNUserNotificationCenter.current()
    private(set) var ids: Set<String> = []

    enum Result { case set, denied, past }

    func reload() async {
        ids = Set(await center.pendingNotificationRequests().map(\.identifier))
    }

    func allow() async -> Bool {
        let s = await center.notificationSettings()
        if s.authorizationStatus == .authorized || s.authorizationStatus == .provisional { return true }
        if s.authorizationStatus == .denied { return false }
        return (try? await center.requestAuthorization(options: [.alert, .sound])) ?? false
    }

    @discardableResult
    private func schedule(_ id: String, _ when: Date, _ title: String, _ body: String) async -> Bool {
        guard when > Date().addingTimeInterval(30) else { return false }
        let c = UNMutableNotificationContent()
        c.title = title
        c.body = body
        c.sound = .default
        let parts = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: when)
        try? await center.add(UNNotificationRequest(identifier: id, content: c, trigger: UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)))
        return true
    }

    func remind(_ id: String, at when: Date, title: String, body: String) async -> Result {
        guard await allow() else { return .denied }
        let ok = await schedule(id, when, title, body)
        await reload()
        return ok ? .set : .past
    }

    func cancel(_ id: String) async {
        center.removePendingNotificationRequests(withIdentifiers: [id])
        await reload()
    }

    // ---- candle lighting: every Friday (18 minutes before sunset) and each night of Chanukah ----
    private func scheduleCandles() async {
        let old = await center.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix("candles-") }
        center.removePendingNotificationRequests(withIdentifiers: old)
        let today = Day.iso()
        for i in 0..<60 {
            let iso = Day.add(today, i)
            guard let sunset = Schedule.zmanim(iso)?.min("Shekiah") else { continue }
            let friday = Day.weekday(iso) == 5
            if friday {
                let light = sunset - 18
                await schedule("candles-shabbat-\(iso)", Day.at(iso, minutes: light - 30), "Shabbat candles in 30 minutes", "Candle lighting in Great Neck is at \(clock(light)).")
            }
            let n = Schedule.zmanim(Day.add(iso, 1))?.chanukah ?? 0
            if n > 0 && !friday {
                await schedule("candles-chanukah-\(iso)", Day.at(iso, minutes: sunset), "Chanukah: light \(n) candle\(n > 1 ? "s" : "") tonight", "Sunset in Great Neck is at \(clock(sunset)).")
            }
        }
    }

    /// Turns candle reminders on or off. Returns the state it ended in.
    func setCandles(_ on: Bool) async -> Bool {
        if on {
            guard await allow() else { Local.shared.candles = false; return false }
            Local.shared.candles = true
            await scheduleCandles()
        } else {
            Local.shared.candles = false
            let old = await center.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix("candles-") }
            center.removePendingNotificationRequests(withIdentifiers: old)
        }
        await reload()
        return Local.shared.candles
    }

    /// Opening the app tops the candle reminders up, so they never run out.
    func topUp() async {
        guard Local.shared.candles else { return }
        let s = await center.notificationSettings()
        if s.authorizationStatus == .authorized { await scheduleCandles() }
        await reload()
    }
}
