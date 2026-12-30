import Foundation
import Combine
import CryptoKit
import Porchcrypto

@MainActor final class CryptoVault: ObservableObject {
    @Published var device: Device? {
        didSet { if oldValue?.id != device?.id || oldValue?.revoked != device?.revoked { clearPresentationCache() } }
    }
    let avatars = ProfileAvatarCache()
    private var opened = NativeMemoryCache<JSON>(budget: 24 * 1024 * 1024)
    private var presentationGeneration = 0
    let images = NativeImageCache()
    func clearPresentationCache() { presentationGeneration += 1; opened.clear(); images.clear(); invalidateAvatars() }
    @Published private(set) var avatarVersion = 0
    func invalidateAvatars() { avatars.clear(); avatarVersion += 1 }
    @Published var devices: [Device] = []
    @Published var recoveryNote = ""
    private var access = MemberAccess(status: "unavailable")
    private var sessions: [String: PorchcryptoSession] = [:]
    private var pending: (device: JSON, recovery: JSON, id: String)?
    private let request: @MainActor (String, String, JSON?) async throws -> JSON
    private let readStored: @MainActor (String) throws -> Data?
    private let writeStored: @MainActor (Data, String) throws -> Void
    init(request: @escaping @MainActor (String, String, JSON?) async throws -> JSON = { path, method, body in
        try await API.shared.social(path, method: method, body: body)
    }, readStored: @escaping @MainActor (String) throws -> Data? = { try SecureStore.read($0) },
       writeStored: @escaping @MainActor (Data, String) throws -> Void = { try SecureStore.write($0, account: $1) }) {
        self.request = request; self.readStored = readStored; self.writeStored = writeStored
    }
    private func social(_ path: String, method: String = "GET", body: JSON? = nil) async throws -> JSON {
        try await request(path, method, body)
    }
    var unlocked: Bool { device != nil }
    var canDiscloseEvidence: Bool { access.readsSocial && device?.revoked == false }
    static func randomSecret() throws -> String { var error: NSError?; let value = PorchcryptoNewSecret(&error); if let error { throw error }; return value }
    private func generate(member: String, id: String, secret: String) throws -> JSON {
        var error: NSError?; let result = PorchcryptoGenerateDeviceKeys(member, id, secret, &error); if let error { throw error }; return try .parse(result)
    }
    private func recover(_ entry: JSON, secret: String) throws -> PorchcryptoSession {
        var error: NSError?; let result = PorchcryptoNewSession(entry["encrypted_private_key"].string, secret, entry["fingerprint"].string, &error)
        if let error { throw error }; guard let result else { throw PorchError.message("The recovery secret did not unlock this device.") }; return result
    }
    private func recoverEntry(_ entry: JSON, backup: JSON, memberID: String, secret: String) throws -> PorchcryptoSession {
        guard let ciphertext = entry["recovery_ciphertext"].string else { return try recover(entry, secret: secret) }
        let authority = try recover(backup["recovery"], secret: secret); defer { authority.close() }
        let binding: JSON = .object(["v": .number(1), "purpose": .string("porchday-device-backup"), "memberId": .string(memberID), "methodId": entry["id"], "requestId": .string(""), "recipientFingerprint": backup["recovery"]["fingerprint"]])
        var error: NSError?
        let value = authority.openRecoveryPayload(ciphertext, expectedBindingJSON: try binding.serialized(), authorPublicKey: entry["public_key"].string, error: &error)
        if let error { throw error }
        guard let armor = try JSON.parse(value).string else { throw PorchError.message("Invalid recovered device backup.") }
        let session = PorchcryptoSessionFromRecoveredKey(armor, entry["fingerprint"].string, &error)
        if let error { throw error }; guard let session else { throw PorchError.message("Invalid recovered device key.") }; return session
    }
    private func backupEntry(_ keys: JSON, id: String? = nil) -> JSON {
        var value: [String: JSON] = ["public_key": keys["publicKey"], "fingerprint": keys["fingerprint"], "encrypted_private_key": keys["encryptedPrivateKey"]]
        if let id { value["id"] = .string(id) }; return .object(value)
    }
    func load(member: Member, startupDevices: [JSON]? = nil, isCurrent: () -> Bool = { true }) async throws {
        guard isCurrent() else { throw CancellationError() }
        access = member.access
        guard access.managesData else { clear(); throw PorchError.message("Account data is unavailable while ownership is under review.") }
        let rows: [JSON]
        if let startupDevices { rows = startupDevices }
        else { rows = try await social("/devices")["items"].array }
        guard isCurrent() else { throw CancellationError() }
        devices = try rows.map(Device.init)
        if let current = device, let refreshed = availableDevice(member: member, preferredID: current.id) { device = refreshed; return }
        for session in sessions.values { session.close() }; sessions = [:]; device = nil
        guard let data = try readStored("device:\(member.id)"), let saved = try? JSONDecoder().decode(JSON.self, from: data), let activeID = saved["active"].string else { return }
        for value in saved["keys"].array {
            guard let fp = value["fingerprint"].string else { continue }; var error: NSError?
            let session = PorchcryptoSessionFromKeychain(value["armor"].string, fp, &error)
            if let error { throw error }; if let session { sessions[fp] = session }
        }
        device = availableDevice(member: member, preferredID: activeID)
    }
    private func availableDevice(member: Member, preferredID: String) -> Device? {
        let available = devices.filter { $0.memberID == member.id && sessions[$0.fingerprint] != nil && (!$0.revoked || access.restoresKeysLocally) }
        if access.restoresKeysLocally { return available.first(where: { !$0.revoked }) ?? available.first(where: { $0.id == preferredID }) ?? available.first }
        return available.first(where: { $0.id == preferredID })
    }
    func setupOrUnlockPassword(member: Member, password: String, isCurrent: () -> Bool = { true }) async throws {
        if !devices.isEmpty {
            let backup = try await social("/keys/backup")["envelope"]
            guard isCurrent() else { throw CancellationError() }
            guard backup["password_backup"] != .null else { return } // Existing recovery-secret accounts retain their flow.
            let secret = try PasswordAccess.unlock(backup["password_backup"], password: password, memberID: member.id, fingerprint: backup["recovery"]["fingerprint"].string ?? "")
            try await unlock(member: member, secret: secret)
            return
        }
        try member.access.requireSocialWrite()
        let secret = try Self.randomSecret(), id = UUID().uuidString.lowercased()
        let keys = try generate(member: member.id, id: id, secret: secret), recoveryKeys = try generate(member: member.id, id: "recovery", secret: secret)
        let entry = backupEntry(keys, id: id), recovery = backupEntry(recoveryKeys)
        let capsule = try PasswordAccess.protect(secret, password: password, memberID: member.id, fingerprint: recovery["fingerprint"].string ?? "")
        let backup: JSON = .object(["v": .number(1), "devices": .array([entry]), "recovery": recovery, "password_backup": capsule])
        let checked = try PasswordAccess.unlock(capsule, password: password, memberID: member.id, fingerprint: recovery["fingerprint"].string ?? "")
        try verifyRecoveryBackup(backup, memberID: member.id, secret: checked)
        guard isCurrent() else { throw CancellationError() }
        let raw: JSON = .object(["id": .string(id), "member_id": .string(member.id), "expected_member_id": .string(member.id), "public_key": entry["public_key"], "fingerprint": entry["fingerprint"], "name": .string("Apple device"), "authorization": .object(["type": .string("initial")]), "recovery_setup_version": .number(2), "recovery_public_key": recovery["public_key"], "backup": backup])
        _ = try await social("/devices", method: "POST", body: raw)
        let saved = try await social("/keys/backup")["envelope"]
        guard isCurrent(), saved["recovery"]["fingerprint"] == recovery["fingerprint"] else { throw CancellationError() }
        let savedSecret = try PasswordAccess.unlock(saved["password_backup"], password: password, memberID: member.id, fingerprint: recovery["fingerprint"].string ?? "")
        try verifyRecoveryBackup(saved, memberID: member.id, secret: savedSecret)
        let active = try Device(raw), session = try recover(entry, secret: secret)
        do { try persist(member: member, active: active, keys: [active.fingerprint: session]) } catch { session.close(); throw error }
        sessions[active.fingerprint] = session; device = active; devices = [active]; access = member.access
    }
    func passwordRecoverySecret(member: Member, password: String) async throws -> String {
        let backup = try await social("/keys/backup")["envelope"]
        let secret = try PasswordAccess.unlock(backup["password_backup"], password: password, memberID: member.id, fingerprint: backup["recovery"]["fingerprint"].string ?? "")
        try verifyRecoveryBackup(backup, memberID: member.id, secret: secret)
        return secret
    }
    func passwordBackupChange(member: Member, current: String, next: String) async throws -> JSON? {
        let backup = try await social("/keys/backup")["envelope"]
        guard backup["password_backup"] != .null else { return nil }
        let fingerprint = backup["recovery"]["fingerprint"].string ?? ""
        let secret = try PasswordAccess.unlock(backup["password_backup"], password: current, memberID: member.id, fingerprint: fingerprint)
        try verifyRecoveryBackup(backup, memberID: member.id, secret: secret)
        let nextBackup = try PasswordAccess.protect(secret, password: next, memberID: member.id, fingerprint: fingerprint)
        guard try PasswordAccess.unlock(nextBackup, password: next, memberID: member.id, fingerprint: fingerprint) == secret else { throw PorchError.message("Could not verify the updated backup.") }
        return .object(["previous": backup["password_backup"], "next": nextBackup])
    }
    func recoverPasswordReset(member: Member, recoverySecret: String, newPassword: String) async throws {
        let backup = try await social("/keys/backup")["envelope"]
        try verifyRecoveryBackup(backup, memberID: member.id, secret: recoverySecret)
        let next = try PasswordAccess.protect(recoverySecret, password: newPassword, memberID: member.id, fingerprint: backup["recovery"]["fingerprint"].string ?? "")
        let statement: JSON = .object(["v": .number(1), "purpose": .string("porchday-password-backup-update"), "memberId": .string(member.id), "previous": backup["password_backup"], "next": next, "expiresAt": .string(PorchDate.string(Date().addingTimeInterval(240)))])
        let authority = try recover(backup["recovery"], secret: recoverySecret); defer { authority.close() }
        var error: NSError?; let proof = authority.sign(try statement.serialized(), error: &error); if let error { throw error }
        _ = try await social("/keys/backup", method: "PATCH", body: try .parse(proof))
    }
    func prepareInitial(member: Member) throws {
        try member.access.requireSocialWrite()
        let secret = try Self.randomSecret(), id = UUID().uuidString.lowercased()
        pending = (try generate(member: member.id, id: id, secret: secret), try generate(member: member.id, id: "recovery", secret: secret), id)
        recoveryNote = secret
    }
    func finishInitial(member: Member, savedSecret: String) async throws {
        try member.access.requireSocialWrite()
        guard let pending, !recoveryNote.isEmpty else { throw PorchError.message("Create your keys first.") }
        let entry = backupEntry(pending.device, id: pending.id), recovery = backupEntry(pending.recovery)
        let backup: JSON = .object(["v": .number(1), "devices": .array([entry]), "recovery": recovery])
        try verifyRecoveryBackup(backup, memberID: member.id, secret: savedSecret)
        let raw: JSON = .object(["id": .string(pending.id), "member_id": .string(member.id), "public_key": entry["public_key"], "fingerprint": entry["fingerprint"], "name": .string("iPhone"), "authorization": .object(["type": .string("initial")]), "recovery_public_key": recovery["public_key"], "backup": backup])
        _ = try await social("/devices", method: "POST", body: raw)
        let active = try Device(raw), session = try recover(entry, secret: recoveryNote)
        sessions[active.fingerprint] = session; device = active; devices = [active]; access = member.access
        try persist(member: member); self.pending = nil; recoveryNote = ""
    }
    private func verifyRecoveryBackup(_ backup: JSON, memberID: String, secret: String) throws {
        guard backup["v"].integer == 1, !backup["devices"].array.isEmpty,
              backup["recovery"]["fingerprint"].string?.isEmpty == false else {
            throw PorchError.message("No complete recovery backup is available. Keep this device signed in.")
        }
        do {
            for entry in backup["devices"].array + [backup["recovery"]] {
                guard entry["fingerprint"].string?.isEmpty == false,
                      (entry["encrypted_private_key"].string?.isEmpty == false || entry["recovery_ciphertext"].string?.isEmpty == false) else {
                    throw PorchError.message("Incomplete backup")
                }
                let session = try recoverEntry(entry, backup: backup, memberID: memberID, secret: secret.trimmingCharacters(in: .whitespacesAndNewlines))
                session.close()
            }
        } catch {
            throw PorchError.message("That secret could not unlock the complete backup. Check the saved copy for this account. Keep this device signed in.")
        }
    }
    func checkRecovery(member: Member, secret: String) async throws {
        guard member.access.managesData else { throw PorchError.message("Account data is unavailable while ownership is under review.") }
        let response = try await social("/keys/backup")
        try verifyRecoveryBackup(response["envelope"], memberID: member.id, secret: secret)
    }
    func unlock(member: Member, secret: String) async throws {
        guard member.access.managesData else { throw PorchError.message("Account data is unavailable while ownership is under review.") }
        let response = try await social("/keys/backup"), backup = response["envelope"]
        guard backup["v"].integer == 1, !backup["devices"].array.isEmpty else { throw PorchError.message("No compatible backup exists. Use a trusted device.") }
        var recovered: [String: PorchcryptoSession] = [:]
        do {
            for entry in backup["devices"].array { let session = try recoverEntry(entry, backup: backup, memberID: member.id, secret: secret); recovered[session.fingerprint()] = session }
            if member.access.restoresKeysLocally {
                let matches = devices.filter { device in
                    device.memberID == member.id && backup["devices"].array.contains { entry in
                        device.id == entry["id"].string && device.fingerprint == entry["fingerprint"].string && device.publicKey == entry["public_key"].string
                    }
                }
                guard let local = matches.first(where: { !$0.revoked }) ?? matches.first else {
                    throw PorchError.message("No saved device matches this account's recovery keys.")
                }
                // Persist before publishing the unlocked state. No new device or backup is written to the service.
                try persist(member: member, active: local, keys: recovered)
                for previous in sessions.values { previous.close() }; sessions = recovered; device = local; access = member.access
                return
            }
            let id = UUID().uuidString.lowercased(), keys = try generate(member: member.id, id: id, secret: secret)
            let entry = backupEntry(keys, id: id), challengeBody: JSON = .object(["id": .string(id), "public_key": entry["public_key"], "fingerprint": entry["fingerprint"]])
            let challenge = try await social("/devices/challenge", method: "POST", body: challengeBody)
            let recoverySession = try recover(backup["recovery"], secret: secret); defer { recoverySession.close() }
            let statement: JSON = .object(["v": .number(1), "purpose": .string("porchday-device-authorization"), "memberId": .string(member.id), "authorizingDeviceId": .string("recovery"), "deviceId": .string(id), "fingerprint": entry["fingerprint"], "challenge": challenge["challenge"], "expiresAt": challenge["expires_at"]])
            var error: NSError?; let proof = recoverySession.sign(try statement.serialized(), error: &error); if let error { throw error }
            let updated = backup.replacing("devices", with: .array(backup["devices"].array + [entry]))
            let raw = challengeBody.replacing("member_id", with: .string(member.id)).replacing("name", with: .string("iPhone")).replacing("authorization", with: .object(["type": .string("recovery"), "signed": try .parse(proof)])).replacing("backup", with: updated)
            _ = try await social("/devices", method: "POST", body: raw)
            let active = try Device(raw), session = try recover(entry, secret: secret)
            recovered[active.fingerprint] = session; sessions = recovered; device = active; devices.append(active); access = member.access; try persist(member: member)
        } catch { for session in recovered.values { session.close() }; throw error }
    }
    private func persist(member: Member) throws {
        guard let device else { throw PorchError.message("Device locked.") }
        try persist(member: member, active: device, keys: sessions)
    }
    private func persist(member: Member, active: Device, keys sessions: [String: PorchcryptoSession]) throws {
        var keys: [JSON] = []
        for (fp, session) in sessions { var error: NSError?; let armor = session.keychainArmor(&error); if let error { throw error }; keys.append(.object(["fingerprint": .string(fp), "armor": .string(armor)])) }
        let value: JSON = .object(["active": .string(active.id), "keys": .array(keys)])
        try writeStored(JSONEncoder().encode(value), "device:\(member.id)")
    }
    func clear() { clearPresentationCache(); for session in sessions.values { session.close() }; sessions = [:]; device = nil; devices = []; recoveryNote = ""; pending = nil; access = MemberAccess(status: "unavailable") }
    private func verify(_ device: Device) throws {
        var error: NSError?; let actual = PorchcryptoPublicFingerprint(device.publicKey, &error); if let error { throw error }
        guard actual == device.fingerprint else { throw PorchError.message("Device fingerprint mismatch. Sharing has stopped.") }
        let pin = "fingerprint:\(device.memberID):\(device.id)"
        if let known = UserDefaults.standard.string(forKey: pin), known != actual { throw PorchError.message("A person's encryption key changed. Compare fingerprints before sharing.") }
        UserDefaults.standard.set(actual, forKey: pin)
    }
    func audience(_ audience: String, group: String? = nil, post: String? = nil, allowPending: Bool = false) async throws -> (Int, [Device]) {
        var params = URLComponents(); params.queryItems = post.map { [URLQueryItem(name: "post_id", value: $0)] } ?? [URLQueryItem(name: "audience", value: audience)] + (group.map { [URLQueryItem(name: "group_id", value: $0)] } ?? [])
        let path = audience == "album" ? "/albums/" + (group ?? "") + "/audience" : "/audiences?" + (params.percentEncodedQuery ?? "")
        let result = try await social(path)
        guard allowPending || result["pending_members"].array.isEmpty else { throw PorchError.message("Someone in this audience has not set up encryption. Try again after their keys are ready.") }
        let devices = try (result["devices"].array.isEmpty ? result["items"].array : result["devices"].array).map(Device.init)
        for device in devices { try verify(device) }; guard let epoch = result["epoch"].integer else { throw PorchError.message("The sharing audience is unavailable.") }; return (epoch, devices)
    }
    func seal(_ payload: JSON, member: Member, kind: String, audience: String, id: String = UUID().uuidString.lowercased(), group: String? = nil, parent: String? = nil, post: String? = nil, expiry: Date? = nil, original: JSON? = nil, historySnapshot: JSON? = nil) async throws -> JSON {
        guard access.permitsSealing(kind: kind), member.access.permitsSealing(kind: kind), let device, !device.revoked, let session = sessions[device.fingerprint] else { throw PorchError.message("This key can read saved content but cannot publish or sign new evidence. You can report a concern without disclosing evidence.") }
        let epoch: Int, recipients: [Device]
        if let historySnapshot {
            guard ["post", "media"].contains(kind), group == nil,
                  ["connections", "friends", "family", "community", "extended_family"].contains(audience),
                  let value = historySnapshot["epoch"].integer, value >= 0,
                  case .array(let devices) = historySnapshot["devices"] else { throw PorchError.message("The history-sharing audience is unavailable.") }
            epoch = value; recipients = try devices.map(Device.init)
            guard !recipients.isEmpty, recipients.count <= 4000,
                  recipients.contains(where: { $0.id == device.id && $0.memberID == member.id && !$0.revoked }),
                  recipients.allSatisfy({ !$0.revoked }), Set(recipients.map(\.id)).count == recipients.count else { throw PorchError.message("The history-sharing audience is unavailable.") }
            for recipient in recipients { try verify(recipient) }
        } else { let resolved = try await self.audience(audience, group: group, post: post, allowPending: post == nil && group == nil && ["post", "media", "photo"].contains(kind) && ["connections", "friends", "family", "community", "extended_family"].contains(audience)); epoch = resolved.0; recipients = resolved.1 }
        var context = original?.object ?? ["id": .string(id), "kind": .string(kind), "createdAt": .string(PorchDate.string()), "revision": .number(1)]
        context["authorId"] = .string(member.id); context["authorDeviceId"] = .string(device.id); context["audience"] = .string(audience)
        context["parentId"] = parent.map(JSON.string) ?? .null; context["groupId"] = group.map(JSON.string) ?? .null; context["epoch"] = .number(Double(epoch)); context["expiresAt"] = expiry.map { .string(PorchDate.string($0)) } ?? .null
        var error: NSError?; let encrypted = session.encrypt(try JSON.object(context).serialized(), payloadJSON: try payload.serialized(), recipientsJSON: try JSON.array(recipients.map(\.recipient)).serialized(), error: &error)
        if let error { throw error }; return try .parse(encrypted)
    }
    func sealSnapshot(_ payload: JSON, member: Member, context: JSON, path: String) async throws -> JSON {
        try member.access.requireSocialWrite()
        guard access.writesSocial, let device, !device.revoked, let session = sessions[device.fingerprint] else { throw PorchError.message("Unlock an active device before sharing.") }
        let snapshot = try await social(path)
        let deferredPhotoHistory = path.hasPrefix("/photos/") && path.hasSuffix("/refresh-audience") && context["groupId"] == .null &&
            ["photo", "media"].contains(context["kind"].string ?? "") && ["connections", "friends", "family", "community", "extended_family"].contains(context["audience"].string ?? "")
        guard case .array(let pending) = snapshot["pending_members"], pending.isEmpty || deferredPhotoHistory,
              let epoch = snapshot["epoch"].integer, epoch >= 0,
              case .array(let devices) = snapshot["devices"] else { throw PorchError.message("The audience is not ready. No recipients were omitted.") }
        let recipients = try devices.map(Device.init)
        guard !recipients.isEmpty, recipients.count <= 4000, Set(recipients.map(\.id)).count == recipients.count, recipients.allSatisfy({ !$0.revoked }), recipients.contains(where: { $0.id == device.id && $0.memberID == member.id }) else { throw PorchError.message("The audience is unavailable.") }
        for recipient in recipients { try verify(recipient) }
        let bound = context.replacing("authorId", with: .string(member.id)).replacing("authorDeviceId", with: .string(device.id)).replacing("epoch", with: .number(Double(epoch)))
        var error: NSError?
        let encrypted = session.encrypt(try bound.serialized(), payloadJSON: try payload.serialized(), recipientsJSON: try JSON.array(recipients.map(\.recipient)).serialized(), error: &error)
        if let error { throw error }; return try .parse(encrypted)
    }
    func verifySigned(_ proof: JSON, owner: String, expected: JSON) async throws {
        guard proof["statement"] == expected, let id = expected["deviceId"].string else { throw PorchError.message("Signed photo metadata does not match.") }
        let device = try Device(try await social("/devices/" + id))
        guard device.memberID == owner else { throw PorchError.message("Photo owner does not match its signing key.") }
        try verify(device)
        var error: NSError?
        _ = PorchcryptoVerifyStatement(try proof.serialized(), device.publicKey, &error)
        if let error { throw error }
    }
    func open(_ row: JSON) async throws -> JSON {
        let envelope = row["envelope"] == .null ? row : row["envelope"], context = envelope["context"]
        if let id = row["id"].string, id != context["id"].string { throw PorchError.message("Content identity mismatch.") }
        if let author = row["author_id"].string, author != context["authorId"].string { throw PorchError.message("Content author mismatch.") }
        if let deadline = row["effective_expires_at"].string.flatMap(PorchDate.parse), deadline <= Date() { throw PorchError.message("This content has expired.") }
        let deadline = PorchDate.minimum([row["effective_expires_at"], row["expires_at"], context["expiresAt"]])
        guard deadline.map({ $0 > Date() }) ?? true else { throw PorchError.message("This content has expired.") }
        try Task.checkCancellation()
        guard unlocked else { throw PorchError.message("Unlock your account first.") }
        let generation = presentationGeneration
        let serialized = try envelope.serialized()
        let cacheKey = SHA256.hash(data: Data(serialized.utf8)).map { String(format: "%02x", $0) }.joined()
        if let cached = opened.value(for: cacheKey) { return cached }
        guard let authorID = context["authorDeviceId"].string else { throw PorchError.message("Missing author identity.") }
        let author = try Device(try await social("/devices/" + authorID)); try verify(author)
        guard let session = envelope["recipients"].array.compactMap({ $0["fingerprint"].string }).compactMap({ sessions[$0] }).first else { throw PorchError.message("This content predates your device. Restore your recovery keys or ask the author to share it.") }
        var error: NSError?; let payload = session.decrypt(serialized, expectedContextJSON: try context.serialized(), authorPublicKey: author.publicKey, error: &error)
        if let error { throw error }
        guard generation == presentationGeneration, unlocked, !Task.isCancelled else { throw CancellationError() }
        let result = try JSON.parse(payload)
        opened.insert(result, for: cacheKey, cost: payload.utf8.count, expires: min(deadline ?? .distantFuture, Date().addingTimeInterval(20)))
        return result
    }
    func item(_ row: JSON) async -> SocialItem { let envelope = row["envelope"]; do { return SocialItem(id: row["id"].string ?? envelope["context"]["id"].string ?? "", raw: row, envelope: envelope, payload: try await open(row), error: nil) } catch { return SocialItem(id: row["id"].string ?? "", raw: row, envelope: envelope, payload: nil, error: error.localizedDescription) } }
    func sign(_ statement: JSON) throws -> JSON { guard access.writesSocial, let device, !device.revoked, let session = sessions[device.fingerprint] else { throw PorchError.message("Social changes are unavailable. Your data and appeals remain available.") }; var error: NSError?; let value = session.sign(try statement.serialized(), error: &error); if let error { throw error }; return try .parse(value) }
    static func tag(secret: String, target: String, member: String, emoji: String) throws -> String { var error: NSError?; let tag = PorchcryptoReactionTag(secret, target, member, emoji, &error); if let error { throw error }; return tag }
    static func archive(_ data: Data, secret: String) throws -> Data { var error: NSError?; let value = PorchcryptoEncryptArchive(data, secret, &error); if let error { throw error }; guard let value else { throw PorchError.message("Export encryption failed.") }; return value }
    static func unarchive(_ data: Data, secret: String) throws -> Data { var error: NSError?; let value = PorchcryptoDecryptArchive(data, secret, &error); if let error { throw error }; guard let value else { throw PorchError.message("Archive could not be unlocked.") }; return value }
}
