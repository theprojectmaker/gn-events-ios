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
                // The saved times first, so the page doesn't jump when the fresh ones arrive.
                .onAppear { if day.isEmpty { day = Site.savedUpcoming().list } }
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
            candles(now, z, nowMin)
            minyan(now)
            if !Prayer.holy(now) {
                PrayersCard(now: now)
                QuickRow(now: now)
            }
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
        let left = day.filter { $0.at > now }
        let mine = left.filter { local.isMine($0.shul) }
        let list = mine.isEmpty ? left : mine
        if let next = list.first {
            let tomorrow = Day.iso(next.at) != Day.iso(now)
            let (time, ap) = next.timeParts
            VStack(alignment: .leading, spacing: 0) {
                VStack(alignment: .leading, spacing: 0) {
                    HStack {
                        Eyebrow(text: mine.isEmpty ? "Next minyan" : "Next at your shul\(local.myShuls.count > 1 ? "s" : "")", color: .teal)
                        Spacer()
                        Text(tomorrow ? "Tomorrow" : until(next.at, from: now))
                            .font(.footnote.weight(.bold)).foregroundStyle(Color.teal)
                            .contentTransition(.numericText())
                            .padding(.horizontal, 10).padding(.vertical, 5)
                            .background(Color.teal.opacity(0.14), in: .capsule)
                    }
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text(time).font(.system(size: 54, weight: .bold)).monospacedDigit()
                        Text(ap).font(.title3.weight(.bold)).foregroundStyle(Color.sub)
                        Spacer(minLength: 8)
                        Text(next.prayer).font(.title3.weight(.bold)).foregroundStyle(Color.teal).lineLimit(1).minimumScaleFactor(0.7)
                    }
                    .foregroundStyle(Color.ink)
                    .padding(.top, 4)
                    Text(next.shul).font(.headline).foregroundStyle(Color.ink).lineLimit(2)
                    let sub = [next.detail.nilIfEmpty, Schedule.place(named: next.shul)?.shortAddress].compactMap { $0 }.joined(separator: " · ")
                    if !sub.isEmpty { Text(sub).font(.footnote).foregroundStyle(Color.sub).lineLimit(1).padding(.top, 2) }
                    NextActions(m: next, now: now).padding(.top, 14)
                }
                .padding(18)

                // What comes after it, so missing one is no problem.
                let after = list.dropFirst().prefix(2)
                if !after.isEmpty {
                    VStack(spacing: 0) {
                        ForEach(Array(after.enumerated()), id: \.offset) { _, m in
                            Rectangle().fill(Color.teal.opacity(0.1)).frame(height: 1).padding(.horizontal, 14)
                            MinyanRow(m: m, now: now, prayerFirst: m.prayer != next.prayer)
                        }
                    }
                    .padding(.horizontal, 4)
                }
                Button { router.minyanRequested = Day.iso(next.at); router.tab = .minyan } label: {
                    HStack(spacing: 4) {
                        Text("All minyanim")
                        Image(systemName: "chevron.right").font(.caption.weight(.bold))
                    }
                    .font(.subheadline.weight(.semibold)).foregroundStyle(Color.teal)
                    .frame(maxWidth: .infinity).frame(height: 46)
                    .background(Color.teal.opacity(0.07))
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
            }
            .background(LinearGradient(colors: [Color(hex: 0x1D3A3F), Color.card], startPoint: .topLeading, endPoint: .bottomTrailing))
            .clipShape(.rect(cornerRadius: 26, style: .continuous))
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
                        Image(systemName: z.2).font(.footnote.weight(.semibold)).frame(height: 18)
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

/// Under the next minyan: a reminder for it, and the way there.
struct NextActions: View {
    let m: Minyan
    let now: Date
    @Environment(Reminders.self) private var reminders
    @Environment(\.openURL) private var openURL

    var body: some View {
        let on = reminders.ids.contains(m.reminderId) || reminders.isDaily(m)
        HStack(spacing: 8) {
            if on || m.at.timeIntervalSince(now) > 11 * 60 {
                pill(on ? "Reminder on" : "Remind me", on ? "bell.fill" : "bell", filled: on) {
                    Task {
                        if reminders.isDaily(m) { Alerts.show("This is a daily reminder", "Tap this minyan in the Minyan tab, or open Settings, to stop it.") }
                        else if on { await reminders.cancel(m.reminderId) }
                        else { await MinyanActions.remind(m) }
                    }
                }
                .sensoryFeedback(.success, trigger: on)
            }
            if let p = Schedule.place(named: m.shul) {
                pill("Directions", "location.fill", filled: false) { openURL(Directions.url(p.address)) }
            }
        }
    }

    private func pill(_ text: String, _ icon: String, filled: Bool, _ tap: @escaping () -> Void) -> some View {
        Button(action: tap) {
            Label(text, systemImage: icon).font(.subheadline.weight(.semibold))
                .foregroundStyle(filled ? .black : Color.teal)
                .frame(maxWidth: .infinity).frame(height: 42)
                .background(filled ? Color.teal : Color.teal.opacity(0.14), in: .capsule)
        }
        .buttonStyle(.plain)
    }
}

/// One tap to what you daven now, and to bentching.
struct QuickRow: View {
    let now: Date
    @Environment(Router.self) private var router

    var body: some View {
        let id = Prayer.current(now)
        HStack(spacing: 8) {
            tile(id, "Daven now", hot: true)
            tile("bentching", "After a meal", hot: false)
        }
    }

    private func tile(_ id: String, _ top: String, hot: Bool) -> some View {
        let name = serviceName(id, "", fallback: ["shacharit": "Shacharit", "mincha": "Mincha", "bentching": "Birkat Hamazon"][id] ?? id)
        return Button { router.siddurRequested = id; router.tab = .siddur } label: {
            VStack(alignment: .leading, spacing: 2) {
                HStack {
                    Text(top).font(.caption.weight(.semibold)).foregroundStyle(hot ? Color.onTeal : Color.sub)
                    Spacer()
                    Image(systemName: "book.fill").font(.caption).foregroundStyle(hot ? Color.onTeal : Color.teal)
                }
                Text(name.he).font(.he(22, bold: true)).foregroundStyle(hot ? .black : Color.ink).lineLimit(1).minimumScaleFactor(0.7)
                Text(name.en).font(.footnote.weight(.semibold)).foregroundStyle(hot ? Color.onTeal : Color.sub)
            }
            .padding(.horizontal, 14).padding(.vertical, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(hot ? Color.teal : Color.card, in: .rect(cornerRadius: 20, style: .continuous))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(top): \(name.en)")
    }
}

/// Today's Mishnah, one tap from Home.
struct MishnahCard: View {
    @Environment(Router.self) private var router
    @State private var m: DailyMishnah?

    var body: some View {
        VStack {
            if let m {
                Button { router.siddurRequested = "mishnah"; router.tab = .siddur } label: {
                    HStack(spacing: 14) {
                        Image(systemName: "book.pages").font(.title3).foregroundStyle(Color.teal)
                            .frame(width: 44, height: 44).background(Color.teal.opacity(0.14), in: .circle)
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Mishnah of the day · \(m.title)").font(.subheadline.weight(.bold)).foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.8)
                            Text(m.preview(90)).font(.footnote).foregroundStyle(Color.sub).lineLimit(2).multilineTextAlignment(.leading)
                        }
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.sub)
                    }
                    .padding(14).card().contentShape(.rect)
                }
                .buttonStyle(.plain)
                .padding(.bottom, 30)
            }
        }
        .task(id: Day.iso()) { m = await DailyMishnah.load() }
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
