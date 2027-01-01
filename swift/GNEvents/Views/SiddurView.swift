import CoreText
import SwiftUI

/// The Siddur: choose a nusach and a prayer, then read. The prayer that fits the time of day comes first.
struct SiddurView: View {
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    @State private var book: Book?
    @State private var failed = false
    @State private var path: [String] = []

    var body: some View {
        @Bindable var local = local
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .trailing, spacing: 14) {
                    Picker("נוסח", selection: $local.nusach) {
                        ForEach(Nusach.all, id: \.id) { Text($0.label).tag($0.id) }
                    }
                    .pickerStyle(.segmented)
                    .environment(\.layoutDirection, .rightToLeft)

                    Text("תפילות").font(.he(15, bold: true)).foregroundStyle(Color.sub).padding(.top, 8)
                    if let book {
                        let all = menu(book)
                        if !holyDay, let now = all.first { nowCard(now) }
                        VStack(spacing: 0) {
                            ForEach(Array((holyDay ? all : Array(all.dropFirst())).enumerated()), id: \.element.id) { i, s in
                                NavigationLink(value: s.id) {
                                    HStack {
                                        Image(systemName: "chevron.left").font(.footnote.weight(.semibold)).foregroundStyle(Color.sub)
                                        Spacer()
                                        VStack(alignment: .trailing, spacing: 0) {
                                            Text(serviceName(s.id, local.nusach, fallback: s.label).he).font(.he(20)).foregroundStyle(Color.ink)
                                            Text(serviceName(s.id, local.nusach, fallback: s.label).en).font(.caption).foregroundStyle(Color.sub)
                                        }
                                    }
                                    .padding(.horizontal, 18).padding(.vertical, 11)
                                    .overlay(alignment: .top) { if i > 0 { Rectangle().fill(Color.line).frame(height: 0.5) } }
                                    .contentShape(.rect)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .card(radius: 22)
                    } else if failed {
                        VStack(spacing: 12) {
                            Text("צריך חיבור לאינטרנט כדי להוריד את הסידור בפעם הראשונה.").font(.he(17)).foregroundStyle(Color.sub).multilineTextAlignment(.center)
                            Button("נסו שוב") { Task { await load() } }.buttonStyle(.bordered)
                        }
                        .frame(maxWidth: .infinity).padding(.vertical, 30)
                    } else {
                        ProgressView("מוריד את הסידור…").frame(maxWidth: .infinity).padding(.vertical, 30)
                    }

                    Text("לימוד").font(.he(15, bold: true)).foregroundStyle(Color.sub).padding(.top, 14)
                    VStack(spacing: 0) {
                        study("parasha", "שניים מקרא ואחד תרגום", parashaLine)
                        Rectangle().fill(Color.line).frame(height: 0.5)
                        study("mishnah", "משנה יומית", "Mishnah of the day")
                    }
                    .card(radius: 22)

                    Text("הטקסט מבוסס על ספריא, באמצעות OnlineSiddur.com, בהרשאה").font(.he(12)).foregroundStyle(Color.sub)
                        .frame(maxWidth: .infinity).multilineTextAlignment(.center).padding(.top, 20)
                }
                .padding(16)
            }
            .background(Color.bg)
            .topBar("Siddur")
            .navigationDestination(for: String.self) { id in
                if id == "mishnah" { MishnahReader() }
                else if id == "parasha" { ParashaReader() }
                else if let book, let s = book.services.first(where: { $0.id == id }) { Reader(service: s, nusach: local.nusach) }
            }
        }
        .task(id: local.nusach) { await load() }
        // Home opened a prayer or the Mishnah. The book has to be there before its page can show.
        .task(id: router.siddurRequested) {
            guard let id = router.siddurRequested else { return }
            let study = id == "mishnah" || id == "parasha"
            if !study && book == nil { await load() }
            guard !Task.isCancelled else { return }
            path = study || book?.services.contains(where: { $0.id == id }) == true ? [id] : []
            router.siddurRequested = nil
        }
    }

    private func study(_ id: String, _ he: String, _ en: String) -> some View {
        NavigationLink(value: id) {
            HStack {
                Image(systemName: "chevron.left").font(.footnote.weight(.semibold)).foregroundStyle(Color.sub)
                Spacer()
                VStack(alignment: .trailing, spacing: 0) {
                    Text(he).font(.he(20)).foregroundStyle(Color.ink)
                    Text(en).font(.caption).foregroundStyle(Color.sub)
                }
            }
            .padding(.horizontal, 18).padding(.vertical, 11)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }

    /// "Shnayim Mikra · Shemot · 3 of 7 done"
    private var parashaLine: String {
        guard let w = Parasha.current().flatMap({ Parasha.weeks[safe: $0] }), let r = Parasha.reading(w) else { return "Shnayim Mikra" }
        let c = local.parashaCount(w.d), n = Parasha.count(w)
        return "Shnayim Mikra · \(r.en)" + (c == n ? " · Finished" : c > 0 ? " · \(c) of \(n) done" : "")
    }

    /// The prayer for this time of day, big, with what is different today.
    private func nowCard(_ s: Service) -> some View {
        let name = serviceName(s.id, local.nusach, fallback: s.label)
        let note = Occasions.note(s.id)
        return NavigationLink(value: s.id) {
            HStack(alignment: .center) {
                Image(systemName: "chevron.left").font(.body.weight(.bold)).foregroundStyle(Color.onTeal)
                Spacer()
                VStack(alignment: .trailing, spacing: 2) {
                    Text("עכשיו · \(name.en)").font(.subheadline.weight(.semibold)).foregroundStyle(Color.onTeal)
                    Text(name.he).font(.he(38, bold: true)).foregroundStyle(.black)
                    if !note.isEmpty { Text(note).font(.he(14, bold: true)).foregroundStyle(Color.onTeal).multilineTextAlignment(.trailing) }
                }
            }
            .padding(.horizontal, 20).padding(.vertical, 16)
            .background(Color.teal, in: .rect(cornerRadius: 26, style: .continuous))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }

    private func load() async {
        failed = false
        book = Books.shared.cached(local.nusach)
        if book == nil { book = await Books.shared.load(local.nusach) }
        failed = book == nil
    }

    /// Shabbat or Yom Tov: the app is a weekday Siddur (it is not meant for use on Shabbat), so nothing is put first as "now".
    private var holyDay: Bool { Prayer.holy(Date()) }

    /// The prayer for now first; Hallel only when it is said, Chanukah candles only in season,
    /// the bedtime Shema only at night, Musaf right after Shacharit on Rosh Chodesh and Chol Hamoed.
    private func menu(_ b: Book) -> [Service] {
        let now = Prayer.current()
        let iso = Day.iso()
        let z = Schedule.zmanim(iso)
        let weekday = Day.weekday(iso) != 6
        let cholHamoed = Rx.test("^(Chol Hamoed|Hoshana)", z?.yomTov ?? "")
        var list = b.services.filter { s in
            switch s.id {
            case "hallel": return Prayer.hallelToday()
            case "chanukah": return Prayer.chanukahCandlesNow()
            case "bedtime": return now == "arvit"
            case "musaf": return weekday && z?.roshChodesh == true && !cholHamoed
            case "musafmoed": return weekday && cholHamoed
            default: return true
            }
        }
        // Musaf goes straight after Shacharit.
        if let m = list.firstIndex(where: { $0.id.hasPrefix("musaf") }), let sh = list.firstIndex(where: { $0.id == "shacharit" }) {
            let musaf = list.remove(at: m)
            list.insert(musaf, at: sh + 1)
        }
        if holyDay { return list }
        let first = list.filter { $0.id == now || (now == "shacharit" && $0.id.hasPrefix("musaf")) }
        return first + list.filter { !first.contains($0) }
    }
}

/// One prayer as a long, smooth, right-to-left scroll. It remembers where you stopped.
struct Reader: View {
    let service: Service
    let nusach: String
    @Environment(Local.self) private var local
    @State private var spot: Int?
    @State private var contents = false
    @State private var marks: [PartMark]?
    @State private var items: [Item] = []

    struct Item: Identifiable {
        enum Kind { case title(big: Bool, minor: Bool, sub: String?), line(note: Bool, english: Bool), choice([(label: String, text: AttributedString)]) }
        var id: Int
        var kind: Kind
        var text: AttributedString
        var mark: LineMark?
        var dim: Bool
        var part: Int
        var raw: String? = nil
    }

    private var key: String { "\(nusach).\(service.id).v4" }

    var body: some View {
        let size = local.readerSize
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 0) {
                    ForEach(items) { row($0, size).id($0.id) }
                }
                .scrollTargetLayout()
                .padding(.horizontal, 24)
                .frame(maxWidth: 640)
                .frame(maxWidth: .infinity)
                .padding(.bottom, 80)
            }
            .scrollPosition(id: $spot, anchor: .top)
            .onChange(of: spot) { _, v in if let v { local.place[key] = v } }
            .sheet(isPresented: $contents) {
                NavigationStack {
                    List(sections) { s in
                        Button { contents = false; withAnimation { proxy.scrollTo(s.id, anchor: .top) } } label: {
                            Text(s.label).font(.he(s.minor ? 16 : 19, bold: !s.minor)).foregroundStyle(s.minor ? Color.sub : Color.ink)
                                .padding(.trailing, s.minor ? 18 : 0).frame(maxWidth: .infinity, alignment: .trailing)
                        }
                    }
                    .navigationTitle("תוכן").navigationBarTitleDisplayMode(.inline)
                    .toolbar { Button("סגור") { contents = false } }
                }
                .presentationDetents([.medium, .large])
            }
        }
        .background(Color.bg)
        .environment(\.layoutDirection, .rightToLeft)
        .navigationTitle(serviceName(service.id, nusach, fallback: service.label).he)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) { TextSizeMenu() }
            ToolbarItem(placement: .topBarTrailing) { Button { contents = true } label: { Label("תוכן", systemImage: "list.bullet") } }
        }
        .toolbar(.hidden, for: .tabBar)
        .staysAwake()
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
        // The words carry their own sizes, so a new text size lays them out again, at the same place.
        .onChange(of: local.textSize) { _, _ in items = build() }
        .task {
            marks = Occasions.mark(service.parts, service: service.id)
            items = build()
            if let p = local.place[key], p < items.count { spot = p }
        }
    }

    private struct Section_: Identifiable { var id: Int; var label: String; var minor: Bool }
    private var sections: [Section_] {
        items.compactMap { i in
            guard case .title(let big, let minor, _) = i.kind, !big else { return nil }
            return Section_(id: i.id, label: String(i.text.characters), minor: minor)
        }
    }

    private static let head = #"^\s*#{2,}\s*"#

    private func build() -> [Item] {
        var out: [Item] = []
        let note = Occasions.note(service.id)
        let name = serviceName(service.id, nusach, fallback: service.label).he
        out.append(Item(id: 0, kind: .title(big: true, minor: false, sub: note.nilIfEmpty), text: AttributedString(name), dim: false, part: -1))
        for (pi, p) in service.parts.enumerated() {
            let pm = marks?[safe: pi]
            let off = pm?.part == false
            let head = p.ht.isEmpty ? p.t : p.ht
            // A first heading that is just the prayer's name, already shown big above, is skipped.
            if !(pi == 0 && head.trimmingCharacters(in: .whitespaces) == name) {
                out.append(Item(id: out.count, kind: .title(big: false, minor: false, sub: nil), text: AttributedString(head), dim: off, part: pi))
            }
            for (li, l) in p.lines.enumerated() {
                let h = l.h.trimmingCharacters(in: .whitespaces)
                if h.isEmpty || h == "*" { continue }
                if h.hasPrefix("::: fork") {
                    // "Say the words that fit what you ate": each choice with its small label.
                    let body = Rx.replace(#"^::: fork\s*|\s*:::$"#, in: h, with: "")
                    let opts: [(label: String, text: AttributedString)] = body.components(separatedBy: "---").compactMap { seg in
                        let seg = seg.trimmingCharacters(in: .whitespaces)
                        guard !seg.isEmpty else { return nil }
                        let label = Rx.first(#"^"([^"]*)""#, in: seg)?[safe: 1] ?? ""
                        let text = Rx.replace(#"^"[^"]*"\s*"[^"]*"\s*"#, in: seg, with: "")
                        return (label, runs(text, note: false))
                    }
                    out.append(Item(id: out.count, kind: .choice(opts), text: "", dim: off, part: pi))
                    continue
                }
                if h.hasPrefix("::: tail") {
                    let t = Rx.replace(#"^::: tail\s*|\s*:::$"#, in: h, with: "")
                    out.append(Item(id: out.count, kind: .line(note: false, english: false), text: runs(t, note: false),
                                    mark: nil, dim: off, part: pi, raw: t))
                    continue
                }
                // "> …" and "* …" are instructions to the reader, not words to say.
                if h.hasPrefix(">") || (h.hasPrefix("*") && l.n != nil) {
                    out.append(Item(id: out.count, kind: .line(note: true, english: false), text: runs(Rx.replace(#"^[>*]\s*"#, in: h, with: ""), note: true),
                                    mark: off ? nil : pm?.lines[safe: li] ?? nil, dim: off, part: pi))
                    continue
                }
                if Rx.test(Self.head, l.h) {
                    out.append(Item(id: out.count, kind: .title(big: false, minor: true, sub: nil), text: AttributedString(Rx.replace(Self.head, in: l.h, with: "")), dim: off, part: pi))
                } else {
                    let english = !Rx.test("[\u{0590}-\u{05FF}]", l.h)
                    out.append(Item(id: out.count, kind: .line(note: l.n != nil, english: english), text: runs(l.h, note: l.n != nil),
                                    mark: off ? nil : pm?.lines[safe: li] ?? nil, dim: off, part: pi, raw: l.n == nil && !english ? l.h : nil))
                }
            }
        }
        return out
    }

    /// <b> is bold, <small> is a smaller instruction.
    private func runs(_ h: String, note: Bool) -> AttributedString {
        var out = AttributedString()
        if note { return AttributedString(Rx.replace("<[^>]+>", in: h, with: "")) }
        var bold = false, small = false
        for piece in Rx.split("(</?(?:b|small)>)", h) {
            switch piece {
            case "<b>": bold = true
            case "</b>": bold = false
            case "<small>": small = true
            case "</small>": small = false
            default:
                var a = AttributedString(Rx.replace("<[^>]+>", in: piece, with: ""))
                if bold && !small { a.font = .he(local.readerSize * 1.1, bold: true) }
                else if bold { a.inlinePresentationIntent = .stronglyEmphasized }
                if small { a.foregroundColor = .sub; a.font = .he(local.readerSize * 0.68) }
                out += a
            }
        }
        return out
    }

    @ViewBuilder private func row(_ i: Item, _ size: CGFloat) -> some View {
        switch i.kind {
        case .title(let big, let minor, let sub):
            VStack(spacing: 8) {
                Text(i.text).font(.he(big ? size * 1.6 : minor ? size * 0.72 : size * 0.95, bold: true)).foregroundStyle(Color.teal).multilineTextAlignment(.center)
                if !big && !minor { Capsule().fill(Color.teal.opacity(0.4)).frame(width: 36, height: 2) }
                if let sub { Text(sub).font(.caption.weight(.semibold)).foregroundStyle(Color.teal).multilineTextAlignment(.center).padding(.top, 2) }
            }
            .frame(maxWidth: .infinity)
            .padding(.top, big ? 30 : 22).padding(.bottom, 12)
            .opacity(i.dim ? 0.6 : 1)
        case .choice(let opts):
            // The reader runs right to left, so "leading" here is the right-hand side.
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Array(opts.enumerated()), id: \.offset) { n, o in
                    VStack(alignment: .leading, spacing: 4) {
                        if !o.label.isEmpty { Text(o.label).font(.he(size * 0.6, bold: true)).foregroundStyle(Color.teal) }
                        Text(o.text).font(.he(size)).foregroundStyle(Color.ink).lineSpacing(size * 0.3)
                            .multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(.horizontal, 16).padding(.vertical, 12)
                    .overlay(alignment: .top) { if n > 0 { Rectangle().fill(Color.line).frame(height: 0.5) } }
                }
            }
            .background(Color.card, in: .rect(cornerRadius: 16, style: .continuous))
            .padding(.vertical, size * 0.35)
            .opacity(i.dim ? 0.6 : 1)
        case .line(let note, let english):
            let hot = i.mark?.on == true
            Group {
                if let raw = i.raw { Justified(html: raw, size: size) } else { Text(i.text) }
            }
                .font(note ? (english ? .reader(size * 0.6, bold: hot) : .he(size * 0.62, bold: hot)) : english ? .reader(size * 0.75) : .he(size))
                .foregroundStyle(note ? (hot ? Color.teal : Color.sub) : Color.ink)
                .lineSpacing(note ? 3 : size * 0.3)
                // "Leading" is the side each language starts on: right for Hebrew, left for English.
                .multilineTextAlignment(.leading)
                .environment(\.layoutDirection, english ? .leftToRight : .rightToLeft)
                // The reader runs right to left: "leading" is the right edge, where Hebrew lines start.
                .frame(maxWidth: .infinity, alignment: english ? .trailing : .leading)
                .padding(.top, note ? size * 0.25 : 0)
                .padding(.bottom, i.mark != nil && i.mark?.last == false ? 0 : note ? size * 0.2 : size * 0.6)
                .padding(.horizontal, hot ? 12 : 0)
                .padding(.top, hot && i.mark?.first == true ? 8 : 0)
                .background { if hot { MarkBox(first: i.mark!.first, last: i.mark!.last) } }
                .padding(.top, hot && i.mark?.first == true ? 4 : 0)
                .padding(.bottom, hot && i.mark?.last == true ? 12 : 0)
                .opacity(i.dim || i.mark?.on == false ? 0.6 : 1)
        }
    }
}

/// The text size, right where you read.
struct TextSizeMenu: View {
    @Environment(Local.self) private var local
    var body: some View {
        @Bindable var local = local
        Menu {
            Picker("Text size", selection: $local.textSize) {
                Text("Small").tag("s"); Text("Medium").tag("m"); Text("Large").tag("l"); Text("Extra large").tag("x")
            }
        } label: { Label("Text size", systemImage: "textformat.size") }
    }
}

extension View {
    /// The screen doesn't dim or lock while this page is open (in the middle of the Amidah, say).
    func staysAwake() -> some View {
        onAppear { UIApplication.shared.isIdleTimerDisabled = true }
            .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
    }
}

/// The box around words said only today (Al Hanisim, Yaaleh Veyavo…), drawn piece by piece so it can run
/// over several lines.
struct MarkBox: View {
    let first: Bool
    let last: Bool
    var body: some View {
        UnevenRoundedRectangle(topLeadingRadius: first ? 14 : 0, bottomLeadingRadius: last ? 14 : 0, bottomTrailingRadius: last ? 14 : 0, topTrailingRadius: first ? 14 : 0)
            .fill(Color.teal.opacity(0.08))
            .overlay {
                UnevenRoundedRectangle(topLeadingRadius: first ? 14 : 0, bottomLeadingRadius: last ? 14 : 0, bottomTrailingRadius: last ? 14 : 0, topTrailingRadius: first ? 14 : 0)
                    .stroke(Color.teal, lineWidth: 1.5)
                    .padding(.top, first ? 0 : -2).padding(.bottom, last ? 0 : -2)
                    .clipped()
            }
    }
}

/// Today's two mishnayot, Hebrew with the English beneath each.
struct MishnahReader: View {
    @Environment(Local.self) private var local
    @State private var m: DailyMishnah?
    @State private var failed = false

    var body: some View {
        let size = local.readerSize
        ScrollView {
            if let m {
                VStack(alignment: .trailing, spacing: 18) {
                    VStack(spacing: 4) {
                        Text("משנה יומית").font(.he(size * 0.8, bold: true)).foregroundStyle(Color.teal)
                        Text(m.heRef).font(.he(size * 1.3, bold: true)).foregroundStyle(Color.ink).multilineTextAlignment(.center)
                        Text(m.title).font(.subheadline.weight(.semibold)).foregroundStyle(Color.sub)
                    }
                    .frame(maxWidth: .infinity).padding(.top, 20)
                    ForEach(Array(m.he.enumerated()), id: \.offset) { i, he in
                        Justified(html: he, size: size).frame(maxWidth: .infinity, alignment: .trailing)
                        if i < m.en.count {
                            Text(m.en[i]).font(.reader(size * 0.62)).foregroundStyle(Color.sub).lineSpacing(3)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                    Text("הטקסט: משנה תורת אמת (CC BY-NC), דרך ספריא. התרגום לתצוגה המקדימה: Dr. Joshua Kulp (CC BY)")
                        .font(.he(12)).foregroundStyle(Color.sub).multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.top, 20)
                }
                .padding(18)
            } else if failed {
                VStack(spacing: 12) {
                    Text("לא ניתן לטעון את המשנה. בדקו חיבור לאינטרנט.").font(.he(17)).foregroundStyle(Color.sub).multilineTextAlignment(.center)
                    Button("נסו שוב") { Task { await load() } }.buttonStyle(.bordered)
                }
                .padding(.top, 80).frame(maxWidth: .infinity)
            } else {
                ProgressView("טוען…").padding(.top, 80).frame(maxWidth: .infinity)
            }
        }
        .background(Color.bg)
        .navigationTitle("משנה יומית")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .topBarTrailing) { TextSizeMenu() } }
        .staysAwake()
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
        .toolbar(.hidden, for: .tabBar)
        .task { await load() }
    }

    private func load() async {
        failed = false
        m = await DailyMishnah.load()
        failed = m == nil
    }
}

extension Array {
    subscript(safe i: Int) -> Element? { indices.contains(i) ? self[i] : nil }
}

extension Rx {
    /// Splits text around a pattern, keeping the matches as their own pieces.
    static func split(_ pattern: String, _ s: String) -> [String] {
        guard let re = try? NSRegularExpression(pattern: pattern) else { return [s] }
        let ns = s as NSString
        var out: [String] = [], last = 0
        for m in re.matches(in: s, range: NSRange(location: 0, length: ns.length)) {
            if m.range.location > last { out.append(ns.substring(with: NSRange(location: last, length: m.range.location - last))) }
            out.append(ns.substring(with: m.range))
            last = m.range.location + m.range.length
        }
        if last < ns.length { out.append(ns.substring(from: last)) }
        return out
    }
}

/// Hebrew text set flush on both sides, like a printed siddur, with the last line of each paragraph starting
/// on the right. Neither SwiftUI's Text nor UILabel does that (UILabel puts the last line on the left), so the
/// lines are laid out with Core Text. <b> opening words are a little bigger and bold, <small> is a smaller grey
/// instruction.
struct Justified: UIViewRepresentable {
    let html: String
    let size: CGFloat
    /// Stretch the lines to the full width. Off, they stay as they are, with even spaces between the words.
    var stretch = true

    func makeUIView(context: Context) -> JustifiedView { JustifiedView() }
    func updateUIView(_ v: JustifiedView, context: Context) {
        // Grows with the text size set on the iPhone, like the rest of the app.
        let type = UITraitCollection(preferredContentSizeCategory: UIContentSizeCategory(context.environment.dynamicTypeSize))
        let real = UIFontMetrics.default.scaledValue(for: size, compatibleWith: type)
        v.stretch = stretch
        v.text = Self.text(html, real)
        v.gap = real * 0.3
    }
    func sizeThatFits(_ proposal: ProposedViewSize, uiView: JustifiedView, context: Context) -> CGSize? {
        uiView.measure(proposal.width ?? 360)
    }

    private static let cache = NSCache<NSString, NSAttributedString>()

    static func text(_ html: String, _ size: CGFloat) -> NSAttributedString {
        let key = "\(size)|\(html)" as NSString
        if let hit = cache.object(forKey: key) { return hit }
        let para = NSMutableParagraphStyle()
        para.baseWritingDirection = .rightToLeft
        let font = UIFont(name: "NotoSerifHebrew-Medium", size: size) ?? .systemFont(ofSize: size)
        let boldBig = UIFont(name: "NotoSerifHebrew-Bold", size: size * 1.1) ?? .boldSystemFont(ofSize: size * 1.1)
        let smallFont = UIFont(name: "NotoSerifHebrew-Medium", size: size * 0.68) ?? .systemFont(ofSize: size * 0.68)
        let smallBold = UIFont(name: "NotoSerifHebrew-Bold", size: size * 0.68) ?? .boldSystemFont(ofSize: size * 0.68)
        let out = NSMutableAttributedString()
        var bold = false, small = 0
        for piece in Rx.split("(</?(?:b|small)>)", html) {
            switch piece {
            case "<b>": bold = true
            case "</b>": bold = false
            case "<small>": small += 1
            case "</small>": small = max(0, small - 1)
            default:
                let t = Rx.replace("<[^>]+>", in: piece, with: "")
                let f = small > 0 ? (bold ? smallBold : smallFont) : bold ? boldBig : font
                out.append(NSAttributedString(string: t, attributes: [
                    .font: f, .paragraphStyle: para,
                    .foregroundColor: UIColor(small > 0 ? Color.sub : Color.ink),
                ]))
            }
        }
        cache.setObject(out, forKey: key)
        return out
    }
}

/// Draws right-to-left lines: every line but the last is stretched to the full width, and all start on the right.
final class JustifiedView: UIView {
    var text = NSAttributedString() { didSet { if text != oldValue { lines = []; laidOut = -1; accessibilityLabel = Self.spoken(text.string); setNeedsDisplay() } } }
    var stretch = true { didSet { if stretch != oldValue { laidOut = -1; setNeedsDisplay() } } }
    /// For VoiceOver: without the trop, which it would stumble over.
    private static func spoken(_ t: String) -> String { String(String.UnicodeScalarView(t.unicodeScalars.filter { !(0x0591...0x05AF).contains($0.value) && $0.value != 0x05BD && $0.value != 0x05C0 })) }
    var gap: CGFloat = 0 { didSet { if gap != oldValue { laidOut = -1; setNeedsDisplay() } } }
    private struct Row { var line: CTLine; var x: CGFloat; var base: CGFloat }
    private var lines: [Row] = []
    private var laidOut: CGFloat = -1
    private var used = CGSize.zero

    override init(frame: CGRect) {
        super.init(frame: frame)
        isOpaque = false
        backgroundColor = .clear
        contentMode = .redraw
        isAccessibilityElement = true
        accessibilityTraits = .staticText
        accessibilityLanguage = "he"
    }
    required init?(coder: NSCoder) { fatalError("not used") }

    /// The size the text takes in this width. One short line takes only its own width.
    func measure(_ width: CGFloat) -> CGSize {
        if width != laidOut { layOut(width) }
        return used
    }

    private func layOut(_ width: CGFloat) {
        laidOut = width
        lines = []
        used = .zero
        guard text.length > 0, width > 0 else { return }
        let setter = CTTypesetterCreateWithAttributedString(text)
        let chars = text.string as NSString
        var start = 0, y: CGFloat = 0, widest: CGFloat = 0
        while start < text.length {
            let n = max(1, CTTypesetterSuggestLineBreak(setter, start, Double(width)))
            // Without the space where the line breaks: it would push the line in from the right edge.
            var shown = n
            while shown > 1, let u = UnicodeScalar(chars.character(at: start + shown - 1)), CharacterSet.whitespacesAndNewlines.contains(u) { shown -= 1 }
            var line = CTTypesetterCreateLine(setter, CFRange(location: start, length: shown))
            let last = start + n >= text.length
            // A line that is far from full would have its letters pulled apart, so it stays as it is.
            let natural = CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
            if stretch, !last, natural > width * 0.86, let full = CTLineCreateJustifiedLine(line, 1, Double(width)) { line = full }
            var up: CGFloat = 0, down: CGFloat = 0, lead: CGFloat = 0
            let w = CGFloat(CTLineGetTypographicBounds(line, &up, &down, &lead))
            lines.append(Row(line: line, x: width - w, base: y + up))
            widest = max(widest, w)
            y += up + down + lead + (last ? 0 : gap)
            start += n
        }
        used = CGSize(width: lines.count == 1 ? min(width, ceil(widest)) : width, height: ceil(y))
    }

    override func draw(_ rect: CGRect) {
        guard let c = UIGraphicsGetCurrentContext() else { return }
        // A one-line text was measured in a wider space: keep it against the right edge of the view.
        let shift = bounds.width - laidOut
        c.textMatrix = .identity
        c.translateBy(x: 0, y: bounds.height)
        c.scaleBy(x: 1, y: -1)
        for r in lines {
            c.textPosition = CGPoint(x: r.x + shift, y: bounds.height - r.base)
            CTLineDraw(r.line, c)
        }
    }
}
