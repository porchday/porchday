import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRecoverySecret,generateDeviceKeys} from '../src/index.ts';
import {readRecoveryBackup} from '../src/recovery.ts';
import {passwordMaterial,protectRecoveryPassword,unlockRecoveryPassword,passwordCredential,newPasswordSalt} from '../src/password-backup.ts';
test('password capsule preserves recovery history and rejects wrong credentials, identity and tampering',async()=>{
 const member=crypto.randomUUID(),secret=createRecoverySecret(),material=await passwordMaterial(' exact password with spaces ');
 const [device,recovery]=await Promise.all([generateDeviceKeys(member,crypto.randomUUID(),secret),generateDeviceKeys(member,'recovery',secret)]);
 const envelope={v:1 as const,devices:[{id:crypto.randomUUID(),public_key:device.publicKey,fingerprint:device.fingerprint,encrypted_private_key:device.encryptedPrivateKey}],recovery:{public_key:recovery.publicKey,fingerprint:recovery.fingerprint,encrypted_private_key:recovery.encryptedPrivateKey}};
 const capsule=await protectRecoveryPassword(secret,material,member,recovery.fingerprint);
 assert.equal(await unlockRecoveryPassword(capsule,material,member,recovery.fingerprint),secret);
 const restored=await readRecoveryBackup(envelope,secret,member);assert.equal(restored.devices[0].key.getFingerprint(),device.fingerprint);
 await assert.rejects(unlockRecoveryPassword(capsule,await passwordMaterial('exact password with spaces'),member,recovery.fingerprint));
 await assert.rejects(unlockRecoveryPassword(capsule,material,crypto.randomUUID(),recovery.fingerprint));
 await assert.rejects(unlockRecoveryPassword({...capsule,ciphertext:(capsule.ciphertext[0]==='A'?'B':'A')+capsule.ciphertext.slice(1)},material,member,recovery.fingerprint));
 const next=await passwordMaterial('another long password'),rewrapped=await protectRecoveryPassword(secret,next,member,recovery.fingerprint);
 assert.equal(await unlockRecoveryPassword(rewrapped,next,member,recovery.fingerprint),secret);
 await assert.rejects(unlockRecoveryPassword(rewrapped,material,member,recovery.fingerprint));
 assert.equal((await readRecoveryBackup(envelope,await unlockRecoveryPassword(rewrapped,next,member,recovery.fingerprint),member)).devices[0].key.getFingerprint(),device.fingerprint);
 // An email password reset cannot rewrite or decrypt an existing capsule.
 await assert.rejects(unlockRecoveryPassword(capsule,await passwordMaterial('password after email reset'),member,recovery.fingerprint));
});

test('authentication and content unlocking use separate password derivations',async()=>{
 const password='synthetic original password',salt=newPasswordSalt(),credential=await passwordCredential(password,salt);
 assert.notEqual(credential,password);assert.equal(credential,await passwordCredential(password,salt));assert.notEqual(credential,await passwordCredential(password,newPasswordSalt()));
 const secret=createRecoverySecret(),member=crypto.randomUUID(),fingerprint='a'.repeat(64);
 const backup=await protectRecoveryPassword(secret,await passwordMaterial(password),member,fingerprint);
 await assert.rejects(unlockRecoveryPassword(backup,await passwordMaterial(credential),member,fingerprint));
});
