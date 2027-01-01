import Foundation

// Everything gnzmanim.com publishes for a day: every zman (with how the site works it out) and every
// minyan at every shul. The site has no API and only shows today and the next 6 days, so its pages
// are read directly; later days fall back to the year of zmanim that ships with the app.

struct AppError: Error { let message: String }

struct Zman: Codable, Hashable {
    var label: String
    var short: String
    var he: String
    var time: String
    var at: Date
    var how: String?
    var about: String
}

enum Site {
    static let base = "https://www.gnzmanim.com"

    /// Hebrew names and a one-line meaning for each zman the site lists, in its own order.
    static let info: [(label: String, short: String, he: String, about: String)] = [
        ("Alot Hashachar", "Dawn", "עלות השחר", "First light. The earliest time for most morning mitzvot."),
        ("Earliest Tallit/Tefillin", "Tallit & tefillin", "זמן ציצית ותפילין", "Light enough to recognize someone. The earliest time to put on tallit and tefillin."),
        ("Sunrise", "Sunrise", "הנץ החמה", "The ideal time to start the Amidah of Shacharit (vatikin)."),
        ("Latest Shema (MA)", "Latest Shema (Magen Avraham)", "סוף זמן קריאת שמע מג״א", "The earlier, stricter deadline for saying Shema."),
        ("Latest Shema (Gra)", "Latest Shema (Gra)", "סוף זמן קריאת שמע גר״א", "The deadline for saying Shema according to the Vilna Gaon."),
        ("Latest Berachot Shema", "Latest Shacharit", "סוף זמן תפילה", "The last time for the morning Amidah and the blessings of Shema."),
        ("Chatzot", "Midday", "חצות היום", "Halachic noon, halfway between sunrise and sunset."),
        ("Earliest Mincha", "Earliest Mincha", "מנחה גדולה", "Half an hour after midday. Mincha can be said from now."),
        ("Preferable Mincha", "Mincha ketana", "מנחה קטנה", "The preferred time to start Mincha."),
        ("Plag Hamincha - Halacha Berura", "Plag Hamincha (Halacha Berura)", "פלג המנחה", "From here Shabbat can be brought in early and Arvit said early."),
        ("Plag Hamincha - Yalkut Yosef", "Plag Hamincha (Yalkut Yosef)", "פלג המנחה", "Plag Hamincha as counted in Yalkut Yosef."),
        ("Shekiah", "Sunset", "שקיעה", "Sunset. Mincha should be finished by now."),
        ("Tzet Hakokhavim", "Nightfall", "צאת הכוכבים", "Three stars are out. Shema of the night can be said."),
        ("Tzet Lekhumra/Fasts Ends (when applicable)", "Nightfall (stricter) · fasts end", "צאת הכוכבים לחומרא", "A later nightfall, used for when fasts end."),
        ("Tzet (Rabbeinu Tam)", "Rabbeinu Tam", "צאת ר״ת", "Nightfall according to Rabbeinu Tam, used by many for the end of Shabbat."),
        ("Chatzot Layla", "Midnight", "חצות הלילה", "Halachic midnight. The last time for the night Shema (preferably)."),
    ]

    /// The seven days the site publishes, starting today.
    static func days(_ now: Date = Date()) -> [String] { (0..<7).map { Day.add(Day.iso(now), $0) } }

    static func text(_ s: String) -> String {
        var t = Rx.replace("<[^>]+>", in: s, with: " ")
        for (a, b) in [("&amp;", "&"), ("&#039;", "'"), ("&#39;", "'"), ("&apos;", "'"), ("&rsquo;", "'"), ("&middot;", "·"), ("&deg;", "°"), ("&mdash;", "—")] {
            t = t.replacingOccurrences(of: a, with: b)
        }
        return Rx.replace(#"\s+"#, in: t, with: " ").trimmed
    }

    /// "7:45 PM" on a given date, phone time.
    static func at(_ iso: String, _ time: String) -> Date {
        guard let m = Rx.first(#"(\d{1,2}):(\d{2})\s*(AM|PM)"#, in: time, options: .caseInsensitive) else { return .distantPast }
        var h = (Int(m[1]) ?? 0) % 12
        if m[3].uppercased() == "PM" { h += 12 }
        return Day.at(iso, minutes: h * 60 + (Int(m[2]) ?? 0))
    }

    private static func html(_ path: String) async throws -> String {
        var r = URLRequest(url: URL(string: base + path)!)
        r.setValue("text/html", forHTTPHeaderField: "Accept")
        r.timeoutInterval = 15
        let (d, resp) = try await URLSession.shared.data(for: r)
        // A day the site hasn't published yet (the last one, just after midnight) redirects to today's page:
        // that is the wrong day, not this one's times.
        guard (resp as? HTTPURLResponse)?.statusCode == 200, resp.url?.path() == path else { throw AppError(message: "http") }
        return String(decoding: d, as: UTF8.self)
    }

    static func parseZmanim(_ html: String, _ iso: String) -> [Zman] {
        let blocks = html.components(separatedBy: "<dialog id=\"schedule-zman-").dropFirst()
        return blocks.compactMap { b in
            guard let label = Rx.first(#"<h2[^>]*>([^<]+)</h2>"#, in: b)?[1],
                  let time = Rx.first(#"text-2xl[^>]*>([^<]+)</p>"#, in: b)?[1] else { return nil }
            let l = text(label), t = text(time)
            let i = info.first { $0.label == l }
            var how = Rx.first(#"data-schedule-steps[^>]*>([\s\S]*?)</p>"#, in: b).map { text($0[1]) }
            how = how.map { Rx.replace(#", rounded to the nearest minute\.$"#, in: Rx.replace("^This schedule uses ", in: $0, with: ""), with: "") }
            let he = Rx.first(#"lang="he">([^<]+)<"#, in: b).map { text($0[1]) } ?? i?.he ?? ""
            return Zman(label: l, short: i?.short ?? l, he: he, time: t, at: at(iso, t), how: how, about: i?.about ?? "")
        }
    }

    static func parseMinyanim(_ html: String, _ iso: String) -> [Minyan] {
        html.components(separatedBy: "<li data-schedule-row").dropFirst().compactMap { row -> Minyan? in
            guard let type = Rx.first(#"data-type-pill[^>]*background-color:\s*(#[0-9a-fA-F]{3,8})[^>]*>([^<]+)<"#, in: row),
                  let shul = Rx.first(#"data-schedule-location[^>]*>\s*<span>([^<]+)<"#, in: row),
                  let time = Rx.first(#"data-time="([^"]+)""#, in: row) else { return nil }
            let detail = Rx.first(#"data-schedule-detail[^>]*>([\s\S]*?)</span>\s*(?:<span aria-hidden|<button|</div>)"#, in: row).map { text($0[1]) } ?? ""
            var when = at(iso, time[1])
            if let p = Rx.first(#"data-(?:passes-at|at)="(\d+)""#, in: row), let s = Double(p[1]) { when = Date(timeIntervalSince1970: s) }
            return Minyan(type: text(type[2]), color: type[1], shul: text(shul[1]), time: time[1], detail: detail, at: when)
        }.filter(\.isMinyan).sorted { $0.at < $1.at }
    }

    // ---- saved copies, so everything works offline ----
    private static var dir: URL {
        let u = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("site2") // "site" could hold a redirected day
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }

    private static func cached<T: Codable>(_ key: String, fetch: () async throws -> T, ok: (T) -> Bool, fallback: () -> T) async -> (T, Bool) {
        let file = dir.appendingPathComponent(key + ".json")
        if let v = try? await fetch(), ok(v) {
            if let d = try? JSONEncoder().encode(v) { try? d.write(to: file) }
            return (v, true)
        }
        if let d = try? Data(contentsOf: file), let v = try? JSONDecoder().decode(T.self, from: d) { return (v, false) }
        return (fallback(), false)
    }

    private static func bundledZmanim(_ iso: String) -> [Zman] {
        guard let z = Schedule.zmanim(iso) else { return [] }
        return info.compactMap { i in
            guard let m = z.min(i.label) else { return nil }
            return Zman(label: i.label, short: i.short, he: i.he, time: clock(m), at: Day.at(iso, minutes: m), how: nil, about: i.about)
        }
    }

    /// Every zman for a day; `live` says whether it came from the site just now.
    static func zmanim(_ iso: String) async -> (list: [Zman], live: Bool) {
        guard days().contains(iso) else { return (bundledZmanim(iso), false) }
        // Always the dated page: just after midnight the undated "today" page still shows yesterday.
        let path = "/zmanim/\(iso)"
        let r = await cached("z.\(iso)", fetch: { parseZmanim(try await html(path), iso) }, ok: { $0.count > 8 }, fallback: { bundledZmanim(iso) })
        if r.1 { keep(r.0, iso) }
        return r
    }

    // The site's own times for the days it publishes, as minutes. The bundled year can round one minute
    // differently, so Home and the widgets use these and always agree with the Minyan page.
    private static let lock = NSLock()
    private nonisolated(unsafe) static var published: [String: [String: Int]] = [:]

    @discardableResult private static func keep(_ list: [Zman], _ iso: String) -> [String: Int] {
        let v = Dictionary(list.map { ($0.label, Day.cal.component(.hour, from: $0.at) * 60 + Day.cal.component(.minute, from: $0.at)) }, uniquingKeysWith: { a, _ in a })
        lock.withLock { published[iso] = v }
        return v
    }

    static func publishedMinutes(_ iso: String) -> [String: Int] {
        if let v = lock.withLock({ published[iso] }) { return v }
        return keep(savedZmanim(iso) ?? [], iso)
    }

    /// Every minyan at every shul for a day.
    static func minyanim(_ iso: String) async -> (list: [Minyan], live: Bool) {
        guard days().contains(iso) else { return ([], false) }
        let path = "/calendar/\(iso)"
        let r = await cached("m.\(iso)", fetch: { parseMinyanim(try await html(path), iso) }, ok: { !$0.isEmpty }, fallback: { Schedule.minyanim(on: iso) ?? [] })
        return (r.0.filter(\.isMinyan), r.1) // a copy saved by an older version can still hold other rows
    }

    /// A day's minyanim without going online: the saved copy, or the week that ships with the app.
    static func savedMinyanim(_ iso: String) -> [Minyan] {
        if let d = try? Data(contentsOf: dir.appendingPathComponent("m.\(iso).json")), let v = try? JSONDecoder().decode([Minyan].self, from: d) { return v.filter(\.isMinyan) }
        return Schedule.minyanim(on: iso) ?? []
    }

    /// Today's minyanim for "next minyan". Once the last one has passed this switches to tomorrow.
    static func upcoming() async -> (list: [Minyan], tomorrow: Bool) {
        let now = Date()
        let today = await minyanim(Day.iso())
        if today.list.contains(where: { $0.at > now }) { return (today.list, false) }
        let tm = await minyanim(Day.add(Day.iso(), 1))
        if !tm.list.isEmpty { return (tm.list, true) }
        let next = Schedule.upcomingFromSnapshot(now)
        return (next, next.first.map { Day.iso($0.at) != Day.iso() } ?? false)
    }

    /// The same without going online, so screens have something to show from the first moment.
    static func savedUpcoming() -> (list: [Minyan], tomorrow: Bool) {
        let now = Date(), today = Day.iso(), list = savedMinyanim(today)
        return list.contains { $0.at > now } ? (list, false) : (savedMinyanim(Day.add(today, 1)), true)
    }

    /// A day's zmanim without going online, or nil when there is no saved copy.
    static func savedZmanim(_ iso: String) -> [Zman]? {
        (try? Data(contentsOf: dir.appendingPathComponent("z.\(iso).json"))).flatMap { try? JSONDecoder().decode([Zman].self, from: $0) }
    }

    /// Once a day, pull the whole published week so it is there offline.
    static func refreshWeek() async {
        let key = "siteRefreshed2"
        let today = Day.iso()
        guard UserDefaults.standard.string(forKey: key) != today else { return }
        var ok = 0
        for iso in days() {
            async let z = zmanim(iso)
            async let m = minyanim(iso)
            if await z.live, await m.live { ok += 1 }
        }
        if ok >= 5 { UserDefaults.standard.set(today, forKey: key) }
    }
}
