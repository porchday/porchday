import React, { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { ActionFeedback, Button, Field, useAction } from "./ui";

/** Adapters must resolve verification only after the server confirms enrollment.
 * Recovery passkeys are not sign-in credentials. This UI does not change policy. */
export type MfaEnrollmentService = {
  passkey: boolean;
  sms: boolean;
  authenticator: boolean;
  authenticatorRequiresPassword: boolean;
  createPasskey(): Promise<void>;
  sendSms(phone: string): Promise<{ destination: string; retryAfterSeconds: number }>;
  verifySms(code: string): Promise<void>;
  beginAuthenticator(password?: string): Promise<{ uri: string }>;
  verifyAuthenticator(code: string): Promise<void>;
};

type Step = "choose" | "phone" | "sms" | "authenticator";

export function MfaEnrollment({ service, onComplete }: {
  service: MfaEnrollmentService;
  onComplete(): Promise<void>;
}) {
  const [step, setStep] = useState<Step>("choose");
  const [phone, setPhone] = useState("");
  const [destination, setDestination] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [uri, setUri] = useState("");
  const [qr, setQr] = useState("");
  const [retryAt, setRetryAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [verified, setVerified] = useState(false);
  const [alternativesOpen, setAlternativesOpen] = useState(!service.passkey);
  const heading = useRef<HTMLHeadingElement>(null);
  const action = useAction();
  useEffect(() => { heading.current?.focus(); }, [step]);
  useEffect(() => { if (!service.passkey) setAlternativesOpen(true); }, [service.passkey]);
  useEffect(() => {
    const update = () => setRemaining(Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);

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
  async function sendSms() {
    const normalized = phone.replace(/[\s().-]/g, "");
    if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
      setError("Enter your phone number with its country code, such as +1 415 555 0123.");
      return;
    }
    await run(async () => {
      const result = await service.sendSms(normalized);
      setDestination(result.destination);
      setRetryAt(Date.now() + Math.max(0, result.retryAfterSeconds) * 1000);
      setStep("sms"); setCode("");
    });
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
    : step === "phone" ? "Use your phone number" : step === "sms" ? "Check your messages" : "Set up an authenticator app";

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
            try { await service.createPasskey(); }
            catch (e) { setAlternativesOpen(true); throw e; }
            await complete();
          })}>Create a passkey</Button>
        </div>}
        {(service.sms || service.authenticator) && <details open={alternativesOpen} onToggle={e => setAlternativesOpen(e.currentTarget.open)}>
          <summary>Other options</summary>
          <div className="mfa-alternative-methods">
            {service.sms && <Button variant="outline" disabled={action.busy} onClick={() => choose("phone")}>Send me a text message instead</Button>}
            {service.authenticator && <Button variant="outline" disabled={action.busy} onClick={() => choose("authenticator")}>Use an authenticator app</Button>}
          </div>
        </details>}
        {!service.passkey && !service.sms && !service.authenticator && <p>Setup is temporarily unavailable. Try again later.</p>}
      </div>
    </> : step === "phone" ? <form className="form-stack" onSubmit={e => { e.preventDefault(); void sendSms(); }}>
      <p>We’ll text you a code to confirm this number.</p>
      <Field label="Phone number" type="tel" autoComplete="tel" value={phone} onChange={e => { setPhone(e.target.value); setError(""); }} placeholder="+1 415 555 0123" help="Include your country code." required disabled={action.busy} />
      <Button variant="primary" busy={action.busy}>Send code</Button>
    </form> : step === "sms" ? <form className="form-stack" onSubmit={e => { e.preventDefault(); void run(async () => { await service.verifySms(code); await complete(); }); }}>
      <p>Enter the code sent to {destination}.</p>
      <Field label="Verification code" value={code} onChange={e => setCode(e.target.value)} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required disabled={action.busy} />
      <Button variant="primary" busy={action.busy}>Verify phone number</Button>
      <div className="mfa-inline-actions">
        <Button type="button" variant="quiet" disabled={action.busy || remaining > 0} onClick={() => void sendSms()}>{remaining > 0 ? `Resend in ${remaining}s` : "Resend code"}</Button>
        <Button type="button" variant="quiet" disabled={action.busy} onClick={() => choose("phone")}>Change number</Button>
      </div>
    </form> : <form className="form-stack" onSubmit={e => {
      e.preventDefault();
      if (!uri) void beginAuthenticator();
      else void run(async () => { await service.verifyAuthenticator(code); await complete(); });
    }}>
      {!uri ? <>
        <p>Add Porchday to the authenticator app on this phone.</p>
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
  </section>;
}
