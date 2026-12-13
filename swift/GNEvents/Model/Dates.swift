import Foundation

// Days are passed around as "YYYY-MM-DD" strings in the phone's own time zone, like the server uses.
enum Day {
    static let cal = Calendar.current

    static func iso(_ d: Date = Date()) -> String {
        let c = cal.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }

    /// Midnight at the start of an ISO day (local time).
    static func date(_ iso: String) -> Date {
        let p = iso.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return Date.distantPast }
        return cal.date(from: DateComponents(year: p[0], month: p[1], day: p[2])) ?? Date.distantPast
    }

    /// The ISO day `n` days after `iso`.
    static func add(_ iso: String, _ n: Int) -> String {
        Self.iso(cal.date(byAdding: .day, value: n, to: date(iso))!)
    }

    static func at(_ iso: String, minutes: Int) -> Date {
        date(iso).addingTimeInterval(TimeInterval(minutes * 60))
    }

    static func weekday(_ iso: String) -> Int { cal.component(.weekday, from: date(iso)) - 1 } // 0 Sunday … 6 Shabbat

    static func fmt(_ iso: String, _ format: String) -> String { fmt(date(iso), format) }
    static func fmt(_ d: Date, _ format: String) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US")
        f.setLocalizedDateFormatFromTemplate(format)
        return f.string(from: d)
    }

    /// Server timestamps: "2026-12-07T22:32:52.818Z".
    static func stamp(_ s: String) -> Date {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: s) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: s) ?? .distantPast
    }

    static func nowStamp() -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.string(from: Date())
    }
}

/// 750 → "12:30 PM"
func clock(_ min: Int) -> String {
    let h = (min / 60) % 24
    return "\(h % 12 == 0 ? 12 : h % 12):\(String(format: "%02d", min % 60)) \(h < 12 ? "AM" : "PM")"
}

/// "in 2 hr 5 min"
func until(_ at: Date, from now: Date) -> String {
    let m = max(0, Int(((at.timeIntervalSince(now)) / 60).rounded()))
    if m < 1 { return "now" }
    if m < 60 { return "in \(m) min" }
    return "in \(m / 60) hr\(m % 60 > 0 ? " \(m % 60) min" : "")"
}

extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
    var nilIfEmpty: String? { trimmed.isEmpty ? nil : trimmed }
}

/// Small regex helpers for reading gnzmanim.com and Sefaria.
enum Rx {
    static func first(_ pattern: String, in s: String, options: NSRegularExpression.Options = []) -> [String]? {
        guard let re = try? NSRegularExpression(pattern: pattern, options: options),
              let m = re.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) else { return nil }
        return (0..<m.numberOfRanges).map { i in
            guard let r = Range(m.range(at: i), in: s) else { return "" }
            return String(s[r])
        }
    }

    static func test(_ pattern: String, _ s: String) -> Bool { first(pattern, in: s) != nil }

    static func replace(_ pattern: String, in s: String, with t: String) -> String {
        guard let re = try? NSRegularExpression(pattern: pattern) else { return s }
        return re.stringByReplacingMatches(in: s, range: NSRange(s.startIndex..., in: s), withTemplate: t)
    }
}
