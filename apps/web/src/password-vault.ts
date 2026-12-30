import {createRecoverySecret,generateDeviceKeys,unlockPrivateKey} from '@porchday/crypto';
import {readRecoveryBackup,type RecoveryBackup} from '@porchday/crypto/recovery';
import {protectRecoveryPassword,unlockRecoveryPassword,passwordMaterial} from '@porchday/crypto/password-backup';
import {get,post,type Device} from './api';
export async function createPasswordVault(memberId:string,material:CryptoKey,isCurrent:()=>boolean=()=>true){
 const id=crypto.randomUUID(),secret=createRecoverySecret();
 const [keys,recovery]=await Promise.all([generateDeviceKeys(memberId,id,secret),generateDeviceKeys(memberId,'recovery',secret)]);
 const backup:RecoveryBackup={v:1,devices:[{id,public_key:keys.publicKey,fingerprint:keys.fingerprint,encrypted_private_key:keys.encryptedPrivateKey}],recovery:{public_key:recovery.publicKey,fingerprint:recovery.fingerprint,encrypted_private_key:recovery.encryptedPrivateKey},password_backup:await protectRecoveryPassword(secret,material,memberId,recovery.fingerprint)};
 // Verify the exact encrypted representation before uploading anything.
 await readRecoveryBackup(backup,await unlockRecoveryPassword(backup.password_backup!,material,memberId,recovery.fingerprint),memberId);
 const device:Device={id,member_id:memberId,public_key:keys.publicKey,fingerprint:keys.fingerprint,name:'Web browser'};
 if(!isCurrent())throw Error('Sign-in changed. Please try again.');
 await post('/devices',{expected_member_id:memberId,...device,authorization:{type:'initial'},recovery_setup_version:2,recovery_public_key:recovery.publicKey,backup});
 // A failed or uncertain save must not admit content creation. A retry restores
 // the saved backup rather than generating replacement keys.
 const saved=(await get('/keys/backup')).envelope as RecoveryBackup;
 if(saved.recovery.fingerprint!==recovery.fingerprint||!saved.password_backup)throw Error('Could not confirm your encrypted key backup. Reload to retry.');
 await readRecoveryBackup(saved,await unlockRecoveryPassword(saved.password_backup,material,memberId,recovery.fingerprint),memberId);
 return {device,key:await unlockPrivateKey(keys.encryptedPrivateKey,secret,keys.fingerprint),history:[]};
}
export async function passwordBackupChange(memberId:string,current:string,next:string){
 const {envelope}=await get('/keys/backup') as {envelope:RecoveryBackup};
 if(!envelope.password_backup)return undefined;
 const secret=await unlockRecoveryPassword(envelope.password_backup,await passwordMaterial(current),memberId,envelope.recovery.fingerprint);
 await readRecoveryBackup(envelope,secret,memberId);
 const material=await passwordMaterial(next),replacement=await protectRecoveryPassword(secret,material,memberId,envelope.recovery.fingerprint);
 if(await unlockRecoveryPassword(replacement,material,memberId,envelope.recovery.fingerprint)!==secret)throw Error('Could not verify the updated backup.');
 return {previous:envelope.password_backup,next:replacement};
}
