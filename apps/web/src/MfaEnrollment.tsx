import React, { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { ActionFeedback, Button, Field, useAction } from "./ui";

/** Adapters must resolve verification only after the server confirms enrollment.
 * Recovery passkeys are not sign-in credentials. This UI does not change policy. */
export type MfaEnrollmentService = {
  passkey: boolean;
  authenticator: boolean;
  authenticatorRequiresPassword: boolean;
  createPasskey(): Promise<void>;
  beginAuthenticator(password?: string): Promise<{ uri: string }>;
  verifyAuthenticator(code: string): Promise<void>;
};

type Step = "choose" | "authenticator";

export function MfaEnrollment({ service, onComplete, onSignOut }: {
  service: MfaEnrollmentService;
  onComplete(): Promise<void>;
  onSignOut(): Promise<void>;
}) {
  const [step, setStep] = useState<Step>("choose");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [uri, setUri] = useState("");
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [verified, setVerified] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const action = useAction();
  useEffect(() => { heading.current?.focus(); }, [step]);

  async function run(work: () => Promise<void>) {
    if (action.busy) return;
    setError("");
    await action.run(async () => {
      try { await work(); }
      catch (e) {
        setError(e instanceof DOMException && e.name === "NotAllowedError"
          ? "Passkey setup wasn’t completed. Try again or choose another option."
          : e instanceof Error ? e.message : "Something went wrong. Try again.");
      }
    });
  }
  async function complete() {
    setVerified(true);
    setPassword(""); setCode(""); setUri(""); setQr("");
    await onComplete();
  }
  function choose(next: Step) {
    if (action.busy) return;
    setError(""); setCode(""); setPassword(""); setCopied(false);
    setStep(next);
  }
  async function beginAuthenticator() {
    await run(async () => {
      const result = await service.beginAuthenticator(password || undefined);
      setPassword("");
      setUri(result.uri);
      setQr(await QRCode.toDataURL(result.uri, { width: 200, margin: 2 }));
    });
  }
  const title = verified ? "2FA is ready" : step === "choose" ? "Set up two-factor authentication (2FA)"
    : "Set up an authenticator app";

  return <section className="auth-card mfa-enrollment" data-diagnostic-private>
    <h1 tabIndex={-1} ref={heading}>{title}</h1>
    {verified ? <>
      <p>Your account is protected. Continue when you’re ready.</p>
      <Button variant="primary" busy={action.busy} onClick={() => run(onComplete)}>Continue</Button>
    </> : step === "choose" ? <>
      <p>Add an extra layer of security to your account.{service.passkey && " Save a passkey on your device or in your password manager."}</p>
      <div className="mfa-methods">
        {service.passkey && <div className="mfa-primary-method">
          <Button variant="primary" busy={action.busy} onClick={() => run(async () => {
            await service.createPasskey();
            await complete();
          })}>Create a passkey</Button>
        </div>}
        {service.authenticator && <Button variant="outline" disabled={action.busy} onClick={() => choose("authenticator")}>{service.passkey ? "Use an authenticator app instead" : "Use an authenticator app"}</Button>}
        {!service.passkey && !service.authenticator && <p>Setup is temporarily unavailable. Try again later.</p>}
      </div>
    </> : <form className="form-stack" onSubmit={e => {
      e.preventDefault();
      if (!uri) void beginAuthenticator();
      else void run(async () => { await service.verifyAuthenticator(code); await complete(); });
    }}>
      {!uri ? <>
        <p>Add Porchday to your authenticator app.</p>
        {service.authenticatorRequiresPassword && <Field label="Confirm your password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required disabled={action.busy} />}
        <Button variant="primary" busy={action.busy}>Get setup key</Button>
      </> : <>
        <p>Copy this setup key into your authenticator app, then enter its six-digit code.</p>
        <code className="mfa-setup-key">{new URL(uri).searchParams.get("secret")}</code>
        <Button type="button" variant="outline" disabled={action.busy} onClick={() => run(async () => {
          await navigator.clipboard.writeText(new URL(uri).searchParams.get("secret") || ""); setCopied(true);
        })}>{copied ? "Copied" : "Copy setup key"}</Button>
        <details><summary>Using another device? Scan a QR code</summary><img className="mfa-qr" src={qr} width={200} height={200} alt="Authenticator setup QR code" /></details>
        <Field label="Authenticator code" value={code} onChange={e => setCode(e.target.value)} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required disabled={action.busy} />
        <Button variant="primary" busy={action.busy}>Verify authenticator</Button>
      </>}
    </form>}
    <ActionFeedback error={error} />
    {!verified && step !== "choose" && <Button variant="quiet" disabled={action.busy} onClick={() => choose("choose")}>Choose another method</Button>}
    <div className="mfa-exit"><Button variant="quiet" disabled={action.busy} onClick={() => run(onSignOut)}>Sign out</Button></div>
  </section>;
}
