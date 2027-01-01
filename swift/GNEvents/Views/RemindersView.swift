import SwiftUI
import UserNotifications

/// Every reminder in one place: the prayers, candle lighting, and the minyanim you go to.
struct RemindersView: View {
    @Environment(Local.self) private var local
    @Environment(\.openURL) private var openURL
    @Environment(\.scenePhase) private var phase
    @State private var blocked = false

    var body: some View {
        @Bindable var local = local
        Form {
            if blocked {
                Section {
                    Button { openURL(URL(string: UIApplication.openNotificationSettingsURLString)!) } label: {
                        Label {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Notifications are off").font(.headline).foregroundStyle(Color.ink)
                                Text("Tap to turn them on in iPhone Settings.").font(.footnote).foregroundStyle(Color.sub)
                            }
                        } icon: { Image(systemName: "bell.slash.fill").foregroundStyle(Color.coral) }
                    }
                }
            }

            TodayTicks()

            Section {
                ForEach(Davening.allCases) { PlanRow(prayer: $0) }
            } header: { Text("Remind me") } footer: {
                Text("Times follow the zmanim for Great Neck each day. Never on Shabbat or Yom Tov.")
            }

            if local.prayersOn > 0 {
                Section {
                    Toggle("Last call", isOn: Binding(get: { local.lastCall }, set: { local.lastCall = $0; rebook() }))
                    if local.plan(.shema).on {
                        Picker("Latest Shema", selection: Binding(get: { local.shemaMA }, set: { local.shemaMA = $0; rebook() })) {
                            Text("Gra").tag(false)
                            Text("Magen Avraham").tag(true)
                        }
                    }
                } footer: {
                    Text("Last call is a second reminder \(Reminders.lastCallMinutes) minutes before the time ends. Tap \"I said it\" on Home, or hold down its reminder and tap \"I said it\", and it won't come.")
                }
            }

            Section {
                Toggle("Candle lighting", isOn: Binding(get: { local.candles }, set: { on in Task {
                    let ok = await Reminders.shared.setCandles(on)
                    if on && !ok { blocked = true }
                } }))
            } footer: { Text("30 minutes before lighting on Fridays, and at sunset on each night of Chanukah.") }

            Section {
                ForEach(local.follows) { f in
                    HStack {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(f.shul)
                            Text("\(f.kind.capitalized) · around \(clock(f.minutes))").font(.footnote).foregroundStyle(Color.sub)
                        }
                        Spacer()
                        Button("Stop", role: .destructive) { Task { await Reminders.shared.unfollow(f) } }.buttonStyle(.borderless)
                    }
                }
                if local.follows.isEmpty { Text("None yet").foregroundStyle(Color.sub) }
            } header: { Text("Your minyanim") } footer: {
                Text(local.follows.isEmpty ? "In the Minyan tab, tap a minyan and choose \"Remind me every day it meets\"." : "10 minutes before, at that day's time.")
            }
        }
        .navigationTitle("Reminders")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: phase) { blocked = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus == .denied }
    }

    private func rebook() { Task { await Reminders.shared.rebook() } }
}

/// One prayer: on or off, when to be reminded, and the next time it will come.
private struct PlanRow: View {
    let prayer: Davening
    @Environment(Local.self) private var local

    var body: some View {
        let plan = local.plan(prayer)
        Toggle(isOn: Binding(get: { plan.on }, set: { on in change { $0.on = on } })) {
            VStack(alignment: .leading, spacing: 1) {
                Text(prayer.name)
                if plan.on, let n = next(plan) { Text("Next: \(n)").font(.footnote).foregroundStyle(Color.sub) }
            }
        }
        if plan.on {
            Picker("Remind me", selection: Binding(get: { choice(plan) }, set: { pick($0) })) {
                Text(startLabel).tag("start")
                ForEach([60, 45, 30], id: \.self) { m in Text("\(m == 60 ? "1 hour" : "\(m) min") before \(endLabel)").tag("before\(m)") }
                Text("At a time I pick").tag("clock")
            }
            .foregroundStyle(Color.sub)
            if plan.how == "clock" {
                DatePicker("Time", selection: Binding(get: { Day.at(Day.iso(), minutes: plan.minutes) }, set: { d in change { $0.minutes = Follow.minutes(d) } }), displayedComponents: .hourAndMinute)
                    .foregroundStyle(Color.sub)
            }
        }
    }

    private var startLabel: String {
        switch prayer {
        case .shacharit: "At sunrise"
        case .shema, .mincha: "When its time starts"
        case .arvit: "At nightfall"
        }
    }
    private var endLabel: String {
        switch prayer {
        case .mincha: "sunset"
        case .arvit: "midnight"
        default: "the end"
        }
    }

    private func choice(_ p: PrayerPlan) -> String { p.how == "before" ? "before\(p.minutes)" : p.how }

    private func pick(_ c: String) {
        change { p in
            if c == "clock" { p.minutes = nextDate(p).map(Follow.minutes) ?? 480; p.how = "clock" }
            else if c == "start" { p.how = "start" }
            else { p.how = "before"; p.minutes = Int(c.dropFirst(6)) ?? 30 }
        }
    }

    private func change(_ edit: (inout PrayerPlan) -> Void) {
        var p = local.plan(prayer)
        edit(&p)
        local.plans[prayer.rawValue] = p // at once, so the switch doesn't bounce
        Task {
            if !(await Reminders.shared.setPlan(prayer, p)) { MinyanActions.denied() }
        }
    }

    private func nextDate(_ p: PrayerPlan) -> Date? {
        (0..<5).lazy.compactMap { i -> Date? in
            let iso = Day.add(Day.iso(), i)
            guard !local.didPray(prayer, iso), let w = prayer.window(iso, magenAvraham: local.shemaMA) else { return nil }
            let d = p.date(w, on: iso)
            return d > Date() ? d : nil
        }.first
    }

    private func next(_ p: PrayerPlan) -> String? {
        nextDate(p).map { d in
            let iso = Day.iso(d), today = Day.iso()
            return "\(iso == today ? "today" : iso == Day.add(today, 1) ? "tomorrow" : Day.fmt(iso, "EEEE")), \(clock(Follow.minutes(d)))"
        }
    }
}

/// Today's prayers with a tick for what's said: tap to change one.
private struct TodayTicks: View {
    @Environment(Local.self) private var local

    var body: some View {
        let now = Date(), iso = Day.iso(now)
        let list = Davening.allCases.compactMap { p in p.window(iso, magenAvraham: local.shemaMA).map { (p, $0) } }
        if !Prayer.holy(now), !list.isEmpty {
            Section {
                ForEach(list, id: \.0) { p, w in
                    let done = local.didPray(p, iso), over = w.end <= now
                    Button { Task { await Reminders.shared.setPrayed(p, iso, !done) } } label: {
                        HStack(spacing: 12) {
                            Image(systemName: done ? "checkmark.circle.fill" : "circle").font(.title3).foregroundStyle(done ? Color.teal : Color.sub).accessibilityHidden(true)
                            SideBySide {
                                Text(p.name).foregroundStyle(Color.ink)
                                Spacer(minLength: 0)
                                Text(done ? "Said" : over ? "Ended \(at(w.end))" : w.start > now ? "From \(at(w.start))" : "Until \(at(w.end))").foregroundStyle(Color.sub)
                            }
                        }
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .disabled(!done && w.start > now) // not before its time: ticking it off also stops its reminder
                    .accessibilityHint(done ? "Marks it as not said" : "Marks it as said")
                }
            } header: { Text("Today") }
        }
    }

    private func at(_ d: Date) -> String { clock(Follow.minutes(d)) }
}
