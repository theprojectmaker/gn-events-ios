import AppIntents
import SwiftUI
import WidgetKit

@main
struct GNEventsWidgets: WidgetBundle {
    var body: some Widget {
        NextMinyanWidget()
        ZmanimWidget()
    }
}

// MARK: Next minyan

/// Hold the widget and tap Edit to follow one shul instead of the whole town.
struct PickShul: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Next minyan"
    static let description = IntentDescription("The next minyan in Great Neck, or at one shul.")

    @Parameter(title: "Shul", optionsProvider: Shuls())
    var shul: String?

    struct Shuls: DynamicOptionsProvider {
        func results() async throws -> [String] { Schedule.places.map(\.name).sorted() }
    }
}

struct MinyanEntry: TimelineEntry {
    var date: Date
    var list: [Minyan]
    var shul: String?
}

struct MinyanProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> MinyanEntry {
        MinyanEntry(date: .now, list: Schedule.upcomingFromSnapshot(), shul: nil)
    }

    func snapshot(for c: PickShul, in context: Context) async -> MinyanEntry {
        let list = await load(c.shul)
        return MinyanEntry(date: .now, list: Array(list.prefix(5)), shul: c.shul)
    }

    /// One entry for each minyan that passes, so the widget moves on by itself without going online.
    func timeline(for c: PickShul, in context: Context) async -> Timeline<MinyanEntry> {
        let list = await load(c.shul), now = Date()
        guard !list.isEmpty else {
            return Timeline(entries: [MinyanEntry(date: now, list: [], shul: c.shul)], policy: .after(now.addingTimeInterval(30 * 60)))
        }
        var moments = [now]
        for m in list where m.at > now && moments.last != m.at && moments.count < 40 { moments.append(m.at) }
        let entries = moments.map { t in MinyanEntry(date: t, list: Array(list.filter { $0.at > t }.prefix(5)), shul: c.shul) }.filter { !$0.list.isEmpty }
        let end = min(entries.last?.date ?? now, now.addingTimeInterval(6 * 3600))
        return Timeline(entries: entries, policy: .after(max(end, now.addingTimeInterval(30 * 60))))
    }

    /// What's left today, and tomorrow's.
    private func load(_ shul: String?) async -> [Minyan] {
        let today = Day.iso(), now = Date()
        async let a = Site.minyanim(today)
        async let b = Site.minyanim(Day.add(today, 1))
        let all = await a.list + b.list
        return all.filter { $0.at > now && (shul == nil || $0.shul.lowercased() == shul!.lowercased()) }.sorted { $0.at < $1.at }
    }
}

struct NextMinyanWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "next-minyan", intent: PickShul.self, provider: MinyanProvider()) { e in
            MinyanWidgetView(e: e).widgetURL(URL(string: "gnevents://minyan"))
        }
        .configurationDisplayName("Next minyan")
        .description("The next minyan in Great Neck, or at your shul.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
    }
}

struct MinyanWidgetView: View {
    let e: MinyanEntry
    @Environment(\.widgetFamily) private var family

    private func tomorrow(_ m: Minyan) -> Bool { Day.iso(m.at) != Day.iso(e.date) }

    var body: some View {
        Group {
            if let m = e.list.first {
                switch family {
                case .accessoryInline: Text("\(m.time) \(m.prayer) · \(m.shul)")
                case .accessoryRectangular:
                    VStack(alignment: .leading, spacing: 0) {
                        Text("\(m.prayer)\(tomorrow(m) ? " tomorrow" : "")").font(.caption.weight(.semibold)).widgetAccentable()
                        Text(m.time).font(.title2.weight(.bold))
                        Text(m.shul).font(.caption).lineLimit(1)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                case .systemMedium:
                    HStack(spacing: 16) {
                        big(m).frame(maxWidth: .infinity, alignment: .leading)
                        VStack(alignment: .leading, spacing: 9) {
                            ForEach(Array(e.list.dropFirst().prefix(3).enumerated()), id: \.offset) { _, n in
                                VStack(alignment: .leading, spacing: 0) {
                                    Text("\(n.time) · \(n.prayer)").font(.caption.weight(.bold)).foregroundStyle(Color.teal)
                                    Text(n.shul).font(.caption).foregroundStyle(Color.ink)
                                }
                                .lineLimit(1)
                            }
                            if e.list.count == 1 { Text("No more after this one yet").font(.caption).foregroundStyle(Color.sub) }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                default: big(m)
                }
            } else {
                Text(family == .accessoryInline ? "No minyan listed" : e.shul == nil ? "Open GN Events to load the times" : "Nothing listed soon at \(e.shul!)")
                    .font(.footnote.weight(.semibold)).foregroundStyle(Color.sub)
            }
        }
        .containerBackground(for: .widget) {
            LinearGradient(colors: [Color(hex: 0x1D3A3F), Color.black], startPoint: .topLeading, endPoint: .bottomTrailing)
        }
    }

    private func big(_ m: Minyan) -> some View {
        let (t, ap) = m.timeParts
        return VStack(alignment: .leading, spacing: 0) {
            Text(tomorrow(m) ? "TOMORROW" : "NEXT MINYAN").font(.caption2.weight(.bold)).tracking(0.8).foregroundStyle(Color.sub)
            Spacer(minLength: 4)
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(t).font(.system(size: 38, weight: .bold)).monospacedDigit().foregroundStyle(Color.ink)
                Text(ap).font(.footnote.weight(.bold)).foregroundStyle(Color.sub)
            }
            .lineLimit(1).minimumScaleFactor(0.7)
            Text(m.prayer).font(.subheadline.weight(.bold)).foregroundStyle(Color.teal).lineLimit(1).minimumScaleFactor(0.8)
            Text(m.shul).font(.caption.weight(.semibold)).foregroundStyle(Color.ink).lineLimit(2)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}

// MARK: Zmanim

struct ZmanEntry: TimelineEntry {
    struct Z { var name: String; var at: Date; var time: String }
    var date: Date
    var list: [Z]
}

/// The times people look up, from the year that ships with the app: this one never needs the internet.
struct ZmanProvider: TimelineProvider {
    private static let keys = [("Sunrise", "Sunrise"), ("Latest Shema", "Latest Shema (Gra)"), ("Latest Shacharit", "Latest Berachot Shema"), ("Midday", "Chatzot"),
                               ("Earliest Mincha", "Earliest Mincha"), ("Candle lighting", "candles"), ("Sunset", "Shekiah"), ("Nightfall", "Tzet Hakokhavim")]

    private func all() -> [ZmanEntry.Z] {
        let today = Day.iso()
        return (0..<3).flatMap { n -> [ZmanEntry.Z] in
            let iso = Day.add(today, n)
            guard let z = Schedule.zmanim(iso) else { return [] }
            return Self.keys.compactMap { name, label in
                let min = label == "candles" ? (Day.weekday(iso) == 5 ? z.min("Shekiah").map { $0 - 18 } : nil) : z.min(label)
                return min.map { ZmanEntry.Z(name: name, at: Day.at(iso, minutes: $0), time: clock($0)) }
            }
        }
    }
    private func entry(_ t: Date) -> ZmanEntry { ZmanEntry(date: t, list: Array(all().filter { $0.at > t }.prefix(4))) }

    func placeholder(in context: Context) -> ZmanEntry { entry(.now) }
    func getSnapshot(in context: Context, completion: @escaping (ZmanEntry) -> Void) { completion(entry(.now)) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<ZmanEntry>) -> Void) {
        Task {
            for n in 0..<3 { _ = await Site.zmanim(Day.add(Day.iso(), n)) } // the site's own times, when online
            let now = Date()
            let entries = [entry(now)] + all().filter { $0.at > now }.prefix(14).map { entry($0.at) }
            completion(Timeline(entries: entries, policy: .atEnd))
        }
    }
}

struct ZmanimWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "zmanim", provider: ZmanProvider()) { e in
            ZmanWidgetView(e: e).widgetURL(URL(string: "gnevents://zmanim"))
        }
        .configurationDisplayName("Zmanim")
        .description("The next times of the day in Great Neck.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
    }
}

struct ZmanWidgetView: View {
    let e: ZmanEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        Group {
            if let z = e.list.first {
                switch family {
                case .accessoryInline: Text("\(z.name) \(z.time)")
                case .accessoryRectangular:
                    VStack(alignment: .leading, spacing: 1) {
                        ForEach(Array(e.list.prefix(3).enumerated()), id: \.offset) { i, x in
                            HStack { Text(x.name); Spacer(minLength: 4); Text(x.time).monospacedDigit() }
                                .font(.caption.weight(i == 0 ? .bold : .regular)).lineLimit(1)
                        }
                    }
                default:
                    HStack(spacing: 18) {
                        VStack(alignment: .leading, spacing: 0) {
                            Text("NEXT ZMAN").font(.caption2.weight(.bold)).tracking(0.8).foregroundStyle(Color.sub)
                            Spacer(minLength: 4)
                            Text(z.time).font(.system(size: 30, weight: .bold)).monospacedDigit().foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.6)
                            Text(z.name).font(.subheadline.weight(.bold)).foregroundStyle(Color.teal).lineLimit(1).minimumScaleFactor(0.8)
                            if family == .systemSmall, e.list.count > 1 {
                                Text("Then \(e.list[1].name), \(e.list[1].time)").font(.caption2).foregroundStyle(Color.sub).lineLimit(2).padding(.top, 3)
                            }
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                        if family == .systemMedium {
                            VStack(alignment: .leading, spacing: 10) {
                                ForEach(Array(e.list.dropFirst().enumerated()), id: \.offset) { _, x in
                                    HStack { Text(x.name).foregroundStyle(Color.sub).minimumScaleFactor(0.75); Spacer(minLength: 4); Text(x.time).fontWeight(.bold).foregroundStyle(Color.ink).monospacedDigit() }
                                        .font(.caption).lineLimit(1)
                                }
                            }
                            .frame(maxWidth: .infinity)
                        }
                    }
                }
            } else {
                Text("Update GN Events for new times").font(.footnote).foregroundStyle(Color.sub)
            }
        }
        .containerBackground(for: .widget) {
            LinearGradient(colors: [Color(hex: 0x16282B), Color.black], startPoint: .topLeading, endPoint: .bottomTrailing)
        }
    }
}
