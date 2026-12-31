import {expect,it} from 'vitest';
import {build} from 'esbuild';
import {chromium,webkit} from 'playwright';
it.each(['chromium','webkit'] as const)('%s exposes account help without unlocking and keeps destructive actions separate',async engine=>{
 const bundle=await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{AccountHelp}from'./apps/web/src/AccountHelp';const member=location.search?'':{id:'test-member',handle:'example'};createRoot(document.getElementById('root')).render(<AccountHelp member={member||null} onAccountDeleted={async()=>{}}/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'esm',write:false,define:{'process.env.NODE_ENV':'"production"'}});
 const browser=await(engine==='chromium'?chromium:webkit).launch();try{
 const page=await browser.newPage();let rejectLogout=false,signouts=0;
 await page.route('http://127.0.0.1:43229/**',route=>{if(route.request().url().includes('/api/auth/sign-out')){signouts++;return route.fulfill(rejectLogout?{status:503,json:{error:{code:'UNAVAILABLE'}}}:{json:{ok:true}});}return route.fulfill({contentType:route.request().url().endsWith('module.js')?'text/javascript':'text/html',body:route.request().url().endsWith('module.js')?bundle.outputFiles[0].text:'<div id="root"></div><script type="module" src="/module.js"></script>'});});
 await page.goto('http://127.0.0.1:43229/account-help');
 await page.getByRole('heading',{name:'Account help',exact:true}).waitFor();
 expect(await page.getByRole('link',{name:'Resend email verification'}).getAttribute('href')).toBe('/verify');
 expect(await page.getByRole('button',{name:'Use another account',exact:true}).isVisible()).toBe(true);
 expect(await page.getByRole('button',{name:'Permanently delete my account',exact:true}).isVisible()).toBe(false);
 expect(await page.getByRole('link',{name:'Account help',exact:true}).getAttribute('href')).toBe('/account-help');
 await page.goto('http://127.0.0.1:43229/account-help?guest');
 await page.getByRole('heading',{name:'Account help',exact:true}).waitFor();
 expect(await page.getByRole('link',{name:'Log in',exact:true}).isVisible()).toBe(true);
 expect(await page.getByRole('button',{name:'Permanently delete my account',exact:true}).count()).toBe(0);
 await page.goto('http://127.0.0.1:43229/account-help');rejectLogout=true;
 await page.getByRole('button',{name:'Use another account',exact:true}).click();
 await page.getByText(/server could not confirm sign-out/).waitFor();
 expect(new URL(page.url()).pathname).toBe('/account-help');
 rejectLogout=false;
 await page.getByRole('button',{name:'Use another account',exact:true}).click();await page.waitForURL('**/login');
 await page.goto('http://127.0.0.1:43229/account-help');
 await page.getByRole('button',{name:'Join Porchday',exact:true}).click();await page.waitForURL('**/join');
 expect(signouts).toBe(3);
 }finally{await browser.close();}
},30000);
