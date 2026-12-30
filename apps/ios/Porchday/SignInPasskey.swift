import AuthenticationServices
import Foundation
#if os(iOS)
import UIKit
#else
import AppKit
#endif

@MainActor final class SignInPasskey: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    static let shared = SignInPasskey()
    private var continuation: CheckedContinuation<JSON, Error>?
    private var controller: ASAuthorizationController?
    func perform(options: JSON, registration: Bool) async throws -> JSON {
        guard continuation == nil, let challenge = Data(base64URL: options["challenge"].string ?? ""), !challenge.isEmpty else { throw PorchError.message("Try the passkey request again.") }
        let rp = registration ? options["rp"]["id"].string : options["rpId"].string
        guard rp == ServerConfiguration.origin.host else { throw PorchError.message("Passkey service address did not match.") }
        let provider = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: rp!)
        let request: ASAuthorizationRequest
        if registration {
            guard let userID = Data(base64URL: options["user"]["id"].string ?? ""), !userID.isEmpty else { throw PorchError.message("Passkey account is unavailable.") }
            let value = provider.createCredentialRegistrationRequest(challenge: challenge, name: options["user"]["name"].string ?? "Porchday", userID: userID)
            value.userVerificationPreference = .required
            request = value
        } else {
            let value = provider.createCredentialAssertionRequest(challenge: challenge)
            value.userVerificationPreference = .required
            value.allowedCredentials = options["allowCredentials"].array.compactMap { item in Data(base64URL: item["id"].string ?? "").map { ASAuthorizationPlatformPublicKeyCredentialDescriptor(credentialID: $0) } }
            request = value
        }
        return try await withCheckedThrowingContinuation { continuation in
            self.continuation = continuation
            let controller = ASAuthorizationController(authorizationRequests: [request]); self.controller = controller
            controller.delegate = self; controller.presentationContextProvider = self; controller.performRequests()
        }
    }
    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        #if os(iOS)
        return UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows).first(where: \.isKeyWindow) ?? ASPresentationAnchor()
        #else
        return NSApplication.shared.keyWindow ?? ASPresentationAnchor()
        #endif
    }
    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        let result: JSON
        if let c = authorization.credential as? ASAuthorizationPlatformPublicKeyCredentialRegistration, let attestation = c.rawAttestationObject {
            result = .object(["id": .string(c.credentialID.base64URL), "rawId": .string(c.credentialID.base64URL), "type": .string("public-key"), "authenticatorAttachment": .string("platform"), "clientExtensionResults": .object([:]), "response": .object(["clientDataJSON": .string(c.rawClientDataJSON.base64URL), "attestationObject": .string(attestation.base64URL), "transports": .array([.string("internal")])])])
        } else if let c = authorization.credential as? ASAuthorizationPlatformPublicKeyCredentialAssertion {
            result = .object(["id": .string(c.credentialID.base64URL), "rawId": .string(c.credentialID.base64URL), "type": .string("public-key"), "clientExtensionResults": .object([:]), "response": .object(["clientDataJSON": .string(c.rawClientDataJSON.base64URL), "authenticatorData": .string(c.rawAuthenticatorData.base64URL), "signature": .string(c.signature.base64URL), "userHandle": .string(c.userID.base64URL)])])
        } else { finish(.failure(PorchError.message("Passkey setup was not completed. Try again or use an authenticator app."))); return }
        finish(.success(result))
    }
    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) { finish(.failure(PorchError.message("Passkey setup was not completed. Try again or use an authenticator app."))) }
    private func finish(_ result: Result<JSON, Error>) { let pending = continuation; continuation = nil; controller = nil; pending?.resume(with: result) }
}
