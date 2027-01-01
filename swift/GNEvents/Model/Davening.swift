import Foundation

/// The four things to say each weekday, with the hours each one can be said.
enum Davening: String, CaseIterable, Identifiable {
    case shema, shacharit, mincha, arvit
    var id: String { rawValue }
    var name: String { rawValue.capitalized }
    /// The Siddur page it opens (Shema is part of Shacharit).
    var siddur: String { self == .shema ? "shacharit" : rawValue }

    struct Window {
        var start: Date
        var end: Date
        var endName: String
    }

    /// When it can be said on a date. nil when the app stays quiet: Shabbat and Yom Tov, from candle
    /// lighting until nightfall.
    func window(_ iso: String, magenAvraham: Bool = false) -> Window? {
        guard let z = Schedule.zmanim(iso) else { return nil }
        let holy = Prayer.holyDay(iso), eve = Prayer.holyDay(Day.add(iso, 1))
        func at(_ label: String) -> Date? { z.min(label).map { Day.at(iso, minutes: $0) } }
        switch self {
        case .shacharit:
            guard !holy, let a = at("Sunrise"), let b = at("Latest Berachot Shema") else { return nil }
            return Window(start: a, end: b, endName: "The latest time")
        case .shema:
            guard !holy, let a = at("Earliest Tallit/Tefillin"), let b = at(magenAvraham ? "Latest Shema (MA)" : "Latest Shema (Gra)") else { return nil }
            return Window(start: a, end: b, endName: "The latest time")
        case .mincha:
            guard !holy, let a = at("Earliest Mincha"), let b = at("Shekiah") else { return nil }
            return eve ? Window(start: a, end: b.addingTimeInterval(-18 * 60), endName: "Candle lighting") : Window(start: a, end: b, endName: "Sunset")
        case .arvit:
            guard !eve, let a = at(holy ? "Tzet Lekhumra/Fasts Ends (when applicable)" : "Tzet Hakokhavim"), let m = z.min("Chatzot Layla") else { return nil }
            // Halachic midnight can fall after 12:00, which is already the next date.
            return Window(start: a, end: Day.at(iso, minutes: m < 720 ? m + 1440 : m), endName: "Halachic midnight")
        }
    }
}

/// When to be reminded of one prayer.
struct PrayerPlan: Codable, Hashable {
    var on = false
    /// "start" when its time begins, "before" so many minutes before its time ends, "clock" at a set time.
    var how = "before"
    var minutes = 30

    static func standard(_ p: Davening) -> PrayerPlan {
        switch p {
        case .shacharit: PrayerPlan(how: "clock", minutes: 450)
        case .shema: PrayerPlan(how: "before", minutes: 30)
        case .mincha: PrayerPlan(how: "before", minutes: 60)
        case .arvit: PrayerPlan(how: "start", minutes: 0)
        }
    }

    /// A set time outside the prayer's hours moves to the nearest time that works.
    func date(_ w: Davening.Window, on iso: String) -> Date {
        switch how {
        case "start": return w.start
        case "clock": return min(max(Day.at(iso, minutes: minutes), w.start), w.end.addingTimeInterval(-20 * 60))
        default: return max(w.start, w.end.addingTimeInterval(TimeInterval(-minutes * 60)))
        }
    }
}
