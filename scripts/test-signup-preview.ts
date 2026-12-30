/** Local acceptance against the running signup preview, never production.
 * TEST_DATABASE_URL must name the isolated loopback signup_preview database.
 * Creates synthetic accounts; keeps fixtures for inspection. No credentials are logged.
 * Passkeys use a Chromium virtual authenticator, not a physical device.
 */
import {chromium} from 'playwright';
import {Pool} from 'pg';
import {createHash,randomUUID} from 'node:crypto';
import {readdir,readFile} from 'node:fs/promises';
import {createOTP} from '@better-auth/utils/otp';
import {base32} from '@better-auth/utils/base32';
import assert from 'node:assert/strict';
const databaseURL=new URL(process.env.TEST_DATABASE_URL??'');
if(!['localhost','127.0.0.1'].includes(databaseURL.hostname)||!databaseURL.pathname.endsWith('/porchday_signup_preview'))throw Error('Isolated loopback signup preview database required');
const db=new Pool({connectionString:databaseURL.href}),browser=await chromium.launch();
try{
for(const method of ['totp','passkey','legacy']){
 const suffix=randomUUID().replaceAll('-','').slice(0,12),email=`flow_${suffix}@example.test`,handle='flow_'+suffix,token='synthetic-invitation-'+randomUUID(),password='Synthetic-test-'+randomUUID();
 await db.query("INSERT INTO public.pilot_invitations(token_hash,email,expires_at) VALUES($1,$2,now()+interval '1 day')",[createHash('sha256').update(token).digest('hex'),email]);
 const context=await browser.newContext(),page=await context.newPage();page.setDefaultTimeout(15000);
 page.on('response',async r=>{if(r.url().includes('/api/')&&r.status()>=400)console.log('Request failed',new URL(r.url()).pathname,r.status(),(await r.json().catch(()=>({}))).error?.code);});
 page.on('pageerror',()=>console.log('Browser reported an application error.'));
 let authenticatorId:string|undefined;const cdp=await context.newCDPSession(page);
 if(method==='passkey'){await cdp.send('WebAuthn.enable');({authenticatorId}=await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}}));}
 await page.goto('http://localhost:5181/join?invite='+token);
 await page.getByLabel('Your handle',{exact:true}).fill(handle);await page.getByLabel('Password',{exact:true}).fill(password);
 await page.getByLabel('I am at least 18 years old.').check();await page.getByLabel(/I agree to the community rules/).check();
 if(method==='legacy'){const status=await page.evaluate(async b=>(await fetch('/api/auth/sign-up/email',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})).status,{email,password,name:handle,handle,inviteCode:token,adult:true,acceptedRules:true,callbackURL:'http://localhost:5181/login?verified=1'});assert.equal(status,200);}else{await page.getByRole('button',{name:'Create my account'}).click();await page.getByRole('heading',{name:'Check your email.'}).waitFor();}
 const user=(await db.query('SELECT id FROM public.auth_user WHERE email=$1',[email])).rows[0];assert.ok(user);
 let link='';for(let i=0;i<30&&!link;i++){
  for(const name of await readdir('artifacts/private/signup-preview/data'))if(name.startsWith('email-')){const m=JSON.parse(await readFile('artifacts/private/signup-preview/data/'+name,'utf8'));if(JSON.stringify(m).includes(email)){const match=m.text?.match(/http:\/\/localhost:5181\/api\/auth\/verify-email\?\S+/);if(match)link=match[0];}}
  if(!link)await new Promise(r=>setTimeout(r,200));
 }
 assert.ok(link,'verification email captured');await page.goto(link);await page.getByLabel('Email address',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Log in',exact:true}).click();
 await page.getByRole('heading',{name:'Set up two-factor authentication'}).waitFor();
 let uri='';
 if(method!=='passkey'){
  await page.getByRole('button',{name:'Use an authenticator app instead'}).click();
  assert.equal(await page.getByLabel('Confirm your password').count(),0,'fresh login must not prompt for password');
  const setup=page.waitForResponse(r=>r.url().endsWith('/api/auth/two-factor/enable'));await page.getByRole('button',{name:'Get setup key'}).click();const response=await setup;assert.equal(response.status(),200);uri=(await response.json()).totpURI;
  const code=await createOTP(new TextDecoder().decode(base32.decode(new URL(uri).searchParams.get('secret')!))).totp();await page.getByLabel('Authenticator code').fill(code);await page.getByRole('button',{name:'Verify authenticator',exact:true}).click();
 }else await page.getByRole('button',{name:'Create a passkey',exact:true}).click();
 await page.getByRole('heading',{name:'Feed',exact:true}).waitFor({timeout:30000});
 assert.equal(await page.getByText('Step 1 of 2: save your recovery note').count(),0);
 await page.getByRole('link',{name:'Share',exact:true}).first().click();await page.getByPlaceholder('Write a post…').fill('Synthetic encrypted history '+suffix);await page.getByLabel('Post audience').selectOption('only_me');const posted=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/posts'&&r.request().method()==='POST');await page.getByRole('button',{name:'Share post',exact:true}).click();assert.ok((await posted).ok(),'Post saved');await page.getByText('Synthetic encrypted history '+suffix,{exact:true}).waitFor();
 const backup=(await db.query('SELECT envelope FROM app.encrypted_key_backups WHERE member_id=$1',[user.id])).rows[0].envelope;assert.ok(backup.password_backup);const original=backup.recovery.fingerprint;assert.equal((await db.query('SELECT count(*)::int n FROM app.posts WHERE author_id=$1',[user.id])).rows[0].n,1,'Saved a real post');
 console.log(method+': signup, email verification, real 2FA, encrypted backup and feed passed.');
 // Force a fresh browser-vault restore while retaining the virtual authenticator.
 await page.evaluate(async()=>{await fetch('/api/auth/sign-out',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});localStorage.clear();const databases=await indexedDB.databases();for(const d of databases)indexedDB.deleteDatabase(d.name!);});
 await page.goto('http://localhost:5181/login');await page.getByLabel('Email address',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Log in',exact:true}).click();
 if(method!=='passkey'){const code=await createOTP(new TextDecoder().decode(base32.decode(new URL(uri).searchParams.get('secret')!))).totp();await page.getByLabel('Authenticator code').fill(code);await page.getByRole('button',{name:'Verify & log in'}).click();}
 else await page.getByRole('button',{name:'Verify with your passkey'}).click();
 await page.getByRole('heading',{name:'Feed',exact:true}).waitFor({timeout:30000});
 assert.equal((await db.query('SELECT envelope FROM app.encrypted_key_backups WHERE member_id=$1',[user.id])).rows[0].envelope.recovery.fingerprint,original);
 await page.getByRole('link',{name:'My wall',exact:true}).first().click();
 await page.getByText('Synthetic encrypted history '+suffix,{exact:true}).waitFor().catch(async e=>{console.log('Encrypted-history assertion failed.');throw e;});
 console.log(method+': subsequent password + 2FA sign-in restored and decrypted an existing post.');
 if(method==='totp'){
  const nextPassword='Changed-synthetic-'+randomUUID();await page.getByRole('link',{name:'Settings',exact:true}).first().click();await page.getByRole('link',{name:'Account & keys',exact:true}).click();
  await page.getByLabel('Current password',{exact:true}).fill(password);await page.getByLabel('New password',{exact:true}).fill(nextPassword);
  const changed=page.waitForResponse(r=>r.url().endsWith('/api/auth/change-password'));await page.getByRole('button',{name:'Update password',exact:true}).click();assert.equal((await changed).status(),200);
  await page.getByLabel('Email address',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(nextPassword);await page.getByRole('button',{name:'Log in',exact:true}).click();
  const code=await createOTP(new TextDecoder().decode(base32.decode(new URL(uri).searchParams.get('secret')!))).totp();await page.getByLabel('Authenticator code').fill(code);await page.getByRole('button',{name:'Verify & log in'}).click();
  await page.getByRole('heading',{name:'Feed',exact:true}).waitFor({timeout:30000});await page.getByRole('link',{name:'My wall',exact:true}).first().click();await page.getByText('Synthetic encrypted history '+suffix,{exact:true}).waitFor();
  console.log('Password change preserved and decrypted the existing post.');
  const resetPassword='Reset-synthetic-'+randomUUID();
  await page.evaluate(async()=>{await fetch('/api/auth/sign-out',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});});await page.goto('http://localhost:5181/forgot');
  await page.getByLabel('Email address',{exact:true}).fill(email);await page.getByRole('button',{name:'Send a reset link'}).click();await page.getByRole('heading',{name:'Check your email.'}).waitFor();
  let resetLink='';for(let i=0;i<30&&!resetLink;i++){for(const name of await readdir('artifacts/private/signup-preview/data'))if(name.startsWith('email-')){const m=JSON.parse(await readFile('artifacts/private/signup-preview/data/'+name,'utf8'));if(m.subject==='Reset your Porchday password'&&JSON.stringify(m).includes(email)){const match=m.text.match(/http:\/\/localhost:5181\/api\/auth\/reset-password\/\S+/);if(match)resetLink=match[0];}}if(!resetLink)await new Promise(r=>setTimeout(r,200));}
  assert.ok(resetLink);await page.goto(resetLink);await page.getByLabel('New password',{exact:true}).fill(resetPassword);await page.getByRole('button',{name:'Save new password'}).click();await page.getByRole('heading',{name:'Password updated.'}).waitFor();
  await page.goto('http://localhost:5181/login');await page.getByLabel('Email address',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(resetPassword);await page.getByRole('button',{name:'Log in',exact:true}).click();
  await page.getByLabel('Authenticator code').fill(await createOTP(new TextDecoder().decode(base32.decode(new URL(uri).searchParams.get('secret')!))).totp());await page.getByRole('button',{name:'Verify & log in'}).click();
  await page.getByRole('heading',{name:'Unlock your private content'}).waitFor();assert.equal((await db.query('SELECT envelope FROM app.encrypted_key_backups WHERE member_id=$1',[user.id])).rows[0].envelope.recovery.fingerprint,original);
  await page.getByLabel('Password',{exact:true}).fill(nextPassword);await page.getByRole('button',{name:'Unlock',exact:true}).click();await page.getByRole('heading',{name:'Feed',exact:true}).waitFor();await page.getByRole('link',{name:'My wall',exact:true}).first().click();await page.getByText('Synthetic encrypted history '+suffix,{exact:true}).waitFor();
  console.log('Email password reset preserved locked history; the prior password recovered it and updated the encrypted backup.');

 }
 await context.close();
}
}finally{await browser.close();await db.end();}
