// Local UI simulation only. Run from the repository root with Node 24.
// Never creates credentials, or changes authentication policy.
import {build} from 'esbuild';
import {buildDarkCss,buildSeasonalCss} from '../apps/web/scripts/dark-css.ts';
import {resolve} from 'node:path';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const source=`
import React,{useState} from 'react';import{createRoot}from'react-dom/client';
import{MfaEnrollment}from'./apps/web/src/MfaEnrollment';import{Logo,Button}from'./apps/web/src/ui';
const delay=()=>new Promise(r=>setTimeout(r,600));
const service={passkey:true,authenticator:true,authenticatorRequiresPassword:false,
createPasskey:async()=>{await delay()},
beginAuthenticator:async()=>{await delay();return{uri:'otpauth://totp/Porchday:preview?secret=JBSWY3DPEHPK3PXP&issuer=Porchday'}},
verifyAuthenticator:async code=>{await delay();if(code!=='123456')throw Error('That code wasn’t correct. Try again.')}};
function Preview(){const[signedOut,setSignedOut]=useState(false),[done,setDone]=useState(false),[version,setVersion]=useState(0);return <>
<header className="public-header wrap auth-header"><div className="homemade-sign"><Logo/></div></header>
<main className="auth-layout auth-simple"><aside style={{fontSize:14,marginBottom:16}}>Interactive preview only. No passkeys are saved and your real session is unchanged. Use code <strong>123456</strong>.</aside>
{signedOut?<section className="auth-card"><h1>Signed out of the preview</h1><p>When you return, you’ll still need to finish 2FA setup.</p><Button variant="primary" onClick={()=>{setSignedOut(false);setDone(false);setVersion(v=>v+1)}}>Return to setup</Button></section>:done?<section className="auth-card"><h1>You’re ready</h1><p>In the app, you would now continue to Porchday. Recovery setup will be offered later.</p><Button variant="primary" onClick={()=>{setDone(false);setVersion(v=>v+1)}}>Try another method</Button></section>:<MfaEnrollment key={version} service={service} onSignOut={async()=>setSignedOut(true)} onComplete={async()=>setDone(true)}/>}</main></>}
createRoot(document.getElementById('root')).render(<Preview/>);`;
const js=(await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'esm',write:false,define:{'process.env.NODE_ENV':'"production"'}})).outputFiles[0].text;
const css=(await Promise.all(['styles.css','retro.css'].map(f=>readFile('apps/web/src/'+f,'utf8')))).join('\n')+'\n'+buildDarkCss(resolve('apps/web/src'))+'\n'+buildSeasonalCss(resolve('apps/web/src'))+'\n'+await readFile('apps/web/src/seasonal.css','utf8');
const html='<!doctype html><html data-site-background="clean" data-color-scheme="light"><head><title>Porchday 2FA preview</title><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script type="module" src="/module.js"></script></body></html>';
createServer(async(req,res)=>{res.setHeader('Cache-Control','no-store');const path=new URL(req.url,'http://localhost').pathname;
if(path==='/module.js'){res.setHeader('Content-Type','text/javascript');res.end(js)}
else if(path==='/style.css'){res.setHeader('Content-Type','text/css');res.end(css)}
else if(path==='/'){res.setHeader('Content-Type','text/html');res.end(html)}
else if(path==='/logo.svg'){try{res.setHeader('Content-Type','image/svg+xml');res.end(await readFile('apps/web/public/logo.svg'))}catch{res.writeHead(404);res.end()}}
else{res.writeHead(404);res.end()}}).listen(5182,'127.0.0.1',()=>console.log('2FA UI preview: http://localhost:5182/'));
