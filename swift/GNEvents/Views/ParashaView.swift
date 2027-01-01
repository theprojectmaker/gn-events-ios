import SwiftUI

/// Shnayim Mikra: the week's parasha, an aliyah a day. Every pasuk twice, then Onkelos, Rashi or the others you chose.
struct ParashaReader: View {
    @Environment(Local.self) private var local
    @State private var at: Int?            // which week is open
    @State private var aliyah = 0
    @State private var torah: [[Parasha.Verse]]?
    @State private var notes: [String: [String: [String]]] = [:]
    @State private var failed = false
    @State private var reporting = false

    private var week: Parasha.Week? { (at ?? Parasha.current()).flatMap { Parasha.weeks[safe: $0] } }
    private struct Ask: Equatable { var week: String?; var sources: [String] }

    var body: some View {
        let size = local.readerSize
        ScrollViewReader { page in
            ScrollView {
                if let week, let r = Parasha.reading(week) {
                    LazyVStack(spacing: 14) {
                        VStack(spacing: 16) {
                            header(week, r)
                            days(week)
                            sources
                        }
                        .id("top").padding(.bottom, 6)
                        if let verses = torah?[safe: aliyah] {
                            ForEach(Array(verses.enumerated()), id: \.element.key) { i, v in
                                if i == 0 || verses[i - 1].c != v.c {
                                    Text("פרק \(heNum(v.c))").font(.he(size * 0.8, bold: true)).foregroundStyle(Color.teal)
                                        .padding(.top, 10).accessibilityAddTraits(.isHeader)
                                }
                                verse(v, size)
                            }
                            credits
                        } else if failed {
                            VStack(spacing: 12) {
                                Text("The parasha needs internet the first time. After that it stays on your phone.").foregroundStyle(Color.sub).multilineTextAlignment(.center)
                                Button("Try again") { Task { await load() } }.buttonStyle(.bordered).controlSize(.large)
                            }
                            .padding(.top, 50)
                        } else {
                            ProgressView("Loading the parasha…").padding(.top, 50)
                        }
                    }
                    .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 24)
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if let week, torah != nil { doneBar(week) { page.scrollTo("top", anchor: .top) } }
            }
        }
        .background(Color.bg)
        .navigationTitle("Shnayim Mikra")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) { TextSizeMenu() }
            ToolbarItem(placement: .topBarTrailing) { Button("Report a problem", systemImage: "exclamationmark.bubble") { reporting = true } }
        }
        .sheet(isPresented: $reporting) { NavigationStack { ReportView(about: "text", page: place) } }
        .staysAwake()
        .toolbar(.hidden, for: .tabBar)
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
        .onAppear { if at == nil { at = Parasha.current(); open() } }
        .task(id: Ask(week: week?.s, sources: local.parashaSources)) { await load() }
    }

    /// Where you are, for a problem report.
    private var place: String {
        "Shnayim Mikra, \(week.flatMap(Parasha.reading)?.en ?? "") aliyah \(aliyah + 1), with \(local.parashaSources.joined(separator: ", "))"
    }

    // ---- top of the page ----

    private func header(_ w: Parasha.Week, _ r: Parasha.Reading) -> some View {
        let i = at ?? 0, now = Parasha.current()
        return HStack {
            arrow("chevron.left", "Next parasha", i + 1 < Parasha.weeks.count) { move(1) }
            Spacer(minLength: 8)
            VStack(spacing: 2) {
                Text("פרשת \(r.he)").font(.he(28, bold: true)).foregroundStyle(Color.ink).multilineTextAlignment(.center).accessibilityAddTraits(.isHeader)
                if i == now {
                    Text("This week").font(.subheadline).foregroundStyle(Color.sub)
                } else {
                    Button("\(Day.fmt(w.d, "MMMd")) · Back to this week") { at = now; open() }.font(.subheadline.weight(.semibold)).foregroundStyle(Color.teal)
                }
            }
            Spacer(minLength: 8)
            arrow("chevron.right", "Previous parasha", i > 0) { move(-1) }
        }
    }

    private func arrow(_ icon: String, _ label: String, _ on: Bool, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Image(systemName: icon).font(.headline).foregroundStyle(Color.teal).frame(width: 44, height: 44).background(Color.card, in: .circle)
        }
        .buttonStyle(.plain).disabled(!on).opacity(on ? 1 : 0.3).accessibilityLabel(label)
    }

    /// The week from the right, an aliyah a day: filled when it's done, ringed when it's the open one.
    private func days(_ w: Parasha.Week) -> some View {
        let n = Parasha.count(w), c = local.parashaCount(w.d)
        return VStack(spacing: 10) {
            HStack(spacing: 4) {
                ForEach(0..<n, id: \.self) { i in
                    let done = local.parashaDone(w.d, i), on = i == aliyah
                    Button { aliyah = i } label: {
                        ZStack {
                            Circle().fill(done ? Color.teal : Color.card)
                            if done { Image(systemName: "checkmark").font(.body.weight(.bold)).foregroundStyle(.black) }
                            else { Text(heNum(i + 1).filter { $0 != "׳" }).font(.he(19, bold: true)).foregroundStyle(Color.ink) }
                        }
                        .frame(width: 38, height: 38)
                        .padding(4)
                        .overlay { if on { Circle().strokeBorder(Color.teal, lineWidth: 2.5) } }
                        .frame(maxWidth: .infinity)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .accessibilityElement(children: .ignore)
                    .accessibilityAddTraits(.isButton)
                    .accessibilityLabel("Aliyah \(i + 1)\(n == 7 ? ", \(Day.fmt(Parasha.day(i, w), "EEEE"))" : "")")
                    .accessibilityValue(done ? "Done" : "Not done")
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            .environment(\.layoutDirection, .rightToLeft)
            .dynamicTypeSize(...DynamicTypeSize.large) // circles of a set size; the line under them says it in full
            Text("\(n == 7 ? Day.fmt(Parasha.day(aliyah, w), "EEEE") + ", " : "")aliyah \(aliyah + 1)  ·  \(c == n ? "All done" : "\(c) of \(n) done")")
                .font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink).multilineTextAlignment(.center)
        }
    }

    /// One button for what to read after the pasuk; its menu stays open, so several can be ticked.
    private var sources: some View {
        let chosen = Parasha.sources.filter { local.parashaSources.contains($0.id) }.map(\.en).joined(separator: ", ")
        return Menu {
            Section("After each pasuk, read") {
                ForEach(Parasha.sources, id: \.id) { s in
                    Toggle(s.en, isOn: Binding(get: { local.parashaSources.contains(s.id) }, set: { _ in local.toggleParashaSource(s.id) }))
                }
            }
            .menuActionDismissBehavior(.disabled)
        } label: {
            HStack(spacing: 10) {
                SideBySide {
                    Text("Targum").foregroundStyle(Color.ink)
                    Spacer(minLength: 0)
                    Text(chosen).foregroundStyle(Color.teal).multilineTextAlignment(.leading)
                }
                Image(systemName: "chevron.up.chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(Color.sub)
            }
            .font(.body.weight(.semibold))
            .padding(.horizontal, 18).padding(.vertical, 12).frame(minHeight: 50)
            .card()
        }
        .accessibilityLabel("Targum").accessibilityValue(chosen).accessibilityHint("Choose what to read after each pasuk")
    }

    // ---- the text ----

    /// One pasuk in one card: once, again, and then the Targum on its own shade.
    private func verse(_ v: Parasha.Verse, _ size: CGFloat) -> some View {
        let chosen = Parasha.sources.filter { local.parashaSources.contains($0.id) }
        let found = chosen.filter { notes[$0.id]?[v.key]?.isEmpty == false }
        // A commentary doesn't speak on every pasuk: Onkelos is there for those.
        let loaded = chosen.allSatisfy { notes[$0.id] != nil }
        let shown = found.isEmpty && loaded ? [Parasha.sources[0]] : found
        return VStack(spacing: 0) {
            part("פסוק \(heNum(v.v))", "פעם ראשונה", [v.t], size)
            Rectangle().fill(Color.line).frame(height: 1).padding(.horizontal, 16)
            part(nil, "פעם שנייה", [v.t], size)
            ForEach(shown, id: \.id) { s in
                part(s.id == "onkelos" ? "תרגום אונקלוס" : s.he, nil, notes[s.id]?[v.key] ?? [], size * 0.86)
                    .background(Color.teal.opacity(0.1))
                    .overlay(alignment: .top) { Rectangle().fill(Color.teal.opacity(0.35)).frame(height: 1) }
            }
        }
        .background(Color.card)
        .clipShape(.rect(cornerRadius: 20, style: .continuous))
    }

    private func part(_ name: String?, _ time: String?, _ texts: [String], _ size: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                if let name { Text(name).font(.he(15, bold: true)).foregroundStyle(Color.teal) }
                if let time { Text(time).font(.he(15)).foregroundStyle(Color.sub) }
            }
            ForEach(Array(texts.enumerated()), id: \.offset) { _, t in
                Justified(html: t, size: size, stretch: false).frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .environment(\.layoutDirection, .rightToLeft) // "leading" is the right-hand side
    }

    /// Always in reach: tick this aliyah off, then on to the next that isn't done.
    private func doneBar(_ w: Parasha.Week, _ top: @escaping () -> Void) -> some View {
        let done = local.parashaDone(w.d, aliyah), n = Parasha.count(w)
        let next = (Array(aliyah..<n) + Array(0..<aliyah)).first { $0 != aliyah && !local.parashaDone(w.d, $0) }
        return SideBySide(spacing: 10) {
            Button { withAnimation(.snappy) { local.setParashaDone(w.d, aliyah, !done) } } label: {
                Label(done ? "Done" : "Mark aliyah \(aliyah + 1) done", systemImage: done ? "checkmark.circle.fill" : "circle")
                    .font(.headline).foregroundStyle(done ? Color.teal : .black)
                    .padding(.horizontal, 12).padding(.vertical, 10).frame(maxWidth: .infinity, minHeight: 50)
                    .background(done ? Color.card : Color.teal, in: .capsule)
            }
            .accessibilityHint(done ? "Marks it as not done" : "")
            if done, let next {
                Button { aliyah = next; top() } label: {
                    Text("Go to aliyah \(next + 1)").font(.headline).foregroundStyle(.black)
                        .padding(.horizontal, 12).padding(.vertical, 10).frame(maxWidth: .infinity, minHeight: 50).background(Color.teal, in: .capsule)
                }
            }
        }
        .buttonStyle(.plain)
        .sensoryFeedback(.success, trigger: done) { _, now in now }
        .padding(.horizontal, 16).padding(.top, 10).padding(.bottom, 6)
        .background { Rectangle().fill(.ultraThinMaterial).overlay(Color.bg.opacity(0.6)).ignoresSafeArea(edges: .bottom) }
    }

    private var credits: some View {
        Text("מקרא על פי המסורה ותרגום אונקלוס בניקוד תימני: ויקיטקסט (CC BY-SA). רש״י: מהדורת מצודה (CC BY). כל הטקסטים דרך ספריא; חלוקת העליות: Hebcal")
            .font(.he(12)).foregroundStyle(Color.sub).multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.top, 16)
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
