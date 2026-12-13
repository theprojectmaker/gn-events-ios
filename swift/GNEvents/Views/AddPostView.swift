import PhotosUI
import SwiftUI

/// Posting in three steps: what kind of post, the details, then a preview before it is sent.
struct AddPostView: View {
    let editId: String?
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var f = Draft()
    @State private var step = 0
    @State private var busy = false
    @State private var photo: PhotosPickerItem?
    @State private var loaded = false

    struct Template: Identifiable { var id: String; var kind: String; var icon: String; var label: String; var sub: String; var title: String; var body: String }
    static let templates: [Template] = [
        .init(id: "event", kind: "event", icon: "calendar", label: "Event", sub: "Anything on a date", title: "Event name", body: "What to know: who it's for, what to bring…"),
        .init(id: "shiur", kind: "event", icon: "book", label: "Shiur or class", sub: "Learning, lectures", title: "e.g. Weekly Gemara shiur", body: "Topic, who's teaching, level…"),
        .init(id: "kids", kind: "event", icon: "face.smiling", label: "Kids & teens", sub: "Youth programs", title: "e.g. Chanukah carnival", body: "Ages, what's planned, pickup time…"),
        .init(id: "simcha", kind: "event", icon: "wineglass", label: "Kiddush & simcha", sub: "Celebrations", title: "e.g. Kiddush in honor of…", body: "Who's sponsoring, in honor of…"),
        .init(id: "tzedaka", kind: "event", icon: "heart", label: "Tzedaka & chesed", sub: "Drives, volunteering", title: "e.g. Coat drive", body: "What's needed and how to help…"),
        .init(id: "ann", kind: "announcement", icon: "megaphone", label: "Announcement", sub: "News, no date", title: "Headline", body: "The announcement"),
    ]

    struct Draft: Codable, Equatable {
        var tpl = ""
        var title = "", body = "", location = "", host = ""
        var date = Date(), multi = false, endDate = Date()
        var allDay = false, time = Day.at(Day.iso(), minutes: 19 * 60), hasEnd = false, endTime = Day.at(Day.iso(), minutes: 21 * 60)
        var more = false, cost = "", signup = false, signupUrl = "", signupContact = "", hasSignupBy = false, signupBy = Date(), url = ""
        var image: Data?, ratio: Double?, removeImage = false, oldImage: String?
    }

    private var tpl: Template { Self.templates.first { $0.id == f.tpl } ?? Self.templates[0] }
    private var event: Bool { tpl.kind == "event" }

    var body: some View {
        NavigationStack {
            Group {
                switch step {
                case 0: templates
                case 1: details
                default: preview
                }
            }
            .background(Color.bg)
            .navigationTitle(editId != nil ? "Edit post" : step == 0 ? "New post" : step == 1 ? tpl.label : "Preview")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    if step == 2 || (step == 1 && editId == nil) { Button("Back") { withAnimation { step -= 1 } } } else { Button("Cancel") { dismiss() } }
                }
                if step == 1 { ToolbarItem(placement: .confirmationAction) { Button("Preview") { next() } } }
            }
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
            f.url = p.url ?? ""; f.more = !(f.cost.isEmpty && !f.signup && f.url.isEmpty)
            f.oldImage = p.imageURL?.absoluteString; f.ratio = p.ratio
            step = 1
        } else if let d = UserDefaults.standard.data(forKey: "draft"), let draft = try? JSONDecoder().decode(Draft.self, from: d), !draft.tpl.isEmpty {
            f = draft
            f.host = f.host.isEmpty ? store.account?.org ?? "" : f.host
        } else {
            f.host = store.account?.org ?? ""
        }
    }

    // ---- step 1 ----
    private var templates: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("What are you posting?").font(.display(26)).foregroundStyle(Color.ink)
                if !f.tpl.isEmpty && !f.title.isEmpty {
                    Button { withAnimation { step = 1 } } label: {
                        Label("Continue your draft: \(f.title)", systemImage: "pencil").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.bordered).controlSize(.large)
                }
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
                    ForEach(Self.templates) { t in
                        Button {
                            let host = f.host
                            f = Draft(); f.tpl = t.id; f.host = host
                            withAnimation { step = 1 }
                        } label: {
                            VStack(alignment: .leading, spacing: 10) {
                                Image(systemName: t.icon).font(.title2).foregroundStyle(Color.teal)
                                Text(t.label).font(.headline).foregroundStyle(Color.ink)
                                Text(t.sub).font(.caption).foregroundStyle(Color.sub)
                            }
                            .frame(maxWidth: .infinity, minHeight: 110, alignment: .topLeading)
                            .padding(16)
                            .card(radius: 22)
                        }
                        .buttonStyle(.plain)
                    }
                }
                Text("An admin checks every post before it goes up.").font(.footnote).foregroundStyle(Color.sub).frame(maxWidth: .infinity).padding(.top, 8)
            }
            .padding(16)
        }
    }

    // ---- step 2 ----
    private var places: [String] {
        let recent = UserDefaults.standard.stringArray(forKey: "recentPlaces") ?? []
        var all: [String] = []
        for n in recent + Schedule.places.map(\.name) where !all.contains(n) { all.append(n) }
        let q = f.location.trimmed.lowercased()
        return Array((q.isEmpty ? all : all.filter { $0.lowercased().contains(q) && $0.lowercased() != q }).prefix(6))
    }

    private var details: some View {
        Form {
            Section {
                PhotosPicker(selection: $photo, matching: .images) {
                    if let d = f.image, let img = UIImage(data: d) {
                        Image(uiImage: img).resizable().scaledToFit().frame(maxHeight: 220).clipShape(.rect(cornerRadius: 14))
                    } else if let old = f.oldImage, !f.removeImage, let u = URL(string: old) {
                        Flyer(url: u, ratio: f.ratio ?? 0.82).frame(maxHeight: 220).clipShape(.rect(cornerRadius: 14))
                    } else {
                        Label(event ? "Add the flyer" : "Add a picture (optional)", systemImage: "photo.badge.plus")
                    }
                }
                if f.image != nil || (f.oldImage != nil && !f.removeImage) {
                    Button("Remove picture", role: .destructive) { f.image = nil; f.ratio = nil; f.removeImage = true; photo = nil }
                }
            }
            Section(event ? "Event" : "Announcement") {
                TextField(tpl.title, text: $f.title)
                TextField(tpl.body, text: $f.body, axis: .vertical).lineLimit(3...10)
                TextField("Hosted by (shul or group)", text: $f.host)
            }
            if event {
                Section("When") {
                    HStack {
                        ForEach([("Today", 0), ("Tomorrow", 1), ("Shabbat", nextShabbat())], id: \.0) { label, n in
                            Button(label) { f.date = Day.date(Day.add(Day.iso(), n)) }.buttonStyle(.bordered).font(.footnote.weight(.semibold))
                        }
                    }
                    DatePicker(f.multi ? "First day" : "Date", selection: $f.date, in: Date().addingTimeInterval(-86400 * 365)..., displayedComponents: .date)
                    Toggle("Runs several days", isOn: $f.multi)
                    if f.multi { DatePicker("Last day", selection: $f.endDate, in: f.date..., displayedComponents: .date) }
                    Toggle("All day", isOn: $f.allDay)
                    if !f.allDay {
                        DatePicker("Starts", selection: $f.time, displayedComponents: .hourAndMinute)
                        Toggle("Add an end time", isOn: $f.hasEnd)
                        if f.hasEnd { DatePicker("Ends", selection: $f.endTime, displayedComponents: .hourAndMinute) }
                    }
                }
                Section {
                    TextField("Where", text: $f.location)
                    if !places.isEmpty {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack {
                                ForEach(places, id: \.self) { n in Button(n) { f.location = n }.buttonStyle(.bordered).font(.footnote) }
                            }
                        }
                    }
                } header: { Text("Where") }
                Section {
                    Toggle("Cost, sign-up or a link", isOn: $f.more.animation())
                    if f.more {
                        TextField("Cost (e.g. $18, Free)", text: $f.cost)
                        Toggle("People need to sign up", isOn: $f.signup)
                        if f.signup {
                            TextField("Sign-up link (https://…)", text: $f.signupUrl).keyboardType(.URL).textInputAutocapitalization(.never)
                            TextField("Or a phone or email to contact", text: $f.signupContact).textInputAutocapitalization(.never)
                            Toggle("Sign-up deadline", isOn: $f.hasSignupBy)
                            if f.hasSignupBy { DatePicker("Sign up by", selection: $f.signupBy, displayedComponents: .date) }
                        }
                        TextField("More-info link (https://…)", text: $f.url).keyboardType(.URL).textInputAutocapitalization(.never)
                    }
                }
            } else {
                Section("Link") { TextField("More-info link (optional)", text: $f.url).keyboardType(.URL).textInputAutocapitalization(.never) }
            }
            Section {
                Button { next() } label: { Text("Preview").frame(maxWidth: .infinity).font(.headline) }
            }
        }
        .scrollContentBackground(.hidden)
        .scrollDismissesKeyboard(.interactively)
    }

    private func nextShabbat() -> Int { (6 - Day.weekday(Day.iso()) + 7) % 7 }

    private var problems: [String] {
        let link = { (u: String) in u.trimmed.isEmpty || Rx.test("^https?://", u.trimmed.lowercased()) }
        var out: [String] = []
        if f.title.trimmed.isEmpty { out.append(event ? "Add the event name" : "Add a headline") }
        if !event && f.body.trimmed.isEmpty { out.append("Write the announcement") }
        if event && f.multi && f.endDate < f.date { out.append("The last day is before the first day") }
        if !link(f.url) { out.append("The more-info link must start with http") }
        if event && f.signup && !link(f.signupUrl) { out.append("The sign-up link must start with http") }
        if event && f.signup && f.signupUrl.trimmed.isEmpty && f.signupContact.trimmed.isEmpty { out.append("Add a sign-up link or a contact") }
        return out
    }

    private func next() {
        if let p = problems.first { Alerts.show(p); return }
        withAnimation { step = 2 }
    }

    private func timeText(_ d: Date) -> String { Day.fmt(d, "h:mm a") }

    private var post: Post {
        let date = Day.iso(f.date)
        return Post(id: editId ?? "preview", kind: tpl.kind, title: f.title.trimmed, body: f.body.trimmed.nilIfEmpty,
                    date: event ? date : nil, endDate: event && f.multi ? Day.iso(f.endDate) : nil,
                    time: event && !f.allDay ? timeText(f.time) : nil, endTime: event && !f.allDay && f.hasEnd ? timeText(f.endTime) : nil,
                    location: event ? f.location.trimmed.nilIfEmpty : nil, host: f.host.trimmed.nilIfEmpty,
                    cost: event && f.more ? f.cost.trimmed.nilIfEmpty : nil, signup: event && f.more && f.signup ? true : nil,
                    signupUrl: nil, signupContact: nil, signupBy: nil, image: nil, ratio: f.ratio, url: nil, source: "manual", by: nil,
                    createdAt: Day.nowStamp(), status: nil)
    }

    private var previewPost: Post {
        var p = post
        if f.image == nil, !f.removeImage { p.image = f.oldImage }
        if f.image != nil { p.image = nil }
        return p
    }

    // ---- step 3 ----
    private var preview: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("This is how it will look in the feed.").font(.subheadline).foregroundStyle(Color.sub)
                PosterCard(post: previewPost, picture: f.image.flatMap(UIImage.init(data:))).allowsHitTesting(false)
                Button { Task { await send() } } label: {
                    HStack { if busy { ProgressView().tint(.black) }; Text(editId != nil ? "Save changes" : store.admin ? "Post it" : "Send for approval") }
                        .frame(maxWidth: .infinity).font(.headline)
                }
                .buttonStyle(.borderedProminent).foregroundStyle(.black).controlSize(.large).disabled(busy)
                if !store.admin && editId == nil {
                    Text("An admin checks it first. You can follow it in Settings › My posts.").font(.footnote).foregroundStyle(Color.sub).frame(maxWidth: .infinity)
                }
            }
            .padding(16)
        }
    }

    private func send() async {
        busy = true
        defer { busy = false }
        let p = post
        var body: [String: Any] = ["kind": tpl.kind, "title": p.title, "body": f.body.trimmed]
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

