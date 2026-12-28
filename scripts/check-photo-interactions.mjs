// Real component/UI, synthetic transport; crypto and RLS are tested separately.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {chromium} from 'playwright';
const bundle=await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import {PhotoInteractions} from './apps/web/src/PhotoInteractions';window.rows=[];window.sent=[];window.fail=true;const root=createRoot(document.getElementById('root'));window.renderPhoto=expiry=>root.render(<PhotoInteractions photo={{id:'photo',owner_id:'me',expires_at:expiry}}/>);window.renderPhoto(null);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'iife',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'fixture',setup(b){
 const mocks={
 './vault':`const vault={device:{id:'device'},member:{id:'me',status:'active'},open:async r=>r.envelope.payload,seal:async(payload,context)=>({payload,context:{...context,id:context.id||crypto.randomUUID(),authorId:'me',groupId:null,revision:context.revision||1}})};export const useVault=()=>vault;`,
 './api':`export const post=async()=>({});export const localDate=x=>x;export const relativeDate=x=>'Just now';export class ApiError extends Error{};export const message=e=>e.message;export const items=r=>r.items;
 export async function get(){return {items:window.rows,own_reaction:window.rows.find(r=>r.kind==='reaction'&&!r.parent_id)||null,next:null}};
 export async function del(path){const removed=new Set([path.split('/').at(-1)]);for(let changed=true;changed;){changed=false;for(const row of window.rows)if(removed.has(row.parent_id)&&!removed.has(row.id)){removed.add(row.id);changed=true;}}window.rows=window.rows.filter(r=>!removed.has(r.id));return {ok:true}};
 export async function request(path,options){const {envelope}=JSON.parse(options.body);window.sent.push(envelope.context.id);if(window.fail){window.fail=false;throw Error('Synthetic network failure. Retry.')}
 const parent_id=envelope.context.parentId==='photo'?null:envelope.context.parentId;
 if(options.method==='PUT'){window.rows=window.rows.map(row=>row.id===envelope.context.id?{...row,envelope,revision:envelope.context.revision,edited_at:new Date().toISOString()}:row);return {ok:true};}
 if(!window.rows.some(r=>r.id===envelope.context.id)){if(envelope.context.kind==='reaction')window.rows=window.rows.filter(r=>r.kind!=='reaction'||r.parent_id!==parent_id);window.rows.push({id:envelope.context.id,photo_id:'photo',parent_id,revision:1,created_at:new Date().toISOString(),author_id:'me',author_handle:'synthetic',kind:envelope.context.kind,envelope});}return {ok:true};}`,
 '@porchday/crypto':`export const signStatement=async()=>({synthetic:true});`

 };b.onResolve({filter:/^(\.\/(vault|api)|@porchday\/crypto)$/},args=>args.path==='@porchday/crypto'&&!args.importer.endsWith('/PhotoInteractions.tsx')?undefined:({path:args.path,namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:mocks[args.path],loader:'tsx',resolveDir:process.cwd()}));
}}]});
const css=await readFile('apps/web/src/styles.css','utf8');
const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(`<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><main><div id="root"></div></main><script>${bundle.outputFiles[0].text}</script></body></html>`)});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch();
try{for(const width of [320,390,1200]){
 const page=await browser.newPage({viewport:{width,height:850}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',dialog=>dialog.accept());await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.getByRole('button',{name:'Add a reaction',exact:true}).waitFor();
 await page.locator('.comment-toggle').click();
 await page.getByRole('textbox',{name:'Comment',exact:true}).fill('A lovely photo');
 const layout=await page.locator('.comment-input').evaluate(field=>{const input=field.querySelector('textarea').getBoundingClientRect(),button=field.querySelector('button[type=submit]').getBoundingClientRect(),box=field.getBoundingClientRect();return {width:box.width,inputWidth:input.width,buttonInside:button.left>=box.left&&button.right<=box.right&&button.bottom<=box.bottom};});assert.ok(Math.abs(layout.width-layout.inputWidth)<=2);assert.equal(layout.buttonInside,true);assert.equal(await page.getByText('Use @name to mention someone.',{exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Tag people',exact:true}).count(),0);

 await page.locator('form').getByRole('button',{name:'Post comment',exact:true}).click();await page.getByText('Synthetic network failure. Retry.').waitFor();
 assert.equal(await page.getByRole('textbox').inputValue(),'A lovely photo');
 await page.locator('form').getByRole('button',{name:'Post comment',exact:true}).click();await page.getByText('A lovely photo',{exact:true}).waitFor();
 assert.equal(await page.getByRole('textbox').inputValue(),'');assert.equal(await page.evaluate(()=>sent[0]===sent[1]),true);
 await page.getByRole('button',{name:'Add a reaction',exact:true}).click();await page.getByRole('button',{name:'Love',exact:true}).click();await page.waitForFunction(()=>rows.some(r=>r.envelope.payload.emoji==='love'));
 await page.getByRole('button',{name:'Add a reaction',exact:true}).click();await page.getByRole('button',{name:'Like',exact:true}).click();await page.waitForFunction(()=>rows.filter(r=>r.kind==='reaction').length===1&&rows.some(r=>r.envelope.payload.emoji==='like'));
 await page.getByRole('button',{name:'Like, 1 person',exact:true}).click();await page.waitForFunction(()=>!rows.some(r=>r.kind==='reaction'));
 await page.getByRole('button',{name:'Add a reaction',exact:true}).click();await page.getByRole('textbox',{name:'Search names or paste an emoji'}).fill('rocket');await page.getByRole('button',{name:'rocket',exact:true}).click();await page.waitForFunction(()=>rows.some(r=>r.envelope.payload.unicode==='🚀'));
 await page.getByRole('button',{name:'rocket, 1 person',exact:true}).click();await page.waitForFunction(()=>!rows.some(r=>r.kind==='reaction'));
 const first=page.locator('[data-comment-id]').first();
 await first.getByRole('button',{name:'Reply',exact:true}).click();await page.getByRole('textbox',{name:'Reply',exact:true}).fill('A nested reply');await page.getByRole('button',{name:'Post reply',exact:true}).click();await page.getByText('A nested reply',{exact:true}).waitFor();
 assert.equal(await first.locator('.comment-branch.depth-1').count(),1);
 await first.getByRole('button',{name:'Edit',exact:true}).first().click();await page.getByRole('textbox',{name:'Edit comment',exact:true}).fill('A lovely edited photo');await page.getByRole('button',{name:'Save changes',exact:true}).click();await page.getByText('A lovely edited photo',{exact:true}).waitFor();await page.getByText('Just now · Edited',{exact:true}).waitFor();
 await first.getByRole('button',{name:'React to comment',exact:true}).first().click();await page.getByRole('button',{name:'Love',exact:true}).click();await page.waitForFunction(()=>rows.some(r=>r.kind==='reaction'&&r.parent_id));
 await page.getByRole('button',{name:'Add a reaction',exact:true}).click();await page.getByRole('button',{name:'Like',exact:true}).click();await page.waitForFunction(()=>rows.filter(r=>r.kind==='reaction').length===2);
 await first.getByRole('button',{name:'Report',exact:true}).first().click();await page.getByRole('dialog').waitFor();assert.equal(await page.getByRole('checkbox').isChecked(),false);await page.keyboard.press('Escape');
 await first.getByRole('button',{name:'Delete comment',exact:true}).first().click();await page.waitForFunction(()=>rows.length===1&&rows[0].kind==='reaction'&&!rows[0].parent_id);

 await page.evaluate(()=>window.renderPhoto('2020-01-01T00:00:00.000Z'));await page.getByText('This photo has expired.').waitFor();assert.equal(await page.getByRole('textbox').count(),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);await page.close();
}console.log('Photo conversation UI: mobile/desktop, failed-save retry, replies, editing, isolated reactions, reporting and cascade deletion passed.');}finally{await browser.close();server.close();}
