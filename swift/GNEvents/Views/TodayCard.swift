import SwiftUI

/// The top of Home: the day, the next minyan in big type, candle lighting when it applies,
/// and the zmanim people actually look up, with the next one picked out.
struct TodayCard: View {
    @Environment(Store.self) private var store
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    @State private var day: [Minyan] = []

    var body: some View {
        TimelineView(.periodic(from: .now, by: 30)) { ctx in
            content(ctx.date)
                // Reload when the day changes, or when the last minyan in the list has passed.
                .task(id: "\(Day.iso(ctx.date))|\(day.contains { $0.at > ctx.date })") {
                    // Keep trying while nothing is loaded yet (no network at launch, times not fetched yet).
                    while !Task.isCancelled {
                        let list = await Site.upcoming().list
                        if !list.isEmpty || day.isEmpty { day = list }
                        if list.contains(where: { $0.at > Date() }) { break }
                        try? await Task.sleep(for: .seconds(45))
                    }
                }
        }
    }

    @ViewBuilder private func content(_ now: Date) -> some View {
        let iso = Day.iso(now)
        let z = Schedule.zmanim(iso)
        let nowMin = Day.cal.component(.hour, from: now) * 60 + Day.cal.component(.minute, from: now)
        // After nightfall today's times are all over, so the zmanim show tomorrow's.
        let late = z?.min("Tzet Hakokhavim").map { nowMin >= $0 } ?? false

        VStack(alignment: .leading, spacing: 22) {
            header(now, z, late: late)
            minyan(now)
            candles(now, z, nowMin)
            if let tz = late ? Schedule.zmanim(Day.add(iso, 1)) : z {
                zmanim(tz, late: late, nowMin: nowMin, iso: iso)
            }
        }
    }

    // MARK: Day

    private func header(_ now: Date, _ z: DayZmanim?, late: Bool) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            if let hello { Text(hello).font(.subheadline.weight(.semibold)).foregroundStyle(Color.teal) }
            Text(Day.fmt(now, "EEEEMMMMd")).font(.display(24)).foregroundStyle(Color.ink)
            HStack(spacing: 8) {
                // The Jewish day starts at nightfall, so the evening already has tomorrow's date.
                if late, let t = Schedule.zmanim(Day.add(Day.iso(now), 1)) {
                    Text(t.hebrewHe).font(.he(17)).foregroundStyle(Color.sub)
                    Text("from nightfall").font(.caption.weight(.semibold)).foregroundStyle(Color.sub.opacity(0.8))
                } else if let z {
                    Text(z.hebrewHe).font(.he(17)).foregroundStyle(Color.sub)
                }
            }
            if let s = z?.special {
                Text(s).font(.subheadline.weight(.bold)).foregroundStyle(.black)
                    .padding(.horizontal, 12).padding(.vertical, 6)
                    .background(Color.coral, in: .capsule)
                    .padding(.top, 8)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var hello: String? {
        guard let a = store.account else { return nil }
        let h = Calendar.current.component(.hour, from: Date())
        return "Good \(h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"), \(a.firstName)"
    }

    // MARK: Next minyan

    @ViewBuilder private func minyan(_ now: Date) -> some View {
        // With starred shuls, the next minyan at one of them (if there is one left); otherwise any.
        let mine = local.myShuls.isEmpty ? nil : day.first { $0.at > now && local.isMine($0.shul) }
        if let next = mine ?? day.first(where: { $0.at > now }) {
            let tomorrow = Day.iso(next.at) != Day.iso(now)
            let parts = next.time.split(separator: " ")
            Button { router.tab = .minyan } label: {
                VStack(alignment: .leading, spacing: 0) {
                    HStack {
                        Eyebrow(text: mine != nil ? "Next at your shul" : "Next minyan", color: .teal)
                        Spacer()
                        Text(tomorrow ? "Tomorrow" : until(next.at, from: now))
                            .font(.footnote.weight(.bold)).foregroundStyle(Color.teal)
                            .padding(.horizontal, 10).padding(.vertical, 5)
                            .background(Color.teal.opacity(0.14), in: .capsule)
                    }
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text(parts.first.map(String.init) ?? next.time)
                            .font(.system(size: 54, weight: .bold)).monospacedDigit()
                        if parts.count > 1 { Text(String(parts[1])).font(.title3.weight(.bold)).foregroundStyle(Color.sub) }
                    }
                    .foregroundStyle(Color.ink)
                    .padding(.top, 6)
                    Text(next.prayer).font(.title3.weight(.bold)).foregroundStyle(Color.teal)
                    HStack(spacing: 6) {
                        Text(next.shul).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink).lineLimit(2)
                        Spacer(minLength: 8)
                        Text("All minyanim").font(.footnote.weight(.semibold)).foregroundStyle(Color.sub)
                        Image(systemName: "chevron.right").font(.caption.weight(.bold)).foregroundStyle(Color.sub)
                    }
                    .padding(.top, 4)
                    if !next.detail.isEmpty {
                        Text(next.detail).font(.footnote).foregroundStyle(Color.sub).lineLimit(1).padding(.top, 2)
                    }
                }
                .padding(20)
                .background(
                    LinearGradient(colors: [Color(hex: 0x1D3A3F), Color.card], startPoint: .topLeading, endPoint: .bottomTrailing),
                    in: .rect(cornerRadius: 26, style: .continuous))
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
        }
    }

    // MARK: Candles

    @ViewBuilder private func candles(_ now: Date, _ z: DayZmanim?, _ nowMin: Int) -> some View {
        let iso = Day.iso(now)
        let tonight = Schedule.zmanim(Day.add(iso, 1))?.chanukah ?? 0
        if let sunset = z?.min("Shekiah") {
            if Day.weekday(iso) == 5 {
                banner("flame.fill", "Candle lighting", clock(sunset - 18))
            } else if tonight > 0 {
                banner("flame.fill", "\(nowMin < sunset ? "Tonight" : "Now"): light \(tonight) candle\(tonight > 1 ? "s" : "")", clock(sunset))
            }
        }
    }

    private func banner(_ icon: String, _ label: String, _ time: String) -> some View {
        HStack(spacing: 10) {
            Image(systemName: icon)
            Text(label).font(.subheadline.weight(.bold))
            Spacer()
            Text(time).font(.system(size: 20, weight: .bold)).monospacedDigit()
        }
        .foregroundStyle(.black)
        .padding(.horizontal, 18).padding(.vertical, 14)
        .background(Color.teal, in: .rect(cornerRadius: 20, style: .continuous))
    }

    // MARK: Zmanim

    private func zmanim(_ tz: DayZmanim, late: Bool, nowMin: Int, iso: String) -> some View {
        let keys = [("Sunrise", "Sunrise", "sunrise"), ("Shema", "Latest Shema (Gra)", "book"),
                    ("Sunset", "Shekiah", "sunset"), ("Nightfall", "Tzet Hakokhavim", "moon.stars")]
        let shown = keys.compactMap { k in tz.min(k.1).map { (k.0, $0, k.2) } }
        // The next one still ahead today; tomorrow's list has none picked out.
        let nextIdx = late ? nil : shown.firstIndex { $0.1 > nowMin }
        return VStack(alignment: .leading, spacing: 10) {
            SectionHeader(title: late ? "Tomorrow's zmanim" : "Zmanim", action: "All \(tz.times.count)") {
                router.zmanimRequested = late ? Day.add(iso, 1) : iso
                router.tab = .minyan
            }
            HStack(spacing: 8) {
                ForEach(Array(shown.enumerated()), id: \.offset) { i, z in
                    let hot = i == nextIdx
                    let past = !late && z.1 <= nowMin
                    VStack(alignment: .leading, spacing: 6) {
                        Image(systemName: z.2).font(.footnote.weight(.semibold))
                            .foregroundStyle(hot ? .black : Color.teal)
                        Text(z.0).font(.caption.weight(.semibold))
                            .foregroundStyle(hot ? .black.opacity(0.7) : Color.sub)
                        Text(clock(z.1).replacingOccurrences(of: " AM", with: "").replacingOccurrences(of: " PM", with: ""))
                            .font(.system(size: 19, weight: .bold)).monospacedDigit()
                            .foregroundStyle(hot ? .black : Color.ink)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 12).padding(.vertical, 12)
                    .background(hot ? Color.teal : Color.card, in: .rect(cornerRadius: 18, style: .continuous))
                    .opacity(past ? 0.45 : 1)
                }
            }
        }
    }
}

/// A group title with an optional link on the right, used down the Home page.
struct SectionHeader: View {
    let title: String
    var action: String? = nil
    var tap: () -> Void = {}
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).font(.title3.weight(.bold)).foregroundStyle(Color.ink)
            Spacer()
            if let action {
                Button(action: tap) {
                    HStack(spacing: 3) {
                        Text(action)
                        Image(systemName: "chevron.right").font(.caption.weight(.bold))
                    }
                }
                .font(.subheadline.weight(.semibold)).foregroundStyle(Color.teal)
            }
        }
    }
}
