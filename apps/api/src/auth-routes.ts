import {hashPassword} from 'better-auth/crypto';
import {passwordBackupChangeSchema} from './password-backup';
import {readMfaPolicy} from './mfa-policy';
import {recoveryConfirmationCookie} from './recent-auth';
import {readVerificationResult,verificationRedirect} from './verification-result';
import {logoutJournalTiming,measureJournalPhase} from './journal-timing';
import {publishSessionDenial} from './session-denial';
import {deleteDeniedSession} from './session-denial-cleanup';
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getSignedCookie } from "hono/cookie";
import { jwtVerify } from "jose";
import type { Pool } from "pg";
import { authPool, createAuth, hashToken } from "./auth";
import type { Env, Variables } from "./types";
import { event } from "./telemetry";
import { enqueueAccountEmail, processAccountEmails } from "./email-outbox";
import { JournalError, withHttpAuthPrivacyJournal, type AuthPrivacyCommitScope } from "./privacy-journal";
import { ConfirmedTransactionRollback } from "./confirmed-rollback";

type AuthContext = Context<{ Bindings: Env; Variables: Variables }>;
class AuthRejection extends Error {
  constructor(
    readonly code: string,
    readonly status: 400 | 401 | 403 | 405 | 429,
  ) {
    super(code);
  }
}
function reject(
  code: string,
  status: 400 | 401 | 403 | 405 | 429 = 400,
): never {
  throw new AuthRejection(code, status);
}
const passkeyRoutes=["two-factor/passkey/register-options","two-factor/passkey/register","two-factor/passkey/options","two-factor/passkey/verify"];
const allowed = new Set([
  ...passkeyRoutes,
  "password-parameters","password-format","password-quality","upgrade-password-credential",
  "confirm-password",
  "invitation-policy",
  "handle-availability",
  "sign-in/email",
  "sign-up/email",
  "sign-out",
  "get-session",
  "mfa-status",
  "verify-email",
  "request-password-reset",
  "reset-password",
  "send-verification-email",
  "change-password",
  "list-sessions",
  "revoke-session",
  "revoke-sessions",
  "revoke-other-sessions",
  "change-email",
  "two-factor/enable",
  "two-factor/disable",
  "two-factor/verify-totp",
  "two-factor/verify-backup-code",
  "two-factor/generate-backup-codes",
]);
const readRoutes = new Set(["get-session", "password-format", "mfa-status", "list-sessions", "verify-email"]);
const freshSessionRoutes = new Set([
  "upgrade-password-credential",
  "two-factor/passkey/register-options","two-factor/passkey/register",
  "change-password",
  "change-email",
  "revoke-session",
  "revoke-sessions",
  "revoke-other-sessions",
  "two-factor/enable",
  "two-factor/disable",
  "two-factor/generate-backup-codes",
]);
const factorChecks = new Set([
  "two-factor/passkey/options","two-factor/passkey/verify",
  "two-factor/verify-totp",
  "two-factor/verify-backup-code",
]);
export const authMailRoutes = new Set([
  "sign-in/email",
  "sign-up/email",
  "request-password-reset",
  "reset-password",
  "send-verification-email",
  "change-password",
  "change-email",
  "verify-email",
]);
const sensitive = (path: string) =>
  freshSessionRoutes.has(path) ||
  factorChecks.has(path) ||
  ["sign-out", "verify-email", "reset-password", "confirm-password"].includes(path);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type Authorization = {
  memberId: string;
  journal: boolean;
  sessionId?: string;
  factorChallenge?: string;
  auth?: ReturnType<typeof createAuth>;
  changedEmailUser?: { id: string; email: string; newEmail: string };
  emailTokenHash?: string;
  signupVerification?: boolean;
};

function sameOriginTarget(raw: unknown, base: string) {
  if (raw === undefined || raw === null) return true;
  if (typeof raw !== "string") return false;
  try {
    return new URL(raw, base).origin === new URL(base).origin;
  } catch {
    return false;
  }
}

/** Read-only capability checks. Run once before R2 and again under the identity
 * lock, so a revoked session or consumed link cannot win an intervening race. */
async function authorize(
  c: AuthContext,
  pool: Pool,
  path: string,
  incoming: Record<string, unknown>,
): Promise<Authorization> {
  const request = c.req.raw;
  if (path === "verify-email") {
    const url = new URL(request.url),
      token = url.searchParams.get("token");
    if (
      !token ||
      token.length > 4096 ||
      !sameOriginTarget(url.searchParams.get("callbackURL"), c.env.APP_URL)
    )
      reject("INVALID_LINK");
    let claims;
    try {
      claims = (
        await jwtVerify(
          token,
          new TextEncoder().encode(c.env.BETTER_AUTH_SECRET),
          { algorithms: ["HS256"], requiredClaims: ["iat", "exp"] },
        )
      ).payload;
    } catch (error) {
      return reject((error as {code?:string})?.code === "ERR_JWT_EXPIRED" ? "LINK_EXPIRED" : "INVALID_LINK");
    }
    if (
      typeof claims.email !== "string" ||
      typeof claims.iat !== "number" ||
      typeof claims.exp !== "number"
    )
      reject("INVALID_LINK");
    if (
      claims.requestType !== undefined &&
      !["change-email-confirmation", "change-email-verification"].includes(
        String(claims.requestType),
      )
    )
      reject("INVALID_LINK");
    if (
      claims.updateTo !== undefined &&
      (typeof claims.updateTo !== "string" || !claims.updateTo.includes("@"))
    )
      reject("INVALID_LINK");
    const account = (
      await pool.query(
        "SELECT id,email,credentials_changed_at,app.auth_member_status(id::uuid) AS status FROM public.auth_user WHERE email=$1",
        [claims.email],
      )
    ).rows[0];
    if (
      !account ||
      ["hold", "suspended", "deleted", "deleting"].includes(account.status) ||
      (account.credentials_changed_at &&
        claims.iat <=
          Math.floor(new Date(account.credentials_changed_at).getTime() / 1000))
    )
      reject("INVALID_LINK");
    if (claims.updateTo !== undefined) {
      // Better Auth rejects a change link opened in another account's session
      // with a 302 error callback. Check before reserving the single-use token
      // so that failed redirect cannot commit a consumed link. authorize runs
      // again under the target identity lock before the handler is invoked.
      const session = await createAuth(c.env, pool, undefined, true).api.getSession(
        {
          headers: request.headers,
          query: { disableRefresh: true, disableCookieCache: true },
        },
      );
      if (
        session &&
        (session.user.id !== account.id || session.user.email !== account.email)
      )
        reject("INVALID_USER", 403);
    }
    const emailTokenHash = await hashToken(token);
    if (
      (
        await pool.query(
          "SELECT 1 FROM public.used_email_links WHERE token_hash=$1",
          [emailTokenHash],
        )
      ).rowCount
    )
      reject("LINK_ALREADY_USED");
    return {
      memberId: account.id,
      journal: true,
      emailTokenHash,
      signupVerification: claims.updateTo === undefined && claims.requestType === undefined,
      changedEmailUser:
        claims.requestType === "change-email-verification" &&
        typeof claims.updateTo === "string"
          ? { id: account.id, email: account.email, newEmail: claims.updateTo }
          : undefined,
    };
  }
  if (path === "reset-password") {
    const token =
      typeof incoming.token === "string"
        ? incoming.token
        : new URL(request.url).searchParams.get("token");
    if (
      !token ||
      token.length > 200 ||
      typeof incoming.newPassword !== "string" ||
      incoming.newPassword.length < 12 ||
      incoming.newPassword.length > 128
    )
      reject("INVALID_RESET_REQUEST");
    const account = (
      await pool.query(
        'SELECT value AS id,app.auth_member_status(value::uuid) AS status FROM public.auth_verification WHERE identifier=$1 AND "expiresAt">now()',
        [await hashToken("reset-password:" + token)],
      )
    ).rows[0];
    if (!account || !uuid.test(account.id)) reject("INVALID_LINK");
    if (["hold", "deleted", "deleting", "suspended"].includes(account.status))
      reject("ACCOUNT_UNAVAILABLE", 403);
    return { memberId: account.id, journal: true };
  }
  const auth = createAuth(c.env, pool, undefined, true);
  const session = await auth.api.getSession(
    {
      headers: request.headers,
      query: { disableRefresh: true, disableCookieCache: true },
    },
  );
  if (session) {
    if (
      (freshSessionRoutes.has(path) || factorChecks.has(path)) &&
      Date.now() - new Date(session.session.createdAt).getTime() > 15 * 60_000
    )
      reject("RECENT_AUTH_REQUIRED", 403);
    const status = (
      await pool.query("SELECT app.auth_member_status($1::uuid) AS status", [
        session.user.id,
      ])
    ).rows[0]?.status;
    if (
      path !== "sign-out" &&
      ["hold", "deleted", "deleting", "suspended"].includes(status)
    )
      reject("ACCOUNT_UNAVAILABLE", 403);
    if(path==='two-factor/disable'||path==='two-factor/enable'){
      const policy=await readMfaPolicy(pool,session.user.id);
      if(policy.required&&(path==='two-factor/disable'||policy.enabled))reject('MFA_REQUIRED',403);
    }
    return { memberId: session.user.id, sessionId: session.session.id, auth, journal: path !== "confirm-password" };
  }
  if (factorChecks.has(path)) {
    // Hono verifies the same standard HMAC-SHA256 signed-cookie format as
    // Better Auth. An unsigned database identifier is never an R2 capability.
    const name =
      (c.env.APP_URL.startsWith("https:") ? "__Secure-" : "") +
      "better-auth.two_factor";
    const challenge = await getSignedCookie(c, c.env.BETTER_AUTH_SECRET, name);
    if (
      typeof challenge !== "string" ||
      !/^2fa-[A-Za-z0-9_-]{16,128}$/.test(challenge)
    )
      reject("UNAUTHORIZED", 401);
    const account = (
      await pool.query(
        'SELECT value AS id,app.auth_member_status(value::uuid) AS status FROM public.auth_verification WHERE identifier=$1 AND "expiresAt">now()',
        [await hashToken(challenge)],
      )
    ).rows[0];
    if (
      !account ||
      !uuid.test(account.id) ||
      ["hold", "deleted", "deleting"].includes(account.status)
    )
      reject("UNAUTHORIZED", 401);
    // Ordinary TOTP sign-in changes no long-lived credential. Backup-code
    // consumption must be durable so a restore cannot revive a used code.
    return {
      memberId: account.id,
      factorChallenge:challenge,
      journal: path === "two-factor/verify-backup-code" || path === "two-factor/passkey/verify",
    };
  }
  return reject("UNAUTHORIZED", 401);
}

export const authRoutes = new Hono<{ Bindings: Env; Variables: Variables }>();
authRoutes.use(
  "*",
  bodyLimit({
    maxSize: 16384,
    onError: (c) => c.json({ error: { code: "TOO_LARGE" } }, 413),
  }),
);
authRoutes.get("/verification-result", readVerificationResult);
authRoutes.all("/*", async (c) => {
  const path = new URL(c.req.url).pathname.replace("/api/auth/", "");
  const browserVerification = path === "verify-email" && c.req.method === "GET" && (c.req.header("Accept") || "").includes("text/html");
  const resetRedirect = /^reset-password\/[A-Za-z0-9_-]{16,200}$/.test(path);
  if (!allowed.has(path) && !(c.req.method === "GET" && resetRedirect))
    return c.json(
      {
        error: {
          code: "NOT_FOUND",
          message: "This sign-in method is not enabled.",
        },
      },
      404,
    );
  const expectedMethod = readRoutes.has(path) || resetRedirect ? "GET" : "POST";
  if (c.req.method !== expectedMethod)
    return c.json({ error: { code: "METHOD_NOT_ALLOWED" } }, 405);
  const physicalPool = authPool(c.env);
  const logoutTiming = logoutJournalTiming(c.env,c.req);
  let committedAndConfirmed = false;
  try {
    // Commit the rate limit before any operation transaction or R2 write.
    const ip = c.req.header("CF-Connecting-IP") || "local";
    const key = await hashToken(
      c.env.BETTER_AUTH_SECRET + "|" + ip + "|" + path,
    );
    const limited = await measureJournalPhase(logoutTiming,'rate_limit',()=>physicalPool.query(
      `INSERT INTO public.auth_rate_limits(key,count,expires_at) VALUES($1,1,now()+interval '1 minute')
      ON CONFLICT(key) DO UPDATE SET count=CASE WHEN auth_rate_limits.expires_at<now() THEN 1 ELSE auth_rate_limits.count+1 END,
      expires_at=CASE WHEN auth_rate_limits.expires_at<now() THEN now()+interval '1 minute' ELSE auth_rate_limits.expires_at END RETURNING count`,
      [key],
    ));
    if (limited.rows[0].count > (path === "get-session" ? 60 : path === "handle-availability" ? 30 : 10))
      reject("RATE_LIMIT", 429);
    let incoming: Record<string, unknown> = {};
    if (c.req.method === "POST") {
      if (c.req.header("Origin") !== new URL(c.env.APP_URL).origin)
        reject("INVALID_ORIGIN", 403);
      const value = await c.req.raw
        .clone()
        .json()
        .catch(() => null);
      if (!value || typeof value !== "object" || Array.isArray(value))
        reject("INVALID_BODY");
      incoming = value as Record<string, unknown>;
      if (
        !sameOriginTarget(incoming.callbackURL, c.env.APP_URL) ||
        !sameOriginTarget(incoming.redirectTo, c.env.APP_URL)
      )
        reject("INVALID_CALLBACK", 403);
      if (
        !passkeyRoutes.includes(path) && factorChecks.has(path) &&
        (typeof incoming.code !== "string" ||
          incoming.code.length > 100 ||
          incoming.code.length < 1)
      )
        reject("INVALID_CODE");
    }
    if(path==='password-quality'){
      if(typeof incoming.prefix!=='string'||!/^[A-F0-9]{5}$/.test(incoming.prefix))reject('INVALID_BODY');
      const upstream=await fetch('https://api.pwnedpasswords.com/range/'+incoming.prefix,{headers:{'Add-Padding':'true'},signal:AbortSignal.timeout(8000)});
      if(!upstream.ok)throw Error('Password safety service unavailable');
      const suffixes=await upstream.text();if(suffixes.length>500000)throw Error('Invalid password safety response');
      return c.json({suffixes});
    }
    if(path==='password-parameters'){
      const email=String(incoming.email??'').trim().toLowerCase();if(!email||email.length>254)reject('INVALID_EMAIL');
      const row=(await physicalPool.query('SELECT password_salt FROM public.auth_user WHERE lower(email)=$1',[email])).rows[0];
      // Unknown and legacy accounts receive an indistinguishable stable salt.
      const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(c.env.BETTER_AUTH_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
      const dummy=Buffer.from(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('password-parameters:'+email))).subarray(0,16).toString('base64');
      c.header('Cache-Control','no-store');return c.json({salt:row?.password_salt??dummy});
    }
    if(path==='password-format'){
      const session=await createAuth(c.env,physicalPool).api.getSession({headers:c.req.raw.headers});if(!session?.user.emailVerified)reject('UNAUTHORIZED',401);
      c.header('Cache-Control','no-store');return c.json({salt:(await physicalPool.query('SELECT password_salt FROM public.auth_user WHERE id=$1',[session.user.id])).rows[0]?.password_salt??null});
    }
    if(path==='mfa-status'){
      const session=await createAuth(c.env,physicalPool).api.getSession({headers:c.req.raw.headers});
      if(!session?.user.emailVerified)reject('UNAUTHORIZED',401);
      c.header('Cache-Control','no-store');
      return c.json(await readMfaPolicy(physicalPool,session.user.id));
    }
    if (path === "handle-availability") {
      c.header("Cache-Control", "no-store");
      const candidate = String(incoming.handle || "").trim().toLowerCase();
      const token = incoming.inviteCode;
      if (!/^[a-z0-9_]{3,24}$/.test(candidate)) reject("INVALID_HANDLE");
      if (typeof token !== "string" || !/^[A-Za-z0-9_-]{24,128}$/.test(token)) reject("INVALID_INVITATION",403);
      const result = await physicalPool.query('SELECT app.signup_handle_available($1,$2) AS available',[await hashToken(token),candidate]);
      if (result.rows[0]?.available == null) reject("INVALID_INVITATION",403);
      return c.json({available: result.rows[0].available});
    }
    if (path === "invitation-policy") {
      c.header("Cache-Control", "no-store");
      const token = incoming.inviteCode;
      if (typeof token !== "string" || !/^[A-Za-z0-9_-]{24,128}$/.test(token)) reject("INVALID_INVITATION", 403);
      const invitation = await physicalPool.query(
        "SELECT email,connection_kind,connection_history,expires_at FROM public.pilot_invitations WHERE token_hash=$1 AND consumed_user IS NULL AND expires_at>now() AND revoked_at IS NULL",
        [await hashToken(token)],
      );
      if (!invitation.rowCount) reject("INVALID_INVITATION", 403);
      return c.json({ accepted: true, ...(incoming.details === true ? {email: invitation.rows[0].email, kind: invitation.rows[0].connection_kind, history: invitation.rows[0].connection_history, expiresAt: invitation.rows[0].expires_at} : {}) });
    }
    const proof = sensitive(path)
      ? await measureJournalPhase(logoutTiming,'initial_authorization',()=>authorize(c, physicalPool, path, incoming))
      : null;
    if(path==='confirm-password'){
      if(!proof?.memberId||!proof.sessionId)reject('UNAUTHORIZED',401);
      const rateKey=await hashToken(c.env.BETTER_AUTH_SECRET+'|recovery-confirmation|'+proof.memberId);
      const attempts=await physicalPool.query(`INSERT INTO public.auth_rate_limits(key,count,expires_at) VALUES($1,1,now()+interval '1 minute') ON CONFLICT(key) DO UPDATE SET count=CASE WHEN auth_rate_limits.expires_at<now() THEN 1 ELSE auth_rate_limits.count+1 END,expires_at=CASE WHEN auth_rate_limits.expires_at<now() THEN now()+interval '1 minute' ELSE auth_rate_limits.expires_at END RETURNING count`,[rateKey]);
      if(attempts.rows[0].count>5)reject('RATE_LIMIT',429);
    }
    if(path==='sign-out'&&c.env.SESSION_DENIAL_WRITER_V1==='true'){
      if(!proof?.sessionId||!proof.auth)reject('UNAUTHORIZED',401);
      if(c.env.SESSION_DENIAL_CLEANUP_V1!=='true')throw Error('SESSION_DENIAL_CLEANUP_REQUIRED');
      // Independent publication precedes SQL, outside any transaction/lock. The
      // ordinary global read guard still ran before this route. Do not register
      // a global unfinished intent for this exact independently denied session.
      await measureJournalPhase(logoutTiming,'denial_publish',()=>publishSessionDenial(c.env,proof.sessionId!));
      await measureJournalPhase(logoutTiming,'denial_cleanup',()=>deleteDeniedSession(physicalPool,proof.sessionId!));
      const response=await proof.auth.api.clearDeniedSessionCookies({headers:c.req.raw.headers,asResponse:true});
      committedAndConfirmed=true;return response;
    }
    let memberToLock = proof?.memberId;
    if (!memberToLock && typeof incoming.email === "string")
      memberToLock = (
        await physicalPool.query(
          "SELECT id FROM public.auth_user WHERE lower(email)=$1",
          [incoming.email.toLowerCase()],
        )
      ).rows[0]?.id;
    let completedEmailChange = false;
    let completedVerification = false;
    const work = async (commitScope?: AuthPrivacyCommitScope) => {
      const client = await measureJournalPhase(logoutTiming,'work_pool_acquire',()=>physicalPool.connect());
      const proxyClient = {
        query: client.query.bind(client),
        release: () => {},
      };
      const pool = {
        query: client.query.bind(client),
        connect: async () => proxyClient,
        end: async () => {},
      } as unknown as Pool;
      let transaction = false;
      let commitAttempted = false;
      try {
        await measureJournalPhase(logoutTiming,'work_begin',async()=>{
          await client.query("BEGIN");
          transaction = true;
          if(commitScope?.admission){
            await client.query("SET LOCAL transaction_timeout='30s'");
            await client.query("SET LOCAL statement_timeout='10s'");
            await client.query('SELECT app.claim_privacy_operation($1::uuid,$2,$3::uuid)',[commitScope.operationId,commitScope.scopeSha256,commitScope.generation]);
          }
          await client.query("SET LOCAL lock_timeout='10s'");
        });
        if (memberToLock && uuid.test(memberToLock))
          await measureJournalPhase(logoutTiming,'work_identity_lock',()=>pool.query(
            "SELECT pg_advisory_xact_lock(hashtextextended('porchday-identity:'||$1,0))",
            [memberToLock],
          ));
        const checked = proof ? await measureJournalPhase(logoutTiming,'work_reauthorization',()=>authorize(c, pool, path, incoming)) : null;
        if (checked && checked.memberId !== proof?.memberId)
          reject("UNAUTHORIZED", 401);
        let request = c.req.raw;
        const changedEmailUser = checked?.changedEmailUser;
        if (checked?.emailTokenHash) {
          const inserted = await pool.query(
            "INSERT INTO public.used_email_links(token_hash,expires_at) VALUES($1,now()+interval '2 hours') ON CONFLICT DO NOTHING RETURNING token_hash",
            [checked.emailTokenHash],
          );
          if (!inserted.rowCount) reject("LINK_ALREADY_USED");
        }
        const handle = async () => {
          let signupId: string | undefined;
          if (path === "sign-up/email") {
            if (c.env.SIGNUP_ENABLED !== "true")
              return c.json(
                {
                  error: {
                    code: "PILOT_CLOSED",
                    message: "Pilot registration is not open yet.",
                  },
                },
                403,
              );
            if (request.method !== "POST")
              return c.json({ error: { code: "METHOD_NOT_ALLOWED" } }, 405);
            const b = (await request.clone().json()) as Record<string, unknown>;
            if (b.adult !== true || b.acceptedRules !== true)
              return c.json(
                {
                  error: {
                    code: "ELIGIBILITY_REQUIRED",
                    message:
                      "The pilot is for adults who accept the community rules.",
                  },
                },
                400,
              );
            const handle = String(b.handle || "")
              .toLowerCase()
              .trim();
            const email = String(b.email || "")
              .toLowerCase()
              .trim();
            if (
              !/^[a-z0-9_]{3,24}$/.test(handle) ||
              !email.includes("@") ||
              String(b.inviteCode || "").length < 24
            )
              return c.json(
                {
                  error: {
                    code: "INVALID_INVITATION",
                    message: "Use the email address that received your invitation, the complete invitation code, and a handle of 3–24 letters, numbers or underscores.",
                  },
                },
                400,
              );
            signupId = crypto.randomUUID();
            const claim = await pool.query(
              `UPDATE public.pilot_invitations SET consumed_user=$1,handle=$2,claimed_at=now(),adult_attested_at=now(),rules_accepted_at=now()
    WHERE token_hash=$3 AND email=$4 AND expires_at>now() AND consumed_user IS NULL RETURNING token_hash`,
              [signupId, handle, await hashToken(String(b.inviteCode)), email],
            );
            if (!claim.rowCount)
              return c.json(
                {
                  error: {
                    code: "INVALID_INVITATION",
                    message:
                      "We couldn’t use this invitation with that email address. Check the original invitation email. If you already created your account, log in or resend verification; otherwise ask your inviter for a fresh link.",
                  },
                },
                403,
              );
            request = new Request(request.url, {
              method: "POST",
              headers: request.headers,
              body: JSON.stringify({
                email,
                password: b.password,
                name: handle,
                callbackURL: c.env.APP_URL + "/login?verified=1",
              }),
            });
          }

          if(incoming.passwordSalt!==undefined&&(!['sign-up/email','change-password','reset-password','upgrade-password-credential'].includes(path)||typeof incoming.passwordSalt!=='string'||!/^[A-Za-z0-9+/]{22}==$/.test(incoming.passwordSalt)))reject('INVALID_BODY');
          let provisionError: unknown;
          const auth = createAuth(c.env, pool, signupId, true, true, error => { provisionError = error; },typeof incoming.passwordSalt==='string');
          if(path==='upgrade-password-credential'){
            if(!checked?.sessionId)reject('UNAUTHORIZED',401);
            const account=(await pool.query('SELECT password_salt,"twoFactorEnabled",mfa_required FROM public.auth_user WHERE id=$1',[checked.memberId])).rows[0];
            if(account.password_salt)return c.json({ok:true});
            if(account.mfa_required&&!account.twoFactorEnabled)reject('MFA_REQUIRED',403);
            if(typeof incoming.currentPassword!=='string'||typeof incoming.newPassword!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(incoming.newPassword)||typeof incoming.passwordSalt!=='string')reject('INVALID_BODY');
            const verified=await auth.api.verifyPassword({headers:request.headers,body:{password:incoming.currentPassword},asResponse:true});if(!verified.ok)reject('INVALID_PASSWORD');
            await pool.query(`UPDATE public.auth_account SET password=$1,"updatedAt"=now() WHERE "userId"=$2 AND "providerId"='credential'`,[await hashPassword(incoming.newPassword),checked.memberId]);
            await pool.query('UPDATE public.auth_user SET password_salt=$1,credentials_changed_at=now() WHERE id=$2',[incoming.passwordSalt,checked.memberId]);
            await pool.query('DELETE FROM public.auth_session WHERE "userId"=$1 AND id<>$2',[checked.memberId,checked.sessionId]);
            return c.json({ok:true});
          }
          if(passkeyRoutes.includes(path)){
            if(!checked)reject('UNAUTHORIZED',401);
            return auth.api.signinPasskey({headers:request.headers,body:{memberId:checked.memberId,sessionId:checked.sessionId,factorChallenge:checked.factorChallenge,action:path.split('/').at(-1) as 'register-options'|'register'|'options'|'verify',response:incoming.response},asResponse:true});
          }
          if(path==='confirm-password'){
            if(!checked?.sessionId||incoming.memberId!==checked.memberId)reject('UNAUTHORIZED',401);
            if(typeof incoming.password!=='string'||incoming.password.length<1||incoming.password.length>128)reject('INVALID_PASSWORD');
            const verified=await auth.api.verifyPassword({headers:request.headers,body:{password:incoming.password},asResponse:true});
            if(!verified.ok)return c.json({error:{code:'INVALID_PASSWORD',message:'That password was not correct. Try again.'}},400);
            const user=(await pool.query('SELECT "twoFactorEnabled" FROM public.auth_user WHERE id=$1',[checked.memberId])).rows[0];
            if(user?.twoFactorEnabled){
              if(typeof incoming.code!=='string'||!/^\d{6}$/.test(incoming.code))return c.json({error:{code:'TWO_FACTOR_REQUIRED',message:'Enter the six-digit code from your authenticator app.'}},403);
              const factor=(await pool.query('SELECT verified,"lockedUntil" FROM public.auth_two_factor WHERE "userId"=$1',[checked.memberId])).rows[0];
              if(factor?.verified!==true)reject('UNAUTHORIZED',401);
              if(factor.lockedUntil&&new Date(factor.lockedUntil).getTime()>Date.now())return c.json({error:{code:'RATE_LIMIT',message:'Too many attempts. Try again after the temporary security lock expires.'}},429);
              const result=await auth.api.verifyTOTP({headers:request.headers,body:{code:incoming.code,trustDevice:false},asResponse:true});
              if(!result.ok)return c.json({error:{code:'INVALID_CODE',message:'That code was not correct. Try the current code from your authenticator app.'}},400);
            }
            // Keep the login cookie and expiry unchanged. Do not attach a grant
            // to the context: failed commit responses must never inherit it.
            return new Response(JSON.stringify({ok:true}),{headers:{'Content-Type':'application/json','Cache-Control':'no-store','Set-Cookie':await recoveryConfirmationCookie(c,checked.memberId,checked.sessionId)}});
          }
          let passwordBackupChange: ReturnType<typeof passwordBackupChangeSchema.parse> | undefined;
          if(path==='change-password' && checked?.memberId){
            const stored=(await pool.query('SELECT app.auth_password_backup($1::uuid) AS capsule',[checked.memberId])).rows[0]?.capsule;
            if(stored){
              const parsed=passwordBackupChangeSchema.safeParse(incoming.passwordBackup);
              if(!parsed.success)reject('PASSWORD_BACKUP_REQUIRED');
              passwordBackupChange=parsed.data;
              if(JSON.stringify(stored)!==JSON.stringify(passwordBackupChange.previous)){
                // JSONB key ordering differs; compare in SQL below, before changing the credential.
                const same=(await pool.query('SELECT app.auth_password_backup($1::uuid)=$2::jsonb AS same',[checked.memberId,JSON.stringify(passwordBackupChange.previous)])).rows[0]?.same;
                if(!same)reject('PASSWORD_BACKUP_CHANGED');
              }
            }
          }
          if (path === "change-password" && request.method === "POST")
            request = new Request(request.url, {
              method: "POST",
              headers: request.headers,
              body: JSON.stringify({ ...incoming, revokeOtherSessions: true }),
            });
          // A successful enrollment must not upgrade other password-only sessions.
          let enrollmentSessions:string[]=[];
          if(path==='two-factor/verify-totp'&&checked?.memberId){
            const policy=await readMfaPolicy(pool,checked.memberId);
            if(policy.required&&!policy.enabled)enrollmentSessions=(await pool.query('SELECT id FROM public.auth_session WHERE "userId"=$1',[checked.memberId])).rows.map(r=>r.id);
          }
          let response = await auth.handler(request);
          if(path==='sign-in/email'&&response.ok&&memberToLock){
            const body=await response.clone().json() as Record<string,unknown>;
            if(body.twoFactorRedirect){
              const passkeys=(await pool.query('SELECT 1 FROM public.auth_signin_passkeys WHERE "userId"=$1 LIMIT 1',[memberToLock])).rowCount;
              if(passkeys)response=new Response(JSON.stringify({...body,twoFactorMethods:[...(Array.isArray(body.twoFactorMethods)?body.twoFactorMethods:[]),'passkey']}),{status:response.status,headers:response.headers});
            }
          }
          if(response.ok&&['sign-up/email','change-password','reset-password'].includes(path)){
            const id=signupId??memberToLock;
            if(id)await pool.query('UPDATE public.auth_user SET password_salt=$1 WHERE id=$2',[incoming.passwordSalt??null,id]);
          }
          // Better Auth can turn hook failures into a response; preserve the database
          // error so the outer transaction rolls back before returning a field error.
          if (provisionError) throw provisionError;
          if(response.ok&&enrollmentSessions.length&&checked?.memberId){
            const policy=await readMfaPolicy(pool,checked.memberId);
            if(policy.enabled)await pool.query('DELETE FROM public.auth_session WHERE "userId"=$1 AND id=ANY($2::text[])',[checked.memberId,enrollmentSessions]);
          }
          if (path === "change-password" && response.ok && memberToLock) {
            if(passwordBackupChange){
              const saved=(await pool.query('SELECT app.auth_replace_password_backup($1::uuid,$2::jsonb,$3::jsonb) AS saved',[memberToLock,JSON.stringify(passwordBackupChange.previous),JSON.stringify(passwordBackupChange.next)])).rows[0]?.saved;
              if(!saved)throw Error('Password backup changed during password update');
            }
            await pool.query(
              'DELETE FROM public.auth_session WHERE "userId"=$1',
              [memberToLock],
            );
            await pool.query(
              "DELETE FROM public.auth_verification WHERE value=$1",
              [memberToLock],
            );
            await pool.query(
              "UPDATE public.auth_user SET credentials_changed_at=now() WHERE id=$1",
              [memberToLock],
            );
            const user = (
              await pool.query(
                "SELECT email FROM public.auth_user WHERE id=$1",
                [memberToLock],
              )
            ).rows[0];
            if (user)
              await enqueueAccountEmail(
                c.env,
                pool,
                memberToLock,
                user.email,
                "Your Porchday password changed",
                `Your password changed and previous login sessions were revoked. Sign in again. If this was not you, report it at ${c.env.APP_URL}/recovery.`,
              );
          }
          if (changedEmailUser && response.status < 400) {
            const current = await pool.query(
              'SELECT email,"emailVerified" FROM public.auth_user WHERE id=$1',
              [changedEmailUser.id],
            );
            if (
              current.rows[0]?.email === changedEmailUser.newEmail &&
              current.rows[0].emailVerified === true &&
              current.rows[0].email !== changedEmailUser.email
            ) {
              await pool.query(
                'DELETE FROM public.auth_session WHERE "userId"=$1',
                [changedEmailUser.id],
              );
              await pool.query(
                "DELETE FROM public.auth_verification WHERE value=$1",
                [changedEmailUser.id],
              );
              await pool.query(
                "UPDATE public.auth_user SET credentials_changed_at=now() WHERE id=$1",
                [changedEmailUser.id],
              );
              for (const address of [
                changedEmailUser.email,
                current.rows[0].email,
              ])
                await enqueueAccountEmail(
                  c.env,
                  pool,
                  changedEmailUser.id,
                  address,
                  "Your Porchday email changed",
                  `Your login email changed. Sign in again using the verified new address. If you did not authorize this, report a stolen account at ${c.env.APP_URL}/recovery.`,
                );
              completedEmailChange = true;
            }
          }
          if (path === "verify-email" && checked && (checked.signupVerification || completedEmailChange) && response.status < 400 && response.headers.get("location") === c.env.APP_URL + "/login?verified=1") {
            const current = await pool.query('SELECT "emailVerified" FROM public.auth_user WHERE id=$1', [checked.memberId]);
            completedVerification = current.rows[0]?.emailVerified === true;
          }
          if (signupId && !response.ok) {
            // A downstream email failure can occur after the account exists. Never reissue that claim.
            await pool.query(
              `UPDATE public.pilot_invitations SET consumed_user=NULL,handle=NULL,claimed_at=NULL,adult_attested_at=NULL,rules_accepted_at=NULL
    WHERE consumed_user=$1 AND NOT EXISTS(SELECT 1 FROM public.auth_user WHERE id=$1)`,
              [signupId],
            );
          }
          return response;
        };
        const response = await measureJournalPhase(logoutTiming,'work_handler',handle);
        if(commitScope)await pool.query(
          commitScope.admission?'SELECT app.finish_privacy_operation($1::uuid,$2,$3::uuid)':'SELECT app.complete_privacy_transaction($1::uuid,$2,$3::uuid)',
          [commitScope.operationId,commitScope.scopeSha256,commitScope.generation],
        );
        // The journal wrapper observes the committed database cursor. No R2
        // mutation happens while this request holds SQL/advisory locks. Session
        // denial reads are bounded and repeat during in-transaction authorization.
        commitAttempted = true;
        await measureJournalPhase(logoutTiming,'work_commit',()=>client.query("COMMIT"));
        transaction = false;
        return response;
      } catch (error) {
        if (transaction) {
          const rollback = await measureJournalPhase(logoutTiming,'work_rollback',()=>client.query("ROLLBACK")).catch(() => null);
          // Only an acknowledged rollback before any COMMIT attempt proves that
          // this transaction did not commit. Preserve ambiguous outcomes.
          if (!commitAttempted && rollback?.command === "ROLLBACK")
            throw new ConfirmedTransactionRollback(error);
        }
        throw error;
      } finally {
        client.release();
      }
    };
    const response = proof?.journal
      ? await withHttpAuthPrivacyJournal(c, work, logoutTiming)
      : await work();
    committedAndConfirmed = true;
    if (browserVerification && (completedVerification || (completedEmailChange && response.headers.get("location") === c.env.APP_URL + "/login?emailChanged=1")))
      return verificationRedirect(c, "verified");
    // The shared callback describes both steps. Show completion only after the
    // exact new address is verified and SQL plus the privacy journal confirm it.
    if (
      completedEmailChange &&
      response.status === 302 &&
      response.headers.get("location") ===
        c.env.APP_URL + "/login?emailChanged=1"
    ) {
      const headers = new Headers(response.headers);
      headers.set("location", c.env.APP_URL + "/login?verified=1");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }
    return response;
  } catch (error) {
    if (error instanceof ConfirmedTransactionRollback) {
      error = error.originalError;
      const dbError = error as {code?: string; constraint?: string};
      if (path === "sign-up/email" && dbError?.code === "23505" &&
          ["profiles_handle_key", "pilot_invitation_handle"].includes(dbError.constraint || ""))
        return c.json({error: {code: "HANDLE_TAKEN", message: "That handle is already taken. Try another."}}, 409);
    }
    if (browserVerification)
      return verificationRedirect(c, error instanceof AuthRejection ? error.code === "LINK_ALREADY_USED" ? "used" : error.code === "LINK_EXPIRED" ? "expired" : error.code === "RATE_LIMIT" ? "unavailable" : "invalid" : "unavailable");
    if (error instanceof AuthRejection)
      return c.json({ error: { code: error.code } }, error.status);
    if (error instanceof JournalError)
      return c.json(
        {
          error: {
            code: "PRIVACY_CHECKPOINT_REQUIRED",
            message:
              "The account change could not be safely confirmed. Please try again later.",
          },
        },
        503,
      );
    event("error", { code: "auth_failed" }, c.env);
    return c.json(
      {
        error: {
          code: "AUTH_UNAVAILABLE",
          message:
            "Account services are temporarily unavailable. Please try again.",
        },
      },
      503,
    );
  } finally {
    logoutTiming?.finish(committedAndConfirmed);
    // Reads and MFA/session-only operations cannot enqueue mail. Cron/queue
    // retries remain responsible for previously queued delivery failures.
    if (committedAndConfirmed && authMailRoutes.has(path))
      c.executionCtx.waitUntil(
        processAccountEmails(c.env).catch(() =>
          event("error", {code: "email_outbox_retry"}, c.env),
        ),
      );
    c.executionCtx.waitUntil(physicalPool.end());
  }
});
