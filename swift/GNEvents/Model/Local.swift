import CryptoKit
import Foundation
import Observation
import Security

/// Secrets (the account key and the admin code) live in the iPhone's Keychain.
enum Keychain {
    static func get(_ key: String) -> String? {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrAccount as String: key,
                                kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }

    static func set(_ key: String, _ value: String?) {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrAccount as String: key]
        SecItemDelete(q as CFDictionary)
        guard let value else { return }
        var add = q
        add[kSecValueData as String] = Data(value.utf8)
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        SecItemAdd(add as CFDictionary, nil)
    }
}

/// Reads what the earlier (React Native) version of the app saved on this phone, once, so an update
/// keeps people's account, saved posts, shuls and settings.
enum Legacy {
    private static var cache: [String: String]?

    static func value(_ key: String) -> String? {
        if cache == nil { cache = load() }
        return cache?[key]
    }

    private static func load() -> [String: String] {
        let fm = FileManager.default
        let bundle = Bundle.main.bundleIdentifier ?? "com.solyapps.gnevents"
        var dirs: [URL] = []
        if let sup = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first {
            dirs.append(sup.appendingPathComponent(bundle).appendingPathComponent("RCTAsyncLocalStorage_V1"))
        }
        if let docs = fm.urls(for: .documentDirectory, in: .userDomainMask).first {
            dirs.append(docs.appendingPathComponent("RCTAsyncLocalStorage_V1"))
        }
        for dir in dirs {
            guard let data = try? Data(contentsOf: dir.appendingPathComponent("manifest.json")),
                  let manifest = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { continue }
            var out: [String: String] = [:]
            for (k, v) in manifest {
                if let s = v as? String {
                    out[k] = s
                } else {
                    // big values are kept in a file named after the MD5 of the key
                    let name = Insecure.MD5.hash(data: Data(k.utf8)).map { String(format: "%02x", $0) }.joined()
                    if let s = try? String(contentsOf: dir.appendingPathComponent(name), encoding: .utf8) { out[k] = s }
                }
            }
            return out
        }
        return [:]
    }

    static func json<T: Decodable>(_ key: String, as: T.Type) -> T? {
        guard let s = value(key), let d = s.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(T.self, from: d)
    }
}

/// A minyan someone goes to: the shul, the prayer, and about when. Its time moves with the sun, so
/// `minutes` is only where to look for it.
struct Follow: Codable, Hashable, Identifiable {
    var shul: String
    var kind: String
    var minutes: Int
    var id: String { "\(shul)|\(kind)|\(minutes)" }

    /// This minyan in a day's list: same shul and prayer, the closest time within 20 minutes.
    func match(in list: [Minyan], on iso: String) -> Minyan? {
        let all = kind == "arvit" ? Minyan.evening(list, on: iso) : list.filter { $0.kind.rawValue == kind }
        return all.filter { $0.shul.lowercased() == shul.lowercased() && abs(Follow.minutes($0.at) - minutes) <= 20 }
            .min { abs(Follow.minutes($0.at) - minutes) < abs(Follow.minutes($1.at) - minutes) }
    }
    static func minutes(_ d: Date) -> Int { Day.cal.component(.hour, from: d) * 60 + Day.cal.component(.minute, from: d) }
}

/// Everything small the app keeps on the phone: bookmarks, starred shuls, settings, what was read.
@Observable @MainActor
final class Local {
    static let shared = Local()
    private let d = UserDefaults.standard

    var saved: [String] { didSet { d.set(saved, forKey: "saved") } }
    var myShuls: [String] { didSet { d.set(myShuls, forKey: "myShuls") } }
    var mishnahBanner: Bool { didSet { d.set(mishnahBanner, forKey: "mishnahBanner") } }
    var missedBanner: Bool { didSet { d.set(missedBanner, forKey: "missedBanner") } }
    var textSize: String { didSet { d.set(textSize, forKey: "textSize") } } // s | m | l
    var welcomed: Bool { didSet { d.set(welcomed, forKey: "welcomed") } }
    var seenAt: String { didSet { d.set(seenAt, forKey: "seenAt") } } // announcements read up to here
    var nusach: String { didSet { d.set(nusach, forKey: "nusach") } }
    var place: [String: Int] { didSet { d.set(place, forKey: "place") } } // where each prayer was left
    var candles: Bool { didSet { d.set(candles, forKey: "candles") } }
    var newPosts: Bool { didSet { d.set(newPosts, forKey: "newPosts") } } // a notification for each new post

    var follows: [Follow] { didSet { d.set(try? JSONEncoder().encode(follows), forKey: "follows") } } // minyanim with a daily reminder
    var plans: [String: PrayerPlan] { didSet { d.set(try? JSONEncoder().encode(plans), forKey: "prayerPlans") } } // a reminder for each prayer
    var lastCall: Bool { didSet { d.set(lastCall, forKey: "lastCall") } } // a second one just before its time ends
    var shemaMA: Bool { didSet { d.set(shemaMA, forKey: "shemaMA") } } // latest Shema by the Magen Avraham, not the Gra
    var prayed: [String: [String]] { didSet { d.set(prayed, forKey: "prayed") } } // what was ticked off, by date

    var parashaSources: [String] { didSet { d.set(parashaSources, forKey: "parashaSources") } } // Shnayim Mikra: what to read after each pasuk
    private var parasha: [String: [Int]] { didSet { d.set(parasha, forKey: "parasha") } } // its finished aliyot, by Shabbat

    private init() {
        if !d.bool(forKey: "migrated") { Local.migrate(d) }
        saved = d.stringArray(forKey: "saved") ?? []
        myShuls = d.stringArray(forKey: "myShuls") ?? []
        mishnahBanner = d.object(forKey: "mishnahBanner") as? Bool ?? true
        missedBanner = d.object(forKey: "missedBanner") as? Bool ?? true
        textSize = d.string(forKey: "textSize") ?? "m"
        welcomed = d.bool(forKey: "welcomed")
        // a new phone counts the last two weeks of announcements as missed
        seenAt = d.string(forKey: "seenAt") ?? {
            let f = ISO8601DateFormatter()
            f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            return f.string(from: Date().addingTimeInterval(-14 * 86400))
        }()
        nusach = d.string(forKey: "nusach") ?? "ashkenaz"
        place = d.dictionary(forKey: "place") as? [String: Int] ?? [:]
        candles = d.bool(forKey: "candles")
        follows = d.data(forKey: "follows").flatMap { try? JSONDecoder().decode([Follow].self, from: $0) } ?? []
        var p = d.data(forKey: "prayerPlans").flatMap { try? JSONDecoder().decode([String: PrayerPlan].self, from: $0) } ?? [:]
        if p.isEmpty && d.bool(forKey: "shema") { p["shema"] = PrayerPlan(on: true) } // the earlier Shema-only switch
        plans = p
        lastCall = d.object(forKey: "lastCall") as? Bool ?? true
        shemaMA = d.bool(forKey: "shemaMA")
        prayed = d.dictionary(forKey: "prayed") as? [String: [String]] ?? [:]
        parashaSources = d.stringArray(forKey: "parashaSources") ?? ["onkelos"]
        parasha = d.dictionary(forKey: "parasha") as? [String: [Int]] ?? [:]
        newPosts = d.object(forKey: "newPosts") as? Bool ?? true
    }

    private static func migrate(_ d: UserDefaults) {
        defer { d.set(true, forKey: "migrated") }
        if let v = Legacy.json("gnevents.saved.v1", as: [String].self) { d.set(v, forKey: "saved") }
        if let v = Legacy.json("gnevents.myshuls.v1", as: [String].self) { d.set(v, forKey: "myShuls") }
        if let v = Legacy.value("gnevents.welcome.v1") { d.set(v == "1", forKey: "welcomed") }
        if let v = Legacy.value("gnevents.annSeen.v1") { d.set(v, forKey: "seenAt") }
        if let v = Legacy.value("gnevents.reminders.candles") { d.set(v == "1", forKey: "candles") }
        struct Prefs: Decodable { var mishnahBanner: Bool?; var missedBanner: Bool?; var textSize: String? }
        if let p = Legacy.json("gnevents.prefs.v1", as: Prefs.self) {
            if let v = p.mishnahBanner { d.set(v, forKey: "mishnahBanner") }
            if let v = p.missedBanner { d.set(v, forKey: "missedBanner") }
            if let v = p.textSize { d.set(v, forKey: "textSize") }
        }
        struct Siddur: Decodable { var nusach: String? }
        if let s = Legacy.json("gnevents.siddur", as: Siddur.self), let n = s.nusach { d.set(n, forKey: "nusach") }
        if let code = Legacy.value("gnevents.admin") { Keychain.set("admin", code) }
        struct Saved: Decodable { var key: String; var account: Account }
        if let a = Legacy.json("gnevents.account.v1", as: Saved.self) {
            Keychain.set("accountKey", a.key)
            if let data = try? JSONEncoder().encode(a.account) { d.set(data, forKey: "account") }
        }
    }

    // ---- helpers ----
    func plan(_ p: Davening) -> PrayerPlan { plans[p.rawValue] ?? .standard(p) }
    var prayersOn: Int { Davening.allCases.filter { plan($0).on }.count }
    func didPray(_ p: Davening, _ iso: String) -> Bool { prayed[iso]?.contains(p.rawValue) == true }
    func setPrayed(_ p: Davening, _ iso: String, _ on: Bool) {
        var all = prayed.filter { $0.key >= Day.add(iso, -7) }
        all[iso] = (all[iso] ?? []).filter { $0 != p.rawValue } + (on ? [p.rawValue] : [])
        prayed = all
    }

    func parashaDone(_ week: String, _ aliyah: Int) -> Bool { parasha[week]?.contains(aliyah) == true }
    func parashaCount(_ week: String) -> Int { parasha[week]?.count ?? 0 }
    func setParashaDone(_ week: String, _ aliyah: Int, _ on: Bool) {
        parasha[week] = (parasha[week] ?? []).filter { $0 != aliyah } + (on ? [aliyah] : [])
    }
    /// At least one stays on.
    func toggleParashaSource(_ id: String) {
        let left = parashaSources.filter { $0 != id }
        parashaSources = left.count < parashaSources.count ? (left.isEmpty ? parashaSources : left) : parashaSources + [id]
    }

    func toggleSaved(_ id: String) {
        saved = saved.contains(id) ? saved.filter { $0 != id } : [id] + saved
    }

    private func norm(_ s: String) -> String { s.trimmed.lowercased() }
    func isMine(_ shul: String) -> Bool { myShuls.contains(norm(shul)) }
    func toggleShul(_ shul: String) {
        let k = norm(shul)
        myShuls = myShuls.contains(k) ? myShuls.filter { $0 != k } : myShuls + [k]
    }

    /// Pass the newest post time too, so a phone clock running slow still clears everything shown.
    func markSeen(newest: String? = nil) {
        let now = Day.nowStamp()
        seenAt = (newest ?? "") > now ? newest! : now
    }

    var readerSize: CGFloat { textSize == "s" ? 22 : textSize == "l" ? 31 : textSize == "x" ? 38 : 26 }
}
