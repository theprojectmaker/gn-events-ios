import PhotosUI
import SwiftUI

/// Posting on one screen: event or announcement, the flyer, the name, when and where. Everything
/// optional is folded under "More details", and the Post button is always at the bottom.
struct AddPostView: View {
    let editId: String?
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var f = Draft()
    @State private var busy = false
    @State private var photo: PhotosPickerItem?
    @State private var loaded = false
    @State private var previewing = false
    @State private var restored = false
    @FocusState private var focus: Field?

    enum Field { case title, body, location }

    struct Draft: Codable, Equatable {
        var tpl = "event" // "event" | "ann" (older drafts may hold other event kinds)
        var title = "", body = "", location = "", host = ""
        var date = Date(), multi = false, endDate = Date()
        var allDay = false, time = Day.at(Day.iso(), minutes: 19 * 60), hasEnd = false, endTime = Day.at(Day.iso(), minutes: 21 * 60)
        var more = false, cost = "", signup = false, signupUrl = "", signupContact = "", hasSignupBy = false, signupBy = Date(), url = ""
        var image: Data?, ratio: Double?, removeImage = false, oldImage: String?
    }

    private var event: Bool { f.tpl != "ann" }
    private var kind: String { event ? "event" : "announcement" }
    private var goesLive: Bool { store.admin }

    var body: some View {
        NavigationStack {
            form
                .background(Color.bg)
                .navigationTitle(editId != nil ? "Edit post" : "New post")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                    ToolbarItem(placement: .primaryAction) { Button("Preview") { if check() { previewing = true } } }
                }
                .safeAreaInset(edge: .bottom) { sendBar }
                .sheet(isPresented: $previewing) { preview }
        }
        .task { load() }
        .onChange(of: f) { _, v in
            if editId == nil && loaded, let d = try? JSONEncoder().encode(v) { UserDefaults.standard.set(d, forKey: "draft") }
        }
        .onChange(of: photo) { _, item in
            Task {
                guard let item, let data = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: data) else { return }
                let scale = min(1, 1600 / max(img.size.width, img.size.height))
                let size = CGSize(width: img.size.width * scale, height: img.size.height * scale)
                let small = UIGraphicsImageRenderer(size: size).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
                f.image = small.jpegData(compressionQuality: 0.55)
                f.ratio = img.size.width / img.size.height
                f.removeImage = false
            }
        }
        .interactiveDismissDisabled(busy)
    }

    private func load() {
        defer { loaded = true }
        if let editId, let p = store.posts.first(where: { $0.id == editId }) {
            f.tpl = p.isEvent ? "event" : "ann"
            f.title = p.title; f.body = p.text; f.location = p.location ?? ""; f.host = p.host ?? ""
            if let d = p.date { f.date = Day.date(d) }
            if let e = p.endDate { f.multi = true; f.endDate = Day.date(e) }
            if let d = p.date, let m = Post.minutes(p.time) { f.time = Day.at(d, minutes: m) } else { f.allDay = p.date != nil }
            if let d = p.date, let m = Post.minutes(p.endTime) { f.hasEnd = true; f.endTime = Day.at(d, minutes: m) }
            f.cost = p.cost ?? ""; f.signup = p.signup == true; f.signupUrl = p.signupUrl ?? ""; f.signupContact = p.signupContact ?? ""
            if let b = p.signupBy { f.hasSignupBy = true; f.signupBy = Day.date(b) }
            f.url = p.url ?? ""
            f.more = !(f.cost.isEmpty && !f.signup && f.url.isEmpty) || f.multi || f.hasEnd
            f.oldImage = p.imageURL?.absoluteString; f.ratio = p.ratio
        } else if let d = UserDefaults.standard.data(forKey: "draft"), let draft = try? JSONDecoder().decode(Draft.self, from: d), !draft.title.isEmpty {
            f = draft
            restored = true
            if f.host.isEmpty { f.host = store.account?.org ?? "" }
        } else {
            f.host = store.account?.org ?? ""
        }
    }

    // MARK: The form

    private var places: [String] {
        let recent = UserDefaults.standard.stringArray(forKey: "recentPlaces") ?? []
        var all: [String] = []
        for n in recent + Schedule.places.map(\.name) where !all.contains(n) { all.append(n) }
        let q = f.location.trimmed.lowercased()
        return Array((q.isEmpty ? all : all.filter { $0.lowercased().contains(q) && $0.lowercased() != q }).prefix(6))
    }

    private var form: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                if restored { draftNote }
                if editId == nil { kindPicker }
                flyer
                group("What") {
                    TextField(event ? "Event name" : "Headline", text: $f.title)
                        .font(.title3.weight(.semibold)).focused($focus, equals: .title).submitLabel(.next)
                        .onSubmit { focus = .body }
                    Divider().overlay(Color.line)
                    TextField(event ? "What to know: who it's for, what to bring… (optional)" : "The announcement", text: $f.body, axis: .vertical)
                        .lineLimit(3...10).focused($focus, equals: .body)
                }
                if event {
                    when
                    group("Where") {
                        TextField("Shul, hall or address", text: $f.location).focused($focus, equals: .location)
                        if !places.isEmpty && focus == .location || (!places.isEmpty && f.location.isEmpty) {
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack {
                                    ForEach(places, id: \.self) { n in
                                        chip(n, on: f.location == n) { f.location = n; focus = nil }
                                    }
                                }
                            }
                        }
                    }
                }
                more
            }
            .padding(16)
            .padding(.bottom, 20)
        }
        .scrollDismissesKeyboard(.interactively)
    }

    private var draftNote: some View {
        HStack(spacing: 10) {
            Image(systemName: "doc.badge.clock").foregroundStyle(Color.teal)
            Text("Picking up where you left off").font(.subheadline).foregroundStyle(Color.ink)
            Spacer(minLength: 0)
            Button("Start over") {
                withAnimation(.snappy) {
                    UserDefaults.standard.removeObject(forKey: "draft")
                    photo = nil
                    f = Draft()
                    f.host = store.account?.org ?? ""
                    restored = false
                }
            }
            .font(.subheadline.weight(.semibold))
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .card(radius: 16)
        .transition(.opacity)
    }

    private var kindPicker: some View {
        HStack(spacing: 10) {
            kindTile("event", "calendar", "Event", "Has a date")
            kindTile("ann", "megaphone", "Announcement", "News, no date")
        }
    }

    private func kindTile(_ id: String, _ icon: String, _ label: String, _ sub: String) -> some View {
        let on = (id == "ann") == !event
        return Button { withAnimation(.snappy) { f.tpl = id } } label: {
            HStack(spacing: 10) {
                Image(systemName: icon).font(.title3)
                VStack(alignment: .leading, spacing: 1) {
                    Text(label).font(.headline).lineLimit(1).minimumScaleFactor(0.75)
                    Text(sub).font(.caption).opacity(0.7)
                }
                Spacer(minLength: 0)
            }
            .foregroundStyle(on ? .black : Color.ink)
            .padding(14)
            .background(on ? Color.teal : Color.card, in: .rect(cornerRadius: 18, style: .continuous))
        }
        .buttonStyle(.plain)
        .sensoryFeedback(.selection, trigger: f.tpl)
    }

    private var hasPicture: Bool { f.image != nil || (f.oldImage != nil && !f.removeImage) }

    private var flyer: some View {
        VStack(spacing: 8) {
            PhotosPicker(selection: $photo, matching: .images) {
                if let d = f.image, let img = UIImage(data: d) {
                    Image(uiImage: img).resizable().scaledToFit().frame(maxHeight: 280).clipShape(.rect(cornerRadius: 18))
                        .frame(maxWidth: .infinity)
                } else if let old = f.oldImage, !f.removeImage, let u = URL(string: old) {
                    Flyer(url: u, ratio: f.ratio ?? 0.82).frame(maxHeight: 280).clipShape(.rect(cornerRadius: 18))
                } else {
                    VStack(spacing: 8) {
                        Image(systemName: "photo.badge.plus").font(.system(size: 30)).foregroundStyle(Color.teal)
                        Text(event ? "Add the flyer" : "Add a picture").font(.headline).foregroundStyle(Color.ink)
                        Text(event ? "People see it first, and it goes in the notification" : "Optional").font(.footnote).foregroundStyle(Color.sub)
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 30)
                    .background(Color.card, in: .rect(cornerRadius: 20, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(Color.line, style: StrokeStyle(lineWidth: 1.5, dash: [6, 5])))
                }
            }
            .buttonStyle(.plain)
            if hasPicture {
                HStack(spacing: 18) {
                    PhotosPicker("Change", selection: $photo, matching: .images)
                    Button("Remove", role: .destructive) { f.image = nil; f.ratio = nil; f.removeImage = true; photo = nil }
                }
                .font(.subheadline.weight(.semibold))
            }
        }
    }

    private var when: some View {
        group("When") {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack {
                    ForEach([("Today", 0), ("Tomorrow", 1), ("Friday", daysUntil(5)), ("Sunday", daysUntil(0))].filter { $0.0.hasPrefix("To") || $0.1 > 1 }, id: \.0) { label, n in
                        let d = Day.add(Day.iso(), n)
                        chip(label, on: Day.iso(f.date) == d) { f.date = Day.date(d) }
                    }
                }
            }
            DatePicker(f.multi ? "First day" : "Date", selection: $f.date, in: Date().addingTimeInterval(-86400 * 365)..., displayedComponents: .date)
            Divider().overlay(Color.line)
            Toggle("All day", isOn: $f.allDay.animation())
            if !f.allDay {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack {
                        ForEach([("Morning", 9 * 60), ("Noon", 12 * 60), ("Evening", 19 * 60), ("8 PM", 20 * 60)], id: \.0) { label, m in
                            let on = Day.cal.component(.hour, from: f.time) * 60 + Day.cal.component(.minute, from: f.time) == m
                            chip(label, on: on) { f.time = Day.at(Day.iso(f.date), minutes: m) }
                        }
                    }
                }
                DatePicker("Starts", selection: $f.time, displayedComponents: .hourAndMinute)
            }
        }
    }

    /// What's filled in under "More details", shown on the folded header so nothing is hidden by surprise.
    private var filled: [String] {
        var out: [String] = []
        if !f.host.trimmed.isEmpty { out.append(f.host.trimmed) }
        if event {
            if f.multi { out.append("until \(Day.fmt(f.endDate, "MMMd"))") }
            if !f.allDay && f.hasEnd { out.append("ends \(timeText(f.endTime))") }
            if !f.cost.trimmed.isEmpty { out.append(f.cost.trimmed) }
            if f.signup { out.append("sign-up") }
        }
        if !f.url.trimmed.isEmpty { out.append("link") }
        return out
    }

    private var more: some View {
        VStack(alignment: .leading, spacing: 12) {
            Button { withAnimation(.snappy) { f.more.toggle() } } label: {
                HStack {
                    Text("More details").font(.headline).foregroundStyle(Color.ink)
                    if !f.more && !filled.isEmpty {
                        Text(filled.joined(separator: ", ")).font(.footnote).foregroundStyle(Color.teal).lineLimit(1)
                    } else {
                        Text(event ? "host, end time, cost, sign-up, link" : "host, link").font(.footnote).foregroundStyle(Color.sub)
                    }
                    Spacer()
                    Image(systemName: "chevron.down").rotationEffect(.degrees(f.more ? 180 : 0)).foregroundStyle(Color.sub)
                }
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            if f.more {
                VStack(alignment: .leading, spacing: 12) {
                    TextField("Hosted by (shul or group)", text: $f.host)
                    if event {
                        Divider().overlay(Color.line)
                        Toggle("Runs several days", isOn: $f.multi)
                        if f.multi { DatePicker("Last day", selection: $f.endDate, in: f.date..., displayedComponents: .date) }
                        if !f.allDay {
                            Toggle("End time", isOn: $f.hasEnd)
                            if f.hasEnd { DatePicker("Ends", selection: $f.endTime, displayedComponents: .hourAndMinute) }
                        }
                        Divider().overlay(Color.line)
                        TextField("Cost (e.g. $18, Free)", text: $f.cost)
                        Toggle("People need to sign up", isOn: $f.signup)
                        if f.signup {
                            TextField("Sign-up link (https://…)", text: $f.signupUrl).keyboardType(.URL).textInputAutocapitalization(.never)
                            TextField("Or a phone or email to contact", text: $f.signupContact).textInputAutocapitalization(.never)
                            Toggle("Sign-up deadline", isOn: $f.hasSignupBy)
                            if f.hasSignupBy { DatePicker("Sign up by", selection: $f.signupBy, displayedComponents: .date) }
                        }
                    }
                    Divider().overlay(Color.line)
                    TextField("More-info link (https://…)", text: $f.url).keyboardType(.URL).textInputAutocapitalization(.never)
                }
                .padding(16)
                .card(radius: 20)
                .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
    }

    private func group(_ title: String, @ViewBuilder _ content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Eyebrow(text: title)
            VStack(alignment: .leading, spacing: 12) { content() }
                .padding(16)
                .card(radius: 20)
        }
    }

    private func chip(_ label: String, on: Bool, _ tap: @escaping () -> Void) -> some View {
        Button(action: tap) {
            Text(label).font(.subheadline.weight(.semibold))
                .foregroundStyle(on ? .black : Color.ink)
                .padding(.horizontal, 14).padding(.vertical, 8)
                .background(on ? Color.teal : Color.bg, in: .capsule)
        }
        .buttonStyle(.plain)
    }

    private func daysUntil(_ weekday: Int) -> Int {
        let n = (weekday - Day.weekday(Day.iso()) + 7) % 7
        return n == 0 ? 7 : n
    }

    private var sendBar: some View {
        VStack(spacing: 6) {
            Button { Task { await send() } } label: {
                HStack(spacing: 8) {
                    if busy { ProgressView().tint(.black) }
                    Text(editId != nil ? "Save changes" : goesLive ? "Post it" : "Send for approval")
                }
                .frame(maxWidth: .infinity).font(.headline)
            }
            .buttonStyle(.borderedProminent).foregroundStyle(.black).controlSize(.large).disabled(busy)
            Text(editId != nil ? (goesLive ? "Changes show right away." : "Changes go back to an admin to check.")
                 : goesLive ? "Everyone gets a notification." : "An admin checks it first, then everyone gets a notification.")
                .font(.caption).foregroundStyle(Color.sub)
        }
        .padding(.horizontal, 16).padding(.top, 10).padding(.bottom, 6)
        .background(.bar)
    }

    // MARK: Checks, preview, sending

    private var problems: [String] {
        let link = { (u: String) in u.trimmed.isEmpty || Rx.test("^https?://", u.trimmed.lowercased()) }
        var out: [String] = []
        if f.title.trimmed.isEmpty { out.append(event ? "Add the event name" : "Add a headline") }
        if !event && f.body.trimmed.isEmpty { out.append("Write the announcement") }
        if event && f.multi && f.endDate < f.date { out.append("The last day is before the first day") }
        if event && !f.multi && !f.allDay && f.hasEnd && minutes(f.endTime) <= minutes(f.time) { out.append("The end time is before the start time") }
        if event && f.signup && f.hasSignupBy && Day.iso(f.signupBy) > Day.iso(f.date) { out.append("The sign-up deadline is after the event") }
        if !link(f.url) { out.append("The more-info link must start with http") }
        if event && f.signup && !link(f.signupUrl) { out.append("The sign-up link must start with http") }
        if event && f.signup && f.signupUrl.trimmed.isEmpty && f.signupContact.trimmed.isEmpty { out.append("Add a sign-up link or a contact") }
        return out
    }

    private func minutes(_ d: Date) -> Int { Day.cal.component(.hour, from: d) * 60 + Day.cal.component(.minute, from: d) }

    private func check() -> Bool {
        if let p = problems.first { Alerts.show(p); if f.title.trimmed.isEmpty { focus = .title }; return false }
        return true
    }

    private func timeText(_ d: Date) -> String { Day.fmt(d, "h:mm a") }

    private var post: Post {
        let date = Day.iso(f.date)
        let detail = event
        return Post(id: editId ?? "preview", kind: kind, title: f.title.trimmed, body: f.body.trimmed.nilIfEmpty,
                    date: event ? date : nil, endDate: event && detail && f.multi ? Day.iso(f.endDate) : nil,
                    time: event && !f.allDay ? timeText(f.time) : nil, endTime: event && detail && !f.allDay && f.hasEnd ? timeText(f.endTime) : nil,
                    location: event ? f.location.trimmed.nilIfEmpty : nil, host: f.host.trimmed.nilIfEmpty,
                    cost: detail ? f.cost.trimmed.nilIfEmpty : nil, signup: detail && f.signup ? true : nil,
                    signupUrl: nil, signupContact: nil, signupBy: nil, image: nil, ratio: f.ratio, url: nil, source: "manual", by: nil,
                    createdAt: Day.nowStamp(), status: nil,
                    author: store.account?.name, authorAdmin: store.admin ? true : nil)
    }

    private var previewPost: Post {
        var p = post
        if f.image == nil, !f.removeImage { p.image = f.oldImage }
        if f.image != nil { p.image = nil }
        return p
    }

    private var preview: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("This is how it will look.").font(.subheadline).foregroundStyle(Color.sub)
                    PosterCard(post: previewPost, picture: f.image.flatMap(UIImage.init(data:))).allowsHitTesting(false)
                }
                .padding(16)
            }
            .background(Color.bg)
            .navigationTitle("Preview")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { previewing = false } } }
        }
        .presentationDetents([.large])
    }

    private func send() async {
        guard check() else { return }
        busy = true
        defer { busy = false }
        let p = post
        var body: [String: Any] = ["kind": kind, "title": p.title, "body": f.body.trimmed]
        if let d = f.image { body["image"] = d.base64EncodedString() }
        if f.removeImage { body["removeImage"] = true }
        if let r = f.ratio { body["ratio"] = r }
        if let u = f.url.trimmed.nilIfEmpty { body["url"] = u }
        if let h = p.host { body["host"] = h }
        if event {
            body["date"] = p.date
            if let e = p.endDate { body["endDate"] = e }
            if let t = p.time { body["time"] = t }
            if let t = p.endTime { body["endTime"] = t }
            if let l = p.location { body["location"] = l }
            if let c = p.cost { body["cost"] = c }
            if p.signup == true {
                body["signup"] = true
                if let v = f.signupUrl.trimmed.nilIfEmpty { body["signupUrl"] = v }
                if let v = f.signupContact.trimmed.nilIfEmpty { body["signupContact"] = v }
                if f.hasSignupBy { body["signupBy"] = Day.iso(f.signupBy) }
            }
        }
        switch await store.submit(body, editId: editId) {
        case .failure(let e):
            Alerts.show("Not sent", e.message)
        case .success(let live):
            if editId == nil { UserDefaults.standard.removeObject(forKey: "draft") }
            if event, let l = p.location {
                let recent = UserDefaults.standard.stringArray(forKey: "recentPlaces") ?? []
                UserDefaults.standard.set(Array(([l] + recent.filter { $0 != l }).prefix(5)), forKey: "recentPlaces")
            }
            dismiss()
            Alerts.show(editId != nil ? "Saved" : live ? "Posted" : "Sent to the admins",
                        live || editId != nil ? "Everyone can see it now." : "It shows up for everyone once an admin approves it. You can follow it in Settings › My posts.")
        }
    }
}
