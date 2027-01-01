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

        VStack(alignment: .leading, spacing: 16) {
            header(now, z, late: late)
            candles(now, z, nowMin)
            minyan(now)
            if !Prayer.holy(now) { PrayerNow(now: now) }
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
            SideBySide {
                // The Jewish day starts at nightfall, so the evening already has tomorrow's date.
                if late, let t = Schedule.zmanim(Day.add(Day.iso(now), 1)) {
                    Text(t.hebrewHe).font(.he(17)).foregroundStyle(Color.sub)
                    Text("from nightfall").font(.caption.weight(.semibold)).foregroundStyle(Color.sub)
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
                    VStack(alignment: .leading, spacing: 0) {
                        SideBySide {
                            Text(mine.isEmpty ? "Next minyan" : "Next at your shul\(local.myShuls.count > 1 ? "s" : "")")
                                .font(.subheadline.weight(.semibold)).foregroundStyle(Color.sub)
                            Spacer(minLength: 0)
                            Text(tomorrow ? "Tomorrow" : until(next.at, from: now))
                                .font(.subheadline.weight(.bold)).foregroundStyle(Color.teal).contentTransition(.numericText())
                        }
                        SideBySide(align: .firstTextBaseline, spacing: 6) {
                            HStack(alignment: .firstTextBaseline, spacing: 6) {
                                Text(time).bigNumber(50)
                                Text(ap).font(.title3.weight(.bold)).foregroundStyle(Color.sub)
                            }
                            Spacer(minLength: 0)
                            Text(next.prayer).font(.title3.weight(.bold)).foregroundStyle(Color.teal)
                        }
                        .foregroundStyle(Color.ink)
                        Text(next.shul).font(.headline).foregroundStyle(Color.ink)
                        if !next.detail.isEmpty { Text(next.detail).font(.subheadline).foregroundStyle(Color.sub).padding(.top, 2) }
                    }
                    .accessibilityElement(children: .combine)
                    NextActions(m: next, now: now).padding(.top, 14)
                }
                .padding(18)
                Rectangle().fill(Color.line).frame(height: 1)
                LinkRow(title: "All minyanim") { router.minyanRequested = Day.iso(next.at); router.tab = .minyan }
            }
            .card(radius: 24)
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
        SideBySide(spacing: 10) {
            Image(systemName: icon).accessibilityHidden(true)
            Text(label).font(.headline)
            Spacer(minLength: 0)
            Text(time).font(.display(20)).monospacedDigit()
        }
        .foregroundStyle(.black)
        .padding(.horizontal, 18).padding(.vertical, 14)
        .background(Color.teal, in: .rect(cornerRadius: 20, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    // MARK: Zmanim

    /// One line: the next of the zmanim people look up, and the way to all of them.
    @ViewBuilder private func zmanim(_ tz: DayZmanim, late: Bool, nowMin: Int, iso: String) -> some View {
        let keys = [("Sunrise", "Sunrise"), ("Latest Shema", "Latest Shema (Gra)"), ("Sunset", "Shekiah"), ("Nightfall", "Tzet Hakokhavim")]
        let list = keys.compactMap { k in tz.min(k.1).map { (k.0, $0) } }
        if let next = list.first(where: { late || $0.1 > nowMin }) {
            LinkRow(title: "\(next.0)\(late ? " tomorrow" : "")", value: clock(next.1), hint: "Opens all zmanim") {
                router.zmanimRequested = late ? Day.add(iso, 1) : iso
                router.tab = .minyan
            }
            .card()
        }
    }
}

/// A plain row that leads somewhere.
struct LinkRow: View {
    let title: String
    var value: String? = nil
    var hint = ""
    let tap: () -> Void
    var body: some View {
        Button(action: tap) {
            HStack(spacing: 8) {
                SideBySide {
                    Text(title).font(.body.weight(.semibold)).foregroundStyle(Color.ink)
                    Spacer(minLength: 0)
                    if let value { Text(value).font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Color.teal) }
                }
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.sub).accessibilityHidden(true)
            }
            .padding(.horizontal, 18).padding(.vertical, 12).frame(minHeight: 50)
            .contentShape(.rect)
        }
        .buttonStyle(.plain).accessibilityHint(hint)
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
        SideBySide {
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
                .padding(.horizontal, 10).padding(.vertical, 8).frame(maxWidth: .infinity, minHeight: 46)
                .background(filled ? Color.teal : Color.teal.opacity(0.14), in: .capsule)
        }
        .buttonStyle(.plain)
    }
}

/// What there is to say now (or next): by when, the Siddur, and a tick when it's said.
/// The whole day's list is on the Reminders page.
struct PrayerNow: View {
    let now: Date
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router

    var body: some View {
        let iso = Day.iso(now)
        let list = Davening.allCases.compactMap { p in p.window(iso, magenAvraham: local.shemaMA).map { (p, $0) } }
        if let (p, w) = list.first(where: { !local.didPray($0.0, iso) && $0.1.end > now }) {
            let open = w.start <= now
            VStack(alignment: .leading, spacing: 14) {
                SideBySide {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(p.name).font(.title2.weight(.bold)).foregroundStyle(Color.ink)
                        Text(open ? "Until \(clock(Follow.minutes(w.end)))" : "From \(clock(Follow.minutes(w.start)))").font(.subheadline).foregroundStyle(Color.sub)
                    }
                    .accessibilityElement(children: .combine)
                    Spacer(minLength: 0)
                    reminders
                }
                SideBySide {
                    button("Open Siddur", "book.fill", filled: true) { router.siddurRequested = p.siddur; router.tab = .siddur }
                    // Not before its time: ticking it off also stops its reminder.
                    if open { button("I said it", "checkmark", filled: false) { Task { await Reminders.shared.setPrayed(p, iso, true) } } }
                }
            }
            .padding(18)
            .card(radius: 24)
            .sensoryFeedback(.success, trigger: p)
        } else if !list.isEmpty {
            LinkRow(title: "Today's prayers", value: "Finished") { router.reminders = true }.card()
        }
    }

    private var reminders: some View {
        let on = local.prayersOn > 0
        return Button {
            if on { router.reminders = true } else { Task { _ = await Reminders.shared.turnOnPrayers(); router.reminders = true } }
        } label: {
            Label(on ? "Reminders" : "Remind me", systemImage: on ? "bell.fill" : "bell").font(.subheadline.weight(.semibold)).foregroundStyle(Color.teal)
                .frame(minHeight: 44).contentShape(.rect)
        }
        .buttonStyle(.plain)
    }

    private func button(_ text: String, _ icon: String, filled: Bool, _ tap: @escaping () -> Void) -> some View {
        Button(action: tap) {
            Label(text, systemImage: icon).font(.subheadline.weight(.semibold)).foregroundStyle(filled ? .black : Color.teal)
                .padding(.horizontal, 10).padding(.vertical, 8).frame(maxWidth: .infinity, minHeight: 46)
                .background(filled ? Color.teal : Color.teal.opacity(0.14), in: .capsule)
        }
        .buttonStyle(.plain)
    }
}

/// A group title with an optional link on the right, used down the Home page.
struct SectionHeader: View {
    let title: String
    var action: String? = nil
    var tap: () -> Void = {}
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).font(.title3.weight(.bold)).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
            Spacer()
            if let action {
                Button(action: tap) {
                    HStack(spacing: 3) {
                        Text(action)
                        Image(systemName: "chevron.right").font(.caption.weight(.bold))
                    }
                }
                .font(.subheadline.weight(.semibold)).foregroundStyle(Color.teal)
                .frame(minHeight: 44)
            }
        }
    }
}
