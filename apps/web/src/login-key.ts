import {passwordMaterial,passwordCredential,newPasswordSalt} from '@porchday/crypto/password-backup';
import {get,post} from './api';
// A short-lived handoff across password login, 2FA and vault initialization.
// Never persisted to browser storage. Only a matching authenticated account may use it.
let pending:{email:string;memberId?:string;material:CryptoKey;password?:string;expires:number;migration?:{currentPassword:string;newPassword:string;passwordSalt:string}}|null=null;
let timer:ReturnType<typeof setTimeout>|undefined;
export function clearLoginKey(){pending=null;clearTimeout(timer);}
export async function prepareLoginKey(email:string,password:string,credential=password,legacy=false){
 clearLoginKey();
 pending={email:email.trim().toLowerCase(),material:await passwordMaterial(password),password:credential,expires:Date.now()+10*60_000};
 if(legacy){const passwordSalt=newPasswordSalt();pending.migration={currentPassword:credential,newPassword:await passwordCredential(password,passwordSalt),passwordSalt};}
 timer=setTimeout(clearLoginKey,10*60_000);
}
export async function bindLoginKey(){
 if(!pending)return;
 const candidate=pending;
 const session=await get('/api/auth/get-session');
 if(pending!==candidate)return;
 if(!session?.user?.id||session.user.email?.toLowerCase()!==candidate.email){clearLoginKey();return;}
 candidate.memberId=session.user.id;
}
export function loginKey(memberId:string){return pending&&pending.expires>Date.now()&&pending.memberId===memberId?pending.material:null;}
export function hasEnrollmentPassword(){return !!(pending?.memberId&&pending.password&&pending.expires>Date.now());}
export async function enrollmentPassword(){
 await bindLoginKey();
 if(!hasEnrollmentPassword())throw Error('Sign out and sign in again, then try again.');
 const value=pending!.password!;delete pending!.password;return value;
}
export function discardEnrollmentPassword(){if(pending)delete pending.password;}

export async function upgradeLoginCredential(memberId:string){
 if(!pending||pending.memberId!==memberId||!pending.migration)return;
 const current=pending;await post('/api/auth/upgrade-password-credential',current.migration);
 if(pending===current)delete current.migration;
}
