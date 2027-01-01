import SwiftUI

/// Every minyan in town for the seven days gnzmanim.com publishes, the zmanim, and the shuls.
struct MinyanView: View {
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    @State private var view: Seg = Seg(rawValue: Prayer.current()) ?? .shacharit
    @State private var picked = Day.iso()
    /// Jumps from Home or the Calendar start at the top, not wherever the page was left.
    @State private var scroll = ScrollPosition(edge: .top)
    @State private var day: [Minyan]?
    @State private var dayLive = true
    @State private var zmanim: [Zman]?
    @State private var zLive = true
    @State private var next: (list: [Minyan], tomorrow: Bool) = ([], false)
    @State private var onlyMine = false
    @State private var showPast = false
    @State private var chose = false
    @State private var tick = 0

    enum Seg: String, CaseIterable { case shacharit, mincha, arvit, zmanim
        var label: String { ["shacharit": "Shacharit", "mincha": "Mincha", "arvit": "Arvit", "zmanim": "Zmanim"][rawValue]! }
    }

    var body: some View {
        TimelineView(.periodic(from: .now, by: 30)) { ctx in
            content(ctx.date)
        }
        .background(Color.bg)
        .topBar("Minyan")
        .task(id: "\(picked)|\(tick)") {
            // The saved copy at once, then the site's newest.
            let saved = Site.savedMinyanim(picked)
            if !saved.isEmpty { day = saved }
            if let z = Site.savedZmanim(picked) { zmanim = z }
            async let m = Site.minyanim(picked)
            async let z = Site.zmanim(picked)
            let (mm, zz) = await (m, z)
            day = mm.list; dayLive = mm.live
            zmanim = zz.list; zLive = zz.live
        }
        .onAppear { if next.list.isEmpty { next = Site.savedUpcoming() } }
        .task(id: tick) {
            next = await Site.upcoming()
            // Until you pick a list yourself, show the prayer the next minyan is for.
            if !chose, let k = next.list.first(where: { $0.at > Date() })?.kind, let seg = Seg(rawValue: k.rawValue), view != .zmanim { view = seg }
        }
        .onChange(of: router.zmanimRequested, initial: true) { _, on in
            if let on { view = .zmanim; picked = on; router.zmanimRequested = nil; scroll.scrollTo(edge: .top) }
        }
        .onChange(of: router.minyanRequested, initial: true) { _, on in
            if let on { picked = on; if view == .zmanim { view = .shacharit }; router.minyanRequested = nil; scroll.scrollTo(edge: .top) }
        }
    }

    @ViewBuilder private func content(_ now: Date) -> some View {
        let days = Site.days(now)
        let isToday = picked == days[0]
        let mineOn = onlyMine && !local.myShuls.isEmpty
        let hero = next.list.first { $0.at > now && (!mineOn || local.isMine($0.shul)) }
        let all = view == .arvit ? Minyan.evening(day ?? [], on: picked) : (day ?? []).filter { $0.kind.rawValue == view.rawValue }
        let rows = view == .zmanim ? [] : all.filter { !mineOn || local.isMine($0.shul) }
        let hot = isToday ? rows.first { $0.at > now } : nil

        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                DayStrip(days: days, value: $picked).padding(.bottom, 16)

                if isToday {
                    if let hero {
                        RoofCard {
                            VStack(spacing: 4) {
                                Text("NEXT MINYAN\(mineOn ? " AT YOUR SHULS" : "")\(next.tomorrow ? " · TOMORROW" : "")")
                                    .font(.caption.weight(.bold)).tracking(1.5).foregroundStyle(Color(hex: 0x2A6670))
                                let (t, ap) = hero.timeParts
                                (Text(t).font(.system(size: 46, weight: .bold)) + Text(" \(ap)").font(.system(size: 18, weight: .semibold)).foregroundColor(Color(hex: 0x2A6670)))
                                    .foregroundStyle(.black)
                                Text(hero.shul).font(.headline).foregroundStyle(.black).multilineTextAlignment(.center)
                                Text(hero.prayer + (hero.detail.isEmpty ? "" : " · \(hero.detail)")).font(.subheadline.weight(.semibold)).foregroundStyle(Color(hex: 0x2A6670))
                                Text(until(hero.at, from: now)).font(.subheadline.weight(.bold)).foregroundStyle(Color.teal)
                                    .padding(.horizontal, 14).padding(.vertical, 6).background(.black, in: .capsule).padding(.top, 8)
                            }
                        }
                    } else {
                        Text(day == nil ? "Loading…" : "No minyanim found. Pull down to try again.").font(.subheadline).foregroundStyle(Color.sub)
                            .frame(maxWidth: .infinity).padding(.vertical, 30)
                    }
                }

                Picker("Show", selection: Binding(get: { view }, set: { view = $0; chose = true })) {
                    ForEach(Seg.allCases, id: \.self) { Text($0.label).tag($0) }
                }
                .pickerStyle(.segmented)
                .padding(.top, 22)

                if view != .zmanim && !local.myShuls.isEmpty {
                    Picker("Shuls", selection: $onlyMine) {
                        Text("All shuls").tag(false)
                        Text("My shuls · \(local.myShuls.count)").tag(true)
                    }
                    .pickerStyle(.segmented)
                    .padding(.top, 12)
                }

                if view == .zmanim {
                    ZmanimList(iso: picked, list: zmanim, now: now, live: zLive).padding(.top, 16)
                } else if day == nil {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
                } else if rows.isEmpty {
                    Text((day ?? []).isEmpty ? "This day's minyanim aren't posted yet. Pull down to check again." : "No \(view.label) listed\(mineOn ? " at your shuls" : "") for this day.")
                        .font(.subheadline).foregroundStyle(Color.sub).multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.top, 40)
                } else {
                    // On today, minyanim that already happened fold away behind one button.
                    let earlier = isToday ? rows.filter { $0.at <= now }.count : 0
                    if view == .shacharit && Prayer.musaf(picked) {
                        Text("Shacharit and Musaf\(Day.weekday(picked) == 6 ? " · Shabbat" : "")")
                            .font(.footnote.weight(.semibold)).foregroundStyle(Color.teal)
                            .frame(maxWidth: .infinity).padding(.top, 12)
                    }
                    VStack(spacing: 8) {
                        if earlier > 0 {
                            Button { withAnimation(.snappy) { showPast.toggle() } } label: {
                                Label(showPast ? "Hide earlier" : "Show \(earlier) earlier", systemImage: showPast ? "chevron.up" : "chevron.down")
                                    .font(.footnote.weight(.semibold)).foregroundStyle(Color.sub)
                                    .frame(maxWidth: .infinity).padding(.vertical, 6)
                            }
                            .buttonStyle(.plain)
                        }
                        let shown = rows.filter { showPast || !isToday || $0.at > now }
                        if !shown.isEmpty {
                            VStack(spacing: 0) {
                                ForEach(Array(shown.enumerated()), id: \.offset) { i, m in
                                    MinyanRow(m: m, hot: m == hot, past: m.at <= now, showUntil: isToday, now: now)
                                        .overlay(alignment: .top) { if i > 0 && m != hot && shown[i - 1] != hot { Rectangle().fill(Color.line).frame(height: 0.5).padding(.leading, 18) } }
                                }
                            }
                            .padding(4)
                            .card()
                        }
                        if earlier == rows.count && !showPast {
                            Text("No more \(view.label) today.").font(.subheadline).foregroundStyle(Color.sub).padding(.top, 10)
                        }
                    }
                    .padding(.top, 14)
                    Text("Tap a minyan for a reminder, directions, or that shul's times.").font(.caption).foregroundStyle(Color.sub).frame(maxWidth: .infinity).padding(.top, 16)
                    if !dayLive { Text("Showing saved times. Pull down to refresh when you're online.").font(.caption).foregroundStyle(Color.sub).frame(maxWidth: .infinity).padding(.top, 4) }
                }

                Eyebrow(text: "Shuls").padding(.top, 30).padding(.bottom, 10).padding(.leading, 6)
                VStack(spacing: 0) {
                    let shuls = Schedule.places.sorted { a, b in
                        local.isMine(a.name) != local.isMine(b.name) ? local.isMine(a.name) : a.name < b.name
                    }
                    ForEach(Array(shuls.enumerated()), id: \.element.slug) { i, p in
                        NavigationLink(value: Route.shul(p.slug)) {
                            HStack {
                                VStack(alignment: .leading, spacing: 1) {
                                    (local.isMine(p.name) ? Text(Image(systemName: "star.fill")).foregroundColor(.teal) + Text(" ") : Text(""))
                                        + Text(p.name).foregroundColor(.ink)
                                    Text(p.shortAddress).font(.caption).foregroundStyle(Color.sub).lineLimit(1)
                                }
                                .font(.subheadline.weight(.semibold))
                                Spacer()
                                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.sub)
                            }
                            .padding(.horizontal, 16).padding(.vertical, 13)
                            .overlay(alignment: .top) { if i > 0 { Rectangle().fill(Color.line).frame(height: 0.5) } }
                            .contentShape(.rect)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .card(radius: 22)
            }
            .padding(16)
        }
        .scrollPosition($scroll)
        .refreshable { tick += 1 }
    }
}

/// One minyan in a list.
struct MinyanRow: View {
    let m: Minyan
    var hot = false
    var past = false
    var showUntil = true
    var now = Date()
    var showShul = true
    /// Lists that mix prayers say which one it is.
    var prayerFirst = false
    /// The menu opens from the row itself, so on iPhone it sits next to the minyan you tapped.
    @State private var asking = false
    @Environment(Local.self) private var local
    @Environment(Reminders.self) private var reminders

    var body: some View {
        Button { asking = true } label: {
            HStack(spacing: 14) {
                let (t, ap) = m.timeParts
                (Text(t).font(.system(size: 16, weight: .bold)).foregroundColor(hot ? .black : .teal)
                    + Text(" \(ap)").font(.caption2.weight(.bold)).foregroundColor(hot ? Color(hex: 0x2A6670) : .sub))
                    .frame(width: 84, alignment: .leading)
                VStack(alignment: .leading, spacing: 1) {
                    if showShul {
                        ((local.isMine(m.shul) ? Text("★ ") : Text("")) + Text(m.shul))
                            .lineLimit(1).minimumScaleFactor(0.8)
                    } else {
                        Text(m.prayer)
                    }
                    // "Then Arvit", unless the shul already gives its own Arvit time in the detail.
                    let then = showShul && !m.detail.lowercased().contains((m.evening ?? "").lowercased()) ? m.evening.map { "Then \($0)" } : nil
                    let sub = ([prayerFirst ? m.prayer : then] + [m.detail.nilIfEmpty]).compactMap { $0 }.joined(separator: " · ")
                    if !sub.isEmpty { Text(sub).font(.caption).foregroundStyle(hot ? Color(hex: 0x2A6670) : Color.sub) }
                }
                .font(.body.weight(.semibold))
                .foregroundStyle(hot ? .black : Color.ink)
                Spacer(minLength: 0)
                if reminders.isDaily(m) { Image(systemName: "repeat").font(.caption.weight(.bold)).foregroundStyle(hot ? .black : Color.teal).accessibilityLabel("Daily reminder on") }
                else if reminders.ids.contains(m.reminderId) { Image(systemName: "bell.fill").font(.caption).foregroundStyle(hot ? .black : Color.teal) }
                if !past && showUntil && m.at.timeIntervalSince(now) < 3 * 3600 { Text(until(m.at, from: now)).font(.caption.weight(.semibold)).fixedSize().foregroundStyle(hot ? Color(hex: 0x2A6670) : Color.sub) }
            }
            .padding(.horizontal, 14).padding(.vertical, 12)
            .background(hot ? Color.teal : Color.clear, in: .rect(cornerRadius: 18, style: .continuous))
            .opacity(past ? 0.4 : 1)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .confirmationDialog(showShul ? m.shul : "\(m.prayer) · \(m.time)", isPresented: $asking, titleVisibility: .visible) {
            MinyanActions(m: m, showShul: showShul)
        } message: {
            if showShul {
                Text([Schedule.place(named: m.shul)?.address, "\(m.prayer) · \(m.time)\(m.detail.isEmpty ? "" : " · \(m.detail)")"].compactMap { $0 }.joined(separator: "\n"))
            } else {
                Text(m.detail.isEmpty ? m.shul : m.detail)
            }
        }
    }
}

/// Tapping a minyan: a reminder 10 minutes before, that shul's page, directions, its website.
struct MinyanActions: View {
    let m: Minyan
    var showShul = true
    @Environment(Reminders.self) private var reminders
    @Environment(Router.self) private var router
    @Environment(\.openURL) private var openURL

    var body: some View {
        let p = Schedule.place(named: m.shul)
        if m.at > Date() {
            if reminders.isDaily(m) {
                Button("Stop the daily reminder", role: .destructive) { Task { await reminders.unfollow(m) } }
            } else {
                if reminders.ids.contains(m.reminderId) {
                    Button("Cancel the reminder", role: .destructive) { Task { await reminders.cancel(m.reminderId) } }
                } else {
                    Button("Remind me 10 min before") { Task { await Self.remind(m) } }
                }
                // Not offered for a Shabbat or Yom Tov minyan: the app never notifies then.
                if !Prayer.holy(m.at) {
                    Button("Remind me every day it meets") {
                        Task { if await reminders.follow(m) == .denied { Self.denied() } }
                    }
                }
            }
        }
        if let p, showShul { Button("All times at this shul") { router.minyan.append(Route.shul(p.slug)); router.tab = .minyan } }
        if let p { Button("Directions") { openURL(Directions.url(p.address)) } }
        if let w = p?.website, let u = URL(string: w) { Button("Shul website") { openURL(u) } }
        Button("Close", role: .cancel) {}
    }

    @MainActor static func denied() { Alerts.show("Notifications are off", "Turn them on for GN Events in Settings to get reminders.") }

    @MainActor static func remind(_ m: Minyan) async {
        let r = await Reminders.shared.remind(m.reminderId, at: m.at.addingTimeInterval(-600), title: "\(m.prayer) at \(m.time)", body: "\(m.shul) in 10 minutes")
        if r == .denied { denied() }
        if r == .past { Alerts.show("Too late for a reminder", "This minyan starts in less than 10 minutes.") }
    }
}

enum Directions {
    static func url(_ address: String) -> URL {
        URL(string: "https://maps.apple.com/?daddr=\(address.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "")")!
    }
}

/// The seven days gnzmanim.com publishes, as a row of day buttons.
struct DayStrip: View {
    let days: [String]
    @Binding var value: String
    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(Array(days.enumerated()), id: \.element) { i, iso in
                    let on = iso == value
                    let z = Schedule.zmanim(iso)
                    let sat = Day.weekday(iso) == 6
                    let tag = (z?.yomTov ?? (sat ? z?.parsha ?? "" : "")).shown
                    Button { withAnimation(.snappy) { value = iso } } label: {
                        VStack(spacing: 1) {
                            Text(i == 0 ? "Today" : sat ? "Shabbat" : Day.fmt(iso, "EEE")).font(.caption2.weight(.semibold)).foregroundStyle(on ? Color.onTeal : Color.sub)
                            Text(iso.suffix(2).hasPrefix("0") ? String(iso.suffix(1)) : String(iso.suffix(2)))
                                .font(.system(size: 20, weight: .bold)).foregroundStyle(on ? .black : Color.ink)
                            Text(tag).font(.system(size: 9.5, weight: .semibold)).foregroundStyle(on ? Color.onTeal : Color.coral).lineLimit(1).frame(height: 14).padding(.horizontal, 4)
                        }
                        .frame(width: 70).padding(.vertical, 9)
                        .background(on ? Color.teal : Color.card, in: .rect(cornerRadius: 20))
                        .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(on ? Color.teal : Color.line))
                    }
                    .buttonStyle(.plain)
                    .id(iso)
                }
            }
            .scrollTargetLayout()
        }
        // Keep the chosen day in view, also when another tab picks it (the Calendar's Minyanim).
        .scrollPosition(id: Binding(get: { Optional(value) }, set: { _ in }), anchor: .center)
        .sensoryFeedback(.selection, trigger: value)
    }
}

/// The house roof from the logo: the top edge of the next-minyan card.
struct RoofCard<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        content
            .frame(maxWidth: .infinity)
            .padding(.top, 34 + 14).padding(.bottom, 18).padding(.horizontal, 20)
            .background(Roof().fill(Color.teal))
    }

    struct Roof: Shape {
        func path(in r: CGRect) -> Path {
            let roof: CGFloat = 34, rad: CGFloat = 22
            var p = Path()
            p.move(to: CGPoint(x: 0, y: roof))
            p.addLine(to: CGPoint(x: r.width / 2, y: 0))
            p.addLine(to: CGPoint(x: r.width, y: roof))
            p.addLine(to: CGPoint(x: r.width, y: r.height - rad))
            p.addQuadCurve(to: CGPoint(x: r.width - rad, y: r.height), control: CGPoint(x: r.width, y: r.height))
            p.addLine(to: CGPoint(x: rad, y: r.height))
            p.addQuadCurve(to: CGPoint(x: 0, y: r.height - rad), control: CGPoint(x: 0, y: r.height))
            p.closeSubpath()
            return p
        }
    }
}

/// Every zman for one day. The next one is highlighted; tap any to see what it means and how it's worked out.
struct ZmanimList: View {
    let iso: String
    let list: [Zman]?
    let now: Date
    let live: Bool
    @State private var open: String?
    @Environment(Reminders.self) private var reminders

    var body: some View {
        let z = Schedule.zmanim(iso)
        if let list {
            if list.isEmpty {
                Text("No zmanim for this day.").font(.subheadline).foregroundStyle(Color.sub).frame(maxWidth: .infinity).padding(.top, 30)
            } else {
                let next = list.first { $0.at > now }
                VStack(alignment: .leading, spacing: 12) {
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(Day.fmt(iso, "EEEEMMMMd")).font(.headline).foregroundStyle(Color.ink)
                            if let s = z?.special { Text(s).font(.subheadline.weight(.semibold)).foregroundStyle(Color.coral) }
                        }
                        Spacer()
                        if let z { Text(z.hebrewHe).font(.he(17, bold: true)).foregroundStyle(Color.teal) }
                    }
                    if Day.weekday(iso) == 5, let sunset = z?.min("Shekiah") {
                        HStack {
                            Text("Shabbat candle lighting").font(.subheadline.weight(.bold))
                            Spacer()
                            Text(clock(sunset - 18)).font(.system(size: 20, weight: .bold))
                        }
                        .foregroundStyle(Color.coral)
                        .padding(.horizontal, 18).padding(.vertical, 14)
                        .background(Color(hex: 0x2A1A15), in: .rect(cornerRadius: 20))
                        .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Color(hex: 0x5A3226)))
                    }
                    VStack(spacing: 0) {
                        ForEach(Array(list.enumerated()), id: \.element.label) { i, x in
                            row(x, hot: x == next, past: x.at <= now, first: i == 0)
                        }
                    }
                    .card(radius: 22)
                    .clipShape(.rect(cornerRadius: 22, style: .continuous))
                    Text("\(live ? "Times from gnzmanim.com" : "Saved times · worked out the same way as gnzmanim.com") · tap a time to see what it means")
                        .font(.caption).foregroundStyle(Color.sub).multilineTextAlignment(.center).frame(maxWidth: .infinity)
                }
            }
        } else {
            ProgressView("Loading the zmanim…").frame(maxWidth: .infinity).padding(.top, 30)
        }
    }

    private func row(_ x: Zman, hot: Bool, past: Bool, first: Bool) -> some View {
        let isOpen = open == x.label
        let id = "zman-\(iso)-\(x.label)", on = reminders.ids.contains(id)
        return VStack(alignment: .leading, spacing: 0) {
            Button { withAnimation(.snappy) { open = isOpen ? nil : x.label } } label: {
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(x.short).font(.body.weight(.semibold)).foregroundStyle(hot ? .black : Color.ink)
                        Text(x.he).font(.he(13)).foregroundStyle(hot ? Color.onTeal : Color.sub)
                    }
                    Spacer()
                    if on { Image(systemName: "bell.fill").font(.caption).foregroundStyle(hot ? .black : Color.teal) }
                    VStack(alignment: .trailing, spacing: 2) {
                        Text(x.time).font(.system(size: 16, weight: .bold)).foregroundStyle(hot ? .black : Color.teal).monospacedDigit()
                        if hot { Text(until(x.at, from: now)).font(.caption2.weight(.bold)).foregroundStyle(Color.onTeal) }
                    }
                }
                .opacity(past && !hot ? 0.45 : 1)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityHint("Shows what this time means")
            if isOpen {
                VStack(alignment: .leading, spacing: 6) {
                    Text(x.about).font(.subheadline).foregroundStyle(hot ? .black : Color.ink)
                    // Skip it when it only says the name again.
                    if let how = x.how, how.lowercased().filter(\.isLetter) != x.label.lowercased().filter(\.isLetter) { Text("How it's worked out: \(how)").font(.caption).foregroundStyle(hot ? Color.onTeal : Color.sub) }
                    let when = x.at.addingTimeInterval(-15 * 60)
                    if on || (when > now && !Prayer.holy(when)) {
                        Button {
                            Task {
                                if on { await reminders.cancel(id) }
                                else if await reminders.remind(id, at: when, title: "\(x.short) in 15 minutes", body: "\(x.short) is at \(x.time) in Great Neck.") == .denied { MinyanActions.denied() }
                            }
                        } label: {
                            Label(on ? "Cancel the reminder" : "Remind me 15 min before", systemImage: on ? "bell.slash" : "bell")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(hot ? .black : Color.teal)
                                .padding(.horizontal, 14).frame(height: 38)
                                .background(hot ? Color.black.opacity(0.12) : Color.teal.opacity(0.14), in: .capsule)
                        }
                        .buttonStyle(.plain).padding(.top, 4)
                    }
                }
                .padding(.top, 10)
                .transition(.opacity)
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 12)
        .background(hot ? Color.teal : .clear)
        .overlay(alignment: .top) { if !first { Rectangle().fill(Color.line).frame(height: 0.5) } }
    }
}
