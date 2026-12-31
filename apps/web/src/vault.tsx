import {createPasswordVault} from './password-vault';
import {loginKey,clearLoginKey,upgradeLoginCredential} from './login-key';
import {unlockRecoveryPassword,passwordMaterial,protectRecoveryPassword} from '@porchday/crypto/password-backup';
import {RecoveryGate} from './RecoveryManager';
import {RecoveryUnlock} from './RecoveryUnlock';
import {finishRecoveryRequest,type PendingRecovery} from './recovery-client';
import {readRecoveryBackup,type RecoveryBackup as Backup} from '@porchday/crypto/recovery';
import {invalidatePhotos,refreshPhotoViews} from "./photo-cache";
import {causeOf} from './causal-links';
import {NotificationPreviewEnrollment} from './NotificationPreviewEnrollment';
import {attachDiagnostics} from './diagnostics';
import {DiagnosticsIndicator} from './DiagnosticPanels';
import {onlyRecoveredOwnDevicesMissing,hasRecoveredAccess} from './recovered-history-access';
import {validateVideoManifest} from "@porchday/crypto/video";
import {PhotoAudienceSharing} from "./PhotoAudienceSharing";
import { validatedMedia } from "./video";
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
} from "react";
import {
  authorizeDevice,
  base64ToBytes,
  decryptObject,
  displayFingerprint,
  encryptObject as rawEncryptObject,
  fingerprint,
  generateDeviceKeys,
  signStatement,
  unlockPrivateKey,
  protectPrivateKey,
  type Audience,
  type ContentContext,
  type EncryptedEnvelope,
  type UnlockedPrivateKey,
} from "@porchday/crypto";
import {
  forgetAllDevices,
  recallDevice,
  rememberDevice,
} from "@porchday/crypto/browser";
import {
  get,
  auth,
  ApiError,
  post,
  request,
  items,
  type Device,
  type Member,
  type Content,
  type SocialObject,
} from "./api";
import { Alert, ActionFeedback, Icon, Button, Field, Loading, useAction } from "./ui";
import { LockedAccount } from "./LockedAccount";
import { PublicHeader } from "./Public";
import { startInitialProfileSetup,type InitialProfileState } from "./initial-profile-lifecycle";
import { refreshRecoveredAuthor, requireSealingAuthor, selectRecoveredDevice } from "./recovery-selection";
import { preparePostAudienceRefresh, startPostAudienceRefresh, type AudienceRefreshState, type RefreshPost } from "./post-audience-refresh";
import { markOnce, traced } from "./tracing";
const encryptObject=(...args:Parameters<typeof rawEncryptObject>)=>traced("encrypt",()=>rawEncryptObject(...args));
type VaultValue = {
  member: Member;
  device: Device;
  privateKey: UnlockedPrivateKey;
  keys: UnlockedPrivateKey[];
  devices: Device[];
  profileVersion: number;
  notifyProfileChanged: () => void;
  open: (
    row:
      | SocialObject
      | { envelope: EncryptedEnvelope; id?: string; author_id?: string; author_key?: Device },
  ) => Promise<Content>;
  seal: (
    payload: unknown,
    context: Partial<ContentContext> & {
      kind: ContentContext["kind"];
      audience: Audience;
    },
    postId?: string,
  ) => Promise<EncryptedEnvelope>;
  audience: (
    audience: Audience,
    groupId?: string | null,
    postId?: string,
  ) => Promise<{ epoch: number; devices: Device[] }>;
  verifyDevice: (device:Device) => Promise<void>;
  sealPhotoRefresh: (payload: unknown, context: ContentContext, grantId: string) => Promise<EncryptedEnvelope>;
  sealPhotoUpdate: (payload: unknown, context: ContentContext) => Promise<EncryptedEnvelope>;
  sealAlbum: (payload: unknown, context: ContentContext, change?: {memberId: string; role: "read" | "add" | "admin" | null}) => Promise<EncryptedEnvelope>;
  clear: () => Promise<void>;
};
const Vault = createContext<VaultValue | null>(null);
/** Staff recovery does not require a social account or decryption keys. */
export const useOptionalVault = () => useContext(Vault);
export const useVault = () => {
  const context = useContext(Vault);
  if (!context) throw new Error("Encryption keys are not unlocked");
  return context;
};
function storedDevice(memberId: string) {
  try {
    return localStorage.getItem(`porchday-device:${memberId}`);
  } catch {
    return null;
  }
}
function saveDevice(memberId: string, id: string) {
  localStorage.setItem(`porchday-device:${memberId}`, id);
}
async function checkDevice(device: Device) {
  const actual = await fingerprint(device.public_key);
  if (actual !== device.fingerprint)
    throw new Error(
      "A device key did not match its fingerprint. Sharing has been stopped.",
    );
  const key = `porchday-key:${device.member_id}:${device.id}`;
  const pinned = localStorage.getItem(key);
  if (pinned && pinned !== actual)
    throw new Error(
      "A recipient’s encryption key changed unexpectedly. Verify it with them before sharing.",
    );
  localStorage.setItem(key, actual);
}
export function VaultProvider({
  member,
  children,
  onAccountDeleted,
}: {
  member: Member;
  children: React.ReactNode;
  onAccountDeleted: () => Promise<void>;
}) {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [active, setActive] = useState<{
    device: Device;
    key: UnlockedPrivateKey;
    history: UnlockedPrivateKey[];
  } | null>(null);
  useEffect(() => {
    if (!active || active.device.revoked_at) return;
    return attachDiagnostics(member.id, active.device.id);
  }, [member.id, active?.device.id, active?.device.revoked_at]);
  useEffect(() => {
    if (active) markOnce("vault-ready");
  }, [active]);
  useEffect(()=>{invalidatePhotos();return invalidatePhotos;},[member.id,active?.key,active?.history.map(key=>key.getFingerprint()).sort().join(",")]);
  useEffect(()=>{const clear=()=>refreshPhotoViews();document.addEventListener('visibilitychange',clear);window.addEventListener('pagehide',clear);return()=>{document.removeEventListener('visibilitychange',clear);window.removeEventListener('pagehide',clear);};},[]);
  const [error, setError] = useState("");
  const [passwordBacked,setPasswordBacked]=useState(false);
  const [passwordLoading,setPasswordLoading]=useState(true);
  const [passwordError,setPasswordError]=useState('');
  const [backupStatus,setBackupStatus]=useState<'loading'|'error'|'reauth'|'setup'|'password'|'recovery'>('loading');
  const [backupAttempt,setBackupAttempt]=useState(0);
  const [password,setPassword]=useState('');
  const [unlockCode,setUnlockCode]=useState('');
  const [unlockFactor,setUnlockFactor]=useState(false);
  const [showRecovery,setShowRecovery]=useState(false);
  const passwordTask=useRef<Promise<void>|null>(null);
  const passwordRebind=useRef(false);
  useEffect(()=>{
    if(!devices)return;
    if(!passwordTask.current)passwordTask.current=(async()=>{
      const material=loginKey(member.id);
      let classified=false;
      try{
        if(!devices.length){
          setBackupStatus('setup');
          if(!material||['restricted','suspended'].includes(member.status||'')){classified=true;return;}
          await upgradeLoginCredential(member.id);
          const restored=await createPasswordVault(member.id,material,()=>loginKey(member.id)===material);
          if(loginKey(member.id)!==material)return;
          classified=true;saveDevice(member.id,restored.device.id);setPasswordBacked(true);setDevices([restored.device]);setActive(restored);
        }else{
          const {envelope}=await get('/keys/backup') as {envelope:Backup};
          if(envelope?.v!==1||!Array.isArray(envelope.devices)||!envelope.devices.length||!envelope.recovery?.fingerprint)throw Error('Could not load your encrypted backup.');
          classified=true;
          setPasswordBacked(!!envelope.password_backup);
          setBackupStatus(envelope.password_backup?'password':'recovery');
          if(!active&&material&&loginKey(member.id)===material&&envelope.password_backup){
            let recovered:string;
            try{recovered=await unlockRecoveryPassword(envelope.password_backup,material,member.id,envelope.recovery.fingerprint);}catch(error){passwordRebind.current=true;throw error;}
            await unlockWithSecret(recovered);
          }
        }
      }catch(e){
        if(!classified)setBackupStatus(e instanceof Error&&'code' in e&&e.code==='RECENT_AUTH_REQUIRED'?'reauth':'error');
        setPasswordError(e instanceof Error?e.message:'Could not unlock your private content.');
      }finally{
        setPasswordLoading(false);
        // A failed lookup is retryable. Keep the existing short-lived sign-in
        // handoff so Retry can unlock automatically, without another password.
        if(classified&&!passwordRebind.current&&material&&loginKey(member.id)===material)clearLoginKey();
      }
    })();
  },[devices,backupAttempt]);
  async function unlockWithPassword(){
    let result;
    try{result=await get('/keys/backup');}
    catch(error){
      if(!(error instanceof ApiError)||error.code!=='RECENT_AUTH_REQUIRED')throw error;
      try{await auth('confirm-password',{memberId:member.id,password,...unlockFactor?{code:unlockCode}:{}});}
      catch(confirmationError){
        if(confirmationError instanceof ApiError&&confirmationError.code==='TWO_FACTOR_REQUIRED')setUnlockFactor(true);
        throw confirmationError;
      }
      result=await get('/keys/backup');
    }
    const envelope=result.envelope as Backup;
    if(envelope?.v!==1||!Array.isArray(envelope.devices)||!envelope.devices.length||!envelope.recovery?.fingerprint)throw Error('Could not load your encrypted backup. Try again.');
    setPasswordBacked(!!envelope.password_backup);
    setBackupStatus(envelope.password_backup?'password':'recovery');
    if(!envelope.password_backup){setPassword('');setUnlockCode('');setUnlockFactor(false);return;}
    const recovered=await unlockRecoveryPassword(envelope.password_backup,await passwordMaterial(password),member.id,envelope.recovery.fingerprint);
    await unlockWithSecret(recovered);
    setPassword('');setUnlockCode('');setUnlockFactor(false);setPasswordError('');
  }
  function retryBackup(){
    if(!devices?.length){location.reload();return;}
    passwordTask.current=null;setPasswordLoading(true);setBackupStatus('loading');setPasswordError('');setBackupAttempt(value=>value+1);
  }
  const [secret, setSecret] = useState("");
  const [remember, setRemember] = useState(false);
  const [profileSetup, setProfileSetup] = useState<{key:string;state:InitialProfileState}|null>(null);
  const [dismissedProfileSetup, setDismissedProfileSetup] = useState("");
  const [profileChange, setProfileChange] = useState({key:"",version:0});
  const profileSetupTask = useRef<ReturnType<typeof startInitialProfileSetup>|null>(null);
  const profileContext = JSON.stringify([
    member.id, member.status || "active", active?.device.id || "locked",
    active?.device.revoked_at || null,
  ]);
  const currentProfileContext = useRef(profileContext);
  const profileContextMounted = useRef(true);
  currentProfileContext.current = profileContext;
  useEffect(() => {
    profileContextMounted.current = true;
    return () => { profileContextMounted.current = false; };
  }, []);
  function notifyProfileChanged(){
    if(!profileContextMounted.current || currentProfileContext.current!==profileContext)return;
    setProfileChange(previous=>({key:profileContext,version:previous.key===profileContext?previous.version+1:1}));
  }
  const action = useAction();
  const authorKeys = useRef(new Map<string, Promise<Device>>());
  useEffect(() => {
    let canceled = false;
    (member.startup_devices ? Promise.resolve({items: member.startup_devices}) : get("/devices"))
      .then(async (result) => {
        const list = items<Device>(result);
        if (canceled) return;
        setDevices(list);
        const localRestore = ["restricted", "suspended"].includes(member.status || "");
        if (active) {
          try {
            setActive(refreshRecoveredAuthor({ status: member.status, memberId: member.id, active,
              previousRoster: devices || [], roster: list, fingerprint: key => key.getFingerprint() }));
          } catch (error) { setActive(null); throw error; }
          return;
        }
        const own = list.find(
          (d) => d.id === storedDevice(member.id) && (!d.revoked_at || localRestore),
        );
        if (own) {
          const key = await recallDevice({
            memberId: member.id,
            deviceId: own.id,
            fingerprint: own.fingerprint,
          });
          if (key && !canceled) {
            const historical: UnlockedPrivateKey[] = [];
            for (const old of list.filter((d) => d.id !== own.id)) {
              const recalled = await recallDevice({
                memberId: member.id,
                deviceId: old.id,
                fingerprint: old.fingerprint,
              }).catch(() => null);
              if (recalled) historical.push(recalled);
            }
            const recovered = [{ device: own, key }, ...historical.map(old => ({
              device: list.find(d => d.fingerprint === old.getFingerprint())!, key: old,
            }))];
            const selected = localRestore ? selectRecoveredDevice(recovered, list, member.id) : { device: own, key };
            if (!canceled) setActive({ ...selected, history: recovered.filter(v => v.key !== selected.key).map(v => v.key) });
          }
        }
      })
      .catch((e) => { if (!canceled) setError(e.message); });
    return () => {
      canceled = true;
    };
  }, [member.id, member.status]);
  useEffect(() => {
    if (!active || active.device.member_id!==member.id || active.device.revoked_at || ["restricted", "suspended"].includes(member.status || "")) return;
    setDismissedProfileSetup("");
    let firstRead = true;
    const task=startInitialProfileSetup({
      read: signal => {
        if (firstRead) { firstRead = false; return Promise.resolve(member); }
        return request("/me", {signal});
      },
      seal: (profile,signal) => seal(profile, {
        id: member.id, kind: "profile", audience: "connections", revision: 1,
      }, undefined, signal),
      save: (envelope) => request("/profiles/me", {
        method: "PUT", body: JSON.stringify({envelope}), backgroundSave: true,
      }),
      state: state=>{if(currentProfileContext.current===profileContext)setProfileSetup({key:profileContext,state});},
      confirmed: () => { if (!member.envelope) notifyProfileChanged(); },
    });
    profileSetupTask.current=task;
    const recheck=()=>{void task.recheck();};
    window.addEventListener("online",recheck);window.addEventListener("focus",recheck);
    return ()=>{
      task.dispose();if(profileSetupTask.current===task)profileSetupTask.current=null;
      window.removeEventListener("online",recheck);window.removeEventListener("focus",recheck);
    };
  }, [member.id, member.status, active?.device.id, active?.device.revoked_at]);
  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    await action.run(()=>unlockWithSecret(secret));
  }
  async function unlockWithSecret(input:string,pending?:PendingRecovery) {
      const result = await get("/keys/backup");
      const backup = (result.envelope || result.backup || result) as Backup;
      if (backup.v !== 1 || !backup.devices?.length)
        throw new Error(
          "No compatible encrypted backup is available. Use a trusted device.",
        );
      const recoveredBackup = await readRecoveryBackup(backup, input.trim(), member.id);
      const unlocked = recoveredBackup.devices;
      const existing = devices!.find(
        (d) => d.id === storedDevice(member.id) && !d.revoked_at,
      );
      let device: Device;
      let key: UnlockedPrivateKey;
      if (["restricted", "suspended"].includes(member.status || "")) {
        const restored = selectRecoveredDevice(unlocked, devices!, member.id);
        device = restored.device;
        key = restored.key;
      } else if (existing && !pending) {
        const match = unlocked.find((v) => v.device.id === existing.id);
        if (!match)
          throw new Error(
            "This device backup is missing. Use another trusted device.",
          );
        device = existing;
        key = match.key;
      } else {
        const id = pending?.record.statement.deviceId ?? crypto.randomUUID();
        const newKeys = pending?{publicKey:pending.record.statement.publicKey,fingerprint:pending.record.statement.fingerprint,encryptedPrivateKey:await protectPrivateKey(pending.key,input.trim())}:await generateDeviceKeys(member.id,id,input.trim());
        const challenge = await post("/devices/challenge", {
          id,
          public_key: newKeys.publicKey,
          fingerprint: newKeys.fingerprint,
        });
        const recoveryKey = await unlockPrivateKey(
          backup.recovery.encrypted_private_key,
          input.trim(),
          backup.recovery.fingerprint,
        );
        const signed = await authorizeDevice(
          {
            v: 1,
            purpose: "porchday-device-authorization",
            memberId: member.id,
            authorizingDeviceId: "recovery",
            deviceId: id,
            fingerprint: newKeys.fingerprint,
            challenge: challenge.challenge,
            expiresAt: challenge.expires_at,
          },
          recoveryKey,
        );
        device = {
          id,
          member_id: member.id,
          public_key: newKeys.publicKey,
          fingerprint: newKeys.fingerprint,
          name: "Web browser",
        };
        const updated: Backup = {
          ...backup,
          devices: [
            ...backup.devices,
            {
              id,
              public_key: newKeys.publicKey,
              fingerprint: newKeys.fingerprint,
              encrypted_private_key: newKeys.encryptedPrivateKey,
            },
          ],
        };
        await post("/devices", {
          ...device,
          expected_member_id:member.id,
          authorization: { type: "recovery", signed },
          backup: updated,
        });
        key = await unlockPrivateKey(
          newKeys.encryptedPrivateKey,
          input.trim(),
          device.fingerprint,
        );
        setDevices([...devices!, device]);
      }
      if (remember || pending) {
        await rememberDevice(
          {
            memberId: member.id,
            deviceId: device.id,
            fingerprint: device.fingerprint,
          },
          key,
        );
        for (const old of unlocked)
          await rememberDevice(
            {
              memberId: member.id,
              deviceId: old.device.id,
              fingerprint: old.device.fingerprint,
            },
            old.key,
          );
      }
      saveDevice(member.id, device.id);
      const currentPassword=loginKey(member.id);
      if(passwordRebind.current&&currentPassword&&backup.password_backup){
        const next=await protectRecoveryPassword(input.trim(),currentPassword,member.id,backup.recovery.fingerprint);
        await request('/keys/backup',{method:'PATCH',body:JSON.stringify(await signStatement({v:1,purpose:'porchday-password-backup-update',memberId:member.id,previous:backup.password_backup,next,expiresAt:new Date(Date.now()+4*60000).toISOString()},recoveredBackup.recovery))});
        passwordRebind.current=false;clearLoginKey();
      }
      if(pending)await finishRecoveryRequest(pending,false);
      setActive({ device, key, history: unlocked.map((v) => v.key) });
      setSecret("");

  }
  if (error)
    return (
      <div className="vault-page">
        <div className="panel">
          <Alert>{error}</Alert>
          <Button onClick={() => location.reload()}>Try again</Button>
        </div>
        <LockedAccount member={member} onAccountDeleted={onAccountDeleted} />
      </div>
    );
  if (!devices || (!active&&passwordLoading)) return <Loading text="Preparing your private content…" />;
  if(!active)return <><PublicHeader authPage/><main id="main-content" tabIndex={-1} className="auth-layout auth-simple wrap"><section className="auth-card">
    <h1>{backupStatus==='error'?'Couldn’t load your private content':backupStatus==='setup'?'Finish setting up your account':(backupStatus==='password'||backupStatus==='reauth')&&!showRecovery?'Sign in again':'Recover your private content'}</h1>
    {backupStatus==='error'?<>
      <p>We couldn’t check how to unlock your photos and posts. Try again.</p>
      <Button variant="primary" onClick={retryBackup}>Try again</Button>
    </>:backupStatus==='setup'?<>
      <p>Sign in again to finish setting up your private content.</p>
      <a className="button primary" href="/login">Log in</a>
    </>:<>
      {(backupStatus==='password'||backupStatus==='reauth')&&!showRecovery?<>
        <p>Enter your password to continue.</p>
        <form className="form-stack" onSubmit={e=>{e.preventDefault();if(!action.busy)void action.run(unlockWithPassword);}}>
          <Field label="Password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} disabled={action.busy} required/>
          {unlockFactor&&<Field label="Authenticator code" inputMode="numeric" autoComplete="one-time-code" value={unlockCode} onChange={e=>setUnlockCode(e.target.value.replace(/\D/g,'').slice(0,6))} disabled={action.busy} required/>}
          <label className="check-field"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/><span>Remember this private device. Signing out clears saved keys.</span></label>
          <a className="forgot-link" href="/forgot">Forgot password?</a>
          <Button type="submit" variant="primary full" busy={action.busy}>Sign in <Icon name="arrow" size={18}/></Button>
          <ActionFeedback error={action.error||(backupStatus==='reauth'?'':passwordError)}/>
        </form>
        {backupStatus==='password'&&<button type="button" className="text-button" onClick={()=>{setPassword('');setShowRecovery(true);}}>Trouble signing in?</button>}
      </>:<>
        <p>{backupStatus==='recovery'?'This account uses a saved recovery method to unlock its photos and posts on this browser.':'Use a saved recovery method if your password can’t unlock your photos and posts.'}</p>
        <form className="form-stack" onSubmit={unlock}>
          <Field label="Recovery secret" type="password" autoComplete="off" value={secret} onChange={e=>setSecret(e.target.value)} spellCheck={false} required/>
          <label className="check-field"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/><span>Remember this private device. Signing out clears saved keys.</span></label>
          <Alert>{action.error}</Alert><Button variant="primary" busy={action.busy}>Unlock</Button>
        </form>
        {member.status!=='restricted'&&member.status!=='suspended'&&<RecoveryUnlock member={member} onSecret={unlockWithSecret} onPaired={value=>{saveDevice(member.id,value.device.id);setDevices(previous=>[...(previous??[]).filter(d=>d.id!==value.device.id),value.device]);setActive(value);}}/>}
        {backupStatus==='password'&&<button type="button" className="text-button" onClick={()=>{setSecret('');setShowRecovery(false);}}>Back to sign in</button>}
        <p className="small-copy">Resetting your password does not restore access to existing encrypted content.</p>
      </>}
    </>}
    <LockedAccount member={member} onAccountDeleted={onAccountDeleted}/>
  </section></main></>;
  async function audience(
    audience: Audience,
    groupId?: string | null,
    postId?: string,
    signal?: AbortSignal,
    allowPending = false,
  ) {
    const qs = new URLSearchParams(
      postId
        ? { post_id: postId }
        : { audience, ...(groupId ? { group_id: groupId } : {}) },
    );
    const r = await request(audience === "photo" ? `/photos/${postId}/interactions/audience` : audience === "album" ? `/albums/${groupId}/audience` : `/audiences?${qs}`, {signal});
    const list = items<Device>(r);
    if(list.length>4000)throw Error("This circle has more than 4,000 devices. Choose a smaller audience.");
    if (
      !allowPending && ((Array.isArray(r.pending_members) && r.pending_members.length) ||
      (typeof r.pending_members === "number" && r.pending_members > 0))
    )
      throw new Error(
        "Someone in this audience has not set up encryption yet. Wait for their keys before sharing; no one will be silently left out.",
      );
    for (const d of list) await checkDevice(d);
    return { epoch: r.epoch as number, devices: list };
  }
  async function seal(
    payload: unknown,
    partial: Partial<ContentContext> & {
      kind: ContentContext["kind"];
      audience: Audience;
    },
    postId?: string,
    signal?: AbortSignal,
  ) {
    requireSealingAuthor(member.status, partial.kind, active!.device);
    const recipients = await audience(
      partial.audience,
      partial.groupId,
      postId,
      signal,
      !postId && !partial.groupId && ["connections", "friends", "family", "community", "extended_family"].includes(partial.audience) && ["post", "media", "photo"].includes(partial.kind),
    );
    const context: ContentContext = {
      id: crypto.randomUUID(),
      authorId: member.id,
      authorDeviceId: active!.device.id,
      parentId: null,
      groupId: null,
      createdAt: new Date().toISOString(),
      expiresAt: null,
      revision: 1,
      ...partial,
      epoch: recipients.epoch,
    };
    return encryptObject({
      context,
      payload,
      signingKey: active!.key,
      recipients: recipients.devices.map((d) => ({
        memberId: d.member_id,
        deviceId: d.id,
        publicKey: d.public_key,
      })),
    });
  }
  async function sealPhotoRefresh(payload:unknown,context:ContentContext,grantId:string) {
    requireSealingAuthor(member.status,context.kind,active!.device);
    const snapshot=await get(`/photos/${context.parentId}/grants/${grantId}/refresh-audience`);
    // Original social-photo history can reach ready recipients now. The server
    // retains eligibility and queues catch-up when missing keys become available.
    if(snapshot.pending_members?.length && (context.groupId || !["connections","friends","family","community","extended_family"].includes(context.audience)))throw Error("Someone who can see this photo has not set up encryption yet. Set up their keys and retry sharing album history.");
    const devices=snapshot.devices as Device[];for(const device of devices)await checkDevice(device);
    return encryptObject({payload,context:{...context,authorId:member.id,authorDeviceId:active!.device.id,epoch:snapshot.epoch},signingKey:active!.key,recipients:devices.map(d=>({memberId:d.member_id,deviceId:d.id,publicKey:d.public_key}))});
  }
  async function sealPhotoUpdate(payload:unknown,context:ContentContext) {
    requireSealingAuthor(member.status,"photo",active!.device);
    const snapshot=await get(`/photos/${context.parentId}/grants/${context.id}/audience`);
    if(snapshot.pending_members?.length)throw Error("Someone who can see this photo has not set up encryption yet.");
    const devices=snapshot.devices as Device[];for(const device of devices)await checkDevice(device);
    return encryptObject({payload,context:{...context,authorId:member.id,authorDeviceId:active!.device.id,epoch:snapshot.epoch},signingKey:active!.key,recipients:devices.map(d=>({memberId:d.member_id,deviceId:d.id,publicKey:d.public_key}))});
  }
  async function sealAlbum(payload: unknown, context: ContentContext, change?: {memberId: string; role: "read" | "add" | "admin" | null}) {
    requireSealingAuthor(member.status, "album", active!.device);
    const query = change ? "?" + new URLSearchParams({member_id:change.memberId,role:change.role??"remove"}) : "";
    const snapshot = await get(`/albums/${context.id}/audience${query}`);
    if (snapshot.pending_members?.length) throw new Error("Someone in this album has not set up encryption yet. No one will be silently left out.");
    const devices = snapshot.devices as Device[];
    for (const device of devices) await checkDevice(device);
    return encryptObject({payload, context:{...context,kind:"album",audience:"album",groupId:context.id,parentId:null,authorId:member.id,authorDeviceId:active!.device.id,epoch:snapshot.epoch}, signingKey:active!.key,
      recipients:devices.map(d=>({memberId:d.member_id,deviceId:d.id,publicKey:d.public_key}))});
  }
  function open(row: Parameters<typeof openContent>[0]) {
    return traced("decrypt", () => openContent(row),causeOf(row.envelope)).then((value) => {
      markOnce("first-decrypt");
      return value;
    });
  }
  async function openContent(
    row:
      | SocialObject
      | { envelope: EncryptedEnvelope; id?: string; author_id?: string; author_key?: Device },
  ) {
    const envelope = row.envelope;
    if (!envelope?.context)
      throw new Error("No encrypted content is available.");
    const expected = { ...envelope.context };
    if (row.id && row.id !== expected.id)
      throw new Error("Content identity did not match.");
    if (row.author_id && row.author_id !== expected.authorId)
      throw new Error("Content author did not match.");
    const retained = "author_key" in row ? row.author_key : undefined;
    if (retained && ["album","photo","media"].includes(expected.kind)) {
      if (retained.id !== expected.authorDeviceId || retained.member_id !== expected.authorId) throw new Error("Signature identity did not match.");
      await checkDevice(retained);
      authorKeys.current.set(expected.authorDeviceId, Promise.resolve(retained));
    }
    if (!authorKeys.current.has(expected.authorDeviceId)) {
      authorKeys.current.set(
        expected.authorDeviceId,
        // Reuse the authorized own-device roster, but fingerprint only keys
        // actually needed for content rather than every historical key at boot.
        (devices?.some(device => device.id === expected.authorDeviceId && device.member_id === member.id)
          ? Promise.resolve({device: devices.find(device => device.id === expected.authorDeviceId)!})
          : get(`/devices/${expected.authorDeviceId}`))
          .then(async (result) => {
            const author = (result.device || result) as Device;
            await checkDevice(author);
            return author;
          })
          .catch((e) => {
            authorKeys.current.delete(expected.authorDeviceId);
            throw e;
          }),
      );
    }
    const author = await authorKeys.current.get(expected.authorDeviceId)!;
    const keys = [active!.key, ...active!.history];
    const matching = keys.find((k) =>
      envelope.recipients.some((r) => r.fingerprint === k.getFingerprint()),
    );
    if (!matching)
      throw new Error(
        "This was shared before your device joined. Restore your recovery keys or ask the author to share it explicitly.",
      );
    return decryptObject<Content>({
      envelope,
      expectedContext: expected,
      privateKey: matching,
      authorPublicKey: author.public_key,
    });
  }
  return (
    <Vault.Provider
      value={{
        member,
        device: active.device,
        privateKey: active.key,
        keys: [active.key, ...active.history],
        devices,
        profileVersion: profileChange.key===profileContext?profileChange.version:0,
        notifyProfileChanged,
        open,
        seal,
        sealAlbum,
        sealPhotoUpdate,
        sealPhotoRefresh,
        verifyDevice: checkDevice,
        audience,
        clear: async () => {
          invalidatePhotos();
          await forgetAllDevices();
          setActive(null);
        },
      }}
    >
      <DiagnosticsIndicator />
      <NotificationPreviewEnrollment />
      <PostAudienceSharing />
      <PhotoAudienceSharing />
      {profileSetup?.key===profileContext && profileSetup.state==='unconfirmed' && dismissedProfileSetup!==profileContext && (
        <div className="panel" role="status">
          <p>Background setup hasn’t been confirmed. You can keep using Porchday.</p>
          <Button variant="outline" onClick={() => {void profileSetupTask.current?.retry();}}>Retry setup</Button>{" "}
          <Button variant="outline" onClick={() => setDismissedProfileSetup(profileContext)}>Dismiss</Button>
        </div>
      )}
      <RecoveryGate passwordBacked={passwordBacked} actor={{member,device:active.device,privateKey:active.key,keys:[active.key,...active.history]}}>{children}</RecoveryGate>
    </Vault.Provider>
  );
}

/** Encryption work runs only while this member's authorized device is unlocked.
 * The API selects history-consented recipients; the browser never broadens it.
 */
function PostAudienceSharing() {
  const vault = useVault();
  const [state, setState] = useState<AudienceRefreshState>("idle");
  const task = useRef<ReturnType<typeof startPostAudienceRefresh> | null>(null);
  const context = `${vault.member.id}:${vault.member.status || "active"}:${vault.device.id}:${vault.device.revoked_at || ""}`;
  const latestContext = useRef(context); latestContext.current = context;
  useEffect(() => {
    setState("idle");
    if ((vault.member.status || "active") !== "active" || vault.device.revoked_at) return;
    let mounted = true;
    const current = () => mounted && latestContext.current === context;
    const enabled = () => current() && navigator.onLine && document.visibilityState !== "hidden";
    const readPost = async (id: string, signal: AbortSignal) =>
      (await request<{ post: RefreshPost }>(`/posts/${id}`, { signal })).post;
    const cleanup = async (ids: string[]) => {
      for (const id of ids) {
        if (!current()) return;
        // These IDs were generated by this preparer and never submitted for
        // attachment, or a definitive rejection was reconciled first.
        await request(`/media/${id}`, { method: "DELETE", backgroundSave: true, keepNavigation: true }).catch(() => {});
      }
    };
    // Advance even when an entire page is already readable after recovery.
    // Otherwise self-only gaps on page one could starve genuine peer catch-up.
    let cursor: string|null=null;
    const fingerprints=new Set((vault.keys||[vault.privateKey]).filter(Boolean).map(key=>key.getFingerprint()));
    const sharing = startPostAudienceRefresh({
      enabled,
      list: async signal => {
        const page=await request<{items:RefreshPost[];next_cursor:string|null}>("/posts/audience-refresh"+(cursor?"?cursor="+encodeURIComponent(cursor):""),{signal});
        cursor=page.next_cursor;
        return {items:page.items};
      },
      read: readPost,
      prepare: async (id, signal) => {
        const row=await readPost(id,signal);
        const snapshot=await request(`/posts/${id}/audience-refresh/audience`,{signal});
        if(onlyRecoveredOwnDevicesMissing(row.envelope,items<Device>(snapshot),vault.member.id,fingerprints,snapshot.existing_peer_grants_complete===true)&&
          hasRecoveredAccess(row.envelope,vault.member.id,fingerprints)&&row.media.every(media=>hasRecoveredAccess(media.envelope,vault.member.id,fingerprints)))return null;
        return preparePostAudienceRefresh(id, {
        memberId: vault.member.id, deviceId: vault.device.id, current,
        readPost, open: vault.open,
        prepareAudience: async (post, signal) => {
          const snapshot = await request(`/posts/${post.id}/audience-refresh/audience`, { signal });
          const devices = items<Device>(snapshot);
          for (const device of devices) await checkDevice(device);
          if (!current() || signal.aborted) throw new DOMException("Sharing stopped.", "AbortError");
          if (!Number.isSafeInteger(snapshot.epoch) || devices.length === 0)
            throw Error("The sharing audience is unavailable.");
          return async (payload, context) => {
            if (!current() || signal.aborted) throw new DOMException("Sharing stopped.", "AbortError");
            return encryptObject({ payload, context: { ...context, epoch: snapshot.epoch },
              signingKey: vault.privateKey,
              recipients: devices.map(device => ({ memberId: device.member_id, deviceId: device.id, publicKey: device.public_key })),
            });
          };
        },
        readMedia: (id, signal) => request<EncryptedEnvelope>(`/media/${id}/bytes`, { signal }),
        validatePhoto: async payload => {
          if(payload.videoVersion===2){validateVideoManifest(payload.video);return;}
          if (typeof payload.mime !== "string" || typeof payload.bytes !== "string")
            throw Error("An earlier photo has an unsupported format.");
          await validatedMedia(base64ToBytes(payload.bytes), payload.mime);
        },
        upload: async (id, envelope, revision, streamId) => {
          if (!current()) throw new DOMException("Sharing stopped.", "AbortError");
          const bytes = new TextEncoder().encode(JSON.stringify(envelope));
          const reservation = await request(streamId?"/videos":"/media", { method: "POST", backgroundSave: true, keepNavigation: true, body: JSON.stringify({
            id, envelope, byte_size: bytes.length,...(streamId?{stream_id:streamId}:{}),
            history_post_id: envelope.context.parentId, history_source_revision: revision,
          }) });
          if (!current()) throw new DOMException("Sharing stopped.", "AbortError");
          if (reservation.upload_url !== `/api/v1/media/${id}/bytes`)
            throw Error("The photo upload destination is invalid.");
          await request(reservation.upload_url, { method: "PUT", backgroundSave: true, keepNavigation: true, headers: { "Content-Type": "application/octet-stream" }, body: new Blob([bytes]) });
        },
        cleanup, sign: statement => signStatement(statement, vault.privateKey),
      }, signal);
      },
      save: async prepared => {
        if (!current()) throw new DOMException("Sharing stopped.", "AbortError");
        await request(`/posts/${prepared.id}/audience-refresh`, { method: "POST", backgroundSave: true, keepNavigation: true, body: JSON.stringify(prepared.body) });
      },
      cleanup,
      state: next => { if (current()) setState(next); },
      changed: () => { if (current()) window.dispatchEvent(new Event("porchday:posts-shared")); },
    });
    task.current = sharing;
    const recheck = () => { if (enabled()) void sharing.recheck(); else sharing.suspend(); };
    window.addEventListener("online", recheck);
    window.addEventListener("offline", recheck);
    window.addEventListener("focus", recheck);
    window.addEventListener("porchday:connections-changed", recheck);
    document.addEventListener("visibilitychange", recheck);
    const interval = setInterval(recheck, 20_000);
    return () => {
      mounted = false; sharing.dispose(); if (task.current === sharing) task.current = null;
      clearInterval(interval);
      window.removeEventListener("online", recheck);
      window.removeEventListener("offline", recheck);
      window.removeEventListener("focus", recheck);
      window.removeEventListener("porchday:connections-changed", recheck);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, [context]);
  // Background retries require no member action; failures remain in diagnostics.
  return null;
}
export function Fingerprint({ device }: { device: Device }) {
  return (
    <code className="fingerprint">
      {displayFingerprint(device.fingerprint)}
    </code>
  );
}
