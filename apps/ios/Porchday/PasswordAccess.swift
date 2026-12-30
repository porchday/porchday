import Foundation
import CryptoKit
import CommonCrypto
import Security

/// The same versioned password-backup protocol as the web client.
/// Passwords remain in memory; sign-in sends a separately derived credential.
enum PasswordAccess {
    static func random(_ count: Int) throws -> Data {
        var bytes = Data(count: count)
        let status = bytes.withUnsafeMutableBytes { SecRandomCopyBytes(kSecRandomDefault, count, $0.baseAddress!) }
        guard status == errSecSuccess else { throw PorchError.message("Could not create secure random data.") }
        return bytes
    }
    static func derive(_ password: String, salt: Data) throws -> Data {
        let input = Data(password.utf8)
        var output = Data(count: 32)
        let result = output.withUnsafeMutableBytes { out in input.withUnsafeBytes { pass in salt.withUnsafeBytes { saltBytes in
            CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2), pass.bindMemory(to: Int8.self).baseAddress!, input.count,
                                saltBytes.bindMemory(to: UInt8.self).baseAddress!, salt.count, CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), 600_000,
                                out.bindMemory(to: UInt8.self).baseAddress!, 32)
        } } }
        guard result == kCCSuccess else { throw PorchError.message("Could not protect the encryption backup.") }
        return output
    }
    static func credential(_ password: String, salt: String) throws -> String {
        guard let decoded = Data(base64Encoded: salt), decoded.count == 16 else { throw PorchError.message("Invalid sign-in parameters.") }
        return try derive(password, salt: Data("porchday-authentication-v1\0".utf8) + decoded).base64URL
    }
    static func binding(memberID: String, fingerprint: String) throws -> Data {
        Data(try JSON.object(["v": .number(1), "purpose": .string("porchday-password-backup"), "memberId": .string(memberID), "recoveryFingerprint": .string(fingerprint)]).serialized().utf8)
    }
    static func protect(_ secret: String, password: String, memberID: String, fingerprint: String) throws -> JSON {
        let salt = try random(16), iv = try random(12)
        let box = try AES.GCM.seal(Data(secret.utf8), using: SymmetricKey(data: derive(password, salt: salt)), nonce: AES.GCM.Nonce(data: iv), authenticating: binding(memberID: memberID, fingerprint: fingerprint))
        return .object(["v": .number(1), "kdf": .string("PBKDF2-SHA256"), "iterations": .number(600000), "salt": .string(salt.base64EncodedString()), "iv": .string(iv.base64EncodedString()), "ciphertext": .string((box.ciphertext + box.tag).base64EncodedString())])
    }
    static func unlock(_ backup: JSON, password: String, memberID: String, fingerprint: String) throws -> String {
        guard backup["v"].integer == 1, backup["kdf"].string == "PBKDF2-SHA256", backup["iterations"].integer == 600000,
              let salt = Data(base64Encoded: backup["salt"].string ?? ""), salt.count == 16,
              let iv = Data(base64Encoded: backup["iv"].string ?? ""), iv.count == 12,
              let ciphertext = Data(base64Encoded: backup["ciphertext"].string ?? ""), ciphertext.count == 59 else { throw PorchError.message("Invalid password backup.") }
        do {
            let box = try AES.GCM.SealedBox(nonce: AES.GCM.Nonce(data: iv), ciphertext: ciphertext.dropLast(16), tag: ciphertext.suffix(16))
            let plain = try AES.GCM.open(box, using: SymmetricKey(data: derive(password, salt: salt)), authenticating: binding(memberID: memberID, fingerprint: fingerprint))
            guard let secret = String(data: plain, encoding: .utf8), secret.range(of: "^[A-Za-z0-9_-]{43}$", options: .regularExpression) != nil else { throw PorchError.message("Invalid recovery secret.") }
            return secret
        } catch { throw PorchError.message("This password cannot unlock your existing photos and posts. Use your previous password or a saved recovery secret.") }
    }
    static func authenticatedCredential(_ password: String, api: API) async throws -> String {
        let format = try await api.request("/api/auth/password-format")
        return try format["salt"].string.map { try credential(password, salt: $0) } ?? password
    }
    static func body(_ path: String, _ body: JSON, api: API) async throws -> JSON {
        if ["sign-up/email", "reset-password", "change-password"].contains(path) {
            let field = path == "sign-up/email" ? "password" : "newPassword"
            guard let password = body[field].string, (12...128).contains(password.utf16.count) else { throw PorchError.message("Use at least 12 characters.") }
            let hash = Insecure.SHA1.hash(data: Data(password.utf8)).map { String(format: "%02X", $0) }.joined()
            let quality = try await api.request("/api/auth/password-quality", method: "POST", body: .object(["prefix": .string(String(hash.prefix(5)))]))
            if (quality["suffixes"].string ?? "").split(separator: "\n").contains(where: { line in let p = line.split(separator: ":"); return p.count == 2 && p[0] == hash.dropFirst(5) && (Int(p[1].trimmingCharacters(in: .whitespacesAndNewlines)) ?? 0) > 0 }) { throw PorchError.message("This password has appeared in a data breach. Choose a different password.") }
            let salt = try random(16).base64EncodedString()
            var result = body.replacing("passwordSalt", with: .string(salt)).replacing(field, with: .string(try credential(password, salt: salt)))
            if path == "change-password" { result = try await result.replacing("currentPassword", with: .string(authenticatedCredential(body["currentPassword"].string ?? "", api: api))) }
            return result
        }
        if ["confirm-password", "two-factor/enable", "two-factor/disable", "two-factor/generate-backup-codes"].contains(path), let password = body["password"].string {
            return try await body.replacing("password", with: .string(authenticatedCredential(password, api: api)))
        }
        return body
    }
}
extension Data {
    var base64URL: String { base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "") }
    init?(base64URL value: String) { let s = value.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/"); self.init(base64Encoded: s + String(repeating: "=", count: (4 - s.count % 4) % 4)) }
}
