import React, { useEffect, useState } from "react";
import { auth, get } from "./api";
import { MfaEnrollment, type MfaEnrollmentService } from "./MfaEnrollment";
import { PublicHeader } from "./Public";
import { Alert, Button } from "./ui";

// Only expose methods implemented by the server. Recovery passkeys are not
// sign-in passkeys; the separate design preview must never grant real access.
export const authenticatorEnrollment: MfaEnrollmentService = {
  passkey: false,
  authenticator: true,
  authenticatorRequiresPassword: true,
  async createPasskey() { throw Error("Passkey sign-in is not available."); },
  async beginAuthenticator(password) {
    const result = await auth("two-factor/enable", { password });
    return { uri: result.totpURI };
  },
  async verifyAuthenticator(code) {
    await auth("two-factor/verify-totp", { code, trustDevice: false });
    const policy = await get("/api/auth/mfa-status");
    if (policy.enabled !== true) throw Error("2FA setup is not complete. Try again.");
  },
};

export function RequiredMfaSetup({ onComplete, onSignOut }: {
  onComplete(): Promise<void>;
  onSignOut(): Promise<void>;
}) {
  const [state, setState] = useState<"loading" | "ready" | "enabled" | "error">("loading");
  useEffect(() => {
    let active = true;
    get("/api/auth/mfa-status")
      .then(policy => { if (active) setState(policy.enabled === true ? "enabled" : "ready"); })
      .catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, []);
  return <>
    <PublicHeader authPage />
    <main id="main-content" className="auth-layout auth-simple wrap">
      {state === "ready" ? <MfaEnrollment service={authenticatorEnrollment} onComplete={onComplete} onSignOut={onSignOut} /> :
        <section className="auth-card">
          <h1>Set up two-factor authentication (2FA)</h1>
          {state === "loading" ? <p role="status">Checking sign-in security…</p> :
            state === "error" ? <Alert>Could not check 2FA. Reload to try again.</Alert> :
              <><p>2FA is already enabled.</p><Button variant="primary" onClick={onComplete}>Continue</Button></>}
          <Button variant="quiet" onClick={onSignOut}>Sign out</Button>
        </section>}
    </main>
  </>;
}
