import Foundation
import Combine

@MainActor final class AppModel: ObservableObject {
    @Published var member: Member?
    @Published var loading = true
    @Published var needsTwoFactor = false
    @Published var needsMfaSetup = false
    @Published var passkeySecondFactor = false
    var loginHandoff: NativeLoginHandoff?
    private var loginExpiry: Task<Void, Never>?
    @Published var error: String?
    @Published var notice: String?
    @Published var deepLinkPost: String?
    @Published var deletionPhase: AccountDeletionPhase = .idle
    @Published var deletionClearingLocalData = false
    private(set) var authenticationGeneration = 0
    private var restoreGeneration = 0
    @Published private(set) var initialProfileVersion = 0
    private var profileInitialization: (id: UUID, memberID: String, task: Task<Bool, Never>)?
    @Published private(set) var historySharingBusy = false
    @Published private(set) var historySharingNotice: String?
    @Published private(set) var historySharingVersion = 0
    private var historySharingNeedsRetry = false
    private var sceneIsActive = false
    @Published private(set) var foregroundVersion = 0
    func refreshForeground() async {
        await api.invalidateReads()
        await restore()
        if sceneIsActive { foregroundVersion += 1 }
        await refreshHistoricalPosts()
    }
    private var historySharing: (id: UUID, task: Task<Void, Never>)?
    let vault = CryptoVault()
    let api = API.shared
    var canWriteSocial: Bool { member?.access.writesSocial == true }
    func restore(bootstrapRequest: (@MainActor (String) async throws -> JSON)? = nil) async {
        #if DEBUG
        if bootstrapRequest == nil && (ProcessInfo.processInfo.arguments.contains("--ui-testing") || ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil) { loading = false; return }
        #endif
        restoreGeneration += 1
        let attempt = restoreGeneration, generation = authenticationGeneration
        var expectedGeneration = generation
        loading = true; defer { if restoreGeneration == attempt { loading = false } }
        do {
            let bootstrap = try await NativeMemberBootstrap.fetch { path in
                if let bootstrapRequest { return try await bootstrapRequest(path) }
                return try await self.api.social(path)
            }
            guard restoreGeneration == attempt, authenticationGeneration == generation else { return }
            if member?.id != bootstrap.member.id { acceptAuthenticatedMember(bootstrap.member) }
            else { member = bootstrap.member }
            let acceptedGeneration = authenticationGeneration
            expectedGeneration = acceptedGeneration
            try await vault.load(member: bootstrap.member, startupDevices: bootstrap.devices,
                                 isCurrent: { self.restoreGeneration == attempt && self.authenticationGeneration == acceptedGeneration })
        } catch is CancellationError { return }
        catch {
            guard restoreGeneration == attempt, authenticationGeneration == expectedGeneration else { return }
            cancelHistoricalPostSharing(); member = nil; vault.clear()
            if case PorchError.api(code: "MFA_SETUP_REQUIRED", message: _, details: _) = error { needsMfaSetup = true; needsTwoFactor = false; self.error = nil }
            else { needsMfaSetup = false; self.error = NativeMemberBootstrap.isSignedOut(error) ? nil : error.localizedDescription }
        }
    }
    func signIn(email: String, password: String) async throws {
        clearLoginHandoff()
        let generation = authenticationGeneration
        let parameters = try await api.auth("password-parameters", body: .object(["email": .string(email)]))
        var credential = try PasswordAccess.credential(password, salt: parameters["salt"].string ?? "")
        var legacy = false
        let result: JSON
        do { result = try await api.auth("sign-in/email", body: .object(["email": .string(email), "password": .string(credential)])) }
        catch PorchError.api(code: "INVALID_EMAIL_OR_PASSWORD", message: _, details: _) {
            credential = password; legacy = true
            result = try await api.auth("sign-in/email", body: .object(["email": .string(email), "password": .string(password)]))
        }
        guard authenticationGeneration == generation else { throw CancellationError() }
        loginHandoff = NativeLoginHandoff(email: email.lowercased().trimmingCharacters(in: .whitespacesAndNewlines), password: password, credential: credential, legacy: legacy)
        loginExpiry = Task { [weak self] in try? await Task.sleep(for: .seconds(600)); if !Task.isCancelled { self?.clearLoginHandoff() } }
        if result["twoFactorRedirect"].boolean { needsTwoFactor = true; passkeySecondFactor = result["twoFactorMethods"].array.contains(.string("passkey")); loginHandoff?.credential = nil; return }
        try await finishSignIn()
    }
    func clearLoginHandoff() { loginExpiry?.cancel(); loginExpiry = nil; loginHandoff = nil }
    func bindLoginHandoff() async throws {
        guard let pending = loginHandoff else { return }
        let session = try await api.auth("get-session", method: "GET")
        guard loginHandoff === pending else { throw CancellationError() }
        guard session["user"]["email"].string?.lowercased() == pending.email, let id = session["user"]["id"].string else { clearLoginHandoff(); throw CancellationError() }
        pending.memberID = id
    }
    func beginInitialAuthenticator(password: String) async throws -> JSON {
        if !password.isEmpty {
            let session = try await api.auth("get-session", method: "GET")
            let credential = try await PasswordAccess.authenticatedCredential(password, api: api)
            clearLoginHandoff()
            loginHandoff = NativeLoginHandoff(email: session["user"]["email"].string ?? "", password: password, credential: credential, legacy: credential == password)
            loginExpiry = Task { [weak self] in try? await Task.sleep(for: .seconds(600)); if !Task.isCancelled { self?.clearLoginHandoff() } }
        }
        try await bindLoginHandoff()
        guard let pending = loginHandoff, pending.valid, let credential = pending.credential else { throw PorchError.message("Sign out and sign in again, then try again.") }
        pending.credential = nil
        return try await api.request("/api/auth/two-factor/enable", method: "POST", body: .object(["password": .string(credential)]))
    }
    func useSignInPasskey(registration: Bool) async throws {
        let prefix = "two-factor/passkey/"
        let options = try await api.auth(prefix + (registration ? "register-options" : "options"), body: .object([:]))
        let response = try await SignInPasskey.shared.perform(options: options, registration: registration)
        _ = try await api.auth(prefix + (registration ? "register" : "verify"), body: .object(["response": response]))
        try await finishSignIn()
    }
    private func finishPasswordVault(member: Member) async throws {
        guard let pending = loginHandoff, pending.valid, pending.memberID == member.id else { return }
        if vault.unlocked { clearLoginHandoff(); return }
        if vault.devices.isEmpty && pending.legacy {
            let salt = try PasswordAccess.random(16).base64EncodedString()
            _ = try await api.auth("upgrade-password-credential", body: .object(["currentPassword": .string(pending.password), "newPassword": .string(PasswordAccess.credential(pending.password, salt: salt)), "passwordSalt": .string(salt)]))
            pending.legacy = false
        }
        guard loginHandoff === pending, self.member?.id == member.id else { throw CancellationError() }
        do {
            try await vault.setupOrUnlockPassword(member: member, password: pending.password, isCurrent: { self.loginHandoff === pending && self.member?.id == member.id })
            clearLoginHandoff()
        } catch { self.error = error.localizedDescription }
    }
    func acceptAuthenticatedMember(_ member: Member) { cancelHistoricalPostSharing(); historySharingNeedsRetry = false; historySharingNotice = nil; authenticationGeneration += 1; deletionPhase = .idle; self.member = member; needsTwoFactor = false; needsMfaSetup = false }
    func finishSignIn() async throws {
        try await bindLoginHandoff()
        let generation = authenticationGeneration
        let bootstrap: NativeMemberBootstrap
        do { bootstrap = try await NativeMemberBootstrap.fetch { try await self.api.social($0) } }
        catch PorchError.api(code: "MFA_SETUP_REQUIRED", message: _, details: _) {
            guard authenticationGeneration == generation else { throw CancellationError() }
            cancelHistoricalPostSharing(); vault.clear(); member = nil; needsTwoFactor = false; needsMfaSetup = true; return
        }
        guard authenticationGeneration == generation else { throw CancellationError() }
        acceptAuthenticatedMember(bootstrap.member)
        let acceptedGeneration = authenticationGeneration
        try await vault.load(member: bootstrap.member, startupDevices: bootstrap.devices,
                             isCurrent: { self.authenticationGeneration == acceptedGeneration })
        try await finishPasswordVault(member: bootstrap.member)
    }
    func verifySecondFactor(code:String,backup:Bool) async throws { _ = try await api.auth(backup ? "two-factor/verify-backup-code":"two-factor/verify-totp",body:.object(["code":.string(code),"trustDevice":.bool(false)])); try await finishSignIn() }
    func signOut() async {
        clearLoginHandoff(); passkeySecondFactor = false
        authenticationGeneration += 1
        if deletionPhase != .accepted { deletionPhase = .idle }
        profileInitialization?.task.cancel(); profileInitialization = nil
        cancelHistoricalPostSharing(); historySharingNotice = nil; historySharingNeedsRetry = false
        await NativeNotifications.shared.signOut(model: self)
        _ = try? await api.auth("sign-out", body: .object([:])); await api.clearSession(); vault.clear(); SecureStore.clear(); clearTemporaryArchives(); member = nil; needsTwoFactor = false; needsMfaSetup = false
    }
    /// A wallpaper is cosmetic: enrollment and access stay successful if this save is unavailable.
    func initializeProfileWallpaper() async {
        guard let member, member.raw["status"].string == "active", vault.unlocked else { return }
        if let pending = profileInitialization, pending.memberID == member.id { _ = await pending.task.value; return }
        profileInitialization?.task.cancel()
        let initializationID = UUID()
        let task = Task { @MainActor [weak self] () -> Bool in
            guard let self else { return false }
            do {
                return try await InitialProfileWallpaper.initialize(read: {
                    try Task.checkCancellation()
                    guard self.member?.id == member.id, self.vault.unlocked else { throw CancellationError() }
                    return try await self.api.social("/me")
                }, create: { payload in
                    try Task.checkCancellation()
                    guard self.member?.id == member.id, self.vault.unlocked else { throw CancellationError() }
                    let original: JSON = .object(["revision": .number(1), "createdAt": .string(PorchDate.string())])
                    let envelope = try await self.vault.seal(payload, member: member, kind: "profile", audience: "connections", id: member.id, original: original)
                    try Task.checkCancellation()
                    guard self.member?.id == member.id, self.vault.unlocked else { throw CancellationError() }
                    _ = try await self.api.social("/profiles/me", method: "PUT", body: .object(["envelope": envelope]))
                })
            } catch { return false } // Retry on a later unlock or wall visit; never clear keys or prevent entry.
        }
        profileInitialization = (initializationID, member.id, task)
        let created = await task.value
        if profileInitialization?.id == initializationID { profileInitialization = nil }
        if created, self.member?.id == member.id { initialProfileVersion += 1 }
    }
    func cancelHistoricalPostSharing() {
        historySharing?.task.cancel(); historySharing = nil; historySharingBusy = false
    }
    func setSceneActive(_ active: Bool) {
        sceneIsActive = active
        if !active {
            cancelHistoricalPostSharing(); vault.clearPresentationCache()
            Task { await api.invalidateReads() }
        }
    }
    /// Sharing policy comes from the server's explicit per-connection choice.
    /// Older connections are not upgraded by opening the app. Bound one pass
    /// to twenty posts and stop mutations when the account or scene changes.
    func refreshHistoricalPosts(retry: Bool = false) async {
        guard sceneIsActive, let member, member.access.writesSocial, vault.unlocked, historySharing == nil,
              retry || !historySharingNeedsRetry else { return }
        let generation = authenticationGeneration, runID = UUID()
        historySharingBusy = true; historySharingNotice = nil; historySharingNeedsRetry = false
        let task = Task { @MainActor [weak self] in
            guard let self else { return }
            @MainActor func check() throws {
                try Task.checkCancellation()
                guard self.member?.id == member.id, self.authenticationGeneration == generation,
                      self.member?.access.writesSocial == true, self.vault.unlocked,
                      self.sceneIsActive, self.deletionPhase == .idle else { throw CancellationError() }
            }
            var changed = false
            do {
                var cursor: String?, count = 0, pages = 0
                var seen = Set<String>()
                repeat {
                    try check()
                    var query = URLComponents()
                    if let cursor { query.queryItems = [URLQueryItem(name: "cursor", value: cursor)] }
                    let page = try await self.api.social("/posts/audience-refresh" + (query.percentEncodedQuery.map { "?" + $0 } ?? ""))
                    try check()
                    guard case .array(let candidates) = page["items"], candidates.count <= 10,
                          page["next_cursor"] == .null || page["next_cursor"].string != nil else { throw PorchError.message("The history-sharing queue is unavailable.") }
                    pages += 1
                    for row in candidates {
                        guard count < 20 else { break }
                        guard let postID = row["id"].string, UUID(uuidString: postID) != nil,
                              seen.insert(postID).inserted else { throw PorchError.message("The history-sharing queue is unavailable.") }
                        try await HistoricalPostSharing.refresh(postID: postID, memberID: member.id, io: .init(
                            readPost: { try check(); return try await self.api.social("/posts/" + $0) },
                            readAudience: { try check(); return try await self.api.social("/posts/" + $0 + "/audience-refresh/audience") },
                            readPhoto: { id in try check(); let bytes = try await self.api.bytes("/api/v1/media/" + id + "/bytes"); return try JSONDecoder().decode(JSON.self, from: bytes) },
                            open: { try check(); return try await self.vault.open($0) },
                            seal: { payload, context, snapshot in
                                try check()
                                guard let id = context["id"].string, let kind = context["kind"].string, let audience = context["audience"].string else { throw PorchError.message("The encrypted post context is unavailable.") }
                                return try await self.vault.seal(payload, member: member, kind: kind, audience: audience, id: id,
                                    parent: context["parentId"].string, expiry: context["expiresAt"].string.flatMap(PorchDate.parse),
                                    original: context, historySnapshot: snapshot)
                            },
                            sign: { try check(); return try self.vault.sign($0) },
                            reservePhoto: { try check(); return try await self.api.social($0["stream_id"].string == nil ? "/media":"/videos", method: "POST", body: $0) },
                            uploadPhoto: { path, bytes in try check(); _ = try await self.api.bytes(path, method: "PUT", body: bytes) },
                            publish: { id, body in try check(); return try await self.api.social("/posts/" + id + "/audience-refresh", method: "POST", body: body) },
                            validatePhoto: { payload in
                                if payload["videoVersion"].integer==2 { _ = try SegmentedVideoCrypto.decode(JSONEncoder().encode(payload["video"]));return }
                                guard let encoded = payload["bytes"].string,
                                      let bytes = Data(base64Encoded: encoded) else { throw PorchError.message("A photo could not be opened.") }
                                if payload["mime"].string == "image/jpeg" { _ = try PhotoPipeline.safelyDecode(bytes) } else { guard try VideoContainer.mime(bytes) == payload["mime"].string else { throw PorchError.message("Video metadata mismatch.") } }
                            }, check: { try check() }))
                        try check(); count += 1; changed = true
                    }
                    cursor = page["next_cursor"].string
                    if cursor != nil && (count >= 20 || pages >= 4) {
                        self.historySharingNotice = "Earlier posts were shared. Continue to check for more."
                        self.historySharingNeedsRetry = true
                        break
                    }
                } while cursor != nil
                let photos = try NativePhotos(self)
                var after: String?, photoCount = 0
                repeat {
                    try check()
                    let page = try await photos.request("/photos/history-refresh" + (after.map { "?" + NativePhotos.query(["after": $0]) } ?? ""))
                    for photo in page["items"].array {
                        for grant in photo["grants"].array where grant["album_id"] == .null {
                            try check(); try await photos.refresh(photo, grant: grant)
                        }
                        photoCount += 1; self.historySharingVersion += 1
                    }
                    after = page["next"].string
                    if photoCount >= 20 && after != nil { self.historySharingNeedsRetry = true; self.historySharingNotice = "Earlier photos were shared. Continue to check for more."; break }
                } while after != nil
            } catch is CancellationError { /* Resume from a fresh source on a later foreground. */ }
            catch {
                guard !Task.isCancelled, self.member?.id == member.id, self.authenticationGeneration == generation else { return }
                self.historySharingNotice = "Some earlier posts could not be shared yet. Your account remains available."
                self.historySharingNeedsRetry = true
            }
            if changed, self.authenticationGeneration == generation { self.historySharingVersion += 1 }
            if self.historySharing?.id == runID { self.historySharing = nil; self.historySharingBusy = false }
        }
        historySharing = (runID, task)
        await task.value
    }
    private func clearTemporaryArchives() {
        let root=FileManager.default.temporaryDirectory
        guard let files=try? FileManager.default.contentsOfDirectory(at:root,includingPropertiesForKeys:nil) else{return}
        for url in files where url.lastPathComponent.hasPrefix("porchday-import-") || url.lastPathComponent.hasPrefix("porchday-export-") { try? FileManager.default.removeItem(at:url) }
    }
    func handleURL(_ url: URL) {
        guard let postID = ServerConfiguration.postID(from: url) else { return }
        deepLinkPost = postID
    }
    func perform(_ action: () async throws -> Void) async { error = nil; do { try await action() } catch is CancellationError { } catch { if !Task.isCancelled { self.error = error.localizedDescription } } }
}

@MainActor final class NativeLoginHandoff {
    let email: String
    let password: String
    var credential: String?
    var legacy: Bool
    var memberID: String?
    private let deadline = Date().addingTimeInterval(600)
    var valid: Bool { Date() < deadline }
    init(email: String, password: String, credential: String, legacy: Bool) { self.email = email; self.password = password; self.credential = credential; self.legacy = legacy }
}
