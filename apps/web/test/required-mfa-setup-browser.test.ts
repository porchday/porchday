import { expect, it } from 'vitest';
import { build } from 'esbuild';
import { chromium, webkit } from 'playwright';
const origin = 'http://localhost:4211';
it.each(['chromium','webkit'] as const)('%s checks real enrollment endpoints before completing required setup', async engine => {
 const js=(await build({stdin:{contents:`
 import React from 'react';import{createRoot}from'react-dom/client';import{RequiredMfaSetup}from'./apps/web/src/RequiredMfaSetup';
 createRoot(document.getElementById('root')).render(<RequiredMfaSetup onComplete={async()=>{document.body.dataset.completed='true'}} onSignOut={async()=>{document.body.dataset.signedOut='true'}}/>);
 `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'esm',write:false,define:{'process.env.NODE_ENV':'"production"'}})).outputFiles[0].text;
 const browser=await(engine==='chromium'?chromium:webkit).launch();try{
 const page=await browser.newPage();await page.addInitScript(()=>{Object.defineProperty(window,'PublicKeyCredential',{value:undefined});});let enabled=false,failStatus=false;const requests:any[]=[];
 await page.route(origin+'/**',route=>{const path=new URL(route.request().url()).pathname;
 if(path==='/module.js')return route.fulfill({contentType:'text/javascript',body:js});
 if(path==='/api/auth/password-format')return route.fulfill({json:{salt:null}});
 if(path==='/api/auth/get-session')return route.fulfill({json:{user:{id:'synthetic-member',email:'synthetic@example.test'}}});
 if(path==='/api/auth/mfa-status')return route.fulfill(failStatus?{status:503,json:{message:'Unavailable'}}:{json:{enabled,required:true}});
 if(path==='/api/auth/two-factor/enable'){requests.push(route.request().postDataJSON());return route.fulfill({json:{totpURI:'otpauth://totp/Porchday:test?secret=JBSWY3DPEHPK3PXP&issuer=Porchday',backupCodes:['synthetic']}})}
 if(path==='/api/auth/two-factor/verify-totp'){requests.push(route.request().postDataJSON());return route.fulfill({json:{ok:true}})}
 if(path.startsWith('/api/'))throw Error('Unexpected API '+path);
 return route.fulfill({contentType:'text/html',body:'<div id="root"></div><script type="module" src="/module.js"></script>'});});
 await page.goto(origin);await page.getByRole('button',{name:'Use an authenticator app',exact:true}).click();
 expect(await page.getByRole('button',{name:'Create a passkey'}).count()).toBe(0);
 await page.getByLabel('Confirm your password').fill('synthetic-password');await page.getByRole('button',{name:'Get setup key'}).click();
 await page.getByRole('button',{name:'Copy setup key',exact:true}).waitFor();
 expect(requests[0]).toEqual({password:'synthetic-password'});
 await page.getByLabel('Authenticator code').fill('123456');await page.getByRole('button',{name:'Verify authenticator'}).click();
 await page.getByRole('alert').filter({hasText:'not complete'}).waitFor();
 expect(await page.locator('body').getAttribute('data-completed')).toBeNull();
 enabled=true;await page.getByRole('button',{name:'Verify authenticator'}).click();await page.waitForFunction(()=>document.body.dataset.completed==='true');
 expect(requests[1]).toEqual({code:'123456',trustDevice:false});
 await page.reload();await page.getByText('2FA is already enabled.').waitFor();
 failStatus=true;await page.reload();await page.getByRole('alert').filter({hasText:'Could not check'}).waitFor();
 expect(await page.getByRole('button',{name:'Continue',exact:true}).count()).toBe(0);
 await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.waitForFunction(()=>document.body.dataset.signedOut==='true');
 }finally{await browser.close()}
},60000);
