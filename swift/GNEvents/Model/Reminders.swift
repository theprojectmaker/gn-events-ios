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
    private func schedule(_ id: String, _ when: Date, _ title: String, _ body: String, prayer: (Davening, String)? = nil) async -> Bool {
        guard when > Date().addingTimeInterval(30) else { return false }
        let c = UNMutableNotificationContent()
        c.title = title
        c.body = body
        c.sound = .default
        if let (p, iso) = prayer {
            c.categoryIdentifier = Self.category
            c.userInfo = ["prayer": p.rawValue, "day": iso]
            c.threadIdentifier = "prayers"
        }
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

    // ---- everything that repeats: prayers, daily minyanim, candles ----
    private struct Due {
        var id: String, when: Date, title: String, body: String
        var prayer: (Davening, String)?
    }

    private var booking: Task<Void, Never>?

    /// Works out every repeating reminder again and books what changed. One at a time, in order.
    func rebook() async {
        let before = booking
        let t = Task { await before?.value; await book() }
        booking = t
        await t.value
    }

    /// iOS keeps the next 64 reminders of an app and drops the rest, so the soonest ones go in first.
    /// Opening the app (and the background check) adds the days after that.
    private func book() async {
        let ours = ["prayer-", "daily-", "candles-", "shema-", "more-"]
        let booked = await center.pendingNotificationRequests()
        let pending = booked.map(\.identifier)
        let old = pending.filter { id in ours.contains { id.hasPrefix($0) } }
        var due: [Due] = []
        if await center.notificationSettings().authorizationStatus == .authorized {
            let candles = Array(candlesDue().prefix(8))
            let rest = (prayersDue() + dailyDue()).sorted { $0.when < $1.when }
            let room = max(0, 60 - (pending.count - old.count) - candles.count)
            due = candles + rest.prefix(room)
            // Say so before they run out, in case the app isn't opened for days.
            if rest.count > room, let last = rest.prefix(room).last {
                var iso = Day.add(Day.iso(last.when), 1)
                while Prayer.holyDay(iso) { iso = Day.add(iso, 1) }
                due.append(Due(id: "more-\(iso)", when: Day.at(iso, minutes: 480), title: "Keep your reminders going", body: "Open GN Events to set the next days' prayer times."))
            }
        }
        let keep = Set(due.map(\.id))
        center.removePendingNotificationRequests(withIdentifiers: old.filter { !keep.contains($0) })
        // Only what is new or different: booking all of them again takes a while.
        let same = Dictionary(booked.map { ($0.identifier, $0) }, uniquingKeysWith: { a, _ in a })
        for d in due {
            if let r = same[d.id], r.content.title == d.title, r.content.body == d.body,
               let at = (r.trigger as? UNCalendarNotificationTrigger)?.nextTriggerDate(), abs(at.timeIntervalSince(d.when)) < 60 { continue }
            await schedule(d.id, d.when, d.title, d.body, prayer: d.prayer)
        }
        await reload()
    }

    /// Opening the app (and the background check) tops these up, so they never run out.
    func topUp() async {
        // Mincha and Arvit move with the sun: remember where each followed minyan is now.
        let today = Day.iso(), list = Site.savedMinyanim(today)
        for (i, f) in Local.shared.follows.enumerated() {
            if let m = f.match(in: list, on: today), Follow.minutes(m.at) != f.minutes { Local.shared.follows[i].minutes = Follow.minutes(m.at) }
        }
        await rebook()
    }

    // ---- candle lighting: every Friday (18 minutes before sunset) and each night of Chanukah ----
    private func candlesDue() -> [Due] {
        guard Local.shared.candles else { return [] }
        var out: [Due] = []
        for i in 0..<60 {
            let iso = Day.add(Day.iso(), i)
            guard let sunset = Schedule.zmanim(iso)?.min("Shekiah") else { continue }
            let friday = Day.weekday(iso) == 5
            if friday {
                let light = sunset - 18
                out.append(Due(id: "candles-shabbat-\(iso)", when: Day.at(iso, minutes: light - 30), title: "Shabbat candles in 30 minutes", body: "Candle lighting in Great Neck is at \(clock(light))."))
            }
            let n = Schedule.zmanim(Day.add(iso, 1))?.chanukah ?? 0
            if n > 0 && !friday {
                out.append(Due(id: "candles-chanukah-\(iso)", when: Day.at(iso, minutes: sunset), title: "Chanukah: light \(n) candle\(n > 1 ? "s" : "") tonight", body: "Sunset in Great Neck is at \(clock(sunset))."))
            }
        }
        return out.filter { $0.when > Date() }
    }

    /// Turns candle reminders on or off. Returns the state it ended in.
    func setCandles(_ on: Bool) async -> Bool {
        let ok = on ? await allow() : false
        Local.shared.candles = ok
        await rebook()
        return ok
    }

    // ---- daily: a minyan you go to, every weekday it meets ----
    static func dailyId(_ m: Minyan) -> String { "daily-\(m.reminderId)" }
    func isDaily(_ m: Minyan) -> Bool { ids.contains(Self.dailyId(m)) }

    /// From the saved times, so each reminder follows that day's real schedule. Never on Shabbat or Yom Tov.
    private func dailyDue() -> [Due] {
        var out: [Due] = []
        guard !Local.shared.follows.isEmpty else { return out }
        for iso in Site.days() {
            let list = Site.savedMinyanim(iso)
            for f in Local.shared.follows {
                guard let m = f.match(in: list, on: iso) else { continue }
                let when = m.at.addingTimeInterval(-600)
                if when > Date(), !Prayer.holy(when), !Prayer.holy(m.at) {
                    out.append(Due(id: Self.dailyId(m), when: when, title: "\(m.prayer) at \(m.time)", body: "\(m.shul) in 10 minutes"))
                }
            }
        }
        return out
    }

    func follow(_ m: Minyan) async -> Result {
        guard await allow() else { return .denied }
        let f = Follow(shul: m.shul, kind: m.kind.rawValue, minutes: Follow.minutes(m.at))
        if !Local.shared.follows.contains(f) { Local.shared.follows.append(f) }
        center.removePendingNotificationRequests(withIdentifiers: [m.reminderId]) // the one-time one would double it
        await rebook()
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
        await rebook()
    }

    // ---- prayers: when to say each one, and a last call before its time ends ----
    static let category = "prayer"
    static let lastCallMinutes = 15

    /// The buttons you get by holding down a prayer reminder.
    static func registerActions() {
        UNUserNotificationCenter.current().setNotificationCategories([UNNotificationCategory(identifier: category, actions: [
            UNNotificationAction(identifier: "done", title: "I said it"),
            UNNotificationAction(identifier: "later", title: "Remind me in 15 minutes"),
            UNNotificationAction(identifier: "siddur", title: "Open the Siddur", options: .foreground),
        ], intentIdentifiers: [])])
    }

    private func prayersDue() -> [Due] {
        let local = Local.shared, now = Date()
        var out: [Due] = []
        guard local.prayersOn > 0 else { return out }
        for i in 0..<14 {
            let iso = Day.add(Day.iso(), i)
            let list = Site.savedMinyanim(iso)
            for p in Davening.allCases {
                let plan = local.plan(p)
                guard plan.on, !local.didPray(p, iso), let w = p.window(iso, magenAvraham: local.shemaMA) else { continue }
                let when = plan.date(w, on: iso), last = w.end.addingTimeInterval(TimeInterval(-Self.lastCallMinutes * 60))
                let end = clock(Follow.minutes(w.end))
                if when > now {
                    var body = p == .arvit ? "Say the night Shema too, before halachic midnight (\(end))." : "\(w.endName) is \(end)."
                    if p != .shema, let m = Self.minyan(p, list, iso, after: when, before: w.end) { body += " Next minyan: \(m.time), \(m.shul)." }
                    out.append(Due(id: "prayer-\(iso)-\(p.rawValue)", when: when, title: p == .shema ? "Time to say Shema" : "Time for \(p.name)", body: body, prayer: (p, iso)))
                }
                // No second one on the heels of the first.
                if local.lastCall, last > now, last.timeIntervalSince(when) >= 10 * 60 {
                    out.append(Due(id: "prayer-\(iso)-\(p.rawValue)-last", when: last, title: p == .arvit ? "Arvit and the night Shema" : "Last call for \(p.name)",
                                   body: "\(w.endName) is in \(Self.lastCallMinutes) minutes, at \(end).", prayer: (p, iso)))
                }
            }
        }
        return out
    }

    /// The next minyan for it, at a starred shul when there is one.
    private static func minyan(_ p: Davening, _ list: [Minyan], _ iso: String, after: Date, before: Date) -> Minyan? {
        let all = (p == .arvit ? Minyan.evening(list, on: iso) : list.filter { $0.kind.rawValue == p.rawValue }).filter { $0.at > after && $0.at < before }
        return all.first { Local.shared.isMine($0.shul) } ?? all.first
    }

    /// Change one prayer's reminder. Returns false when notifications are off for the app.
    func setPlan(_ p: Davening, _ plan: PrayerPlan) async -> Bool {
        var plan = plan
        let ok = plan.on ? await allow() : true
        if !ok { plan.on = false }
        Local.shared.plans[p.rawValue] = plan
        await rebook()
        return ok
    }

    /// All four at once, at the usual times. Returns false when notifications are off for the app.
    func turnOnPrayers() async -> Bool {
        guard await allow() else { return false }
        for p in Davening.allCases { var plan = Local.shared.plan(p); plan.on = true; Local.shared.plans[p.rawValue] = plan }
        Task { await rebook() } // the screen doesn't wait for it
        return true
    }

    /// Ticked off on Home or from the reminder itself: nothing more about it today.
    func setPrayed(_ p: Davening, _ iso: String, _ on: Bool) async {
        Local.shared.setPrayed(p, iso, on)
        if on {
            let ids = ["prayer-\(iso)-\(p.rawValue)", "prayer-\(iso)-\(p.rawValue)-last", "snooze-\(iso)-\(p.rawValue)"]
            center.removePendingNotificationRequests(withIdentifiers: ids)
            center.removeDeliveredNotifications(withIdentifiers: ids)
        }
        await rebook()
    }

    /// "Remind me in 15 minutes", or just before its time ends if that is sooner.
    func later(_ p: Davening, _ iso: String) async {
        guard let w = p.window(iso, magenAvraham: Local.shared.shemaMA) else { return }
        let when = min(Date().addingTimeInterval(15 * 60), w.end.addingTimeInterval(-5 * 60))
        await schedule("snooze-\(iso)-\(p.rawValue)", when, p == .shema ? "Time to say Shema" : "Time for \(p.name)", "\(w.endName) is \(clock(Follow.minutes(w.end))).", prayer: (p, iso))
        await reload()
    }
}
