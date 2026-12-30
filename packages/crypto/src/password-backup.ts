/** Password protection for the existing random recovery secret, not replacement keys. */
import {base64ToBytes,bytesToBase64,canonicalJson} from './index.ts';
export type PasswordBackup={v:1;kdf:'PBKDF2-SHA256';iterations:600000;salt:string;iv:string;ciphertext:string};
const encoder=new TextEncoder();
export async function passwordMaterial(password:string):Promise<CryptoKey>{
 if(!password||password.length>128)throw Error('Invalid password');
 // Do not trim or normalize passwords. The imported key is memory-only and non-extractable.
 return crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
}
function binding(memberId:string,fingerprint:string){return encoder.encode(canonicalJson({v:1,purpose:'porchday-password-backup',memberId,recoveryFingerprint:fingerprint}));}
async function key(material:CryptoKey,salt:Uint8Array<ArrayBuffer>){return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
export async function protectRecoveryPassword(secret:string,material:CryptoKey,memberId:string,fingerprint:string):Promise<PasswordBackup>{
 if(!/^[A-Za-z0-9_-]{43}$/.test(secret))throw Error('Invalid recovery secret');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:binding(memberId,fingerprint)},await key(material,salt),encoder.encode(secret));
 return {v:1,kdf:'PBKDF2-SHA256',iterations:600000,salt:bytesToBase64(salt),iv:bytesToBase64(iv),ciphertext:bytesToBase64(new Uint8Array(ciphertext))};
}
export async function unlockRecoveryPassword(backup:PasswordBackup,material:CryptoKey,memberId:string,fingerprint:string):Promise<string>{
 if(backup.v!==1||backup.kdf!=='PBKDF2-SHA256'||backup.iterations!==600000||backup.salt.length!==24||backup.iv.length!==16||backup.ciphertext.length!==80)throw Error('Invalid password backup');
 try{
  const salt=base64ToBytes(backup.salt),iv=base64ToBytes(backup.iv);if(salt.length!==16||iv.length!==12)throw Error();
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:binding(memberId,fingerprint)},await key(material,salt),base64ToBytes(backup.ciphertext));
  const secret=new TextDecoder('utf-8',{fatal:true}).decode(plain);if(!/^[A-Za-z0-9_-]{43}$/.test(secret))throw Error();return secret;
 }catch{throw Error('This password cannot unlock your existing photos and posts. Use the password from before your reset or a saved recovery method.');}
}

/** Separate authentication credential: the service never needs the password
 * material used to unwrap content keys. The server still hashes this credential. */
export async function passwordCredential(password:string,salt:string):Promise<string>{
 const decoded=base64ToBytes(salt);if(decoded.length!==16)throw Error('Invalid sign-in salt');
 const domain=encoder.encode('porchday-authentication-v1\0'),scoped=new Uint8Array(domain.length+decoded.length);scoped.set(domain);scoped.set(decoded,domain.length);
 const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:scoped,iterations:600000},material,256);
 return bytesToBase64(new Uint8Array(bits)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function newPasswordSalt(){return bytesToBase64(crypto.getRandomValues(new Uint8Array(16)));}
