import {passwordSignIn} from './password-auth';
import {startAuthentication} from '@simplewebauthn/browser';
import {prepareLoginKey,bindLoginKey,clearLoginKey,discardEnrollmentPassword} from './login-key';
import { loginDestination } from "./routes";
import React, { useEffect, useRef, useState } from "react";
import { ApiError, auth, post, localDate, displayTimeZone } from "./api";
import { Logo, Icon, Button, Field, Alert, ActionFeedback, useAction, navigate } from "./ui";
function invitationExpiryLabel(value: string) {
  const date = new Date(value);
  const minute = Number(new Intl.DateTimeFormat("en-US", {
    minute: "numeric", timeZone: displayTimeZone(), numberingSystem: "latn",
  }).format(date));
  // Round in the displayed timezone, including zones with quarter-hour offsets.
  date.setTime(date.getTime() - (minute % 30) * 60_000 - date.getSeconds() * 1000 - date.getMilliseconds());
  const timeZone = displayTimeZone();
  const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone }).format(date);
  const time = new Intl.DateTimeFormat(undefined, { timeStyle: "short", timeZone }).format(date);
  return `${day} at ${time}`;
}

export function PublicHeader({ member = false, authPage = false }: { member?: boolean; authPage?: boolean }) {
  return (
    <header className={`public-header wrap${authPage ? " auth-header" : ""}`}>
      <div className="homemade-sign">
        <Logo />
      </div>
      {member && <nav aria-label="Main navigation">
        <a href="/">Home</a>
        <a href="/about">About</a>
        <a href="/principles">Principles</a>
        <a href="/login" className="login-link">
          Log in <Icon name="arrow" size={16} />
        </a>
      </nav>}
    </header>
  );
}
export function PublicFooter({ member = false }: { member?: boolean }) {
  return (
    <footer className="public-footer wrap">
      <div>
        {member && <Logo small />}
        <small>By invitation only.</small>
      </div>
      {member && <nav aria-label="Information">
        <a href="/mission">Our mission</a>
        <a href="/privacy">Privacy</a>
        <a href="/community">Community rules</a>
        <a href="/accessibility">Accessibility</a>
        <a href="/help">Help & contact</a>
        <a href="https://github.com/porchday/porchday">Source code</a>
        <a href="https://github.com/porchday/porchday/blob/main/LICENSE">Apache 2.0 license</a>
        <a href="/third-party-notices.txt">Open-source notices</a>
      </nav>}
    </footer>
  );
}
export function Tagline() {
  return <p className="porchday-tagline">No ads, algorithms, or influencers. Non-profit. <a href="https://github.com/porchday/porchday">Open source</a> under the <a href="https://github.com/porchday/porchday/blob/main/LICENSE">Apache 2.0 license</a>.</p>;
}
export function Landing() {
  return <>
    <PublicHeader member />
    <main id="main-content" tabIndex={-1} className="classic-home wrap">
      <section className="classic-welcome classic-box">
        <h1>About Porchday</h1>
        <div className="classic-box-body">
          <p>a simple social network</p>
          <Tagline />
          <p><a href="/">Go to Home</a> · <a href="/mission">Our mission</a> · <a href="/principles">Our principles</a></p>
        </div>
      </section>
    </main>
    <PublicFooter member />
  </>;
}
function AuthNavigation({ login = false, onResend }: { login?: boolean; onResend?: React.MouseEventHandler<HTMLAnchorElement> }) {
  return <nav className="auth-bottom auth-navigation" aria-label="Account help">
    <span>{login ? <>Have an invitation? <a href="/join">Join Porchday</a></> : <>Already have an account? <a href="/login">Log in</a></>}</span>
    <div className="auth-secondary-links"><a href="/verify" onClick={onResend}>Resend email verification</a><span aria-hidden="true">·</span><a href="/stolen-account">My account was stolen</a></div>
  </nav>;
}

export function AuthPage({
  mode,
  onSignedIn,
  returnTo = "/",
}: {
  mode: string;
  onSignedIn: () => void;
  returnTo?: string;
}) {
  const query = new URLSearchParams(location.search);
  const [email, setEmail] = useState(() => { try { return sessionStorage.getItem("porchday.signup-email") || ""; } catch { return ""; } });
  const [password, setPassword] = useState("");
  const [handle, setHandle] = useState("");
  const [handleError, setHandleError] = useState("");
  const [handleChecking, setHandleChecking] = useState(false);
  const [handleResult, setHandleResult] = useState("");
  const [invite, setInvite] = useState(() =>
    new URLSearchParams((location.hash || "").slice(1)).get("invite") ||
    query.get("invite") || "",
  );
  useEffect(() => {
    if (mode !== "join") return;
    const readInvitation = () => {
      const next = new URLSearchParams(location.hash.slice(1)).get("invite");
      if (next !== null) setInvite(next);
    };
    window.addEventListener("hashchange", readInvitation);
    return () => window.removeEventListener("hashchange", readInvitation);
  }, [mode]);
  const [adult, setAdult] = useState(false);
  const [rules, setRules] = useState(false);
  const [done, setDone] = useState(false);
  const successHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (done) successHeading.current?.focus(); }, [done]);
  const [secondFactor, setSecondFactor] = useState(false);
  const [passkeyFactor,setPasskeyFactor]=useState(false);
  const [factorCode, setFactorCode] = useState("");
  const [backupCode, setBackupCode] = useState(false);
  const action = useAction();
  const [invitationContext, setInvitationContext] = useState<{email?: string; kind?: string; history?: string; expiresAt?: string} | null>(null);
  const [invitationError, setInvitationError] = useState("");
  useEffect(() => {
    setHandleError(""); setHandleResult(""); setHandleChecking(false);
    if (mode !== "join" || !invitationContext || !handle) return;
    let active = true;
    const timer = setTimeout(async () => {
      if (!/^[a-z0-9_]{3,24}$/.test(handle)) {
        setHandleError("Use 3–24 letters, numbers, or underscores."); return;
      }
      setHandleChecking(true);
      try {
        const result = await auth<{available: boolean}>("handle-availability", {handle, inviteCode: invite});
        if (!active) return;
        if (result.available) setHandleResult("That handle is available. ");
        else setHandleError("That handle is already taken. Try another. Use 3–24 letters, numbers, or underscores.");
      } catch {
        if (active) setHandleResult("Couldn’t check availability. We’ll check when you submit. ");
      } finally { if (active) setHandleChecking(false); }
    }, 500);
    return () => { active = false; clearTimeout(timer); };
  }, [handle, invite, invitationContext, mode]);
  const [verificationState, setVerificationState] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!resendAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendAt]);
  useEffect(() => {
    setInvitationContext(null); setInvitationError("");
    if (mode !== "join") return;
    setEmail("");
    if (!invite) return;
    let active = true;
    const timer = setTimeout(() => {
      auth("invitation-policy", {inviteCode: invite, details: true}).then(result => {
        if (active) { setInvitationContext(result); if (result.email) setEmail(result.email); }
      }).catch(() => { if (active) setInvitationError("We couldn’t confirm this invitation. Check the link or code in your invitation email. If you already created your account, log in or resend verification instead."); });
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [mode, invite]);
  useEffect(() => {
    if (mode !== "login" || !query.has("verification")) return;
    let active = true;
    fetch("/api/auth/verification-result", {credentials: "same-origin", cache: "no-store"})
      .then(async response => { if (!response.ok) throw Error(); return response.json(); })
      .then(result => { if (active) setVerificationState(result.state || "unknown"); })
      .catch(() => { if (active) setVerificationState("unavailable"); });
    return () => { active = false; };
  }, [mode]);
  function rememberEmail() { try { sessionStorage.setItem("porchday.signup-email", email.trim()); } catch { /* Storage is optional. */ } }
  async function resend() {
    if (Date.now() < resendAt) return;
    await action.run(async () => {
      await auth("send-verification-email", {email, callbackURL: `${location.origin}/login?verified=1`});
      setResendAt(Date.now() + 60_000); setNow(Date.now());
    });
  }
  const reset = mode === "reset";
  const join = mode === "join";
  const forgot = mode === "forgot";
  const verify = mode === "verify";
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await action.run(async () => {
      if (secondFactor) {
        if(passkeyFactor){
          const optionsJSON=await auth('two-factor/passkey/options',{});
          const response=await startAuthentication({optionsJSON:optionsJSON as any});
          await auth('two-factor/passkey/verify',{response});
        }else await auth(
          backupCode
            ? "two-factor/verify-backup-code"
            : "two-factor/verify-totp",
          { code: factorCode, trustDevice: false },
        );
        setFactorCode("");
        await bindLoginKey();
        onSignedIn();
        navigate(
          loginDestination(returnTo),
        );
      } else if (join) {
        if (!invitationContext) return;
        setHandleError("");
        try { await auth("sign-up/email", {
          email,
          password,
          name: handle,
          handle,
          inviteCode: invite,
          adult,
          acceptedRules: rules,
          callbackURL: `${location.origin}/login?verified=1`,
        });
        } catch (error) {
          if (error instanceof ApiError && error.code === "HANDLE_TAKEN") {
            setHandleError("That handle is already taken. Try another. Use 3–24 letters, numbers, or underscores.");
            return;
          }
          throw error;
        }
        rememberEmail(); setPassword(""); setResendAt(Date.now() + 60_000); setNow(Date.now());
        setDone(true);
      } else if (forgot) {
        await auth("request-password-reset", {
          email,
          redirectTo: `${location.origin}/reset`,
        });
        setDone(true);
      } else if (reset) {
        await auth("reset-password", {
          newPassword: password,
          token: query.get("token"),
        });
        setDone(true);
      } else if (verify) {
        await auth("send-verification-email", {
          email,
          callbackURL: `${location.origin}/login?verified=1`,
        });
        rememberEmail(); setResendAt(Date.now() + 60_000); setNow(Date.now());
        setDone(true);
      } else {
        let result;
        try {const signed=await passwordSignIn(email,password);result=signed.result;await prepareLoginKey(email,password,signed.credential,signed.legacy);}
        catch(error){clearLoginKey();throw error;}
        setPassword("");
        try { sessionStorage.removeItem("porchday.signup-email"); } catch { /* optional */ }
        if (result.twoFactorRedirect) {
          discardEnrollmentPassword();
          setPasskeyFactor(result.twoFactorMethods?.includes('passkey')===true);
          setSecondFactor(true);
        } else {
          await bindLoginKey();
          onSignedIn();
          navigate(
            loginDestination(returnTo),
          );
        }
      }
    });
  }
  return (
    <>
      <PublicHeader authPage />
      <main id="main-content" tabIndex={-1} className={`auth-layout wrap auth-simple${join ? " auth-join" : ""}`}>
        <section className="auth-card">
          <h1 ref={done ? successHeading : undefined} tabIndex={done ? -1 : undefined}>
            {done ? reset ? "Password updated." : "Check your email." : join
              ? "Welcome to Porchday"
              : forgot
                ? "Reset password"
                : reset
                  ? "Choose a new password"
                  : verify
                    ? "Verify your email"
                    : verificationState === "verified" ? "Email verified" : "Log in"}
          </h1>
          {!done && join && <>
            <p className="signup-about">A little space for you and your people. No ads, algorithms, or influencers. Non-profit. <a href="https://github.com/porchday/porchday" target="_blank" rel="noreferrer">Open source</a> under the <a href="https://github.com/porchday/porchday/blob/main/LICENSE" target="_blank" rel="noreferrer">Apache 2.0 license</a>.</p>
            <p className="signup-invitation">{invitationContext
              ? `You’re invited to Porchday.${invitationContext.expiresAt ? ` Your invitation expires ${invitationExpiryLabel(invitationContext.expiresAt)}.` : " Let’s get your account set up."}`
              : "Open your invitation link or enter your code to get started."}</p>
          </>}
          {mode === "login" && !done && <Tagline />}
          {!done && !join && (forgot || reset || verify || verificationState === "verified") && <p>
            {forgot
              ? "We’ll email a reset link if there’s an eligible account. Your encryption recovery secret is separate."
              : reset
                ? "Resetting your password won’t unlock your encrypted history or restore lost encryption keys."
                : verify
                  ? "Open the verification link in your email to continue."
                  : verificationState === "verified" ? "Log in to finish setup. If you opened this link on another device, you can return to the Porchday app to log in." : ""}
          </p>}
          {done ? (
            <div className="form-success">
              <Icon name="mail" size={35} />
              <p>
                {reset
                  ? "Your other sessions have been revoked. Log in with your new password."
                  : join ? `We sent a verification link to ${email.trim()}. It expires in 1 hour.`
                  : verify ? `If ${email.trim()} needs verification, we’ll send a link. It expires in 1 hour.`
                  : "If the request is eligible, a message with your next step is on its way. Check your spam folder, too."}
              </p>
              {(join || verify) && <>
                <p>Open the email link to verify your address. If it hasn’t arrived, check your spam folder.</p>
                <Button busy={action.busy} disabled={now < resendAt} onClick={resend}>{now < resendAt ? `Resend available in ${Math.ceil((resendAt - now) / 1000)}s` : "Resend verification email"}</Button><ActionFeedback error={action.error} notice={action.notice}/>
              </>}
              {!join && !verify && <a className="button primary" href="/login">Back to log in</a>}
            </div>
          ) : (
            <form onSubmit={submit}>
              {secondFactor && !passkeyFactor && (
                <>
                  <Field
                    label={
                      backupCode ? "One-time backup code" : "Authenticator code"
                    }
                    autoFocus
                    autoComplete="one-time-code"
                    inputMode={backupCode ? "text" : "numeric"}
                    value={factorCode}
                    onChange={(e) => setFactorCode(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      setBackupCode(!backupCode);
                      setFactorCode("");
                    }}
                  >
                    {backupCode ? "Use my authenticator" : "Use a backup code"}
                  </button>
                </>
              )}
              {query.has("passwordChanged") && (
                <Alert success>
                  Your password changed and all sessions were signed out. Log in
                  with your new password.
                </Alert>
              )}
              {verificationState && verificationState !== "verified" && <Alert>
                {verificationState === "expired" ? "This verification link has expired. Request a new link below."
                  : verificationState === "used" ? "This link has already been used. Try logging in. If your email still needs verification, request a new link."
                  : verificationState === "invalid" ? "We couldn’t use this verification link. Open the full link from your email or request a new one."
                  : verificationState === "unavailable" ? "We couldn’t confirm verification right now. Try logging in, or try the email link again shortly."
                  : "This verification result is no longer available. Try logging in; if verification is still needed, request a new link."}
                {" "}<a href="/verify">Send a new verification email</a>
              </Alert>}
              {query.has("emailChanged") && (
                query.has("error") ? (
                  <Alert>
                    This email-change step could not be completed. Sign in with
                    your currently verified address to request a fresh change
                    if needed.
                  </Alert>
                ) : (
                  <div className="report-preview" role="status">
                    Changing your email requires approval at your current
                    address and verification at the new one. If you just
                    approved the request, check your new inbox for the
                    verification link. Once you’ve verified the new address,
                    log in with it.
                  </div>
                )
              )}
              {join && !invitationContext && <>
                <Field label="Invitation code" loading={!!invite && !invitationError} error={invitationError} value={invite} onChange={e => setInvite(e.target.value.trim())} autoComplete="off" required />
              </>}
              {!reset && !secondFactor && (!join || !!invitationContext) && (
                <Field
                  label="Email address"
                  readOnly={join && !!invitationContext?.email}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                  maxLength={254}
                />
              )}{" "}
              {join && invitationContext && (
                <>
                  <Field
                    label="Your handle"
                    prefix="@"
                    error={handleError}
                    loading={handleChecking}
                    help={handleError ? undefined : `${handleResult}Use 3–24 letters, numbers, or underscores.`}
                    value={handle}
                    onChange={(e) => { setHandle(e.target.value.toLowerCase()); setHandleError(""); }}
                    pattern="[a-z0-9_]{3,24}"
                    minLength={3}
                    maxLength={24}
                    autoComplete="username"
                    required
                  />
                  {invitationContext?.kind && <p className="invitation-context">
                    {`Verifying your email connects you to your inviter as ${invitationContext.kind === "family" ? "Family" : "Friends"}. Your inviter shares ${invitationContext.history === "future" ? "only new posts and photos after you connect" : "earlier and future posts and photos for that audience"}. Your own sharing starts with full history for this connection. You can change your sharing choice or label, or disconnect later.`}
                  </p>}
                </>
              )}
              {!forgot && !verify && !secondFactor && (!join || !!invitationContext) && (
                <Field
                  label={reset ? "New password" : "Password"}
                  type="password"
                  autoComplete={
                    join || reset ? "new-password" : "current-password"
                  }
                  minLength={12}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  help={
                    join || reset
                      ? "A unique passphrase of at least 12 characters."
                      : undefined
                  }
                  required
                />
              )}
              {join && invitationContext && (
                <div className="signup-consent">
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={adult}
                      onChange={(e) => setAdult(e.target.checked)}
                      required
                    />
                    <span>I am at least 18 years old.</span>
                  </label>
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={rules}
                      onChange={(e) => setRules(e.target.checked)}
                      required
                    />
                    <span>
                      I agree to the{" "}
                      <a href={"/community#invite=" + encodeURIComponent(invite)} target="_blank" rel="noreferrer">
                        community rules
                      </a>{" "}
                      and{" "}
                      <a href={"/privacy#invite=" + encodeURIComponent(invite)} target="_blank" rel="noreferrer">
                        privacy policy
                      </a>
                      . I’m a person operating my own account, not an AI agent.
                    </span>
                  </label>
                </div>
              )}
              {!join && !forgot && !reset && !verify && !secondFactor && (
                <a className="forgot-link" href="/forgot">
                  Forgot password?
                </a>
              )}
              {(!join || !!invitationContext) && <Button type="submit" variant="primary full" busy={action.busy}>
                {secondFactor
                  ? passkeyFactor ? "Verify with your passkey" : "Verify & log in"
                  : join
                    ? "Create my account"
                    : forgot
                      ? "Send a reset link"
                      : reset
                        ? "Save new password"
                        : verify
                          ? "Resend verification"
                          : "Log in"}
                <Icon name="arrow" size={18} />
              </Button>}
              <ActionFeedback error={action.error} notice={action.notice}/>
            </form>
          )}
          <AuthNavigation login={mode === "login"} onResend={verify ? event => { event.preventDefault(); setDone(false); } : undefined} />
        </section>
      </main>
    </>
  );
}
export function StolenAccount() {
  const action = useAction();
  const [done, setDone] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    await action.run(async () => {
      await post("/api/account-recovery/reports", {
        accountReference: data.account_identifier,
        safeEmail: data.contact_email,
        compromisedAt: data.compromised_at
          ? new Date(String(data.compromised_at)).toISOString()
          : undefined,
        trustedMethod: data.trusted_method,
        description: data.description,
      });
      setDone(true);
    });
  }
  return (
    <>
      <PublicHeader />
      <main id="main-content" tabIndex={-1} className="narrow-page">
        <span className="eyebrow">ACCOUNT SAFETY</span>
        <h1>Report a stolen account</h1>
        <p>
          You can report a stolen account even if its email or password was
          changed. This report does not freeze or transfer an account by itself.
        </p>
        {done ? (
          <Alert success>
            We received your request. Check your safe contact inbox for a
            verification link and next steps. This response does not confirm
            whether an account exists.
          </Alert>
        ) : (
          <form className="panel form-stack" onSubmit={submit}>
            <Alert>{action.error}</Alert>
            <Field
              label="Handle or previous account email"
              name="account_identifier"
              required
              maxLength={254}
            />
            <Field
              label="A safe email address we can reach"
              name="contact_email"
              type="email"
              required
              help="Use an address the other person cannot access. Verifying it is for case communication, not proof of account ownership."
            />
            <Field
              label="When did you notice?"
              name="compromised_at"
              type="datetime-local"
              max={new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
                .toISOString()
                .slice(0, 16)}
              required
            />
            <label className="field">
              <span>Can you still use a trusted login or recovery method?</span>
              <select name="trusted_method">
                <option value="none">No, I’ve lost access</option>
                <option value="email">I can access my previous email</option>
                <option value="device">
                  I have a trusted signed-in device
                </option>
                <option value="recovery">
                  I have my encryption recovery secret
                </option>
              </select>
            </label>
            <label className="field">
              <span>What happened?</span>
              <textarea
                name="description"
                maxLength={2000}
                required
                rows={5}
                placeholder="Share enough detail to help a reviewer. Never include passwords, recovery secrets, or access tokens."
              />
            </label>
            <p className="small-copy">
              Never send us your password or encryption recovery secret.
              Restoring your account does not let support decrypt your history.
              When all trusted methods are lost, recovery requires two
              authorized reviewers.
            </p>
            <Button variant="primary" busy={action.busy}>
              Submit a secure report
            </Button>
          </form>
        )}
        <p>
          <a href="/recovery">Resume an existing recovery case</a>
        </p>
        <AuthNavigation />
      </main>
      <PublicFooter />
    </>
  );
}
const policyContent: Record<
  string,
  { title: string; intro: string; sections: [string, string][] }
> = {
  about: {
    title: "About Porchday",
    intro:
      "Porchday is a social network built for the public good.",
    sections: [
      [
        "For the public good",
        "Porchday is inspired by the likes of Wikipedia, Firefox, Signal, and Internet Archive. We want decisions to serve members, with published governance and financial reporting. The legal entity, nonprofit status, board, and donation arrangements are still being established. This private pilot makes no tax-deductibility claims.",
      ],
      [
        "How Porchday works",
        "A personal wall. A feed of your friends, newest first. Photos, comments, groups, and profiles that feel like you. No ads, no recommendations engineered for engagement, and no sale of reach.",
      ],
      [
        "Starting small",
        "The pilot is invitation-only and for adults 18 and older. Independent encryption review, moderation staffing, recovery coverage, and legal policies remain requirements for a broader launch.",
      ],
      [
        "Open source",
        "Porchday’s source code is public under the Apache 2.0 license. You can inspect it, contribute improvements, and build on it. Dependencies retain their own licenses. Source availability does not replace independent security review.",
      ],
    ],
  },
  principles: {
    title: "Our principles",
    intro: "The principles behind Porchday.",
    sections: [
      [
        "No ads",
        "No advertising inventory, sponsored posts, paid reach, or behavioral advertising trackers. Contributions will never buy visibility.",
      ],
      [
        "No influencers",
        "Everyone connects mutually, with up to 150 friends including family. No followers, creator tiers, trending lists, public popularity scores, or engagement manipulation. Having an audience somewhere else does not exclude a person from joining.",
      ],
      [
        "No algorithm",
        "Your eligible friends’ posts appear newest first. Ordinary software still handles permissions, sorting, and safety; we do not rank your feed to maximize engagement.",
      ],
      [
        "No AI agents",
        "People operate their own accounts. Assistive technology, dictation, and translation are welcome when a person chooses and submits the action. Technical proof of humanity is future work; we do not claim verified human identity.",
      ],
      [
        "Open source and portable data",
        "You control your data. Export it, move it, or delete your account. Porchday’s source code is public under Apache 2.0, and its documented archive format supports portable exports. An open federation protocol is a proposal for future work; independent servers do not connect yet.",
      ],
    ],
  },
  privacy: {
    title: "Privacy",
    intro:
      "Private social content is encrypted on your device. Deliberate disclosures, such as reports or opt-in diagnostic content recordings, are exceptions.",
    sections: [
      [
        "What is encrypted",
        "Post and comment text, photos, private profile details, group descriptions, and reaction choices are encrypted for their authorized recipients. The service stores ciphertext and does not hold a master decryption key. The encryption implementation requires independent review before real pilot admission.",
      ],
      [
        "What the service can see",
        "Operational metadata includes public handles, email for authentication and invitations, invitation status, membership, connections, post routing, timing, recipient devices, ciphertext sizes, and usage needed for security and delivery. This information is not end-to-end encrypted. Invitation addresses are encrypted at rest; the sender can view their invitation history for 90 days. Deleting the sender’s account removes that history. Cloudflare and PlanetScale process necessary service metadata.",
      ],
      [
        "Your keys and recovery",
        "Your login password and encryption recovery secret are separate. A trusted device or your recovery secret is required to recover old content. Support cannot decrypt your history. Browser key protection cannot defend against a compromised device or malicious same-origin code.",
      ],
      [
        "Disappearing means removed from the service",
        "At expiry, posts and descendants stop being readable through the service and are queued for physical deletion. Recipients may retain screenshots, exported copies, or previously delivered keys. Backups age out under the documented operator retention schedule.",
      ],
      [
        "Reports are a deliberate disclosure",
        "When reporting content, you choose what evidence to disclose to authorized moderators. A report preview identifies exactly what will be sent. Moderators cannot browse private walls merely because of their role.",
      ],
      [
        "Optional diagnostic recordings",
        "Detailed diagnostics is off by default and enabled separately on each device for up to 24 hours. An additional content option deliberately sends visible application text, selected draft fields and photo thumbnails to Porchday for authorized builders to read. These copies are outside normal end-to-end encryption. Passwords, recovery secrets, encryption keys and session tokens are excluded. Recordings expire after three days; operator access is audited for 30 days. You can stop recording or delete your recordings in Settings → My data. No third-party replay service receives them.",
      ],
      [
        "Your choices",
        "Settings provides local export, reviewed import, integrations, blocks, mutes, notifications, and deletion. The service uses necessary session cookies and protected device-key storage, with no advertising trackers. No decrypted social content is cached by the service worker. If device notification previews are enabled, a separate device key decrypts short excerpts and optional thumbnails for system notifications. The server and push provider receive encrypted preview material only. System settings control lock-screen visibility; copies already shown by the system may remain until dismissed.",
      ],
      [
        "Builder chat",
        "A small group of invited members can use builder chat to message Codex, the OpenAI coding agent that develops Porchday. Builder chat messages and replies are not end-to-end encrypted. They are processed by OpenAI and by a computer operated by a Porchday maintainer, and Porchday operators can read them. Messages are kept for 90 days, are deleted with your account, and can be downloaded from the builder chat page. New feature suggestions become plans shared with builder-chat participants under the updated disclosure, with the proposer’s handle and vote totals. Each participant has one changeable vote; net +3 queues implementation and closes voting. Feature plans and votes are deleted with the author’s account or after 90 days. Existing chat history stays private to its sender and operators. Members who are not invited to builder chat are not affected.",
      ],
      [
        "Pilot privacy notice",
        "This is an early invitation-only pilot, not an invitation to upload sensitive real-world data. Legal operator details, final retention schedules, rights-contact information, and the independent security review are required launch work.",
      ],
    ],
  },
  community: {
    title: "Community rules",
    intro: "These rules apply to every account.",
    sections: [
      [
        "Personal accounts",
        "You must be 18 or older and personally operate your account. No AI personas, autonomous accounts, bot posting, or automated connection building. Accessibility tools and ordinary editing aids are welcome.",
      ],
      [
        "Treat people with care",
        "No harassment, hate, threats, impersonation, scams, exploitation, or non-consensual intimate content. Respect people’s boundaries and privacy. Do not share another person’s private content without permission.",
      ],
      [
        "No unsolicited promotion",
        "No purchased reach, unsolicited commercial promotion, mass invitations, or engagement manipulation. Friendship is not an audience acquisition tool.",
      ],
      [
        "You have controls",
        "Block or mute someone, remove a connection, leave a group, or report a concern. A report is reviewed by a person; an appeal route is available. Blocking also applies inside shared groups.",
      ],
      [
        "Moderation with limits",
        "Moderators rely on behavioral metadata and evidence members explicitly disclose. They cannot decrypt everyone’s content. Restrictions preserve ordinary export, deletion, and appeals, except when a corroborated account takeover requires a protective hold.",
      ],
    ],
  },
  accessibility: {
    title: "Accessibility",
    intro:
      "Our accessibility goals and available features.",
    sections: [
      [
        "Our target",
        "We are working toward WCAG 2.2 AA: keyboard navigation, visible focus, meaningful labels, readable contrast, reduced motion, and scalable text. A full independent accessibility audit remains a launch milestone.",
      ],
      [
        "Personal without losing readability",
        "Choose Clean or a seasonal theme in the footer. Light, Dark, and System controls apply throughout the app. Photos support text descriptions and reactions have written names.",
      ],
      [
        "Install or use your browser",
        "Porchday works in a current browser. On iPhone, use Safari’s Share menu and Add to Home Screen to install the PWA. Other browsers may show an install option in the address bar. The app requires connectivity for private content.",
      ],
    ],
  },
  help: {
    title: "Help and contact",
    intro: "The essentials for finding your way around Porchday.",
    sections: [
      [
        "Lost account access",
        "Use Forgot password on the login page. If an account was taken over or its email changed, use My account was stolen. Never share your password or recovery secret with anyone, including support.",
      ],
      [
        "Missing encrypted history",
        "Sign in on an existing trusted device or use your encryption recovery secret. A password reset cannot recover encryption keys. If every trusted device and recovery secret is lost, old encrypted content is permanently inaccessible.",
      ],
      [
        "Reporting a problem",
        "Use Report on the relevant content or use Settings → Safety. Choose the evidence to disclose. For account compromise, use the dedicated stolen-account flow. Human support staffing and response targets must be established before opening the real pilot.",
      ],
      [
        "Exporting and importing your data",
        "Settings → Your data provides exports and the Porchday archive importer. Imports are private until you deliberately review their audiences. Connections always require fresh mutual consent.",
      ],
      [
        "Chronological feed",
        "Home shows your posts and your accepted connections’ eligible posts, newest first. Groups have their own walls. Check mutes and filters if you think something is missing.",
      ],
    ],
  },
};
export function Policy({ page }: { page: string }) {
  const p = policyContent[page] || policyContent.help;
  return (
    <>
      <PublicHeader member />
      <main id="main-content" tabIndex={-1} className="narrow-page policy">
        <span className="eyebrow">PORCHDAY</span>
        <h1>{p.title}</h1>
        <p className="policy-intro">{p.intro}</p>
        {p.sections.map(([heading, body]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            <p>{body}</p>
          </section>
        ))}
        {(page === "about" || page === "principles") && (
          <p><a href="https://github.com/porchday/porchday">View the source and contribute</a> · <a href="https://github.com/porchday/porchday/blob/main/LICENSE">Apache 2.0 license</a></p>
        )}
        {page === "help" && (
          <a href="/stolen-account" className="button outline">
            My account was stolen <Icon name="arrow" />
          </a>
        )}
        <small>
          Private pilot notice · Updated {localDate("2026-10-24T12:00:00Z")}
        </small>
      </main>
      <PublicFooter member />
    </>
  );
}

// An unconsumed invitation lets its recipient review signup policies before agreeing.
// It grants no account or social-data access.
export function InvitedPolicyPage({ path, loading, onSignedIn }: { path: string; loading: boolean; onSignedIn: () => void }) {
  const token = new URLSearchParams(location.hash.slice(1)).get("invite") || "";
  const eligiblePage = path === "/privacy" || path === "/community";
  const [approved, setApproved] = useState("");
  const [checking, setChecking] = useState(Boolean(token && eligiblePage));
  useEffect(() => {
    let active = true;
    setApproved("");
    setChecking(Boolean(token && eligiblePage));
    if (token && eligiblePage) auth("invitation-policy", { inviteCode: token })
      .then(() => { if (active) setApproved(token); })
      .catch(() => {})
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [token, eligiblePage]);
  if (loading || checking) return <main id="main-content" className="narrow-page"><p role="status">Checking access…</p></main>;
  if (eligiblePage && token && approved === token) return <Policy page={path.slice(1)} />;
  return <AuthPage mode="login" returnTo={path} onSignedIn={onSignedIn} />;
}
