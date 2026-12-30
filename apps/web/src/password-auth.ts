import {passwordCredential,newPasswordSalt} from '@porchday/crypto/password-backup';
import {ApiError,post,get,type Json} from './api';
export async function passwordSignIn(email:string,password:string){
 const {salt}=await post('/api/auth/password-parameters',{email});
 const credential=await passwordCredential(password,salt);
 try{return {result:await post('/api/auth/sign-in/email',{email,password:credential,callbackURL:'/'}),credential,legacy:false};}
 catch(error){
  // Preserve legacy accounts. Only an explicit credential mismatch permits the
  // legacy attempt; outages, unverified email, and 2FA never trigger fallback.
  if(!(error instanceof ApiError)||error.code!=='INVALID_EMAIL_OR_PASSWORD')throw error;
  return {result:await post('/api/auth/sign-in/email',{email,password,callbackURL:'/'}),credential:password,legacy:true};
 }
}
export async function authenticatedCredential(password:string){
 const {salt}=await get('/api/auth/password-format');return salt?passwordCredential(password,salt):password;
}
export async function passwordAuthBody(path:string,body:Json){
 if(path==='sign-up/email'||path==='reset-password'||path==='change-password'){
  const field=path==='sign-up/email'?'password':'newPassword';
  if(typeof body[field]!=='string'||body[field].length<12||body[field].length>128)throw Error('Use at least 12 characters.');
  await checkPasswordQuality(body[field]);
  const passwordSalt=newPasswordSalt();
  return {...body,passwordSalt,[field]:await passwordCredential(body[field],passwordSalt),...(path==='change-password'?{currentPassword:await authenticatedCredential(body.currentPassword)}:{})};
 }
 if(['confirm-password','two-factor/enable','two-factor/disable','two-factor/generate-backup-codes'].includes(path)&&body.password)return {...body,password:await authenticatedCredential(body.password)};
 return body;
}
async function checkPasswordQuality(password:string){
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',new TextEncoder().encode(password))),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
 const {suffixes}=await post('/api/auth/password-quality',{prefix:hash.slice(0,5)});
 if(String(suffixes).split('\n').some(line=>line.split(':')[0]===hash.slice(5)&&Number(line.split(':')[1])>0))throw Error('This password has appeared in a data breach. Choose a different password.');
}
