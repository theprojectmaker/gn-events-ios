import AuthenticationServices
import SwiftUI

/// Settings: your account and posting, admin tools, the Siddur, pop-ups, reminders, and about.
struct SettingsView: View {
    @Environment(Store.self) private var store
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var apps: [Account]?

    var body: some View {
        @Bindable var local = local
        NavigationStack {
            Form {
                Section {
                    if let a = store.account {
                        NavigationLink { AccountView() } label: {
                            HStack(spacing: 14) {
                                Text(String(a.name.prefix(1)).uppercased()).font(.title2.weight(.heavy)).foregroundStyle(.black)
                                    .frame(width: 48, height: 48).background(Color.teal, in: .circle)
                                VStack(alignment: .leading, spacing: 2) {
                                    HStack(spacing: 6) {
                                        Text(a.name).font(.headline)
                                        if a.role == "admin" { Text("Admin").font(.caption.weight(.bold)).foregroundStyle(.black).padding(.horizontal, 7).padding(.vertical, 2).background(Color.teal, in: .capsule) }
                                    }
                                    Text(a.email).font(.subheadline).foregroundStyle(Color.sub)
                                }
                            }
                        }
                    } else {
                        NavigationLink { AccountView() } label: {
                            Label { VStack(alignment: .leading) { Text("Make an account"); Text("To post events and announcements").font(.caption).foregroundStyle(Color.sub) } } icon: { Image(systemName: "person.crop.circle.badge.plus") }
                        }
                    }
                }

                Section("Posting") {
                    if store.canPost {
                        Button { dismiss(); router.addPost = .init() } label: { Label("New post", systemImage: "plus.circle") }
                        NavigationLink { MyPostsView() } label: { Label("My posts", systemImage: "doc.text") }
                    } else if let app = store.account?.app {
                        switch app.status {
                        case "pending": Label("Your request to post is waiting for an admin.", systemImage: "hourglass").foregroundStyle(Color.sub)
                        case "denied", "revoked":
                            VStack(alignment: .leading, spacing: 4) {
                                Label(app.status == "denied" ? "Your request to post was turned down." : "Posting was turned off for your account.", systemImage: "xmark.circle").foregroundStyle(Color.coral)
                                if let n = app.note, !n.isEmpty { Text(n).font(.footnote).foregroundStyle(Color.sub) }
                            }
                            NavigationLink("Apply again") { ApplyView() }
                        default: EmptyView()
                        }
                        NavigationLink { MyPostsView() } label: { Label("My posts", systemImage: "doc.text") }
                    } else if store.account != nil {
                        NavigationLink { ApplyView() } label: { Label("Apply to post", systemImage: "megaphone") }
                    } else {
                        NavigationLink { AccountView() } label: { Label("Run a shul or group? Sign up to post", systemImage: "megaphone") }
                    }
                }

                if store.admin {
                    Section("Admin") {
                        NavigationLink { ReviewView() } label: {
                            LabeledContent { if let n = apps?.filter({ $0.app?.status == "pending" }).count, n > 0 { Text("\(n) waiting").foregroundStyle(Color.coral) } } label: { Label("Applications", systemImage: "person.badge.shield.checkmark") }
                        }
                        Button { dismiss(); router.tab = .home } label: {
                            LabeledContent { Text("\(store.pending.count)").foregroundStyle(store.pending.isEmpty ? Color.sub : Color.coral) } label: { Label("Posts waiting for approval", systemImage: "tray") }
                        }
                        if store.hasAdminCode { Button("Sign out of admin", role: .destructive) { store.signOut() } }
                    }
                }

                Section("Siddur") {
                    Picker("Nusach", selection: $local.nusach) {
                        ForEach(Nusach.all, id: \.id) { Text($0.en).tag($0.id) }
                    }
                    Picker("Text size", selection: $local.textSize) {
                        Text("Small").tag("s"); Text("Medium").tag("m"); Text("Large").tag("l"); Text("Extra large").tag("x")
                    }
                }

                Section {
                    Toggle("Mishnah of the day on Home", isOn: $local.mishnahBanner)
                    Toggle("Missed announcements", isOn: $local.missedBanner)
                } header: { Text("Home") } footer: { Text("Missed announcements shows what's new when you open the app.") }

                Section {
                    Toggle("New posts", isOn: Binding(get: { local.newPosts }, set: { on in Task {
                        if !(await NewPosts.set(on)) { local.newPosts = false; Alerts.show("Notifications are off", "Turn them on for GN Events in Settings to hear about new posts.") }
                    } }))
                } header: { Text("Notifications") } footer: { Text("A notification with the flyer for each new event and announcement. Your phone checks for new posts every so often, so one can arrive a little after it is posted. Press and hold it to see the flyer big.") }

                Section {
                    Toggle("Candle lighting", isOn: Binding(get: { local.candles }, set: { on in Task {
                        let got = await Reminders.shared.setCandles(on)
                        if on && !got { Alerts.show("Notifications are off", "Turn them on for GN Events in Settings to get reminders.") }
                    } }))
                    Toggle("Latest Shema", isOn: Binding(get: { local.shema }, set: { on in Task {
                        let got = await Reminders.shared.setShema(on)
                        if on && !got { Alerts.show("Notifications are off", "Turn them on for GN Events in Settings to get reminders.") }
                    } }))
                    Button("Notification settings") { openURL(URL(string: UIApplication.openNotificationSettingsURLString)!) }
                } header: { Text("Reminders") } footer: { Text("Candles: 30 minutes before lighting every Friday, and at sunset on each night of Chanukah. Shema: 30 minutes before the latest time (Gra) every weekday.") }

                Section {
                    ForEach(local.follows) { f in
                        HStack {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(f.shul).font(.body.weight(.semibold))
                                Text("\(f.kind.capitalized) · around \(clock(f.minutes))").font(.footnote).foregroundStyle(Color.sub)
                            }
                            Spacer()
                            Button("Stop", role: .destructive) { Task { await Reminders.shared.unfollow(f) } }.buttonStyle(.borderless)
                        }
                    }
                } header: { Text("Daily minyan reminders") } footer: {
                    Text(local.follows.isEmpty ? "Tap any minyan and choose \"Remind me every day it meets\"." : "10 minutes before, at that day's time. Never on Shabbat or Yom Tov. Open the app at least once a week to keep them going.")
                }

                Section {
                    Label("Hold down on your Home Screen, tap Edit, then Add Widget, and search GN Events. On the Lock Screen, hold down and tap Customize.", systemImage: "square.grid.2x2").font(.subheadline)
                } header: { Text("Widgets") }

                Section("About") {
                    Link(destination: URL(string: "https://www.gnzmanim.com")!) { LabeledContent("Minyanim and zmanim", value: "gnzmanim.com") }
                    Link(destination: URL(string: "https://www.sefaria.org")!) { LabeledContent("Mishnah of the day", value: "Sefaria") }
                    LabeledContent("Version", value: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "")
                }

            }
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .task(id: store.admin) { if store.admin { apps = await store.applications() } }
            .task { await store.refreshAccount() }
        }
    }
}

/// Make, change or delete your account. There's no password: the account stays on this phone.
struct AccountView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var email = ""
    @State private var phone = ""
    @State private var busy = false
    @State private var confirm = false
    @State private var toApply = false

    var body: some View {
        let editing = store.account != nil
        Form {
            // Sign in with Apple: the quickest way in, it works on a new phone too, and it confirms the
            // email (admins need that).
            if store.account?.verified != true {
                Section {
                    SignInWithAppleButton(.continue) { req in
                        req.requestedScopes = [.fullName, .email]
                    } onCompletion: { result in
                        Task { await apple(result, editing) }
                    }
                    .signInWithAppleButtonStyle(.white)
                    .frame(height: 50)
                    .listRowInsets(EdgeInsets())
                    .listRowBackground(Color.clear)
                } footer: {
                    Text(editing ? "Confirms your email. If you were made an admin, this turns it on. Choose Share My Email when Apple asks."
                                 : "Choose Share My Email when Apple asks. Or fill in your name and email below.")
                }
            }
            Section {
                TextField("First and last name", text: $name).textContentType(.name)
                TextField("you@example.com", text: $email).textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never)
                TextField("Phone (optional)", text: $phone).textContentType(.telephoneNumber).keyboardType(.phonePad)
            } footer: {
                Text(editing ? "Admins see this when you apply to post or send a post." : "Just your name and email. Admins see them when you apply to post. There's no password: the account stays on this phone.")
            }
            Section {
                Button {
                    Task { await save(editing) }
                } label: { HStack { Text(editing ? "Save" : "Next: apply to post"); if busy { Spacer(); ProgressView() } } }
                .disabled(busy)
            }
            if editing {
                Section { Button("Delete account", role: .destructive) { confirm = true } }
            }
        }
        .navigationTitle(editing ? "Your account" : "Make your account")
        .navigationDestination(isPresented: $toApply) { ApplyView() }
        .onAppear {
            if let a = store.account { name = a.name; email = a.email; phone = a.phone ?? "" }
        }
        .confirmationDialog("Delete your account?", isPresented: $confirm, titleVisibility: .visible) {
            Button("Delete account", role: .destructive) {
                Task {
                    if case .failure(let e) = await store.deleteAccount() { Alerts.show("Not deleted", e.message) } else { dismiss() }
                }
            }
        } message: { Text("Your name, email and any posting approval are removed. Posts that are already live stay up.") }
    }

    private func apple(_ result: Result<ASAuthorization, Error>, _ editing: Bool) async {
        guard case .success(let auth) = result, let cred = auth.credential as? ASAuthorizationAppleIDCredential,
              let data = cred.identityToken, let token = String(data: data, encoding: .utf8) else {
            if case .failure(let e) = result, (e as? ASAuthorizationError)?.code == .canceled { return }
            Alerts.show("Sign in with Apple didn't work", "Try again, or fill in your name and email.")
            return
        }
        let full = [cred.fullName?.givenName, cred.fullName?.familyName].compactMap { $0 }.joined(separator: " ")
        busy = true
        defer { busy = false }
        switch await store.appleSignIn(token: token, name: full.isEmpty ? name.trimmed.nilIfEmpty : full) {
        case .failure(let e): Alerts.show("Not signed in", e.message)
        case .success:
            if store.admin { dismiss(); Alerts.show("You're an admin", "You can post straight away, approve posts and star the important ones.") }
            else if editing { dismiss() }
            else if store.canPost { dismiss() }
            else { toApply = true }
        }
    }

    private func save(_ editing: Bool) async {
        guard !name.trimmed.isEmpty else { Alerts.show("Add your name"); return }
        guard Rx.test(#"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, email.trimmed) else { Alerts.show("That email doesn't look right"); return }
        busy = true
        defer { busy = false }
        let r = editing
            ? await store.updateAccount(name: name.trimmed, email: email.trimmed, phone: phone.trimmed)
            : await store.createAccount(name: name.trimmed, email: email.trimmed, phone: phone.trimmed.nilIfEmpty)
        switch r {
        case .failure(let e): Alerts.show("Not saved", e.message)
        case .success: if editing { dismiss() } else { toApply = true }
        }
    }
}

/// Ask the admins for permission to post.
struct ApplyView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var org = ""
    @State private var role = ""
    @State private var reason = ""
    @State private var phone = ""
    @State private var busy = false

    var body: some View {
        Form {
            Section("Who do you post for?") { TextField("A shul, school, organization, or just yourself", text: $org) }
            Section("Your role (optional)") { TextField("Rabbi, gabbai, program director…", text: $role) }
            Section("What would you post?") { TextField("For example: weekly shiur times and youth events", text: $reason, axis: .vertical).lineLimit(3...8) }
            if store.account?.phone?.isEmpty != false {
                Section("Phone (optional)") { TextField("If an admin needs to check with you", text: $phone).keyboardType(.phonePad) }
            }
            Section {
                Button { Task { await send() } } label: { HStack { Text("Send application"); if busy { Spacer(); ProgressView() } } }.disabled(busy)
            } footer: { Text("An admin checks it, usually within a day.") }
        }
        .navigationTitle("Apply to post")
        .onAppear { if let a = store.account?.app { org = a.org; role = a.role ?? ""; reason = a.reason } }
    }

    private func send() async {
        guard !org.trimmed.isEmpty else { Alerts.show("Say who you post for", "Tell the admins who you post for."); return }
        guard !reason.trimmed.isEmpty else { Alerts.show("Tell the admins what you'd post"); return }
        busy = true
        defer { busy = false }
        switch await store.apply(org: org.trimmed, role: role.trimmed.nilIfEmpty, reason: reason.trimmed, phone: phone.trimmed.nilIfEmpty) {
        case .failure(let e): Alerts.show("Not sent", e.message)
        case .success:
            Alerts.show("Application sent", "You'll see the New post button in Settings once an admin approves it.")
            dismiss()
        }
    }
}

/// The posts you sent, live or still waiting.
struct MyPostsView: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    @Environment(\.dismiss) private var dismiss
    @State private var list: [Post]?
    @State private var failed = false
    @State private var deleting: Post?

    var body: some View {
        List {
            if let list {
                if list.isEmpty { Text("You haven't posted yet.").foregroundStyle(Color.sub) }
                ForEach(list) { p in
                    HStack(spacing: 12) {
                        Thumb(url: p.imageURL, tint: p.tint, size: 54)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(p.title).font(.headline).lineLimit(2)
                            Text(p.isPending ? "Waiting for an admin" : "Live").font(.caption.weight(.semibold)).foregroundStyle(p.isPending ? Color.coral : Color.teal)
                        }
                    }
                    .swipeActions {
                        Button("Delete", role: .destructive) { deleting = p }
                        Button("Edit") { router.addPost = .init(editId: p.id) }.tint(.deep)
                    }
                }
            } else if failed {
                Text("Can't load your posts right now. Pull down to try again.").foregroundStyle(Color.sub)
            } else {
                ProgressView()
            }
        }
        .navigationTitle("My posts")
        .toolbar { if store.canPost { Button("New post", systemImage: "plus") { router.addPost = .init() } } }
        .refreshable { await load() }
        .task { await load() }
        .confirmationDialog("Delete this post?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }), titleVisibility: .visible, presenting: deleting) { p in
            Button("Delete", role: .destructive) {
                Task { if await store.remove(p.id) { await load() } else { Alerts.show("Not deleted", "Check your connection and try again.") } }
            }
        } message: { _ in Text("It's removed for everyone.") }
    }

    private func load() async {
        let r = await store.myPosts()
        failed = r == nil
        list = r
    }
}

/// Admins decide who may post.
struct ReviewView: View {
    @Environment(Store.self) private var store
    @State private var list: [Account]?

    var body: some View {
        List {
            if let list {
                if list.isEmpty { Text("No one has applied yet.").foregroundStyle(Color.sub) }
                ForEach(list) { a in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(a.name).font(.headline)
                        Text([a.email, a.phone].compactMap { $0?.nilIfEmpty }.joined(separator: " · ")).font(.footnote).foregroundStyle(Color.sub).textSelection(.enabled)
                        if let app = a.app {
                            Text([app.org, app.role].compactMap { $0?.nilIfEmpty }.joined(separator: " · ")).font(.subheadline.weight(.semibold))
                            Text(app.reason).font(.subheadline)
                            HStack {
                                switch app.status {
                                case "pending":
                                    Button("Approve") { decide(a, "approve") }.buttonStyle(.borderedProminent).foregroundStyle(.black)
                                    Button("Turn down") { decide(a, "deny") }.buttonStyle(.bordered)
                                case "approved":
                                    Text("Can post").foregroundStyle(Color.teal)
                                    Spacer()
                                    Button("Turn off posting") { decide(a, "revoke") }.buttonStyle(.bordered)
                                default:
                                    Text(app.status == "denied" ? "Turned down" : "Posting turned off").foregroundStyle(Color.coral)
                                    Spacer()
                                    Button("Approve after all") { decide(a, "approve") }.buttonStyle(.bordered)
                                }
                            }
                            .font(.subheadline.weight(.semibold))
                            .padding(.top, 4)
                        }
                    }
                    .padding(.vertical, 4)
                }
            } else {
                ProgressView()
            }
        }
        .navigationTitle("Applications")
        .refreshable { list = await store.applications() }
        .task { list = await store.applications() }
    }

    private func decide(_ a: Account, _ how: String) {
        Task { await store.decide(a.id, how); list = await store.applications() }
    }
}
