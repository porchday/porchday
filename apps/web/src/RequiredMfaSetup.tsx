import {authenticatedCredential} from './password-auth';
import {startRegistration,browserSupportsWebAuthn} from '@simplewebauthn/browser';
import {hasEnrollmentPassword,enrollmentPassword,prepareLoginKey,bindLoginKey,clearLoginKey} from './login-key';
import React, { useEffect, useState } from "react";
import { auth, get, post } from "./api";
import { MfaEnrollment, type MfaEnrollmentService } from "./MfaEnrollment";
import { PublicHeader } from "./Public";
import { Alert, Button } from "./ui";

// Sign-in passkeys are separate from existing encryption-recovery passkeys.
export const authenticatorEnrollment: MfaEnrollmentService = {
  get passkey() {return browserSupportsWebAuthn();},
  authenticator: true,
  get authenticatorRequiresPassword() {return !hasEnrollmentPassword();},
  async createPasskey() {
    const optionsJSON=await auth('two-factor/passkey/register-options',{});
    const response=await startRegistration({optionsJSON:optionsJSON as any});
    await auth('two-factor/passkey/register',{response});
    if((await get('/api/auth/mfa-status')).enabled!==true)throw Error('2FA setup is not complete. Try again.');
  },
  async beginAuthenticator(password) {
    if(password){const session=await get('/api/auth/get-session');const credential=await authenticatedCredential(password);await prepareLoginKey(session.user.email,password,credential,credential===password);await bindLoginKey();}
    let result;
    try {result = await post("/api/auth/two-factor/enable", { password: await enrollmentPassword() });}
    catch(error){clearLoginKey();throw error;}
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
          <h1>Set up two-factor authentication</h1>
          {state === "loading" ? <p role="status">Checking sign-in security…</p> :
            state === "error" ? <Alert>Could not check 2FA. Reload to try again.</Alert> :
              <><p>2FA is already enabled.</p><Button variant="primary" onClick={onComplete}>Continue</Button></>}
          <Button variant="quiet" onClick={onSignOut}>Sign out</Button>
        </section>}
    </main>
  </>;
}
