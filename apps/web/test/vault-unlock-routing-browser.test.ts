import {expect,it} from 'vitest';
import {build} from 'esbuild';
import {chromium,webkit} from 'playwright';
import {generateDeviceKeys,unlockPrivateKey,encryptObject} from '@porchday/crypto';
import {passwordMaterial,protectRecoveryPassword} from '@porchday/crypto/password-backup';

it.each(['chromium','webkit'] as const)('%s distinguishes backup errors from recovery and preserves password unlock',async engine=>{
 const id=crypto.randomUUID(),deviceId=crypto.randomUUID(),password='Synthetic unlock test passphrase';
 const keys=await generateDeviceKeys(id,deviceId),authority=await generateDeviceKeys(id,'recovery',keys.recoverySecret),key=await unlockPrivateKey(keys.encryptedPrivateKey,keys.recoverySecret);
 const device={id:deviceId,member_id:id,public_key:keys.publicKey,fingerprint:keys.fingerprint,name:'Existing browser'};
 const envelope=await encryptObject({context:{id:crypto.randomUUID(),kind:'post',authorId:id,authorDeviceId:deviceId,audience:'only_me',parentId:null,groupId:null,epoch:1,createdAt:new Date().toISOString(),expiresAt:null,revision:1},payload:{text:'Original encrypted content'},signingKey:key,recipients:[{memberId:id,deviceId,publicKey:keys.publicKey}]});
 const backup={v:1,devices:[{id:deviceId,public_key:keys.publicKey,fingerprint:keys.fingerprint,encrypted_private_key:keys.encryptedPrivateKey}],recovery:{public_key:authority.publicKey,fingerprint:authority.fingerprint,encrypted_private_key:authority.encryptedPrivateKey},password_backup:await protectRecoveryPassword(keys.recoverySecret,await passwordMaterial(password),id,authority.fingerprint)};
 const member={id,handle:'unlock_test',status:'active',startup_devices:[device],envelope};
 const bundle=await build({stdin:{contents:`import React,{useEffect,useState}from'react';import{createRoot}from'react-dom/client';import{VaultProvider,useVault}from'./apps/web/src/vault';import{prepareLoginKey,bindLoginKey}from'./apps/web/src/login-key';const f=window.fixture;localStorage.setItem('porchday-device:'+f.member.id,f.device.id);if(f.handoff){await prepareLoginKey('fixture@example.test',f.password);await bindLoginKey();}function Content(){const vault=useVault(),[text,setText]=useState('');useEffect(()=>{vault.open({envelope:f.envelope}).then(v=>setText(v.text));},[]);return <p>{text}</p>;}createRoot(document.getElementById('root')).render(<VaultProvider member={f.member} onAccountDeleted={async()=>{}}><Content/></VaultProvider>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'esm',write:false,define:{'process.env.NODE_ENV':'"production"'}});
 const browser=await(engine==='chromium'?chromium:webkit).launch();
 try{for(const mode of ['automatic','password','failed-read','malformed-read','reauth']){
  const context=await browser.newContext(),page=await context.newPage();let failed=mode==='failed-read'||mode==='malformed-read'||mode==='reauth';const mutations:string[]=[];
  await page.route('http://127.0.0.1:43228/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(path==='/module.js')return route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text});
   if(path.startsWith('/api/')){
    if(req.method()!=='GET')mutations.push(path);
    if(path==='/api/auth/password-format')return route.fulfill({json:{salt:null}});
    if(path==='/api/auth/confirm-password'){
     const body=req.postDataJSON();expect(body.memberId).toBe(id);
     if(body.password!==password)return route.fulfill({status:400,json:{error:{code:'INVALID_PASSWORD',message:'That password was not correct. Try again.'}}});
     if(!body.code)return route.fulfill({status:403,json:{error:{code:'TWO_FACTOR_REQUIRED',message:'Enter your authenticator code.'}}});
     if(body.code!=='123456')return route.fulfill({status:400,json:{error:{code:'INVALID_CODE',message:'That code was not correct.'}}});
     failed=false;return route.fulfill({json:{ok:true}});
    }
    if(path==='/api/auth/get-session')return route.fulfill({json:{user:{id,email:'fixture@example.test'}}});
    if(path==='/api/v1/keys/backup')return failed?route.fulfill(mode==='malformed-read'?{json:{envelope:null}}:{status:mode==='reauth'?403:503,json:{error:{code:mode==='reauth'?'RECENT_AUTH_REQUIRED':'UNAVAILABLE'}}}):route.fulfill({json:{envelope:backup}});
    if(path==='/api/v1/devices')return route.fulfill({json:{items:[device]}});
    if(path==='/api/v1/me')return route.fulfill({json:member});
    if(path.startsWith('/api/v1/key-recovery'))return route.fulfill({json:{enabled:false,methods:[]}});
    return route.fulfill({json:{items:[]}});
   }
   return route.fulfill({contentType:'text/html',body:'<div id="root"></div><script>window.fixture='+JSON.stringify({member,device,envelope,password,handoff:mode!=='password'}).replaceAll('<','\\u003c')+'</script><script type="module" src="/module.js"></script>'});
  });
  await page.goto('http://127.0.0.1:43228/');
  if(mode==='reauth'){
   await page.getByRole('heading',{name:'Unlock your private content',exact:true}).waitFor();
   expect(await page.getByLabel('Recovery secret',{exact:true}).count()).toBe(0);
   await page.getByLabel('Password',{exact:true}).fill('incorrect password');
   await page.getByRole('button',{name:'Unlock',exact:true}).click();
   await page.getByText('That password was not correct. Try again.',{exact:true}).waitFor();
   await page.getByLabel('Password',{exact:true}).fill(password);
   await page.getByRole('button',{name:'Unlock',exact:true}).click();
   await page.getByLabel('Authenticator code',{exact:true}).fill('000000');
   await page.getByRole('button',{name:'Unlock',exact:true}).click();
   await page.getByText('That code was not correct.',{exact:true}).waitFor();
   await page.getByLabel('Authenticator code',{exact:true}).fill('123456');
   await page.getByRole('button',{name:'Unlock',exact:true}).click();
   await page.getByText('Original encrypted content',{exact:true}).waitFor();
   expect(mutations).not.toContain('/api/auth/sign-out');
  }
  if(failed){
   await page.getByRole('heading',{name:'Couldn’t load your private content'}).waitFor();
   expect(await page.getByLabel('Recovery secret',{exact:true}).count()).toBe(0);
   expect(await page.getByLabel('Password',{exact:true}).count()).toBe(0);
   expect(await page.getByRole('link',{name:'My account was stolen'}).isVisible()).toBe(false);
   failed=false;await page.getByRole('button',{name:'Try again',exact:true}).click();
   // Retry retains the matching in-memory login handoff: no new password input.
  }
  if(mode==='password'){
   await page.getByLabel('Password',{exact:true}).waitFor();
   expect(await page.getByLabel('Recovery secret',{exact:true}).count()).toBe(0);
   await page.getByRole('button',{name:'Can’t unlock with your password?'}).click();
   await page.getByLabel('Recovery secret',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Back to password'}).click();
   await page.getByLabel('Password',{exact:true}).fill(password);
   await page.getByRole('button',{name:'Unlock',exact:true}).click();
  }
  await page.getByText('Original encrypted content',{exact:true}).waitFor();
  expect(mutations.filter(path=>path==='/api/v1/devices'||path==='/api/v1/keys/backup')).toEqual([]);
  await context.close();
 }}finally{await browser.close();}
},60000);
