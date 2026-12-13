import Foundation

/// One flyer or announcement from the GN Events server.
struct Post: Codable, Identifiable, Hashable {
    var id: String
    var kind: String?            // "event" | "announcement"; missing = event (older posts)
    var title: String
    var body: String?
    var date: String?            // YYYY-MM-DD; endDate for events that run several days
    var endDate: String?
    var time: String?            // as written on the flyer ("7:30 PM"); none = all day
    var endTime: String?
    var location: String?
    var host: String?
    var cost: String?
    var signup: Bool?
    var signupUrl: String?
    var signupContact: String?
    var signupBy: String?
    var image: String?
    var ratio: Double?
    var url: String?
    var source: String?
    var by: String?
    var createdAt: String
    var status: String?          // "live" | "pending"
    var author: String? = nil       // the poster's name, shown under the post
    var authorAdmin: Bool? = nil    // posted by an admin: the name is in bold
    var starred: Bool? = nil        // an admin marked it important

    var isStarred: Bool { starred == true }

    var isEvent: Bool { (kind ?? "event") == "event" }
    var isPending: Bool { status == "pending" }
    var text: String { body ?? "" }

    /// Server pictures come as "/api/img/…"; make them full addresses.
    var imageURL: URL? {
        guard let i = image, !i.isEmpty else { return nil }
        return URL(string: i.hasPrefix("/") ? API.origin + i : i)
    }

    var lastDay: String? { endDate ?? date }

    /// Past = its last day is before today. Announcements never expire on their own.
    var isPast: Bool {
        guard let l = lastDay else { return false }
        return l < Day.iso()
    }

    /// Does it take place on this day (multi-day events count on every day)?
    func occurs(on iso: String) -> Bool {
        guard let d = date else { return false }
        let end = (endDate ?? d) >= d ? (endDate ?? d) : d
        return iso >= d && iso <= end
    }

    var isNew: Bool { Date().timeIntervalSince(Day.stamp(createdAt)) < 2 * 86400 }

    /// "Today", "Tomorrow", "Mon, Dec 7"
    static func dayName(_ iso: String) -> String {
        let diff = Day.cal.dateComponents([.day], from: Day.date(Day.iso()), to: Day.date(iso)).day ?? 0
        if diff == 0 { return "Today" }
        if diff == 1 { return "Tomorrow" }
        return Day.fmt(iso, "EEEMMMd")
    }

    /// "Dec 7 – 14", "Dec 30 – Jan 2", or one day.
    var dateRange: String {
        guard let d = date else { return "" }
        guard let e = endDate, e != d else { return Post.dayName(d) }
        let a = Day.date(d), b = Day.date(e)
        let same = Day.cal.component(.month, from: a) == Day.cal.component(.month, from: b)
        return same ? "\(Day.fmt(d, "MMMd")) – \(Day.cal.component(.day, from: b))" : "\(Day.fmt(d, "MMMd")) – \(Day.fmt(e, "MMMd"))"
    }

    var timeRange: String {
        guard let t = time, !t.isEmpty else { return date == nil ? "" : "All day" }
        if let e = endTime, !e.isEmpty { return "\(t) – \(e)" }
        return t
    }

    /// The short label on a poster: "Tomorrow · 7:30 PM", "Dec 7 – 14".
    var whenLabel: String {
        guard date != nil else { return "" }
        if time?.isEmpty == false { return "\(dateRange) · \(timeRange)" }
        return endDate != nil && endDate != date ? dateRange : "\(dateRange) · all day"
    }

    /// "7:30 PM" → minutes after midnight, if it can be read.
    static func minutes(_ t: String?) -> Int? {
        guard let t, let m = Rx.first(#"(\d{1,2})(?::(\d{2}))?\s*(am|pm)?"#, in: t, options: .caseInsensitive) else { return nil }
        let raw = Int(m[1]) ?? 0
        var h = raw % 12
        let ap = m[3].lowercased()
        if ap == "pm" { h += 12 } else if ap.isEmpty && raw < 8 { h += 12 } // "7:30" on a flyer means evening
        return h * 60 + (Int(m[2]) ?? 0)
    }

    /// Placeholder colors for posts without a picture.
    var tint: UInt32 {
        let colors: [UInt32] = [0x1F5E6B, 0x5B2A63, 0x233B7A, 0x2F5A3F, 0x7A4A1E]
        return colors[id.unicodeScalars.reduce(0) { $0 + Int($1.value) } % colors.count]
    }
}
