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

    // ---- daily: a minyan you go to, every weekday it meets ----
    static func dailyId(_ m: Minyan) -> String { "daily-\(m.reminderId)" }
    func isDaily(_ m: Minyan) -> Bool { ids.contains(Self.dailyId(m)) }

    private func clear(_ prefix: String) async {
        let old = await center.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix(prefix) }
        center.removePendingNotificationRequests(withIdentifiers: old)
    }

    /// Books the days ahead from the saved times, so each reminder follows that day's real schedule.
    /// Never on Shabbat or Yom Tov. iOS keeps 64 reminders per app, so this uses 30 at most.
    private func scheduleDaily() async {
        await clear("daily-")
        var due: [(Minyan, Date)] = []
        for iso in Site.days() {
            let list = Site.savedMinyanim(iso)
            for f in Local.shared.follows {
                guard let m = f.match(in: list, on: iso) else { continue }
                let when = m.at.addingTimeInterval(-600)
                if when > Date(), !Prayer.holy(when), !Prayer.holy(m.at) { due.append((m, when)) }
            }
        }
        for (m, when) in due.sorted(by: { $0.1 < $1.1 }).prefix(30) {
            await schedule(Self.dailyId(m), when, "\(m.prayer) at \(m.time)", "\(m.shul) in 10 minutes")
        }
    }

    func follow(_ m: Minyan) async -> Result {
        guard await allow() else { return .denied }
        let f = Follow(shul: m.shul, kind: m.kind.rawValue, minutes: Follow.minutes(m.at))
        if !Local.shared.follows.contains(f) { Local.shared.follows.append(f) }
        center.removePendingNotificationRequests(withIdentifiers: [m.reminderId]) // the one-time one would double it
        await scheduleDaily()
        await reload()
        return .set
    }

    func unfollow(_ m: Minyan) async {
        let near = Local.shared.follows
            .filter { $0.kind == m.kind.rawValue && $0.shul.lowercased() == m.shul.lowercased() }
            .min { abs($0.minutes - Follow.minutes(m.at)) < abs($1.minutes - Follow.minutes(m.at)) }
        if let near { await unfollow(near) }
    }

    func unfollow(_ f: Follow) async {
        Local.shared.follows.removeAll { $0 == f }
        await scheduleDaily()
        await reload()
    }

    // ---- the latest Shema, every weekday ----
    private func scheduleShema() async {
        await clear("shema-")
        for iso in Site.days() where !Prayer.holyDay(iso) {
            guard let m = Schedule.zmanim(iso)?.min("Latest Shema (Gra)") else { continue }
            await schedule("shema-\(iso)", Day.at(iso, minutes: m - 30), "Latest Shema in 30 minutes", "Say Shema by \(clock(m)) (Gra).")
        }
    }

    func setShema(_ on: Bool) async -> Bool {
        if on, !(await allow()) { Local.shared.shema = false; return false }
        Local.shared.shema = on
        if on { await scheduleShema() } else { await clear("shema-") }
        await reload()
        return on
    }

    /// Opening the app (and the background check) tops these up, so they never run out.
    func topUp() async {
        let s = await center.notificationSettings()
        if s.authorizationStatus == .authorized {
            if Local.shared.candles { await scheduleCandles() }
            if Local.shared.shema { await scheduleShema() }
            if !Local.shared.follows.isEmpty {
                // Mincha and Arvit move with the sun: remember where each one is now.
                let today = Day.iso(), list = Site.savedMinyanim(today)
                for (i, f) in Local.shared.follows.enumerated() {
                    if let m = f.match(in: list, on: today), Follow.minutes(m.at) != f.minutes { Local.shared.follows[i].minutes = Follow.minutes(m.at) }
                }
                await scheduleDaily()
            }
        }
        await reload()
    }
}
