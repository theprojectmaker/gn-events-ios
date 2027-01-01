import Foundation

// What gnzmanim.com published when data/gnzmanim was crawled, bundled so it works offline: the shuls,
// every minyan for each published day, and a year of zmanim worked out with the site's own definitions.

struct Place: Codable, Identifiable, Hashable {
    var slug: String
    var name: String
    var address: String
    var website: String?
    var lat: Double?
    var lng: Double?
    var id: String { slug }
    var shortAddress: String { Rx.replace(#", NY \d{5}$"#, in: address, with: "") }
}

struct Minyan: Codable, Hashable {
    var type: String   // Shacharit | Mincha | Arvit | Mincha/Arvit…
    var color: String
    var shul: String
    var time: String   // "9:00 PM"
    var detail: String
    var at: Date

    /// The evening prayer is always shown as Arvit, whatever a shul's schedule calls it (Maariv, Ma'ariv…).
    static func arvit(_ s: String) -> String { Rx.replace(#"(?i)\bma'?a?riv\b|\bmaarev\b"#, in: s, with: "Arvit") }

    init(type: String, color: String, shul: String, time: String, detail: String, at: Date) {
        self.type = Self.arvit(type); self.color = color; self.shul = shul; self.time = time; self.detail = Self.arvit(detail); self.at = at
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.init(type: try c.decode(String.self, forKey: .type), color: try c.decode(String.self, forKey: .color),
                  shul: try c.decode(String.self, forKey: .shul), time: try c.decode(String.self, forKey: .time),
                  detail: try c.decode(String.self, forKey: .detail), at: try c.decode(Date.self, forKey: .at))
    }

    /// Shuls also post things that are not a minyan ("Candle Lighting", "Avot U'Banim"); those are left out.
    var isMinyan: Bool { Rx.test("shach|mincha|minha|arvit|maariv|maarev|musaf|neitz|netz|vatikin|selichot", type.lowercased()) }

    enum Kind: String, CaseIterable { case shacharit, mincha, arvit }

    /// Which list a row goes in. A "Mincha/Arvit" row is a Mincha minyan (its time is when Mincha
    /// starts) that goes straight on to Arvit, so it belongs with Mincha.
    var kind: Kind {
        let t = type.lowercased()
        if t.contains("mincha") { return .mincha }
        if Rx.test("arvit|maariv|maarev", t) { return .arvit }
        return .shacharit
    }
    /// The shul's own name for it (Shacharit or Shacharis is kept as written; Maariv becomes Arvit).
    /// On days with Musaf, the morning minyan says it too.
    var prayer: String { kind == .shacharit && Prayer.musaf(Day.iso(at)) ? "\(type) & Musaf" : type }
    /// For "Mincha/Arvit": the evening prayer's own word, after the slash.
    var evening: String? {
        guard kind == .mincha, let i = type.firstIndex(of: "/") else { return nil }
        return String(type[type.index(after: i)...]).trimmed.nilIfEmpty
    }

    /// The evening list: Arvit/Maariv minyanim, plus the one that follows each Mincha/Arvit minyan,
    /// at its own time when the shul gives one ("Arvit 4:35 PM"), or else right after Mincha.
    static func evening(_ list: [Minyan], on iso: String) -> [Minyan] {
        var out = list.filter { $0.kind == .arvit }
        for m in list {
            guard let word = m.evening else { continue }
            if let t = Rx.first(#"(?:arvit|maariv)\s+(\d{1,2}:\d{2}\s*[AP]M)"#, in: m.detail, options: .caseInsensitive) {
                let rest = Rx.replace(#"(?i)(?:arvit|maariv)\s+\d{1,2}:\d{2}\s*[AP]M[,;·\s]*"#, in: m.detail, with: "").trimmed
                out.append(Minyan(type: word, color: m.color, shul: m.shul, time: t[1].uppercased(), detail: rest, at: Site.at(iso, t[1].uppercased())))
            } else {
                out.append(Minyan(type: word, color: m.color, shul: m.shul, time: m.time,
                                  detail: (["Right after Mincha"] + [m.detail].filter { !$0.isEmpty }).joined(separator: " · "), at: m.at))
            }
        }
        return out.sorted { $0.at < $1.at }
    }
    var reminderId: String { "minyan-\(Int(at.timeIntervalSince1970 * 1000))-\(String(shul.filter { $0.isLetter || $0.isNumber }.prefix(24)))" }
    var timeParts: (String, String) {
        let p = time.split(separator: " ")
        return (String(p.first ?? ""), p.count > 1 ? String(p[1]) : "")
    }
}

struct DayZmanim {
    var date: String
    var hebrew: String
    var hebrewHe: String
    var parsha: String?
    var yomTov: String?
    var chanukah: Int?
    var roshChodesh: Bool?
    var times: [(label: String, min: Int)]

    func min(_ label: String) -> Int? { times.first { $0.label == label }?.min }
    var special: String? { (yomTov ?? parsha.map { "Parashat \($0)" })?.shown }
}

enum Schedule {
    private struct Year: Decodable {
        struct D: Decodable {
            var z: [String: Int]
            var hebrew: String
            var hebrewHe: String
            var parsha: String?
            var yomTov: String?
            var chanukah: Int?
            var roshChodesh: Bool?
        }
        var days: [String: D]
    }

    private struct Snapshot: Decodable {
        struct Row: Decodable {
            var date: String
            var label: String
            var color: String?
            var shul: String
            var time: String
            var min: Int
            var detail: String
        }
        var days: [String]
        var minyanim: [Row]
    }

    private static func load<T: Decodable>(_ name: String) -> T? {
        guard let u = Bundle.main.url(forResource: name, withExtension: "json"), let d = try? Data(contentsOf: u) else { return nil }
        return try? JSONDecoder().decode(T.self, from: d)
    }

    static let places: [Place] = load("places") ?? []
    private static let snap: Snapshot? = load("minyanim")
    private static let year: Year? = load("zmanim-year")

    static func place(slug: String) -> Place? { places.first { $0.slug == slug } }
    static func place(named shul: String) -> Place? { places.first { $0.name.lowercased() == shul.lowercased() } }

    /// Minyanim for one day from the bundled week, or nil when that day was not published.
    static func minyanim(on iso: String) -> [Minyan]? {
        guard let snap, snap.days.contains(iso) else { return nil }
        return snap.minyanim.filter { $0.date == iso }
            .map { Minyan(type: $0.label, color: $0.color ?? "#999999", shul: $0.shul, time: $0.time, detail: $0.detail, at: Day.at($0.date, minutes: $0.min)) }
            .filter(\.isMinyan)
            .sorted { $0.at < $1.at }
    }

    /// What is left in the bundled week from now on.
    static func upcomingFromSnapshot(_ now: Date = Date()) -> [Minyan] {
        (snap?.days ?? []).flatMap { minyanim(on: $0) ?? [] }.filter { $0.at > now }.sorted { $0.at < $1.at }
    }

    /// The year of zmanim (Dec 1 2026 to Dec 1 2027); nil outside it.
    static func zmanim(_ iso: String) -> DayZmanim? {
        guard let d = year?.days[iso] else { return nil }
        let site = Site.publishedMinutes(iso)
        // Only a rounding difference is taken over; anything bigger would be a misread page.
        let times = d.z.map { z in (label: z.key, min: site[z.key].flatMap { abs($0 - z.value) <= 2 ? $0 : nil } ?? z.value) }
            .sorted { a, b in a.label == "Chatzot Layla" ? false : b.label == "Chatzot Layla" ? true : a.min < b.min }
        return DayZmanim(date: iso, hebrew: d.hebrew, hebrewHe: d.hebrewHe, parsha: d.parsha, yomTov: d.yomTov,
                         chanukah: d.chanukah, roshChodesh: d.roshChodesh, times: times)
    }

    struct Holiday: Identifiable, Hashable { var name: String; var start: String; var end: String; var id: String { name + start } }

    /// Every holiday, fast and Rosh Chodesh in the bundled year, each one once with its first and last day.
    static let holidays: [Holiday] = {
        var out: [Holiday] = []
        for iso in (year?.days.keys.sorted() ?? []) {
            guard let d = year?.days[iso], let raw = d.yomTov ?? (d.roshChodesh == true ? "Rosh Chodesh" : nil),
                  !raw.hasPrefix("Erev"), !raw.hasPrefix("Isru") else { continue }
            // "Chanukah 3" and "Chol Hamoed Pesach" belong to one holiday.
            var name = Rx.replace(#"\s\d+$"#, in: raw, with: "").replacingOccurrences(of: "Chol Hamoed ", with: "")
            if name == "Hoshana Rabbah" { name = "Succos" }
            if let last = out.last, last.name == name, Day.add(last.end, 1) == iso { out[out.count - 1].end = iso } else { out.append(Holiday(name: name, start: iso, end: iso)) }
        }
        return out
    }()

    /// Holiday name for the calendar (fasts and Rosh Chodesh included).
    static func holiday(_ iso: String) -> String? {
        guard let z = zmanim(iso) else { return nil }
        return z.yomTov ?? (z.roshChodesh == true ? "Rosh Chodesh" : nil)
    }
}

// ---- which prayer is now ----
enum Prayer {
    private static func at(_ iso: String, _ label: String) -> Int? { Schedule.zmanim(iso)?.min(label) }
    private static func minutes(_ d: Date) -> Int { Day.cal.component(.hour, from: d) * 60 + Day.cal.component(.minute, from: d) }

    /// Morning from dawn to midday, Mincha until sunset, Arvit after.
    static func current(_ now: Date = Date()) -> String {
        let iso = Day.iso(now), m = minutes(now)
        if m < (at(iso, "Alot Hashachar") ?? 330) { return "arvit" }
        if m < (at(iso, "Chatzot") ?? 720) { return "shacharit" }
        if m < (at(iso, "Shekiah") ?? 1020) { return "mincha" }
        return "arvit"
    }

    /// Shabbat or Yom Tov on this date.
    static func holyDay(_ iso: String) -> Bool {
        if Day.weekday(iso) == 6 { return true }
        guard let y = Schedule.zmanim(iso)?.yomTov, !y.contains("Erev") else { return false }
        return Rx.test("^(Pesach|Shavuos|Succos|Shemini|Simchas|Rosh Hashana|Yom Kippur)", y) && !y.contains("Sheni")
    }

    /// Whether it is Shabbat or Yom Tov at this moment: from candle lighting until nightfall.
    static func holy(_ at: Date) -> Bool {
        let iso = Day.iso(at), m = minutes(at)
        if holyDay(iso), m < (self.at(iso, "Tzet Lekhumra/Fasts Ends (when applicable)") ?? 1440) { return true }
        return holyDay(Day.add(iso, 1)) && m >= (self.at(iso, "Shekiah") ?? 960) - 18
    }

    /// Days Hallel is said: Chanukah, Rosh Chodesh, Pesach, Shavuos, Succos and what follows it.
    static func hallelToday(_ now: Date = Date()) -> Bool {
        guard let z = Schedule.zmanim(Day.iso(now)) else { return false }
        if z.roshChodesh == true { return true }
        guard let y = z.yomTov else { return false }
        return Rx.test("^(Chanukah|Pesach|Chol Hamoed|Shavuos|Succos|Hoshana Rabbah|Shemini|Simchas)", y) && !y.contains("Sheni")
    }

    /// Days Musaf is said after Shacharit: Shabbat, Rosh Chodesh, Yom Tov and Chol Hamoed.
    static func musaf(_ iso: String) -> Bool {
        if Day.weekday(iso) == 6 { return true }
        guard let z = Schedule.zmanim(iso) else { return false }
        if z.roshChodesh == true { return true }
        guard let y = z.yomTov, !y.contains("Erev") else { return false }
        return Rx.test("^(Pesach|Shavuos|Succos|Shemini|Simchas|Chol Hamoed|Hoshana|Rosh Hashana|Yom Kippur)", y) && !y.contains("Sheni")
    }

    /// Candles are lit at night, so after sunset it is already tomorrow's Chanukah day.
    static func chanukahCandlesNow(_ now: Date = Date()) -> Bool {
        let sunset = at(Day.iso(now), "Shekiah") ?? 1020
        let day = minutes(now) >= sunset ? now.addingTimeInterval(86400) : now
        return (Schedule.zmanim(Day.iso(day))?.chanukah ?? 0) > 0
    }
}
