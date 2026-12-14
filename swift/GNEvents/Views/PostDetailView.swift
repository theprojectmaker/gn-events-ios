import EventKit
import EventKitUI
import SwiftUI

/// One post in full: the flyer, when and where, how to sign up, and what you can do with it.
struct PostDetailView: View {
    let id: String
    @Environment(Store.self) private var store
    @Environment(Local.self) private var local
    @Environment(Reminders.self) private var reminders
    @Environment(Router.self) private var router
    @Environment(\.openURL) private var openURL
    @Environment(\.dismiss) private var dismiss
    @State private var mine: Post?
    @State private var addEvent: EKEvent?
    @State private var confirmDelete = false

    private var post: Post? { store.posts.first { $0.id == id } ?? mine }

    var body: some View {
        Group {
            if let p = post { content(p) } else { ContentUnavailableView("This post was taken down.", systemImage: "doc.questionmark") }
        }
        .background(Color.bg)
        .navigationBarTitleDisplayMode(.inline)
        .task { if store.posts.first(where: { $0.id == id }) == nil { mine = await store.myPosts()?.first { $0.id == id } } }
        .sheet(item: $addEvent) { CalendarEditor(event: $0) }
    }

    @ViewBuilder private func content(_ p: Post) -> some View {
        let saved = local.saved.contains(p.id)
        let reminderOn = reminders.ids.contains("post-\(p.id)")
        let own = mine?.id == p.id
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if let url = p.imageURL {
                    Flyer(url: url, ratio: p.ratio ?? 0.82).clipShape(.rect(cornerRadius: 24))
                } else {
                    Color(hex: p.tint).frame(height: 120).clipShape(.rect(cornerRadius: 24))
                }
                FlowLayout(spacing: 8) {
                    if p.isStarred { StarTag() }
                    if p.isPending { Pill(text: "Waiting for approval", color: .coral) }
                    if p.isNew { Pill(text: "New", color: .coral) }
                    if p.signup == true { Pill(text: "Sign-up needed") }
                    if let c = p.cost, !c.isEmpty { Pill(text: c) }
                }
                VStack(alignment: .leading, spacing: 6) {
                    Text(p.title).font(.display(30)).foregroundStyle(Color.ink).textSelection(.enabled)
                    if let h = p.host { Text("\(p.isEvent ? "Hosted by" : "From") \(h)").font(.subheadline.weight(.semibold)).foregroundStyle(Color.teal) }
                }

                if p.isEvent, p.date != nil || p.location != nil { whenWhere(p, reminderOn) }
                if p.signup == true { signup(p) }

                if !p.text.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Eyebrow(text: p.isEvent ? "About" : "Details")
                        Text(linked(p.text)).font(.body).foregroundStyle(Color.ink).tint(Color.teal).textSelection(.enabled)
                    }
                }
                if let u = p.url.flatMap(URL.init(string:)) {
                    Link(destination: u) { Label("More info", systemImage: "safari") }.font(.headline)
                }

                if p.isEvent, p.date != nil {
                    Button { addEvent = calendarEvent(p) } label: { Label("Add to calendar", systemImage: "calendar.badge.plus").frame(maxWidth: .infinity) }
                        .buttonStyle(.bordered).controlSize(.large).font(.subheadline.weight(.semibold))
                }

                HStack(spacing: 4) {
                    if let a = p.author, !a.isEmpty {
                        Text("Posted by").foregroundStyle(Color.sub)
                        Text(a).fontWeight(p.authorAdmin == true ? .bold : .regular).foregroundStyle(p.authorAdmin == true ? Color.ink : Color.sub)
                        Text("· \(Day.fmt(Day.stamp(p.createdAt), "MMMMd"))").foregroundStyle(Color.sub)
                    } else {
                        Text("Posted \(Day.fmt(Day.stamp(p.createdAt), "MMMMd"))").foregroundStyle(Color.sub)
                    }
                }
                .font(.footnote)

                if store.admin || own {
                    VStack(spacing: 10) {
                        if store.admin && p.isPending {
                            Button { Task { await store.approve(p.id) } } label: { Text("Approve").frame(maxWidth: .infinity) }
                                .buttonStyle(.borderedProminent).foregroundStyle(.black)
                        }
                        Button { router.addPost = .init(editId: p.id) } label: { Text("Edit").frame(maxWidth: .infinity) }.buttonStyle(.bordered)
                        Button(role: .destructive) { confirmDelete = true } label: { Text("Delete for everyone").frame(maxWidth: .infinity) }.buttonStyle(.bordered)
                    }
                    .controlSize(.large)
                    .padding(.top, 10)
                }
            }
            .padding(16)
            .padding(.bottom, 20)
        }
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                if store.admin && !p.isPending {
                    Button { Task { await store.star(p.id, !p.isStarred) } } label: { Image(systemName: p.isStarred ? "star.fill" : "star") }
                        .accessibilityLabel(p.isStarred ? "Remove star" : "Star as important")
                        .sensoryFeedback(.success, trigger: p.isStarred)
                }
                Button { withAnimation { local.toggleSaved(p.id) } } label: { Image(systemName: saved ? "bookmark.fill" : "bookmark") }
                    .accessibilityLabel(saved ? "Saved" : "Save")
                    .sensoryFeedback(.success, trigger: saved)
                ShareLink(item: shareText(p)) { Image(systemName: "square.and.arrow.up") }.accessibilityLabel("Share")
            }
        }
        .confirmationDialog("Delete this post for everyone?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete", role: .destructive) {
                Task { if await store.remove(p.id) { dismiss() } else { Alerts.show("Not deleted", "Try again when you're online.") } }
            }
        }
    }

    private func whenWhere(_ p: Post, _ reminderOn: Bool) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            if p.date != nil {
                HStack(alignment: .top, spacing: 12) {
                    Image(systemName: "calendar").foregroundStyle(Color.teal).frame(width: 24)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(p.dateRange).font(.headline).foregroundStyle(Color.ink)
                        Text(p.timeRange.isEmpty ? "All day" : p.timeRange).font(.subheadline).foregroundStyle(Color.sub)
                    }
                    Spacer()
                    if !p.isPast, let when = remindAt(p) {
                        Button {
                            Task {
                                if reminderOn { await reminders.cancel("post-\(p.id)"); return }
                                let r = await reminders.remind("post-\(p.id)", at: when, title: p.title, body: [p.time.map { "Starts at \($0)" } ?? "Today", p.location].compactMap { $0 }.joined(separator: " · "))
                                if r == .denied { Alerts.show("Notifications are off", "Turn them on for GN Events in Settings to get reminders.") }
                                if r == .past { Alerts.show("Too late for a reminder", "This starts very soon.") }
                            }
                        } label: { Label(reminderOn ? "Reminder on" : "Remind me", systemImage: reminderOn ? "bell.fill" : "bell") }
                            .buttonStyle(.bordered).font(.footnote.weight(.semibold))
                    }
                }
            }
            if let l = p.location, !l.isEmpty {
                HStack(alignment: .top, spacing: 12) {
                    Image(systemName: "mappin.and.ellipse").foregroundStyle(Color.teal).frame(width: 24)
                    Text(l).font(.headline).foregroundStyle(Color.ink)
                    Spacer()
                    Button { openURL(Directions.url(Schedule.place(named: l)?.address ?? "\(l), Great Neck, NY")) } label: { Label("Directions", systemImage: "location") }
                        .buttonStyle(.bordered).font(.footnote.weight(.semibold))
                }
            }
        }
        .padding(16)
        .card(radius: 22)
    }

    /// An hour before; all-day events at 9 in the morning.
    private func remindAt(_ p: Post) -> Date? {
        guard let d = p.date else { return nil }
        if let m = Post.minutes(p.time) { return Day.at(d, minutes: m).addingTimeInterval(-3600) }
        return Day.at(d, minutes: 9 * 60)
    }

    private func signup(_ p: Post) -> some View {
        let today = Day.iso()
        let contact = p.signupContact?.trimmed.nilIfEmpty
        let isEmail = contact?.contains("@") == true
        let phone = contact.flatMap { isEmail ? nil : $0.filter { $0.isNumber || $0 == "+" }.nilIfEmpty }
        let closed = p.signupBy.map { $0 < today } ?? false
        let soon = !closed && p.signupBy.map { Day.date($0).timeIntervalSince(Day.date(today)) < 3 * 86400 } == true
        return VStack(alignment: .leading, spacing: 8) {
            Text(closed ? "Sign-up has closed" : "Sign up to come").font(.headline).foregroundStyle(Color.ink)
            if let by = p.signupBy {
                Text(closed ? "It closed \(Day.fmt(by, "EEEEMMMMd"))." : "Sign up by \(Day.fmt(by, "EEEEMMMMd"))")
                    .font(.subheadline.weight(.semibold)).foregroundStyle(soon ? Color.coral : Color.teal)
            }
            if let contact { Text(contact).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink).textSelection(.enabled) }
            if !closed {
                FlowLayout(spacing: 8) {
                    if let u = p.signupUrl.flatMap(URL.init(string:)) {
                        Button { openURL(u) } label: { Label("Sign up", systemImage: "arrow.up.right.square") }.buttonStyle(.borderedProminent).foregroundStyle(.black)
                    }
                    if let phone {
                        Button { openURL(URL(string: "tel:\(phone)")!) } label: { Label("Call", systemImage: "phone") }.buttonStyle(.bordered)
                        Button { openURL(URL(string: "sms:\(phone)")!) } label: { Label("Text", systemImage: "message") }.buttonStyle(.bordered)
                    }
                    if isEmail, let contact, let u = URL(string: "mailto:\(contact)?subject=\(p.title.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "")") {
                        Button { openURL(u) } label: { Label("Email", systemImage: "envelope") }.buttonStyle(.bordered)
                    }
                }
                .font(.subheadline.weight(.semibold))
                .padding(.top, 4)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .card(radius: 22, stroke: .deep)
    }

    private func shareText(_ p: Post) -> String {
        let when = p.isEvent && p.date != nil ? [p.dateRange, p.timeRange].filter { !$0.isEmpty }.joined(separator: ", ") : ""
        return [p.title, when, p.location ?? "", p.text, p.signupUrl.map { "Sign up: \($0)" } ?? "", p.url ?? ""].filter { !$0.isEmpty }.joined(separator: "\n")
    }

    private func calendarEvent(_ p: Post) -> EKEvent {
        let e = EKEvent(eventStore: CalendarEditor.store)
        e.title = p.title
        e.location = p.location
        e.notes = p.text.nilIfEmpty
        if let u = p.url { e.url = URL(string: u) }
        let d = p.date!, last = p.endDate ?? d
        if let m = Post.minutes(p.time) {
            e.startDate = Day.at(d, minutes: m)
            let end = Post.minutes(p.endTime).map { Day.at(last, minutes: $0) }
            e.endDate = end.flatMap { $0 > e.startDate ? $0 : nil } ?? Day.at(last, minutes: m + 60)
        } else {
            e.isAllDay = true
            e.startDate = Day.date(d)
            e.endDate = Day.date(last)
        }
        return e
    }
}

extension EKEvent: @retroactive Identifiable { public var id: ObjectIdentifier { ObjectIdentifier(self) } }

/// Apple's own "New Event" screen, filled in. It needs no calendar permission to show.
struct CalendarEditor: UIViewControllerRepresentable {
    static let store = EKEventStore()
    let event: EKEvent
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> EKEventEditViewController {
        let c = EKEventEditViewController()
        c.eventStore = Self.store
        c.event = event
        c.editViewDelegate = context.coordinator
        return c
    }
    func updateUIViewController(_ c: EKEventEditViewController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator { dismiss() } }

    final class Coordinator: NSObject, EKEventEditViewDelegate {
        let done: () -> Void
        init(_ done: @escaping () -> Void) { self.done = done }
        func eventEditViewController(_ controller: EKEventEditViewController, didCompleteWith action: EKEventEditViewAction) { done() }
    }
}

/// A plain alert from anywhere, shown over whatever is open.
@MainActor
enum Alerts {
    static func show(_ title: String, _ message: String = "") {
        guard let scene = UIApplication.shared.connectedScenes.first(where: { $0.activationState == .foregroundActive }) as? UIWindowScene,
              var top = scene.keyWindow?.rootViewController else { return }
        while let next = top.presentedViewController { top = next }
        let a = UIAlertController(title: title, message: message.isEmpty ? nil : message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default))
        top.present(a, animated: true)
    }
}

/// Phone numbers, emails and web addresses in a post become tappable.
func linked(_ text: String) -> AttributedString {
    var out = AttributedString(text)
    let types: NSTextCheckingResult.CheckingType = [.link, .phoneNumber]
    guard let det = try? NSDataDetector(types: types.rawValue) else { return out }
    for m in det.matches(in: text, range: NSRange(text.startIndex..., in: text)) {
        guard let r = Range(m.range, in: text), let ar = Range(r, in: out) else { continue }
        let url: URL? = m.resultType == .phoneNumber
            ? m.phoneNumber.map { $0.filter { "+0123456789".contains($0) } }.flatMap { URL(string: "tel:\($0)") }
            : m.url
        if let url { out[ar].link = url; out[ar].underlineStyle = .single }
    }
    return out
}
