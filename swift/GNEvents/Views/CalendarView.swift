import SwiftUI

/// A month of chapter life: holidays, candle lighting and posters on each day.
struct CalendarView: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    @State private var month = Day.cal.date(from: Day.cal.dateComponents([.year, .month], from: Date()))!
    @State private var picked = Day.iso()

    private var byDay: Set<String> {
        var s = Set<String>()
        for p in store.live {
            guard let d = p.date else { continue }
            let last = (p.endDate ?? d) > d ? p.endDate! : d
            var cur = d
            while cur <= last { s.insert(cur); cur = Day.add(cur, 1) }
        }
        return s
    }

    private var cells: [String?] {
        let lead = Day.cal.component(.weekday, from: month) - 1
        let count = Day.cal.range(of: .day, in: .month, for: month)!.count
        var out: [String?] = Array(repeating: nil, count: lead)
        out += (0..<count).map { Day.iso(Day.cal.date(byAdding: .day, value: $0, to: month)!) }
        while out.count % 7 != 0 { out.append(nil) }
        return out
    }

    var body: some View {
        let today = Day.iso(), marked = byDay
        let z = Schedule.zmanim(picked)
        let holiday = Schedule.holiday(picked)
        let candle = z?.times.first { $0.label == "Candle Lighting" }
        let ends = Day.weekday(picked) == 6 ? z?.times.first { $0.label.hasPrefix("Tzet Lekhumra") } : nil
        let dayPosts = store.live.filter { $0.occurs(on: picked) }

        ScrollViewReader { proxy in
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Color.clear.frame(height: 0).id("top")
                HStack {
                    Button { shift(-1) } label: { Image(systemName: "chevron.left") }.buttonStyle(.bordered).buttonBorderShape(.circle)
                        .accessibilityLabel("Previous month")
                    Spacer()
                    Text(Day.fmt(month, "MMMMyyyy")).font(.display(22)).foregroundStyle(Color.ink).multilineTextAlignment(.center).contentTransition(.numericText())
                    Spacer()
                    Button { shift(1) } label: { Image(systemName: "chevron.right") }.buttonStyle(.bordered).buttonBorderShape(.circle)
                        .accessibilityLabel("Next month")
                }
                .padding(.bottom, 12)

                // One row per week, always 7 equal cells.
                Grid(horizontalSpacing: 0, verticalSpacing: 2) {
                    GridRow {
                        ForEach(Array(["S", "M", "T", "W", "T", "F", "S"].enumerated()), id: \.offset) { _, d in
                            Text(d).font(.caption.weight(.semibold)).foregroundStyle(Color.sub).frame(maxWidth: .infinity).padding(.vertical, 8)
                        }
                    }
                    ForEach(0..<(cells.count / 7), id: \.self) { w in
                        GridRow {
                            ForEach(0..<7, id: \.self) { j in
                                if let iso = cells[w * 7 + j] { cell(iso, today: today, marked: marked.contains(iso)) } else { Color.clear.frame(height: 1) }
                            }
                        }
                    }
                }
                .dynamicTypeSize(...DynamicTypeSize.xxLarge) // seven to a row
                .padding(8)
                .card(radius: 26)
                .gesture(DragGesture(minimumDistance: 30).onEnded { v in
                    if abs(v.translation.width) > abs(v.translation.height) { shift(v.translation.width < 0 ? 1 : -1) }
                })

                SideBySide(spacing: 18) {
                    legend(AnyView(Circle().fill(Color.coral).frame(width: 6, height: 6)), "Holiday")
                    legend(AnyView(Text("4:09").font(.display(10)).foregroundStyle(Color.teal)), "Candle lighting")
                    legend(AnyView(Circle().fill(Color.teal).frame(width: 6, height: 6)), "Post")
                }
                .frame(maxWidth: .infinity)
                .padding(.top, 12)

                VStack(alignment: .leading, spacing: 4) {
                    Text(Day.fmt(picked, "EEEEMMMMd")).font(.display(26)).foregroundStyle(Color.ink)
                    if let z {
                        HStack(spacing: 8) {
                            Text(z.hebrewHe).font(.he(17)).foregroundStyle(Color.sub)
                            Text("·").foregroundStyle(Color.sub)
                            Text(z.hebrew.shown).font(.subheadline).foregroundStyle(Color.sub)
                        }
                    }
                }
                .padding(.top, 28)

                if let z {
                    let tags: [String] = [holiday, (z.chanukah ?? 0) > 0 && holiday?.hasPrefix("Chanukah") != true ? "Chanukah \(z.chanukah!)" : nil,
                                          z.parsha.map { "Parashat \($0)" }].compactMap { $0?.shown }
                    if !tags.isEmpty {
                        FlowLayout(spacing: 8) {
                            ForEach(tags, id: \.self) { t in
                                Text(t).font(.subheadline.weight(.bold)).foregroundStyle(t.hasPrefix("Parashat") ? Color.ink : .black)
                                    .padding(.horizontal, 12).padding(.vertical, 6)
                                    .background(t.hasPrefix("Parashat") ? Color.card : Color.coral, in: .capsule)
                            }
                        }
                        .padding(.top, 12)
                    }

                    // The times for that day, and a way into its minyanim while gnzmanim.com has them.
                    let rows: [(String, String, Int?)] = [
                        ("sunrise", "Sunrise", z.min("Sunrise")),
                        ("sunset", "Sunset", z.min("Shekiah")),
                        ("flame.fill", "Shabbat starts", candle?.min),
                        ("moon.stars", ends != nil ? "Shabbat ends" : "Nightfall", ends?.min ?? z.min("Tzet Hakokhavim")),
                    ].filter { $0.2 != nil }
                    VStack(spacing: 0) {
                        ForEach(Array(rows.enumerated()), id: \.offset) { i, r in
                            HStack(spacing: 12) {
                                Image(systemName: r.0).font(.subheadline).foregroundStyle(Color.teal).frame(width: 24)
                                Text(r.1).font(.body).foregroundStyle(Color.ink)
                                Spacer()
                                Text(clock(r.2!)).font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Color.ink)
                            }
                            .padding(.vertical, 12)
                            .overlay(alignment: .top) { if i > 0 { Rectangle().fill(Color.line).frame(height: 1).padding(.leading, 36) } }
                        }
                        HStack(spacing: 10) {
                            Button("All zmanim") { router.zmanimRequested = picked; router.tab = .minyan }
                            if picked >= today && picked <= Day.add(today, 6) {
                                Button("Minyanim") { router.minyanRequested = picked; router.tab = .minyan }
                            }
                        }
                        .buttonStyle(.bordered).font(.subheadline.weight(.semibold))
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.vertical, 12)
                        .overlay(alignment: .top) { Rectangle().fill(Color.line).frame(height: 1) }
                    }
                    .padding(.horizontal, 16)
                    .card()
                    .padding(.top, 16)
                }

                SectionHeader(title: "Posted for this day").padding(.top, 28).padding(.bottom, 12)
                if dayPosts.isEmpty {
                    Text("Nothing posted for this day.").font(.subheadline).foregroundStyle(Color.sub)
                        .frame(maxWidth: .infinity).padding(.vertical, 24).card()
                } else {
                    VStack(spacing: 0) {
                        ForEach(Array(dayPosts.enumerated()), id: \.element.id) { i, p in
                            Button { router.flyer(p.id) } label: {
                                HStack(spacing: 12) {
                                    Thumb(url: p.imageURL, tint: p.tint, size: 56)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(p.title).font(.headline).foregroundStyle(Color.ink).lineLimit(2)
                                        let info = [p.timeRange, p.location ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
                                        if !info.isEmpty { Text(info).font(.footnote).foregroundStyle(Color.sub).oneLine() }
                                    }
                                    Spacer(minLength: 0)
                                    Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.sub)
                                }
                                .padding(.vertical, 12)
                                .overlay(alignment: .top) { if i > 0 { Rectangle().fill(Color.line).frame(height: 1) } }
                                .contentShape(.rect)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.horizontal, 16)
                    .card()
                }

                let coming = Schedule.holidays.filter { $0.end >= today && $0.name != "Rosh Chodesh" && $0.name != "Shushan Purim Katan" }.prefix(5)
                if !coming.isEmpty {
                    SectionHeader(title: "Coming holidays").padding(.top, 28).padding(.bottom, 12)
                    VStack(spacing: 0) {
                        ForEach(Array(coming.enumerated()), id: \.element.id) { i, h in
                            Button {
                                withAnimation(.snappy) {
                                    picked = max(h.start, today)
                                    month = Day.cal.date(from: Day.cal.dateComponents([.year, .month], from: Day.date(picked)))!
                                    proxy.scrollTo("top", anchor: .top)
                                }
                            } label: { holidayRow(h, today: today, first: i == 0) }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.horizontal, 16)
                    .card()
                }
            }
            .padding(16)
        }
        }
        .background(Color.bg)
        .topBar("Calendar") {
            if picked != Day.iso() {
                TopBarText(text: "Today") {
                    withAnimation { picked = Day.iso(); month = Day.cal.date(from: Day.cal.dateComponents([.year, .month], from: Date()))! }
                }
            }
        }
        .sensoryFeedback(.selection, trigger: picked)
    }

    private func cell(_ iso: String, today: String, marked: Bool) -> some View {
        let on = iso == picked
        let candle = Schedule.zmanim(iso)?.times.first { $0.label == "Candle Lighting" }
        return Button { withAnimation(.snappy) { picked = iso } } label: {
            VStack(spacing: 1) {
                Text(String(Int(iso.suffix(2)) ?? 0))
                    .font(.display(16))
                    .foregroundStyle(on ? .black : Color.ink)
                    .frame(width: 38, height: 38)
                    .background { if on { Circle().fill(Color.teal) } else if iso == today { Circle().strokeBorder(Color.teal, lineWidth: 1.5) } }
                HStack(spacing: 3) {
                    if let candle {
                        Text(clock(candle.min).replacingOccurrences(of: " PM", with: "")).font(.display(10)).foregroundStyle(on ? Color.ink : Color.teal)
                    } else {
                        if Schedule.holiday(iso) != nil { Circle().fill(Color.coral).frame(width: 5, height: 5) }
                        if marked { Circle().fill(Color.teal).frame(width: 5, height: 5) }
                    }
                }
                .frame(height: 12)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 3)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Day.fmt(iso, "EEEEMMMMd"))
    }

    private func holidayRow(_ h: Schedule.Holiday, today: String, first: Bool) -> some View {
        let days = Day.cal.dateComponents([.day], from: Day.date(today), to: Day.date(h.start)).day ?? 0
        let dates = Day.fmt(h.start, "EEEMMMd") + (h.end > h.start ? " to \(Day.fmt(h.end, "MMMd"))" : "")
        return HStack(spacing: 12) {
            Circle().fill(Color.coral).frame(width: 8, height: 8)
            VStack(alignment: .leading, spacing: 1) {
                Text(h.name.shown).font(.headline).foregroundStyle(Color.ink)
                Text(dates).font(.footnote).foregroundStyle(Color.sub)
            }
            Spacer()
            Text(days <= 0 ? "Now" : days == 1 ? "Tomorrow" : "In \(days) days").font(.footnote.weight(.semibold)).foregroundStyle(Color.teal)
        }
        .padding(.vertical, 12)
        .overlay(alignment: .top) { if !first { Rectangle().fill(Color.line).frame(height: 1) } }
        .contentShape(.rect)
    }

    private func legend(_ mark: AnyView, _ text: String) -> some View {
        HStack(spacing: 6) { mark; Text(text).font(.caption).foregroundStyle(Color.sub) }
    }

    private func shift(_ n: Int) {
        withAnimation(.snappy) { month = Day.cal.date(byAdding: .month, value: n, to: month)! }
    }
}
