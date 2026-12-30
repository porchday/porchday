import {expect,it} from 'vitest';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';

it.each(['chromium','webkit'] as const)('%s anchors navigation and nested viewers to the visible viewport and restores the feed',async engine=>{
 const js=(await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{PhotoViewer}from'./apps/web/src/PhotoViewer';import{trackVisualViewport}from'./apps/web/src/viewport';window.stopViewport=trackVisualViewport();const root=createRoot(document.getElementById('root'));const c=document.createElement('canvas');c.width=1200;c.height=1600;const src=c.toDataURL();window.show=n=>flushSync(()=>root.render(<>{Array.from({length:n},(_,i)=><PhotoViewer key={i} src={src} alt="Photo caption" onClose={()=>window.show(n-1)}/>)}</>));`,loader:'tsx',resolveDir:process.cwd()},bundle:true,write:false,format:'iife',define:{'process.env.NODE_ENV':'"production"'}})).outputFiles[0].text;
 const css=await readFile('apps/web/src/styles.css','utf8')+await readFile('apps/web/src/retro.css','utf8');
 const browser=await(engine==='chromium'?chromium:webkit).launch();
 try{const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
 await page.route('http://localhost:43218/**',r=>r.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><main style="height:4000px"><div id="root"></div></main><nav class="mobile-nav"><a href="#">Feed</a><a href="#">Share</a></nav><script>window.viewportState={height:650,width:393,offsetTop:40,offsetLeft:0};for(const key of Object.keys(viewportState))Object.defineProperty(visualViewport,key,{configurable:true,get:()=>viewportState[key]});window.changeViewport=values=>{Object.assign(viewportState,values);visualViewport.dispatchEvent(new Event('resize'));visualViewport.dispatchEvent(new Event('scroll'));};</script><script>${js}</script>`}));
 await page.goto('http://localhost:43218');const nav=page.locator('.mobile-nav');
 await expect.poll(()=>nav.evaluate(e=>e.getBoundingClientRect().bottom)).toBe(690);
 await page.evaluate(()=>scrollTo(0,800));await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(800);
 expect(await nav.evaluate(e=>e.getBoundingClientRect().bottom)).toBe(690);
 await page.evaluate(()=>(window as any).show(1));const viewer=page.locator('dialog.photo-viewer');await viewer.waitFor();
 await expect.poll(()=>viewer.evaluate(e=>({top:e.getBoundingClientRect().top,height:e.getBoundingClientRect().height,width:e.getBoundingClientRect().width}))).toEqual({top:40,height:650,width:393});
 expect(await page.evaluate(()=>document.body.style.position)).toBe('fixed');expect(await page.evaluate(()=>document.body.style.top)).toBe('-800px');
 await page.evaluate(()=>(window as any).changeViewport({height:760,offsetTop:0}));await expect.poll(()=>viewer.evaluate(e=>e.getBoundingClientRect().bottom)).toBe(760);expect(await nav.evaluate(e=>e.getBoundingClientRect().bottom)).toBe(760);
 await page.evaluate(()=>(window as any).show(2));expect(await page.locator('dialog[open]').count()).toBe(2);
 await page.keyboard.press('Escape');await expect.poll(()=>page.locator('dialog[open]').count()).toBe(1);expect(await page.evaluate(()=>document.body.style.position)).toBe('fixed');
 await page.keyboard.press('Escape');await expect.poll(()=>page.locator('dialog[open]').count()).toBe(0);await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(800);expect(await page.evaluate(()=>document.body.style.position)).toBe('');expect(await page.evaluate(()=>document.body.style.overflow)).toBe('');
 await page.evaluate(()=>(window as any).changeViewport({height:650,offsetTop:40}));await expect.poll(()=>nav.evaluate(e=>e.getBoundingClientRect().bottom)).toBe(690);
 // Safari rubber-banding can report an offset outside the layout viewport.
 // It must not pull the fixed dock inward or push it off-screen.
 await page.evaluate(()=>(window as any).changeViewport({height:760,offsetTop:0}));
 await expect.poll(()=>nav.evaluate(e=>e.getBoundingClientRect().bottom)).toBe(760);
 for(const offsetTop of [-90,-30,0]){
  await page.evaluate(async value=>{(window as any).changeViewport({offsetTop:value});await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));},offsetTop);
  await expect.poll(()=>nav.evaluate(e=>e.getBoundingClientRect().bottom)).toBe(760);
 }
 await page.evaluate(()=>(window as any).changeViewport({offsetTop:150}));
 await expect.poll(()=>nav.evaluate(e=>e.getBoundingClientRect().bottom)).toBe(852);
 // A real keyboard/chrome resize still moves the dock to the visible edge.
 await page.evaluate(()=>(window as any).changeViewport({height:400,offsetTop:200}));
 await expect.poll(()=>nav.evaluate(e=>e.getBoundingClientRect().bottom)).toBe(600);
 await page.evaluate(()=>(window as any).stopViewport());expect(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--visible-height'))).toBe('');
 }finally{await browser.close();}
},30000);
