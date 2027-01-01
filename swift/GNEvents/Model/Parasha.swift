import Foundation

/// The weekly reading for Shnayim Mikra. Which parasha belongs to which Shabbat ships with the app
/// (data/parasha/weeks.json, through 2033); the texts are downloaded when a parasha is opened and kept.
/// Both are made by scripts/build-parasha.mjs.
enum Parasha {
    struct Week: Codable, Hashable { var d: String; var s: String }   // the Shabbat (or Simchat Torah), and the reading
    struct Reading: Codable { var en: String; var he: String; var ref: String }
    private struct Index: Codable { var weeks: [Week]; var readings: [String: Reading] }
    struct Verse: Codable, Hashable { var c: Int; var v: Int; var t: String; var key: String { "\(c):\(v)" } }
    private struct Torah: Codable { var aliyot: [[Verse]] }
    private struct Notes: Codable { var verses: [String: [String]] }

    /// What can be read after each pasuk. Onkelos is the Targum; the others are commentaries.
    static let sources: [(id: String, he: String, en: String)] = [
        ("onkelos", "אונקלוס", "Onkelos"), ("rashi", "רש״י", "Rashi"), ("ramban", "רמב״ן", "Ramban"),
        ("ibnezra", "אבן עזרא", "Ibn Ezra"), ("rashbam", "רשב״ם", "Rashbam"), ("sforno", "ספורנו", "Sforno"),
    ]
    static let aliyahNames = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שביעי"]

    private static let index: Index? = Bundle.main.url(forResource: "weeks", withExtension: "json")
        .flatMap { try? Data(contentsOf: $0) }.flatMap { try? JSONDecoder().decode(Index.self, from: $0) }
    static var weeks: [Week] { index?.weeks ?? [] }
    static func reading(_ w: Week) -> Reading? { index?.readings[w.s] }

    /// This week's: the next Shabbat that has a parasha (a holiday Shabbat has none of its own).
    static func current(_ today: String = Day.iso()) -> Int? { weeks.firstIndex { $0.d >= today } }

    /// How many aliyot a reading has: seven, or six for Vezot Haberachah.
    static func count(_ w: Week) -> Int { w.s == "vezot-haberachah" ? 6 : 7 }

    /// The day each aliyah is for: Sunday the first, through Friday, which has the last two (the app is not for Shabbat).
    static func day(_ aliyah: Int, _ w: Week) -> String { Day.add(w.d, min(aliyah, 5) - 6) }

    /// Every pasuk, by aliyah.
    static func torah(_ w: Week) async -> [[Verse]]? { await file(w, "torah", Torah.self)?.aliyot }
    /// One source's words on each pasuk ("1:5"), in paragraphs.
    static func notes(_ w: Week, _ source: String) async -> [String: [String]]? { await file(w, source, Notes.self)?.verses }

    private static func file<T: Decodable>(_ w: Week, _ name: String, _ type: T.Type) async -> T? {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("parasha-v1/\(w.s)")
        let f = dir.appendingPathComponent("\(name).json")
        if let d = try? Data(contentsOf: f), let t = try? JSONDecoder().decode(T.self, from: d) { return t }
        let url = URL(string: "https://raw.githubusercontent.com/theprojectmaker/gn-events-ios/main/data/parasha/v1/\(w.s)/\(name).json")!
        guard let (d, r) = try? await URLSession.shared.data(from: url), (r as? HTTPURLResponse)?.statusCode == 200,
              let t = try? JSONDecoder().decode(T.self, from: d) else { return nil }
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try? d.write(to: f, options: .atomic)
        return t
    }
}
