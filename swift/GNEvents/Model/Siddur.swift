import Foundation
import Observation

struct Line: Codable, Hashable { var h: String; var e: String?; var n: Int? }
struct Part: Codable, Hashable {
    var t: String
    var ht: String
    var hs: String
    var es: String
    var lines: [Line]
    var big: Bool? = nil
}
struct Service: Codable, Hashable { var id: String; var label: String; var parts: [Part]; var missing: [String]? }
struct Book: Codable { var services: [Service] }

enum Nusach {
    static let all: [(id: String, label: String, en: String)] = [
        ("ashkenaz", "אשכנז", "Ashkenaz"),
        ("sefard", "ספרד", "Sefard"),
        ("ari", "אר״י", "Ari"),
        ("edot", "עדות המזרח", "Edut HaMizrach"),
    ]
    static func label(_ id: String) -> String { all.first { $0.id == id }?.label ?? "" }
}

let heService: [String: String] = [
    "shacharit": "שחרית", "mincha": "מנחה", "arvit": "מעריב", "bentching": "ברכת המזון", "berachot": "ברכות",
    "bedtime": "קריאת שמע שעל המיטה", "hallel": "הלל", "chanukah": "הדלקת נרות חנוכה", "bracha": "ברכה מעין שלוש",
    "derech": "תפילת הדרך", "musaf": "מוסף לראש חודש", "musafmoed": "מוסף לחול המועד",
]

/// A prayer's Hebrew and English name in this nusach: Edot HaMizrach says Arvit (ערבית), the others Maariv (מעריב).
func serviceName(_ id: String, _ nusach: String, fallback: String) -> (he: String, en: String) {
    if id == "arvit" { return nusach == "edot" ? ("ערבית", "Arvit") : ("מעריב", "Maariv") }
    return (heService[id] ?? fallback, fallback)
}

/// Hebrew numerals: 1 → א׳, 15 → ט״ו
func heNum(_ value: Int) -> String {
    let l1 = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"], l10 = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"], l100 = ["", "ק", "ר", "ש", "ת"]
    var n = value, s = "", h = n / 100
    n %= 100
    while h > 4 { s += "ת"; h -= 4 }
    s += l100[h]
    s += n == 15 ? "טו" : n == 16 ? "טז" : l10[n / 10] + l1[n % 10]
    return s.count == 1 ? s + "׳" : String(s.dropLast()) + "״" + String(s.last!)
}

/// The prayer texts are not inside the app (that keeps it small): the chosen nusach is downloaded once,
/// about half a megabyte, and kept on the phone for good, so it works offline after that.
@Observable @MainActor
final class Books {
    static let shared = Books()
    private var mem: [String: Book] = [:]
    private var loading: [String: Task<Book?, Never>] = [:]

    private func file(_ n: String) -> URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("siddur")
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("\(n).json")
    }

    func cached(_ n: String) -> Book? { mem[n] }

    /// A saved copy if there is one, otherwise a download from the repo, kept for next time.
    private static func fetch(_ path: String, to f: URL) async -> Book? {
        if let d = try? Data(contentsOf: f), let b = try? JSONDecoder().decode(Book.self, from: d), !b.services.isEmpty { return b }
        let url = URL(string: "https://raw.githubusercontent.com/theprojectmaker/gn-events-ios/main/data/siddur/\(path)")!
        guard let (d, r) = try? await URLSession.shared.data(from: url), (r as? HTTPURLResponse)?.statusCode == 200,
              let b = try? JSONDecoder().decode(Book.self, from: d), !b.services.isEmpty else { return nil }
        try? d.write(to: f)
        return b
    }

    func load(_ n: String) async -> Book? {
        if let b = mem[n] { return b }
        if let t = loading[n] { return await t.value }
        let f = file(n)
        let extra = file("musaf-\(n)")
        let t = Task<Book?, Never> {
            guard var b = await Self.fetch("\(n).json", to: f) else { return nil }
            // Musaf for Rosh Chodesh and Chol Hamoed is a separate file; the Siddur works without it.
            if let m = await Self.fetch("musaf/\(n).json", to: extra) { b.services += m.services }
            return b
        }
        loading[n] = t
        let b = await t.value
        loading[n] = nil
        if let b { mem[n] = b }
        return b
    }
}

// ---- what is special about a day for the Siddur ----
// Worked out from the Hebrew date and holiday that ship with the app (Dec 2026 to Dec 2027).

struct LineMark: Hashable { var on: Bool; var first: Bool; var last: Bool }
struct PartMark { var part: Bool? = nil; var lines: [LineMark?] = [] }

enum Occasions {
    private struct HDay { var date: Date; var dow: Int; var month: String; var day: Int; var yomTov: String; var rc: Bool; var chanukah: Bool }

    private static func dayOf(_ date: Date) -> HDay? {
        let iso = Day.iso(date)
        guard let z = Schedule.zmanim(iso), let m = Rx.first(#"^(\d+) ([A-Za-z ]+?), \d+$"#, in: z.hebrew) else { return nil }
        return HDay(date: date, dow: Day.weekday(iso), month: m[2], day: Int(m[1]) ?? 0, yomTov: z.yomTov ?? "", rc: z.roshChodesh == true, chanukah: (z.chanukah ?? 0) > 0)
    }

    private static let festival = "^(Pesach|Shavuos|Succos|Shemini|Simchas|Rosh Hashana|Yom Kippur)"
    private static func cholHamoed(_ d: HDay) -> Bool { Rx.test("^(Chol Hamoed|Hoshana)", d.yomTov) }
    private static func purim(_ d: HDay) -> Bool { d.yomTov == "Purim" }
    private static func fast(_ d: HDay) -> Bool { Rx.test("^(Tenth of Teves|Fast of|Seventeenth of Tammuz|Tishah B'Av)", d.yomTov) }
    private static func aseret(_ d: HDay) -> Bool { d.month == "Tishrei" && d.day <= 10 }
    private static func isFestival(_ d: HDay) -> Bool { Rx.test(festival, d.yomTov) }

    private static func noTachanun(_ d: HDay) -> Bool {
        d.dow == 6 || d.rc || d.chanukah || cholHamoed(d) || isFestival(d)
            || Rx.test("Purim|Tu B'|Lag B'Omer|Pesach Sheni|Isru Chag|Tishah B'Av|Erev", d.yomTov)
            || d.month == "Nissan" || (d.month == "Sivan" && d.day <= 12) || (d.month == "Tishrei" && d.day >= 9)
    }

    private static func noTachanunTomorrow(_ d: HDay) -> Bool {
        guard let t = dayOf(d.date.addingTimeInterval(86400)) else { return false }
        return t.dow == 6 || t.rc || t.chanukah || purim(t) || cholHamoed(t) || isFestival(t) || Rx.test("Tu B'|Erev|Tishah B'Av", t.yomTov)
    }

    /// Mashiv haruach from Shemini Atzeres to the first day of Pesach (switching at Musaf).
    private static func winter(_ d: HDay, _ service: String) -> Bool {
        let early = service == "shacharit"
        if d.month == "Tishrei" { return d.day > 22 || (d.day == 22 && !early) }
        if d.month == "Nissan" { return d.day < 15 || (d.day == 15 && early) }
        return !["Iyar", "Sivan", "Tammuz", "Av", "Elul"].contains(d.month)
    }

    /// Tal umatar outside Israel: from Maariv of Dec 4 (Dec 5 before a leap year) until Pesach.
    private static func rainSeason(_ d: HDay, _ service: String) -> Bool {
        if ["Teves", "Shevat", "Adar", "Adar I", "Adar II"].contains(d.month) { return true }
        if d.month == "Nissan" { return d.day < 15 || (d.day == 15 && service == "shacharit") }
        if d.month == "Cheshvan" || d.month == "Kislev" {
            let c = Day.cal.dateComponents([.year, .month, .day], from: d.date)
            let y = c.year! + 1
            let leap = (y % 4 == 0 && y % 100 != 0) || y % 400 == 0
            return c.month == 12 && c.day! >= (leap ? 6 : 5)
        }
        return false
    }

    /// Maariv, bedtime Shema and candle lighting belong to the coming night.
    private static func dateFor(_ service: String, _ now: Date) -> Date {
        let h = Day.cal.component(.hour, from: now)
        let evening = ["arvit", "bedtime", "chanukah"].contains(service) ? h >= 12 : ["bentching", "bracha"].contains(service) ? h >= 17 : false
        return evening ? now.addingTimeInterval(86400) : now
    }

    private enum Key: String { case chanukah, purim, nisim, aseret, rcmoed, rc, pesach, succos, shemini, shavuos, rh, yomtov, shabbat, fast, tishabav, rain, norain, geshem, tal, season }

    private static func active(_ k: Key, _ d: HDay, _ service: String) -> Bool {
        switch k {
        case .chanukah: return d.chanukah
        case .purim: return purim(d)
        case .nisim: return d.chanukah || purim(d)
        case .aseret: return aseret(d)
        case .rcmoed: return d.rc || cholHamoed(d) || isFestival(d)
        case .rc: return d.rc
        case .pesach: return d.yomTov.contains("Pesach") && !Rx.test("Erev|Sheni", d.yomTov)
        case .succos: return Rx.test("Succos|Hoshana", d.yomTov) && !d.yomTov.contains("Erev")
        case .shemini: return Rx.test("Shemini|Simchas", d.yomTov)
        case .shavuos: return d.yomTov == "Shavuos"
        case .rh: return d.yomTov == "Rosh Hashana"
        case .yomtov: return isFestival(d)
        case .shabbat: return d.dow == 6
        case .fast: return fast(d) && service != "arvit"
        case .tishabav: return d.yomTov == "Tishah B'Av"
        case .rain: return rainSeason(d, service)
        case .norain: return !rainSeason(d, service)
        case .geshem: return winter(d, service)
        case .tal: return !winter(d, service)
        case .season: return false
        }
    }

    /// Plain text of a line: no tags, vowels or cantillation.
    private static func plain(_ h: String) -> String {
        var t = Rx.replace("<[^>]+>", in: h, with: " ")
        t = Rx.replace("[\u{0591}-\u{05C7}]", in: t, with: "")
        t = Rx.replace(#"^[\s>(#*]+"#, in: t, with: "")
        return Rx.replace(#"\s+"#, in: t, with: " ").trimmed
    }

    private static let rules: [(String, Key)] = [
        ("^בחנו?כה ופורים", .nisim),
        ("^בחנו?כה", .chanukah),
        ("^בפורים", .purim),
        ("^ו?על הנסים", .nisim),
        (#"^בעשי"ת|^בעשרת ימי תשובה|מי כמוך דינו"#, .aseret),
        ("^בראש[- ]חו?דש ובחו?ל המועד|^בראש[- ]חו?דש ובמועדים", .rcmoed),
        (#"^בראש[- ]חו?דש|^לר"ח|^בר"ח"#, .rc),
        (#"^בחוה"מ פסח|^לפסח|^בפסח"#, .pesach),
        (#"^בחוה"מ סו?כות|^לסו?כות|^בסו?כות"#, .succos),
        ("^בשמיני עצרת", .shemini),
        ("^ל?בשבועות|^לשבועות", .shavuos),
        ("^בראש השנה", .rh),
        ("^ביום טוב", .yomtov),
        ("^בשבת", .shabbat),
        ("^בתענית|^ביום תענית|^נוסח עננו", .fast),
        ("^במנחת תשעה באב|^בתשעה באב", .tishabav),
        ("^בקיץ|^בימות החמה|^בחורף|^בימות הגשמים", .season),
        ("יעלה ויבו?א", .rcmoed),
    ]

    private static func ruleOf(_ text: String, _ next: String) -> Key? {
        for (re, k) in rules where Rx.test(re, text) {
            if k != .season { return k }
            if text.contains("בקיץ") && text.contains("בחורף") { return nil } // both on one line
            let hot = Rx.test("^(בקיץ|בימות החמה)", text)
            let target = text.utf16.count > 20 ? text : next
            let barech = Rx.test("טל ומטר|ברכנו|ברך עלינו|^ברכה$", target)
            return barech ? (hot ? .norain : .rain) : hot ? .tal : .geshem
        }
        return nil
    }

    /// A short line like "בקיץ:" is a heading for what follows; a long one carries its own text.
    private static func isHeading(_ t: String) -> Bool { t.utf16.count < 50 }

    /// Whole sections said only on some days, by their title.
    private static func partRule(_ t: String, _ service: String, _ d: HDay) -> Bool? {
        let tach = { service == "mincha" ? !(d.dow == 5 || noTachanunTomorrow(d) || noTachanun(d)) : !noTachanun(d) }
        if Rx.test("^הלל$|^Hallel", t) { return d.rc || d.chanukah || cholHamoed(d) || Rx.test("^(Pesach|Shavuos|Succos|Shemini|Simchas)", d.yomTov) }
        if t.contains("אבינו מלכנו") {
            return ((aseret(d) && d.yomTov != "Erev Yom Kippur") || (fast(d) && d.yomTov != "Tishah B'Av")) && d.dow != 6 && !(service == "mincha" && d.dow == 5)
        }
        if Rx.test("^והוא רחום|^אל ארך אפים|^לשני וחמישי", t) { return tach() && (d.dow == 1 || d.dow == 4) }
        if Rx.test("תחנון|נפילת אפ|^שומר ישראל|^וידוי|^ה אל׳ ישראל", t) { return tach() }
        if Rx.test("^למנצח$", t) {
            return !(d.rc || d.chanukah || Rx.test("Purim|Erev Pesach|Tishah B'Av|Erev Yom Kippur|Isru Chag", d.yomTov) || cholHamoed(d) || isFestival(d))
        }
        if t.contains("הושענות") { return Rx.test("Succos|Hoshana", d.yomTov) && !d.yomTov.contains("Erev") && d.dow != 6 }
        if t.contains("ספירת העומר") { return (d.month == "Nissan" && d.day >= 16) || d.month == "Iyar" || (d.month == "Sivan" && d.day <= 5) }
        if t.contains("תוספות למוצאי שבת") { return d.dow == 0 }
        if Rx.test("^ברכי נפשי$", t) { return d.rc }
        if Rx.test("קריאת התורה|^ויהי בנסוע|^בריך שמה|^הגבהה", t) {
            return d.dow == 1 || d.dow == 4 || d.rc || d.chanukah || purim(d) || fast(d) || cholHamoed(d) || isFestival(d)
        }
        return nil
    }

    /// For every part of a service: is the whole part said today, and which of its lines are day-only
    /// additions (boxed when said today, grayed out when not).
    static func mark(_ parts: [Part], service: String, now: Date = Date()) -> [PartMark]? {
        guard let d = dayOf(dateFor(service, now)) else { return nil }
        return parts.map { p in
            if p.big == true { return PartMark() }
            let whole = partRule(p.t, service, d)
            let texts = p.lines.map { plain($0.h) }
            var keys = [Key?](repeating: nil, count: texts.count)
            var i = 0
            while i < texts.count {
                defer { i += 1 }
                if keys[i] != nil { continue }
                guard let k = ruleOf(texts[i], i + 1 < texts.count ? texts[i + 1] : "") else { continue }
                keys[i] = k
                let yaaleh = k == .rcmoed
                if !yaaleh && !isHeading(texts[i]) { continue }
                // A heading covers the next line, then any small-print lines that follow it. Yaaleh
                // Veyavo runs on until the blessing goes back to the everyday words.
                var j = i + 1
                while j < texts.count {
                    let t = texts[j]
                    if yaaleh && Rx.test("ותחזינה|ואתה ברחמיך|ובנה ירושלים", t) { break }
                    let own = ruleOf(t, j + 1 < texts.count ? texts[j + 1] : "")
                    if let own, own != k {
                        if !yaaleh { break }
                        keys[j] = own
                        j += 1
                        continue
                    }
                    let follows = j == i + 1 || yaaleh || (p.lines[j].n != nil && !isHeading(t)) || (k == .aseret && Rx.test("^אבינו מלכנו", t))
                    if !follows || (j > i + 1 && own == k && isHeading(t)) { break }
                    keys[j] = k
                    j += 1
                }
                i = j - 1
            }
            let on: [Bool?] = keys.map { $0.map { active($0, d, service) } }
            let lines: [LineMark?] = on.indices.map { idx in
                guard let v = on[idx] else { return nil }
                let prev: Bool? = idx > 0 ? on[idx - 1] : nil
                let next: Bool? = idx + 1 < on.count ? on[idx + 1] : nil
                return LineMark(on: v, first: prev != v, last: next != v)
            }
            return PartMark(part: whole, lines: lines)
        }
    }

    /// One line for the top of the prayer: what is different today.
    static func note(_ service: String, now: Date = Date()) -> String {
        guard let d = dayOf(dateFor(service, now)) else { return "" }
        var out: [String] = []
        if d.chanukah { out.append("חנוכה · על הנסים") }
        if purim(d) { out.append("פורים · על הנסים") }
        if d.rc { out.append("ראש חודש · יעלה ויבוא") }
        if cholHamoed(d) { out.append("חול המועד · יעלה ויבוא") }
        if aseret(d) { out.append("עשרת ימי תשובה") }
        if fast(d) && service != "arvit" { out.append("תענית · עננו") }
        if ["shacharit", "mincha", "arvit"].contains(service) {
            out.append(winter(d, service) ? "משיב הרוח" : "מוריד הטל")
            out.append(rainSeason(d, service) ? "טל ומטר" : "ותן ברכה")
        }
        if service == "shacharit" || service == "mincha" {
            let tach = service == "mincha" ? !(d.dow == 5 || noTachanunTomorrow(d) || noTachanun(d)) : !noTachanun(d)
            out.append(tach ? "אומרים תחנון" : "אין תחנון")
        }
        return out.joined(separator: "  ·  ")
    }
}
