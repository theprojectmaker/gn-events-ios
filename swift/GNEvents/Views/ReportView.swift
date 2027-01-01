import SwiftUI

/// Tell the admins about something wrong in the app.
struct ReportView: View {
    static let kinds = [("times", "A wrong time"), ("text", "A mistake in a text"), ("post", "A post"), ("app", "The app doesn't work right"), ("other", "Something else")]
    @State var about = "app"
    /// The page it was opened from.
    var page = ""
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @State private var email = ""
    @State private var busy = false
    /// After Send: true when it went, false when it waits on the phone. The page closes on OK.
    @State private var outcome: Bool?

    var body: some View {
        Form {
            Section {
                Picker("About", selection: $about) { ForEach(Self.kinds, id: \.0) { Text($0.1).tag($0.0) } }
                TextField("What's wrong?", text: $text, axis: .vertical).lineLimit(4...12)
            }
            Section {
                TextField("Email (optional)", text: $email).textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
            } footer: {
                Text("Only if you want an answer. \(page.isEmpty ? "The" : "The page you were on and the") app and iOS versions are sent too.")
            }
            Section {
                Button { Task { await send() } } label: { HStack { Text("Send"); if busy { Spacer(); ProgressView() } } }
                    .disabled(busy || text.trimmed.isEmpty)
            }
        }
        .navigationTitle("Report a problem")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { if !page.isEmpty { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } } }
        .alert(outcome == true ? "Thank you" : "Saved on your phone", isPresented: Binding(get: { outcome != nil }, set: { _ in })) {
            Button("OK") { dismiss() }
        } message: {
            Text(outcome == true ? "Your report was sent to the admins." : "It couldn't be sent right now. It will be sent by itself when you open the app again.")
        }
        .onAppear { if email.isEmpty { email = store.account?.email ?? "" } }
    }

    private func send() async {
        let mail = email.trimmed
        guard mail.isEmpty || Rx.test(#"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, mail) else { Alerts.show("That email doesn't look right"); return }
        busy = true
        defer { busy = false }
        let info = Bundle.main.infoDictionary
        let sent = await store.report(Report(
            id: UUID().uuidString.lowercased(), about: about, text: text.trimmed, page: page.nilIfEmpty, email: mail.nilIfEmpty,
            app: "\(info?["CFBundleShortVersionString"] as? String ?? "") (\(info?["CFBundleVersion"] as? String ?? ""))", ios: UIDevice.current.systemVersion))
        outcome = sent
    }
}

/// Admins read the reports here, and delete the ones that are dealt with.
struct ReportsView: View {
    @Environment(Store.self) private var store
    @State private var list: [Report]?
    @State private var failed = false

    var body: some View {
        List {
            if let list {
                if list.isEmpty { Text("No problems reported.").foregroundStyle(Color.sub) }
                ForEach(list) { r in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(ReportView.kinds.first { $0.0 == r.about }?.1 ?? "Problem").font(.headline)
                        Text(r.text).textSelection(.enabled)
                        Text([r.at.map(ago), r.page, r.email, r.app.map { "App \($0)" }, r.ios.map { "iOS \($0)" }].compactMap { $0 }.joined(separator: " · "))
                            .font(.footnote).foregroundStyle(Color.sub).textSelection(.enabled)
                    }
                    .padding(.vertical, 4)
                    .swipeActions { Button("Delete", role: .destructive) { Task { await store.deleteReport(r.id); await load() } } }
                }
            } else if failed { Text("Can't load the reports right now. Pull down to try again.").foregroundStyle(Color.sub) } else { ProgressView() }
        }
        .navigationTitle("Problem reports")
        .refreshable { await load() }
        .task { await load() }
    }

    private func load() async { let r = await store.reports(); failed = r == nil; list = r }
}
