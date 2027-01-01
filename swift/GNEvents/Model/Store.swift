import Foundation
import Observation

enum API {
    static let origin = "https://gn-events-posts.pages.dev"
    static let base = origin + "/api"
}

struct Application: Codable, Hashable {
    var org: String
    var role: String?
    var reason: String
    var status: String // pending | approved | denied | revoked
    var note: String?
    var at: String
    var decidedAt: String?
}

/// Your GN Events account: a name and email the admins can see, kept on this phone with a secret key.
struct Account: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var email: String
    var phone: String?
    var org: String?
    var role: String // member | poster | admin
    var verified: Bool? // the email was confirmed with Sign in with Apple
    var app: Application?
    var createdAt: String

    var firstName: String { String(name.split(separator: " ").first ?? "") }
}

/// Something wrong in the app, told to the admins.
struct Report: Codable, Identifiable, Hashable {
    var id: String
    var about: String
    var text: String
    var page: String?
    var email: String?
    var app: String?
    var ios: String?
    var at: String?
}

typealias Outcome = Result<Void, AppError>

/// Posts are shared: everyone sees the same feed from the GN Events server. A post someone sends is
/// hidden until an admin approves it. The last feed is kept on the phone so the app works offline.
@Observable @MainActor
final class Store {
    static let shared = Store()

    var posts: [Post] = []
    var ready = false
    var online = true
    var account: Account?
    private(set) var adminCode: String?
    private var accountKey: String?

    /// Admins are accounts whose email is on the server's admin list and was confirmed with Apple.
    /// (An admin code from the old app still works on phones that already had one.)
    var admin: Bool { adminCode != nil || account?.role == "admin" }
    var canPost: Bool { admin || account?.role == "poster" }
    var live: [Post] {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-sampleEvents") { return posts.filter { !$0.isPending } + samples }
        #endif
        return posts.filter { !$0.isPending }
    }
    #if DEBUG
    /// `-sampleEvents`: made-up coming events, only on this device, to see the pages with something on them.
    private var samples: [Post] {
        (1...4).map { i in
            Post(id: "sample\(i)", kind: "event", title: "Sample event \(i)", body: "Only for testing.", date: Day.add(Day.iso(), i * 2), time: "7:30 PM",
                 location: "Sample hall", image: i == 3 ? nil : posts.first { $0.image != nil }?.image, createdAt: "2026-12-20T12:00:00Z", status: "live")
        }
    }
    #endif
    var pending: [Post] { posts.filter(\.isPending) }

    private static let offline = "No internet connection. Try again when you're online."
    private var feedFile: URL {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("feed.json")
    }

    private init() {
        _ = Local.shared // runs the one-time move from the old app first
        adminCode = Keychain.get("admin")
        accountKey = Keychain.get("accountKey")
        if let d = UserDefaults.standard.data(forKey: "account") { account = try? JSONDecoder().decode(Account.self, from: d) }
        if let d = try? Data(contentsOf: feedFile), let l = try? JSONDecoder().decode([Post].self, from: d) { posts = l }
    }

    // ---- talking to the server ----
    private func request(_ path: String, method: String = "GET", body: Any? = nil) async throws -> (Int, Data) {
        var r = URLRequest(url: URL(string: API.base + path)!)
        r.httpMethod = method
        r.timeoutInterval = 20
        r.setValue("application/json", forHTTPHeaderField: "content-type")
        if let adminCode { r.setValue(adminCode, forHTTPHeaderField: "x-admin") }
        if let accountKey { r.setValue(accountKey, forHTTPHeaderField: "x-account") }
        if let body { r.httpBody = try JSONSerialization.data(withJSONObject: body) }
        let (data, resp) = try await URLSession.shared.data(for: r)
        return ((resp as? HTTPURLResponse)?.statusCode ?? 0, data)
    }

    private func errorText(_ data: Data, _ fallback: String) -> String {
        ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any])?["error"] as? String ?? fallback
    }

    func refresh() async {
        defer { ready = true }
        do {
            let (status, data) = try await request("/posts")
            guard status == 200 else { throw AppError(message: "\(status)") }
            let list = try JSONDecoder().decode([Post].self, from: data)
            posts = list
            online = true
            if let d = try? JSONEncoder().encode(list.filter { !$0.isPending }) { try? d.write(to: feedFile) }
            NewPosts.seen(list.filter { !$0.isPending }) // what you can see here needs no notification
        } catch {
            online = false
        }
    }

    /// Sends a new post, or saves changes to `editId`. Returns whether it went live at once.
    func submit(_ fields: [String: Any], editId: String?) async -> Result<Bool, AppError> {
        do {
            let (status, data) = try await request("/posts" + (editId.map { "/\($0)" } ?? ""), method: editId == nil ? "POST" : "PUT", body: fields)
            guard (200..<300).contains(status) else { return .failure(AppError(message: errorText(data, "Could not send the post. Try again."))) }
            let live = ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any])?["status"] as? String == "live"
            await refresh()
            return .success(live)
        } catch {
            return .failure(AppError(message: Self.offline))
        }
    }

    var hasAdminCode: Bool { adminCode != nil }

    func signOut() {
        Keychain.set("admin", nil)
        adminCode = nil
        posts = posts.filter { !$0.isPending }
    }

    /// Admins: mark a post important (a star, and it comes first) or take the star off.
    func star(_ id: String, _ on: Bool) async {
        if let i = posts.firstIndex(where: { $0.id == id }) { posts[i].starred = on ? true : nil }
        guard let (status, _) = try? await request("/posts/\(id)/star", method: "POST", body: ["on": on]), status == 200 else {
            await refresh(); Alerts.show("Couldn't change the star", "Check your connection and try again."); return
        }
        await refresh()
    }

    func approve(_ id: String) async {
        _ = try? await request("/posts/\(id)/approve", method: "POST")
        await refresh()
    }

    @discardableResult
    func remove(_ id: String) async -> Bool {
        let ok = (try? await request("/posts/\(id)", method: "DELETE"))?.0 == 200
        await refresh()
        return ok
    }

    // ---- your account ----
    private func keep(_ a: Account?, key: String? = nil) {
        if let key { accountKey = key; Keychain.set("accountKey", key) }
        account = a
        if let a, let d = try? JSONEncoder().encode(a) {
            UserDefaults.standard.set(d, forKey: "account")
        } else {
            UserDefaults.standard.removeObject(forKey: "account")
            accountKey = nil
            Keychain.set("accountKey", nil)
        }
    }

    private struct AccountReply: Decodable { var account: Account?; var key: String? }

    func refreshAccount() async {
        guard accountKey != nil, let (status, data) = try? await request("/account") else { return }
        if status == 401 { keep(nil) } // removed on the server
        else if let a = try? JSONDecoder().decode(AccountReply.self, from: data).account { keep(a) }
    }

    func createAccount(name: String, email: String, phone: String?) async -> Outcome {
        do {
            var body: [String: Any] = ["name": name, "email": email]
            if let phone { body["phone"] = phone }
            let (status, data) = try await request("/account", method: "POST", body: body)
            guard status == 201, let r = try? JSONDecoder().decode(AccountReply.self, from: data), let a = r.account, let k = r.key else {
                return .failure(AppError(message: errorText(data, "Could not make the account.")))
            }
            keep(a, key: k)
            return .success(())
        } catch { return .failure(AppError(message: Self.offline)) }
    }

    /// Sign in with Apple: makes an account, links it to the one on this phone, or brings an account back
    /// on a new phone. It confirms the email, which is what admin rights depend on.
    func appleSignIn(token: String, name: String?) async -> Outcome {
        do {
            var body: [String: Any] = ["token": token]
            if let name, !name.isEmpty { body["name"] = name }
            let (status, data) = try await request("/account/apple", method: "POST", body: body)
            guard status == 200, let r = try? JSONDecoder().decode(AccountReply.self, from: data), let a = r.account else {
                return .failure(AppError(message: errorText(data, "Could not sign in with Apple.")))
            }
            keep(a, key: r.key)
            await refresh()
            return .success(())
        } catch { return .failure(AppError(message: Self.offline)) }
    }

    func updateAccount(name: String, email: String, phone: String) async -> Outcome {
        do {
            let (status, data) = try await request("/account", method: "PUT", body: ["name": name, "email": email, "phone": phone])
            guard status == 200, let a = try? JSONDecoder().decode(AccountReply.self, from: data).account else {
                return .failure(AppError(message: errorText(data, "Could not save.")))
            }
            keep(a)
            return .success(())
        } catch { return .failure(AppError(message: Self.offline)) }
    }

    func deleteAccount() async -> Outcome {
        do {
            let (status, data) = try await request("/account", method: "DELETE")
            guard status == 200 || status == 401 else { return .failure(AppError(message: errorText(data, "Could not delete the account."))) }
            keep(nil)
            return .success(())
        } catch { return .failure(AppError(message: Self.offline)) }
    }

    func apply(org: String, role: String?, reason: String, phone: String?) async -> Outcome {
        do {
            var body: [String: Any] = ["org": org, "reason": reason]
            if let role { body["role"] = role }
            if let phone { body["phone"] = phone }
            let (status, data) = try await request("/apply", method: "POST", body: body)
            guard status == 200, let a = try? JSONDecoder().decode(AccountReply.self, from: data).account else {
                return .failure(AppError(message: errorText(data, "Could not send the application.")))
            }
            keep(a)
            return .success(())
        } catch { return .failure(AppError(message: Self.offline)) }
    }

    /// The posts you sent, live or still waiting. nil = could not load.
    func myPosts() async -> [Post]? {
        guard let (status, data) = try? await request("/mine"), status == 200 else { return nil }
        return try? JSONDecoder().decode([Post].self, from: data)
    }

    // ---- problem reports ----
    private var unsent: [Report] {
        get { UserDefaults.standard.data(forKey: "unsentReports").flatMap { try? JSONDecoder().decode([Report].self, from: $0) } ?? [] }
        set { UserDefaults.standard.set(try? JSONEncoder().encode(newValue), forKey: "unsentReports") }
    }

    /// Sends a report. One that can't go now is kept and tried again each time the app opens.
    func report(_ r: Report) async -> Bool {
        unsent.append(r)
        await sendReports()
        return !unsent.contains { $0.id == r.id }
    }

    func sendReports() async {
        for r in unsent {
            guard let d = try? JSONEncoder().encode(r), let body = try? JSONSerialization.jsonObject(with: d),
                  let (status, _) = try? await request("/report", method: "POST", body: body) else { return }
            // 400: the server will never take it. Anything else that isn't a yes is worth another try later.
            if status == 201 || status == 400 { unsent.removeAll { $0.id == r.id } } else { return }
        }
    }

    func reports() async -> [Report]? {
        guard let (status, data) = try? await request("/admin/reports"), status == 200 else { return nil }
        return try? JSONDecoder().decode([Report].self, from: data)
    }

    func deleteReport(_ id: String) async {
        if (try? await request("/admin/reports/\(id)", method: "DELETE"))?.0 != 200 { Alerts.show("Not deleted", "Check your connection and try again.") }
    }

    // ---- admin: who may post ----
    func applications() async -> [Account]? {
        guard let (status, data) = try? await request("/admin/applications"), status == 200 else { return nil }
        return try? JSONDecoder().decode([Account].self, from: data)
    }

    func decide(_ id: String, _ how: String) async {
        _ = try? await request("/admin/applications/\(id)/\(how)", method: "POST", body: [String: String]())
    }

    // ---- announcements you haven't seen ----
    var missed: [Post] {
        let seen = Local.shared.seenAt
        return live.filter { !$0.isEvent && $0.createdAt > seen }
    }
}
