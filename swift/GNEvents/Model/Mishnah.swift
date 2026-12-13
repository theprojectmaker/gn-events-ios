import Foundation

/// The day's Mishnah Yomit (two mishnayot a day) from Sefaria's calendar. Hebrew is Torat Emet 357
/// (vowelled, CC-BY-NC) and the English preview is Dr. Joshua Kulp's Mishnah Yomit (CC-BY).
struct DailyMishnah: Codable {
    var date: String
    var ref: String     // "Mishnah Negaim 4:11-5:1"
    var heRef: String
    var he: [String]
    var en: [String]

    /// "Negaim 4:11–5:1"
    var title: String { ref.replacingOccurrences(of: "Mishnah ", with: "").replacingOccurrences(of: "-", with: "–") }

    /// The first words of today's first mishnah, for the banner.
    func preview(_ max: Int = 120) -> String {
        let t = en.first ?? ""
        guard t.count > max else { return t }
        let cut = String(t.prefix(max))
        let upto = cut.range(of: " ", options: .backwards).map { String(cut[..<$0.lowerBound]) } ?? cut
        return Rx.replace(#"[,;:.\s]+$"#, in: upto, with: "") + "…"
    }

    static func load(_ date: String = Day.iso()) async -> DailyMishnah? {
        let key = "mishnah.\(date)"
        if let d = UserDefaults.standard.data(forKey: key), let m = try? JSONDecoder().decode(DailyMishnah.self, from: d) { return m }
        let api = "https://www.sefaria.org/api"
        let p = date.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3,
              let cal = await get("\(api)/calendars?diaspora=1&year=\(p[0])&month=\(p[1])&day=\(p[2])"),
              let item = (cal["calendar_items"] as? [[String: Any]])?.first(where: { ($0["title"] as? [String: Any])?["en"] as? String == "Daily Mishnah" }),
              let url = item["url"] as? String, let ref = item["ref"] as? String else { return nil }
        let heb = "hebrew|Torat Emet 357".addingPercentEncoding(withAllowedCharacters: .alphanumerics)!
        let eng = "english|Mishnah Yomit by Dr. Joshua Kulp".addingPercentEncoding(withAllowedCharacters: .alphanumerics)!
        guard let t = await get("\(api)/v3/texts/\(url)?version=\(heb)&version=\(eng)") else { return nil }
        let versions = t["versions"] as? [[String: Any]] ?? []
        let he = flat(versions.first { $0["language"] as? String == "he" }?["text"])
        let en = flat(versions.first { $0["language"] as? String == "en" }?["text"])
        guard !he.isEmpty else { return nil }
        let heRef = t["heRef"] as? String ?? ((item["displayValue"] as? [String: Any])?["he"] as? String ?? "")
        let m = DailyMishnah(date: date, ref: ref, heRef: heRef, he: he, en: en)
        if let d = try? JSONEncoder().encode(m) { UserDefaults.standard.set(d, forKey: key) }
        return m
    }

    private static func get(_ url: String) async -> [String: Any]? {
        guard let u = URL(string: url) else { return nil }
        var r = URLRequest(url: u)
        r.timeoutInterval = 12
        guard let (d, resp) = try? await URLSession.shared.data(for: r), (resp as? HTTPURLResponse)?.statusCode == 200 else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }

    private static func clean(_ s: String) -> String {
        var t = Rx.replace(#"<sup[^>]*footnote-marker[^>]*>[\s\S]*?</sup>"#, in: s, with: "")
        t = Rx.replace(#"<i class="footnote">[\s\S]*?</i>"#, in: t, with: "")
        t = Rx.replace("<[^>]+>", in: t, with: "")
        for (a, b) in [("&nbsp;", " "), ("&amp;", "&"), ("&quot;", "\""), ("&#39;", "'"), ("&rsquo;", "'")] { t = t.replacingOccurrences(of: a, with: b) }
        return Rx.replace(#"\s+"#, in: t, with: " ").trimmed
    }

    private static func flat(_ t: Any?) -> [String] {
        if let a = t as? [Any] { return a.flatMap { flat($0) } }
        if let s = t as? String { let c = clean(s); return c.isEmpty ? [] : [c] }
        return []
    }
}
