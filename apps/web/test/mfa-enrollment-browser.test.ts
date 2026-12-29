import {expect,it} from 'vitest';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
const origin='http://localhost:4210';
async function source(){return (await build({stdin:{contents:`
import React from 'react';import{createRoot}from'react-dom/client';import{MfaEnrollment}from'./apps/web/src/MfaEnrollment';
window.calls=[];window.failPasskey=true;
const service={passkey:!location.search.includes('noPasskey'),sms:true,authenticator:true,authenticatorRequiresPassword:false,
createPasskey:async()=>{window.calls.push('passkey');if(window.failPasskey)throw new DOMException('Cancelled','NotAllowedError')},
sendSms:async phone=>{window.calls.push(['sms',phone]);return{destination:'••• 0123',retryAfterSeconds:30}},
verifySms:async code=>{if(code!=='123456')throw Error('That code wasn’t correct. Try again.');window.calls.push('sms-verified')},
beginAuthenticator:async()=>({uri:'otpauth://totp/Porchday:synthetic?secret=JBSWY3DPEHPK3PXP&issuer=Porchday'}),
verifyAuthenticator:async code=>{if(code!=='123456')throw Error('Invalid code');window.calls.push('totp-verified')}};
createRoot(document.getElementById('root')).render(<main className="auth-layout auth-simple"><MfaEnrollment service={service} onComplete={async()=>{document.body.dataset.completed='true'}}/></main>);
`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'esm',write:false,define:{'process.env.NODE_ENV':'"production"'}})).outputFiles[0].text}
it.each(['chromium','webkit'] as const)('%s completes single-phone alternatives only after verification',async engine=>{
const browser=await(engine==='chromium'?chromium:webkit).launch();try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),js=await source(),css=(await Promise.all(['styles.css','retro.css','seasonal.css'].map(file=>readFile('apps/web/src/'+file,'utf8')))).join('\n');
 await page.route(origin+'/**',route=>{const path=new URL(route.request().url()).pathname;
 if(path==='/module.js')return route.fulfill({contentType:'text/javascript',body:js});
 if(path==='/style.css')return route.fulfill({contentType:'text/css',body:css});
 return route.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"><div id="root"></div><script type="module" src="/module.js"></script>'});});
 await page.goto(origin);
 expect(await page.getByRole('button',{name:'Use an authenticator app'}).isVisible()).toBe(false);
 expect(await page.getByRole('button',{name:'Send me a text message instead'}).isVisible()).toBe(false);
 await page.getByRole('button',{name:'Create a passkey'}).click();
 await page.getByRole('alert').filter({hasText:'wasn’t completed'}).waitFor();
 expect(await page.getByRole('button',{name:'Use an authenticator app'}).isVisible()).toBe(true);
 const widths=await page.locator('.mfa-methods button').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().width));
 expect(widths.every(w=>Math.abs(w-widths[0])<1)).toBe(true);
 expect(await page.locator('body').getAttribute('data-completed')).toBeNull();
 await page.getByRole('button',{name:'Send me a text message instead'}).click();
 await page.getByLabel('Phone number').fill('4155550123');await page.getByRole('button',{name:'Send code',exact:true}).click();
 await page.getByRole('alert').filter({hasText:'country code'}).waitFor();
 expect(await page.evaluate(()=>(window as any).calls.filter((v:any)=>Array.isArray(v)).length)).toBe(0);
 await page.getByLabel('Phone number').fill('+1 415 555 0123');await page.getByRole('button',{name:'Send code',exact:true}).click();
 await page.getByRole('heading',{name:'Check your messages'}).waitFor();
 expect(await page.getByRole('button',{name:/Resend in/}).isDisabled()).toBe(true);
 await page.getByLabel('Verification code').fill('000000');await page.getByRole('button',{name:'Verify phone number'}).click();
 await page.getByRole('alert').filter({hasText:'wasn’t correct'}).waitFor();
 expect(await page.locator('body').getAttribute('data-completed')).toBeNull();
 await page.getByRole('button',{name:'Change number'}).click();await page.getByLabel('Phone number').fill('+1 415 555 0124');
 await page.getByRole('button',{name:'Send code',exact:true}).click();
 expect(await page.getByLabel('Verification code').inputValue()).toBe('');
 await page.getByLabel('Verification code').fill('123456');await page.getByRole('button',{name:'Verify phone number'}).click();
 await page.waitForFunction(()=>document.body.dataset.completed==='true');
 expect(await page.getByRole('checkbox').count()).toBe(0);
 await page.reload();await page.getByText('Other options',{exact:true}).click();await page.getByRole('button',{name:'Use an authenticator app'}).click();
 await page.getByRole('button',{name:'Get setup key'}).click();await page.getByRole('button',{name:'Copy setup key',exact:true}).waitFor();
 expect(await page.getByAltText('Authenticator setup QR code').isVisible()).toBe(false);
 await page.getByLabel('Authenticator code').fill('123456');await page.getByRole('button',{name:'Verify authenticator'}).click();
 await page.waitForFunction(()=>document.body.dataset.completed==='true');
 await page.reload();await page.evaluate(()=>{(window as any).failPasskey=false});await page.getByRole('button',{name:'Create a passkey'}).click();
 await page.waitForFunction(()=>document.body.dataset.completed==='true');
 expect(await page.locator('body').innerText()).not.toContain('backup codes');
 await page.goto(origin+'/?noPasskey');
 expect(await page.getByRole('button',{name:'Create a passkey'}).count()).toBe(0);
 expect(await page.getByRole('button',{name:'Send me a text message instead'}).isVisible()).toBe(true);
 expect(await page.getByRole('button',{name:'Use an authenticator app'}).isVisible()).toBe(true);
 await page.reload();await page.evaluate(()=>document.documentElement.style.fontSize='28px');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
}finally{await browser.close()}
},60000);
