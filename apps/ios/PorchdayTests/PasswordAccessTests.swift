import XCTest
@testable import Porchday
final class PasswordAccessTests: XCTestCase {
    func testWebPasswordCredentialAndBackupInteroperability() throws {
        let backup = try JSON.parse(#"{"v":1,"kdf":"PBKDF2-SHA256","iterations":600000,"salt":"5h7liTd2JCC7CRKS50xt2w==","iv":"MHY5m85CqGZFvh1a","ciphertext":"/yk9lc9H8zv+RsOYTg6pU2Tr2VhBipXdnTmiJbSY4ju6K8mm3YVnxxxWsDAMXOMrd24DIjmD7D2HIAw="}"#)
        let password = "Synthetic-password-interop-2026!", member = "00000000-0000-4000-8000-000000000001", fp = "synthetic-fingerprint"
        XCTAssertEqual(try PasswordAccess.credential(password, salt: "f73OiTK5zp65d54KIpB/4A=="), "yZ749V45S3B45Q1TjHvo3lVqTK7AlWmmjPQi5NKVsQ8")
        let secret = try PasswordAccess.unlock(backup, password: password, memberID: member, fingerprint: fp)
        XCTAssertEqual(secret, String(repeating: "A", count: 43))
        XCTAssertThrowsError(try PasswordAccess.unlock(backup, password: "wrong password", memberID: member, fingerprint: fp))
        XCTAssertThrowsError(try PasswordAccess.unlock(backup, password: password, memberID: "different-member", fingerprint: fp))
        let updated = try PasswordAccess.protect(secret, password: "New-synthetic-password!", memberID: member, fingerprint: fp)
        XCTAssertEqual(try PasswordAccess.unlock(updated, password: "New-synthetic-password!", memberID: member, fingerprint: fp), secret)
        XCTAssertThrowsError(try PasswordAccess.unlock(updated, password: password, memberID: member, fingerprint: fp))
    }
}
