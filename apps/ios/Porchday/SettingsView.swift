import SwiftUI
import UniformTypeIdentifiers

struct SettingsView: View {
    var dataOnly = false
    private var socialSettingsAvailable: Bool { !dataOnly && vault.unlocked && model.member?.access.readsSocial == true }
    @EnvironmentObject var model: AppModel
    @EnvironmentObject var vault: CryptoVault
    @State private var sessions: [JSON] = []
    @State private var grants: [JSON] = []
    @State private var blocks: [JSON] = []
    @State private var mutes: [JSON] = []
    @State private var ownedGroups: [JSON] = []
    @State private var deletingGroup: String?
    @State private var recoveryCheckSecret = ""
    @State private var recoveryCheckNotice = ""
    @State private var checkingRecovery = false
    @State private var currentPassword = ""
    @State private var newPassword = ""
    @State private var confirm = ""
    @State private var archiveKey = ""
    @State private var importKey = ""
    @State private var progress = ""
    @State private var inApp = true
    @State private var pushPreference=false
    @State private var plaintext = false
    @State private var choosing = false
    @State private var sharing = false
    @State private var busy = false
    @State private var deleting = false
    @State private var files: [URL] = []
    @State private var preview: ArchiveSelection?
    var body: some View {
        Form {
            if let notice = model.member?.access.notice { Section { Text(notice) } }
            Section("Account") { Text("@" + (model.member?.handle ?? "")); if let device = vault.device { Text("Device fingerprint").font(.caption); Text(device.fingerprint).font(.system(.caption, design: .monospaced)).textSelection(.enabled) }; Text("Compare fingerprints through a channel you trust. The service can see account and delivery metadata, but does not hold your content keys.").font(.footnote) }
            Section("Your data") {
                Text("Export your own posts, comments, reactions, custom emoji collection, photos and profile. References to connections and groups are included; other people's private contributions are excluded.")
                Text("For albums and custom photo dates, use the web data tools. This native version stops rather than omit those collections.").font(.footnote)
                Link("Open web data settings", destination: ServerConfiguration.origin.appendingPathComponent("app/settings"))
                Toggle("Export readable, unencrypted ZIP files", isOn: $plaintext)
                if plaintext { Text("Anyone with these files can read them. Saved copies cannot be recalled after deletion or expiry.").foregroundStyle(.orange) }
                Button(busy ? "Preparing archive…" : "Export my data") { Task { await export() } }.disabled(busy || !vault.unlocked)
                if !vault.unlocked { Text("Unlock your saved keys to export readable content. You can resolve owned groups, delete your account or appeal without unlocking.").font(.footnote) }
                if !progress.isEmpty { Text(progress).font(.footnote) }
                if !archiveKey.isEmpty { Text("Save this archive secret separately. It is not your account recovery secret."); Text(archiveKey).font(.system(.body, design: .monospaced)).textSelection(.enabled).privacySensitive() }
                if !files.isEmpty { Button("Save or share archive parts") { sharing = true } }
                if socialSettingsAvailable && model.canWriteSocial {
                SecureField("Archive secret for import", text: $importKey).autocorrectionDisabled()
                Button("Choose all archive parts") { choosing = true }.disabled(busy)
                if let preview { Text("\(preview.entryCount) authored entries · \(preview.photoCount) photos · \(preview.urls.count) parts"); Text("Expired records are skipped. Comments and reactions become private journal entries. Connections and groups are references; importing sends no invitations.").font(.footnote); Button("Import privately") { Task { busy = true; defer { busy = false }; await model.perform { let count = try await model.importOwned(preview); progress = "Imported \(count) entries privately."; self.preview = nil; importKey = "" } } }.disabled(busy) }
                }
            }
            if socialSettingsAvailable {
            Section("Children") { NavigationLink("Children and posting permissions") { ChildrenSettingsView() } }
            Section("Custom emoji") { NavigationLink("Manage my custom emoji") { ReactionPicker() } }
            Section("Password and sessions") {
                SecureField("Current password", text: $currentPassword).porchContentType(.password)
                SecureField("New password", text: $newPassword).porchContentType(.newPassword)
                Button("Change password and sign out other sessions") { Task { await model.perform { var body: JSON = .object(["currentPassword":.string(currentPassword),"newPassword":.string(newPassword),"revokeOtherSessions":.bool(true)]); if let member = model.member, let backup = try await vault.passwordBackupChange(member: member, current: currentPassword, next: newPassword) { body = body.replacing("passwordBackup", with: backup) }; _ = try await model.api.auth("change-password", body: body); currentPassword = ""; newPassword = ""; await refresh() } } }.disabled(newPassword.count < 12 || currentPassword.isEmpty)
                ForEach(Array(sessions.enumerated()), id: \.offset) { _, session in HStack { VStack(alignment:.leading) { Text(session["userAgent"].string ?? "Signed-in session").lineLimit(2); Text(session["createdAt"].string ?? "").font(.caption) }; Spacer(); Button("Sign out", role:.destructive) { Task { await model.perform { _ = try await model.api.auth("revoke-session", body:.object(["token":session["token"]])); await model.restore(); await refresh() } } } } }
                Button("Sign out other sessions") { Task { await model.perform { _ = try await model.api.auth("revoke-other-sessions", body:.object([:])); await refresh() } } }
                NavigationLink("Manage two-factor authentication and email") { AccountSecurityView() }
            }
            PasswordRecoverySettings()
            Section("Check your recovery setup") {
                Text("Your recovery secret unlocks encrypted backups of the keys for your history and for authorizing a replacement device. It is separate from your login password and two-factor backup codes.")
                Text("Retrieve your saved copy. This check runs locally without sending the secret to Porchday or changing your keys.")
                SecureField("Saved encryption recovery secret", text: $recoveryCheckSecret).porchContentType(.none).autocorrectionDisabled().privacySensitive().disabled(checkingRecovery)
                Button("Check saved secret") { Task {
                    guard let member = model.member else { return }
                    checkingRecovery = true; recoveryCheckNotice = ""; let input = recoveryCheckSecret; recoveryCheckSecret = ""
                    defer { checkingRecovery = false }
                    await model.perform {
                        try await vault.checkRecovery(member: member, secret: input)
                        recoveryCheckNotice = "Your saved secret unlocked all backed-up keys, including the key for authorizing a replacement device. Keep that saved copy safe."
                    }
                } }.disabled(recoveryCheckSecret.isEmpty || checkingRecovery)
                if !recoveryCheckNotice.isEmpty { Text(recoveryCheckNotice) }
                Text("Keep a second private copy independent of this device. If you cannot find the secret, stay signed in. Do not delete your account, reinstall the app or clear its storage.").font(.footnote)
            }
            Section("Encryption devices") { ForEach(vault.devices) { device in VStack(alignment:.leading) { Text(device.id == vault.device?.id ? "This device" : "Trusted device"); Text(device.fingerprint).font(.system(.caption,design:.monospaced)).textSelection(.enabled); if device.revoked { Text("Revoked").foregroundStyle(.secondary) } else { Button("Revoke this device",role:.destructive) { Task { await model.perform { _ = try await model.api.social("/devices/"+device.id,method:"DELETE"); if device.id == vault.device?.id { await model.signOut() } else { await refresh() } } } }.disabled(!model.canWriteSocial) } } }; Text("Revoking a device stops future sharing. It cannot erase content already saved on that device.").font(.footnote) }
            Section("Privacy and notifications") {
                Toggle("In-app updates",isOn:$inApp).onChange(of:inApp) { _,value in Task { await model.perform { _ = try await model.api.social("/me",method:"PATCH",body:.object(["notification_preferences":.object(["in_app":.bool(value),"push":.bool(pushPreference)])])) } } }
                NativeNotificationsSettings()
                NavigationLink("Your notifications") { NotificationsView() }
                ForEach(Array(mutes.enumerated()),id:\.offset) { _, item in Button("Unmute " + (item["target"].string ?? "person")) { Task { await remove("/mutes/",item) } } }
                ForEach(Array(blocks.enumerated()),id:\.offset) { _, item in Button("Unblock " + (item["target"].string ?? "person")) { Task { await remove("/blocks/",item) } } }
                NavigationLink("Appeal a moderation decision") { AppealsView() }
                NavigationLink("Report a stolen account") { StolenAccountView() }
            }
            Section("Connected integrations") {
                Text("Approved tools can read only your own ciphertext. They never receive keys or permission to post as you.")
                ForEach(Array(grants.enumerated()), id: \.offset) { _, grant in
                    let summary = IntegrationGrantSummary(grant)
                    VStack(alignment: .leading, spacing: 6) {
                        Text(summary.name).font(.headline)
                        Text(summary.purpose)
                        Text("Requested data: " + summary.scopes.joined(separator: ", ")).font(.footnote)
                        Text(summary.lastUsed.map { "Last used: " + $0.formatted(date: .abbreviated, time: .shortened) } ?? "Not used yet").font(.footnote)
                        if summary.revoked { Text("Revoked").font(.footnote) }
                        else { Button("Revoke", role: .destructive) { Task { await model.perform { _ = try await model.api.social("/integrations/" + (grant["id"].string ?? ""), method: "DELETE"); await refresh() } } }.accessibilityLabel("Revoke " + summary.name) }
                    }
                }
                NavigationLink("Register or authorize a tool") { RegisterIntegrationView() }
            }
            }
            Section("Display") { NavigationLink("Appearance and time zone") { DisplayPreferencesView() } }
            Section("About Porchday") { NavigationLink("Open source notices") { ThirdPartyNoticesView() }; Text("No ads. No influencers. No algorithm. An open source project under Apache 2.0, building toward philanthropy-funded service for the public good."); Link("Privacy and encryption limits",destination:ServerConfiguration.origin.appendingPathComponent("privacy")); Link("Community rules",destination:ServerConfiguration.origin.appendingPathComponent("community")) }
            Section("Groups you own") {
                Text("Before deleting your account, delete the groups you own. Group content is permanently removed; saved copies cannot be recalled.").font(.footnote)
                if ownedGroups.isEmpty { Text("No owned groups to resolve.") }
                ForEach(Array(ownedGroups.enumerated()), id: \.offset) { _, group in
                    if let id = group["id"].string {
                        VStack(alignment: .leading) { Text("A group you own"); Text(id).font(.caption).textSelection(.enabled)
                            Button("Delete owned group", role: .destructive) { deletingGroup = id }.disabled(busy)
                        }
                    }
                }
            }
            if !socialSettingsAvailable { Section { Link("Appeal a moderation decision", destination: ServerConfiguration.origin.appendingPathComponent("appeals")); NavigationLink("Report a stolen account") { StolenAccountView() } } }
            Section { Button("Sign out and clear this device's keys",role:.destructive) { Task { await model.signOut() } }; Button("Delete my account",role:.destructive) { deleting = true }.disabled(busy || !ownedGroups.isEmpty) }
        }.navigationTitle("Settings").task { await refresh() }
            .confirmationDialog("Delete this owned group and all its content?", isPresented: Binding(get: { deletingGroup != nil }, set: { if !$0 { deletingGroup = nil } }), titleVisibility: .visible) {
                Button("Delete group permanently", role: .destructive) { if let id = deletingGroup { Task { await deleteGroup(id) } } }
                Button("Cancel", role: .cancel) { deletingGroup = nil }
            } message: { Text("This cannot be undone. Other members will lose access. Copies they already saved cannot be recalled.") }
            .fileImporter(isPresented:$choosing,allowedContentTypes:[.data],allowsMultipleSelection:true) { result in Task { await model.perform { let urls = try result.get(); preview = try ArchiveSelection.load(urls:urls,secret:importKey) } } }
            .sheet(isPresented:$sharing) { ShareArchiveFiles(urls:files) }
            .sheet(isPresented: $deleting) {
                NavigationStack {
                    Form {
                        Text("This revokes sessions and integration grants when accepted. Encrypted data and identity cleanup run in the background; encrypted backups age out within seven days. Saved copies cannot be recalled. Transfer or delete groups you own first. A recent sign-in is required.")
                        TextField("Type DELETE", text: $confirm).porchCapitalization(.characters)
                        if model.deletionPhase == .submitting { ProgressView("Submitting your deletion request…") }
                        if model.deletionPhase == .unconfirmed { Text(AccountDeletionResponse.unconfirmed).accessibilityAddTraits(.isStaticText) }
                        Button("Permanently delete my account", role: .destructive) {
                            Task { await model.perform { try await model.deleteAccount(confirm: confirm, ownedGroups: ownedGroups); deleting = false } }
                        }.disabled(confirm != "DELETE" || !ownedGroups.isEmpty || model.deletionPhase != .idle)
                    }.navigationTitle("Delete your account?")
                        .toolbar { Button("Cancel") { deleting = false }.disabled(model.deletionPhase == .submitting) }
                        .interactiveDismissDisabled(model.deletionPhase == .submitting)
                }
            }
    }
    private func refresh() async { await model.perform {
        guard let member = model.member else { return }
        let snapshot = try await NativeSettingsSnapshot.load(member: member, dataOnly: dataOnly || !vault.unlocked,
            auth: { try await model.api.auth($0, method: "GET") }, social: { try await model.api.social($0) })
        sessions = snapshot.sessions; grants = snapshot.grants; blocks = snapshot.blocks; mutes = snapshot.mutes; ownedGroups = snapshot.ownedGroups
        try await vault.load(member: member)
        inApp = member.raw["notification_preferences"]["in_app"].boolean; pushPreference = member.raw["notification_preferences"]["push"].boolean
    } }
    private func deleteGroup(_ id: String) async {
        busy = true; defer { busy = false; deletingGroup = nil }
        await model.perform {
            guard let member = model.member else { return }
            try await NativeSettingsSnapshot.deleteOwnedGroup(id, reviewedGroups: ownedGroups, member: member) { path in
                _ = try await model.api.social(path, method: "DELETE")
            }
            ownedGroups.removeAll { $0["id"].string == id }
            await refresh()
        }
    }
    private func remove(_ path:String,_ item:JSON) async { await model.perform { _ = try await model.api.social(path+(item["target"].string ?? ""),method:"DELETE"); await refresh() } }
    private func export() async { busy = true; defer { busy = false }; await model.perform { progress = "Preparing encrypted records…"; let result = try await model.exportOwned(plaintext:plaintext) { progress = $0 }; files = result.urls; archiveKey = result.secret ?? ""; progress = "\(files.count) archive parts are ready. Save every part and keep the secret separately." } }
}
#if os(iOS)
struct ShareArchiveFiles: UIViewControllerRepresentable {
    let urls:[URL]
    func makeUIViewController(context:Context)->UIActivityViewController { UIActivityViewController(activityItems:urls,applicationActivities:nil) }
    func updateUIViewController(_ controller:UIActivityViewController,context:Context) {}
}

#else
struct ShareArchiveFiles: View { let urls: [URL]; var body: some View { VStack { Text("Export archive").font(.title); ForEach(urls, id: \.self) { url in ShareLink(item: url) { Label(url.lastPathComponent, systemImage: "square.and.arrow.up") } } }.padding() } }
#endif
