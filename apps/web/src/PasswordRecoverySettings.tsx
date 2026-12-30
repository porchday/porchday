import React,{useEffect,useState} from 'react';
import {passwordMaterial,unlockRecoveryPassword} from '@porchday/crypto/password-backup';
import {readRecoveryBackup,type RecoveryBackup} from '@porchday/crypto/recovery';
import {get,saveFile,type Member} from './api';
import {Alert,Button,Field,useAction} from './ui';
export function PasswordRecoverySettings({member}:{member:Member}){
 const [available,setAvailable]=useState(false),[password,setPassword]=useState('');const action=useAction();
 useEffect(()=>{void get('/keys/backup').then(r=>setAvailable(!!r.envelope?.password_backup)).catch(()=>{});},[member.id]);
 if(!available)return null;
 return <section className="panel form-stack" data-diagnostic-private><h2>Save a recovery secret</h2><p>Your password unlocks your private content. Save a recovery secret so you can still get it back if you forget that password.</p>
 <form className="form-stack" onSubmit={e=>{e.preventDefault();void action.run(async()=>{
  const {envelope}=await get('/keys/backup') as {envelope:RecoveryBackup};
  if(!envelope.password_backup)throw Error('Password backup unavailable.');
  const secret=await unlockRecoveryPassword(envelope.password_backup,await passwordMaterial(password),member.id,envelope.recovery.fingerprint);
  await readRecoveryBackup(envelope,secret,member.id);setPassword('');
  saveFile(new Blob([`Porchday encryption recovery secret\nAccount: @${member.handle}\nSecret: ${secret}\n\nKeep this private and separate from your password. Never send it to support.\n`],{type:'text/plain'}),'porchday-recovery.txt');
 },'Recovery note downloaded. Store it somewhere private.');}}>
 <Field label="Password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/><Button variant="outline" busy={action.busy}>Save recovery secret</Button><Alert>{action.error||action.notice}</Alert></form></section>;
}
