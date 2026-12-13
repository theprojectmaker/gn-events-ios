import SwiftUI

/// A month of chapter life: holidays, candle lighting and posters on each day.
struct CalendarView: View {
    @Environment(Store.self) private var store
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

        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Button { shift(-1) } label: { Image(systemName: "chevron.left") }.buttonStyle(.bordered).buttonBorderShape(.circle)
                        .accessibilityLabel("Previous month")
                    Spacer()
                    Text(Day.fmt(month, "MMMMyyyy")).font(.display(22)).foregroundStyle(Color.ink).contentTransition(.numericText())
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
                .padding(8)
                .background(Color.card, in: .rect(cornerRadius: 26))
                .gesture(DragGesture(minimumDistance: 30).onEnded { v in
                    if abs(v.translation.width) > abs(v.translation.height) { shift(v.translation.width < 0 ? 1 : -1) }
                })

                HStack(spacing: 18) {
                    legend(AnyView(Circle().fill(Color.coral).frame(width: 6, height: 6)), "Holiday")
                    legend(AnyView(Text("4:09").font(.system(size: 10, weight: .semibold)).foregroundStyle(Color.teal)), "Candle lighting")
                    legend(AnyView(Circle().fill(Color.teal).frame(width: 6, height: 6)), "Poster")
                }
                .frame(maxWidth: .infinity)
                .padding(.top, 12)

                Text(Day.fmt(picked, "EEEEMMMMd")).font(.display(22)).foregroundStyle(Color.ink).padding(.top, 24)
                if let z {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(z.hebrewHe).font(.he(26)).foregroundStyle(Color.ink).frame(maxWidth: .infinity, alignment: .trailing)
                        Text(z.hebrew).font(.footnote).foregroundStyle(Color.sub)
                        FlowLayout(spacing: 8) {
                            if let holiday { Pill(text: holiday, color: .coral) }
                            if let c = z.chanukah, c > 0, holiday?.hasPrefix("Chanukah") != true { Pill(text: "Chanukah \(c)", color: .coral) }
                            if let p = z.parsha { Pill(text: "Parashat \(p)", color: .ink) }
                            if let candle { Pill(text: "Shabbat starts \(clock(candle.min))", filled: true) }
                            if let ends { Pill(text: "Shabbat ends \(clock(ends.min))", color: .ink) }
                        }
                        .padding(.top, 12)
                    }
                    .padding(18)
                    .background(Color.card, in: .rect(cornerRadius: 24))
                    .padding(.top, 10)
                    .padding(.bottom, 20)
                }
                if dayPosts.isEmpty {
                    Text("No posters for this day.").font(.subheadline).foregroundStyle(Color.sub).padding(.top, 4)
                } else {
                    VStack(spacing: 30) {
                        ForEach(dayPosts) { p in NavigationLink(value: Route.post(p.id)) { PosterCard(post: p) }.buttonStyle(.plain) }
                    }
                }
            }
            .padding(16)
        }
        .background(Color.bg)
        .navigationTitle("Calendar")
        .toolbar {
            if picked != Day.iso() {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Today") {
                        withAnimation { picked = Day.iso(); month = Day.cal.date(from: Day.cal.dateComponents([.year, .month], from: Date()))! }
                    }
                }
            }
            SettingsButton()
        }
        .sensoryFeedback(.selection, trigger: picked)
    }

    private func cell(_ iso: String, today: String, marked: Bool) -> some View {
        let on = iso == picked
        let candle = Schedule.zmanim(iso)?.times.first { $0.label == "Candle Lighting" }
        return Button { withAnimation(.snappy) { picked = iso } } label: {
            VStack(spacing: 1) {
                Text(String(Int(iso.suffix(2)) ?? 0))
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(on ? .black : Color.ink)
                    .frame(width: 38, height: 38)
                    .background { if on { Circle().fill(Color.teal) } else if iso == today { Circle().strokeBorder(Color.teal, lineWidth: 1.5) } }
                HStack(spacing: 3) {
                    if let candle {
                        Text(clock(candle.min).replacingOccurrences(of: " PM", with: "")).font(.system(size: 10, weight: .semibold)).foregroundStyle(on ? Color.ink : Color.teal)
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

    private func legend(_ mark: AnyView, _ text: String) -> some View {
        HStack(spacing: 6) { mark; Text(text).font(.caption).foregroundStyle(Color.sub) }
    }

    private func shift(_ n: Int) {
        withAnimation(.snappy) { month = Day.cal.date(byAdding: .month, value: n, to: month)! }
    }
}
