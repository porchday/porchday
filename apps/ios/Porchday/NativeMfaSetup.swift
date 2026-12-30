import SwiftUI
import CoreImage.CIFilterBuiltins

struct NativeMfaSetup: View {
    @EnvironmentObject var model: AppModel
    @State private var authenticator = false
    @State private var setup: JSON?
    @State private var password = ""
    @State private var code = ""
    @State private var busy = false
    var body: some View {
        Form {
            if !authenticator {
                Section {
                    Text("2FA adds an extra layer of security to your account. Save a passkey on your device or in your password manager.")
                    Button("Create a passkey") { Task { await run { try await model.useSignInPasskey(registration: true) } } }.disabled(busy)
                    Button("Use an authenticator app instead") { authenticator = true }.disabled(busy)
                }
            } else if let setup {
                Section {
                    Text("Copy this setup key into your authenticator app, then enter its six-digit code.")
                    Text(URLComponents(string: setup["totpURI"].string ?? "")?.queryItems?.first { $0.name == "secret" }?.value ?? "").textSelection(.enabled).privacySensitive()
                    DisclosureGroup("Using another device? Scan a QR code") {
                        if let image = qr(setup["totpURI"].string ?? "") { Image(platformImage: image).interpolation(.none).resizable().frame(width: 200, height: 200).frame(maxWidth: .infinity).privacySensitive() }
                    }
                    SecureField("Authenticator code", text: $code).porchContentType(.oneTimeCode).porchKeyboard(.numberPad)
                    Button("Verify authenticator") { Task { await run {
                        _ = try await model.api.auth("two-factor/verify-totp", body: .object(["code": .string(code), "trustDevice": .bool(false)]))
                        code = ""; self.setup = nil; try await model.finishSignIn()
                    } } }.disabled(busy || code.count != 6)
                }
            } else {
                Section {
                    Text("Add Porchday to your authenticator app.")
                    if model.loginHandoff?.valid != true || model.loginHandoff?.credential == nil { SecureField("Confirm your password", text: $password).porchContentType(.password) }
                    Button("Get setup key") { Task { await run { setup = try await model.beginInitialAuthenticator(password: password); password = "" } } }.disabled(busy)
                }
            }
            if authenticator { Button("Choose another method") { authenticator = false; setup = nil; code = ""; password = "" }.disabled(busy) }
            Button("Sign out") { Task { await model.signOut() } }.disabled(busy)
        }.navigationTitle(authenticator ? "Set up an authenticator app" : "Set up two-factor authentication")
        .onDisappear { setup = nil; password = ""; code = "" }
    }
    private func run(_ action: () async throws -> Void) async { busy = true; defer { busy = false }; await model.perform(action) }
    private func qr(_ value: String) -> PlatformImage? {
        let filter = CIFilter.qrCodeGenerator(); filter.message = Data(value.utf8); filter.correctionLevel = "M"
        guard let output = filter.outputImage, let image = CIContext().createCGImage(output, from: output.extent) else { return nil }; return PlatformImage(cgImage: image)
    }
}

struct PasswordRecoverySettings: View {
    @EnvironmentObject var model: AppModel
    @EnvironmentObject var vault: CryptoVault
    @State private var available = false
    @State private var password = ""
    @State private var secret = ""
    @State private var busy = false
    var body: some View {
        Group {
            if available { Section("Save a recovery secret") {
                Text("If you forget your password and lose access to this device, your old photos and posts may be unrecoverable. Saving a recovery secret is optional.")
                if secret.isEmpty {
                    SecureField("Current password", text: $password).porchContentType(.password)
                    Button("Show recovery secret") { Task { guard let member = model.member else { return }; busy = true; defer { busy = false; password = "" }; await model.perform { secret = try await vault.passwordRecoverySecret(member: member, password: password) } } }.disabled(busy || password.isEmpty)
                } else {
                    Text(secret).textSelection(.enabled).privacySensitive()
                    Text("Store this secret somewhere safe. Do not send it to support.")
                    Button("Done") { secret = "" }
                }
            } }
        }.task {
            do { let backup = try await model.api.social("/keys/backup")["envelope"]; available = backup["password_backup"] != .null }
            catch { available = false }
        }
        .onDisappear { password = ""; secret = "" }
    }
}
