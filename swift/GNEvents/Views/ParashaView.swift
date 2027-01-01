import SwiftUI

/// Shnayim Mikra: the week's parasha, an aliyah a day. Every pasuk twice, then Onkelos, Rashi or the others you chose.
struct ParashaReader: View {
    @Environment(Local.self) private var local
    @State private var at: Int?            // which week is open
    @State private var aliyah = 0
    @State private var torah: [[Parasha.Verse]]?
    @State private var notes: [String: [String: [String]]] = [:]
    @State private var failed = false

    private var week: Parasha.Week? { (at ?? Parasha.current()).flatMap { Parasha.weeks[safe: $0] } }
    private struct Ask: Equatable { var week: String?; var sources: [String] }

    var body: some View {
        let size = local.readerSize
        ScrollViewReader { page in
            ScrollView {
                if let week, let r = Parasha.reading(week) {
                    LazyVStack(spacing: 0) {
                        header(week, r).id("top")
                        days(week).padding(.top, 18)
                        sources.padding(.top, 16)
                        if let verses = torah?[safe: aliyah] {
                            Text(title(week)).font(.he(size * 1.1, bold: true)).foregroundStyle(Color.teal).padding(.top, 30).padding(.bottom, 8)
                            // For whoever read it from a Chumash: no need to scroll to the end to tick it off.
                            let done = local.parashaDone(week.d, aliyah)
                            Button { withAnimation(.snappy) { local.setParashaDone(week.d, aliyah, !done) } } label: {
                                Label(done ? "Done" : "Mark as done", systemImage: done ? "checkmark.circle.fill" : "circle").font(.subheadline.weight(.semibold))
                            }
                            .buttonStyle(.bordered).tint(.teal).padding(.bottom, 12)
                            ForEach(verses, id: \.key) { verse($0, size) }
                            finish(week) { withAnimation { page.scrollTo("top", anchor: .top) } }.padding(.top, 18)
                            credits
                        } else if failed {
                            VStack(spacing: 12) {
                                Text("צריך חיבור לאינטרנט כדי להוריד את הפרשה בפעם הראשונה.").font(.he(17)).foregroundStyle(Color.sub).multilineTextAlignment(.center)
                                Button("נסו שוב") { Task { await load() } }.buttonStyle(.bordered)
                            }
                            .padding(.top, 60)
                        } else {
                            ProgressView("טוען…").padding(.top, 60)
                        }
                    }
                    .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 40)
                }
            }
        }
        .background(Color.bg)
        .navigationTitle("שניים מקרא ואחד תרגום")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .topBarTrailing) { TextSizeMenu() } }
        .staysAwake()
        .toolbar(.hidden, for: .tabBar)
        .onAppear { if at == nil { at = Parasha.current(); open() } }
        .task(id: Ask(week: week?.s, sources: local.parashaSources)) { await load() }
    }

    // ---- top of the page ----

    private func header(_ w: Parasha.Week, _ r: Parasha.Reading) -> some View {
        let i = at ?? 0, now = Parasha.current()
        return HStack {
            arrow("chevron.left", "Next parasha", i + 1 < Parasha.weeks.count) { move(1) }
            Spacer(minLength: 8)
            VStack(spacing: 3) {
                Text("פרשת \(r.he)").font(.he(30, bold: true)).foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.6)
                Text("\(r.en) · \(r.ref)").font(.subheadline.weight(.semibold)).foregroundStyle(Color.sub).multilineTextAlignment(.center)
                if i == now {
                    Text("This week").font(.footnote.weight(.semibold)).foregroundStyle(Color.teal)
                } else {
                    Button("\(Day.fmt(w.d, "MMMd")) · Back to this week") { at = now; open() }.font(.footnote.weight(.semibold)).foregroundStyle(Color.teal)
                }
            }
            Spacer(minLength: 8)
            arrow("chevron.right", "Previous parasha", i > 0) { move(-1) }
        }
    }

    private func arrow(_ icon: String, _ label: String, _ on: Bool, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Image(systemName: icon).font(.subheadline.weight(.bold)).foregroundStyle(Color.teal).frame(width: 40, height: 40).background(Color.card, in: .circle)
        }
        .buttonStyle(.plain).disabled(!on).opacity(on ? 1 : 0.3).accessibilityLabel(label)
    }

    /// The week at a glance, from the right: an aliyah a day, ticked when it is done.
    private func days(_ w: Parasha.Week) -> some View {
        let n = Parasha.count(w), today = Day.iso()
        return VStack(spacing: 10) {
            HStack(spacing: 6) {
                ForEach(0..<n, id: \.self) { i in
                    let done = local.parashaDone(w.d, i), on = i == aliyah, day = Parasha.day(i, w)
                    Button { aliyah = i } label: {
                        VStack(spacing: 5) {
                            Text(n == 7 ? Day.fmt(day, "EEE") : " ").font(.caption2.weight(.semibold))
                                .foregroundStyle(on ? Color.onTeal : n == 7 && day == today ? Color.coral : Color.sub)
                            Text(heNum(i + 1)).font(.he(18, bold: true)).foregroundStyle(on ? .black : Color.ink)
                            Image(systemName: done ? "checkmark.circle.fill" : "circle").font(.footnote.weight(.semibold))
                                .foregroundStyle(on ? .black : done ? Color.teal : Color.sub.opacity(0.5))
                        }
                        .frame(maxWidth: .infinity).padding(.vertical, 9)
                        .background(on ? Color.teal : Color.card, in: .rect(cornerRadius: 14, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Aliyah \(i + 1), \(n == 7 ? Day.fmt(day, "EEEE") : "")\(done ? ", done" : "")")
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            .environment(\.layoutDirection, .rightToLeft)
            let c = local.parashaCount(w.d)
            Text(c == n ? "Finished for this parasha" : "\(c) of \(n) done").font(.footnote.weight(.semibold)).foregroundStyle(c == n ? Color.teal : Color.sub)
        }
    }

    private var sources: some View {
        VStack(spacing: 8) {
            Text("After each pasuk, read").font(.footnote).foregroundStyle(Color.sub)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 3), spacing: 8) {
                ForEach(Parasha.sources, id: \.id) { s in
                    let on = local.parashaSources.contains(s.id)
                    Button { local.toggleParashaSource(s.id) } label: {
                        VStack(spacing: 0) {
                            Text(s.he).font(.he(16, bold: true)).foregroundStyle(on ? .black : Color.ink)
                            Text(s.en).font(.caption2.weight(.semibold)).foregroundStyle(on ? Color.onTeal : Color.sub)
                        }
                        .frame(maxWidth: .infinity).padding(.vertical, 7)
                        .background(on ? Color.teal : Color.card, in: .rect(cornerRadius: 14, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            .environment(\.layoutDirection, .rightToLeft)
        }
    }

    // ---- the text ----

    private func title(_ w: Parasha.Week) -> String {
        Parasha.count(w) == 6 && aliyah == 5 ? "חתן תורה" : Parasha.aliyahNames[safe: aliyah] ?? ""
    }

    private func verse(_ v: Parasha.Verse, _ size: CGFloat) -> some View {
        let chosen = Parasha.sources.filter { local.parashaSources.contains($0.id) }
        let found = chosen.filter { notes[$0.id]?[v.key]?.isEmpty == false }
        // A commentary doesn't speak on every pasuk: Onkelos is there for those.
        let loaded = chosen.allSatisfy { notes[$0.id] != nil }
        let shown = found.isEmpty && loaded ? [Parasha.sources[0]] : found
        return VStack(alignment: .trailing, spacing: size * 0.75) {
            Text("\u{200F}פרק \(heNum(v.c)), פסוק \(heNum(v.v))\u{200F}").font(.he(size * 0.55, bold: true)).foregroundStyle(Color.teal)
            ForEach(0..<2, id: \.self) { _ in Justified(html: v.t, size: size).frame(maxWidth: .infinity, alignment: .trailing) }
            ForEach(shown, id: \.id) { s in
                VStack(alignment: .trailing, spacing: size * 0.25) {
                    if chosen.count > 1 || found.isEmpty { Text(s.he).font(.he(size * 0.55, bold: true)).foregroundStyle(Color.teal) }
                    ForEach(Array((notes[s.id]?[v.key] ?? []).enumerated()), id: \.offset) { _, t in
                        Justified(html: t, size: size * 0.8).frame(maxWidth: .infinity, alignment: .trailing)
                    }
                }
                .padding(.horizontal, 14).padding(.vertical, 12)
                .frame(maxWidth: .infinity, alignment: .trailing)
                .background(Color.card, in: .rect(cornerRadius: 16, style: .continuous))
            }
        }
        .padding(.vertical, size * 0.6)
        .overlay(alignment: .bottom) { Rectangle().fill(Color.line).frame(height: 0.5) }
    }

    /// Ticks this aliyah off; from a finished one, on to the next that isn't.
    private func finish(_ w: Parasha.Week, _ top: @escaping () -> Void) -> some View {
        let done = local.parashaDone(w.d, aliyah), n = Parasha.count(w)
        let next = (Array(aliyah..<n) + Array(0..<aliyah)).first { $0 != aliyah && !local.parashaDone(w.d, $0) }
        return VStack(spacing: 10) {
            Button { withAnimation(.snappy) { local.setParashaDone(w.d, aliyah, !done) } } label: {
                Label(done ? "Done" : "I finished this aliyah", systemImage: done ? "checkmark.circle.fill" : "circle").font(.headline).frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent).tint(done ? Color.card : Color.teal).foregroundStyle(done ? Color.teal : .black).controlSize(.large)
            .sensoryFeedback(.success, trigger: done) { _, now in now }
            if done, let next {
                Button("Go to aliyah \(next + 1)") { aliyah = next; top() }.buttonStyle(.bordered).controlSize(.large).font(.subheadline.weight(.semibold))
            }
        }
    }

    private var credits: some View {
        Text("מקרא על פי המסורה ותרגום אונקלוס בניקוד תימני: ויקיטקסט (CC BY-SA). רש״י: מהדורת מצודה (CC BY). כל הטקסטים דרך ספריא; חלוקת העליות: Hebcal")
            .font(.he(12)).foregroundStyle(Color.sub).multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.top, 26)
    }

    // ---- moving around ----

    private func move(_ by: Int) {
        guard let i = at, Parasha.weeks.indices.contains(i + by) else { return }
        at = i + by
        open()
    }

    /// Today's aliyah if it isn't done yet, otherwise the first one that isn't.
    private func open() {
        torah = nil; notes = [:]; failed = false
        guard let week else { return }
        let all = Array(0..<Parasha.count(week)), today = Day.iso()
        aliyah = all.first { all.count == 7 && Parasha.day($0, week) == today && !local.parashaDone(week.d, $0) }
            ?? all.first { !local.parashaDone(week.d, $0) } ?? 0
    }

    private func load() async {
        guard let week else { return }
        failed = false
        // Onkelos always: it fills in where a commentary is silent.
        let want = Set(local.parashaSources + ["onkelos"]).filter { notes[$0] == nil }
        async let text = torah == nil ? Parasha.torah(week) : torah
        let got = await withTaskGroup(of: (String, [String: [String]]?).self) { g in
            for s in want { g.addTask { (s, await Parasha.notes(week, s)) } }
            return await g.reduce(into: [:]) { $0[$1.0] = $1.1 }
        }
        let verses = await text
        guard !Task.isCancelled, self.week == week else { return }
        notes.merge(got) { _, new in new }
        // Only whole: never the pasuk with its Targum missing and no word about it.
        if got.count == want.count, verses != nil { torah = verses } else { torah = nil; failed = true }
        // Next week's too, so Sunday works without internet.
        if !failed, let i = at, i == Parasha.current(), let next = Parasha.weeks[safe: i + 1] {
            _ = await Parasha.torah(next)
            for s in Set(local.parashaSources + ["onkelos"]) { _ = await Parasha.notes(next, s) }
        }
    }
}
