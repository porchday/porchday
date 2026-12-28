import {expect,it} from 'vitest';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
it.each(['chromium','webkit'] as const)('%s fits originals, centers the image and caption and expands captions without moving images',async engine=>{
 const js=(await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{PhotoViewer}from'./apps/web/src/PhotoViewer';const root=createRoot(document.getElementById('root'));window.show=(width,height,alt)=>{const c=document.createElement('canvas');c.width=width;c.height=height;c.getContext('2d').fillRect(0,0,width,height);flushSync(()=>root.render(<PhotoViewer src={c.toDataURL()} alt={alt} onClose={()=>{}} onPrevious={()=>{}} onNext={()=>{}}/>));};`,loader:'tsx',resolveDir:process.cwd()},bundle:true,write:false,format:'iife',define:{'process.env.NODE_ENV':'"production"'}})).outputFiles[0].text;
 const css=await readFile('apps/web/src/styles.css','utf8')+await readFile('apps/web/src/retro.css','utf8');
 const browser=await(engine==='chromium'?chromium:webkit).launch();
 try{const page=await browser.newPage();const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.route('http://localhost:43218/**',r=>r.fulfill({contentType:'text/html',body:`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script>${js}</script>`}));await page.goto('http://localhost:43218');
 for(const viewport of [{width:1280,height:900},{width:390,height:844},{width:844,height:390},{width:320,height:568}]){
  await page.setViewportSize(viewport);
  for(const [width,height] of [[600,400],[400,600],[1200,200]])for(const alt of ['','Short caption.','A longer caption with context for the photograph. '.repeat(40)]){
   await page.evaluate(([w,h,a])=>(window as any).show(w,h,a),[width,height,alt]);
   await expect.poll(()=>page.locator('.photo-viewer-stage').evaluate(e=>!!(e as HTMLElement).style.width)).toBe(true);
   await expect.poll(()=>page.evaluate(()=>{const content=document.querySelector('.photo-viewer-content')!.getBoundingClientRect(),slot=document.querySelector('.photo-viewer-caption-slot')!.getBoundingClientRect(),img=document.querySelector('.photo-viewer-stage img') as HTMLImageElement,r=img.getBoundingClientRect();return Math.abs(r.width/Math.max(r.height,1)-img.naturalWidth/img.naturalHeight)<.02&&Math.abs(r.bottom-slot.top)<1&&Math.abs(r.left-slot.left)<1&&Math.abs(r.width-slot.width)<1&&Math.abs(Math.min(content.width/img.naturalWidth,(content.height-slot.height)/img.naturalHeight)-r.width/img.naturalWidth)<.02;})).toBe(true);
   expect(await page.getByText('Swipe to browse photos',{exact:true}).count()).toBe(0);const navigation=(await page.getByRole('navigation',{name:'Photo navigation'}).boundingBox())!;expect(Math.abs(navigation.y+navigation.height/2-viewport.height/2)).toBeLessThan(1);expect(await page.locator('.photo-viewer-content').evaluate(e=>Math.abs(e.getBoundingClientRect().bottom-innerHeight))).toBeLessThan(1);
   const box=(await page.locator('.photo-viewer-stage').boundingBox())!;expect(box.y).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(viewport.width+1);
   expect(await page.locator('.photo-viewer-content').evaluate(e=>{const content=e.getBoundingClientRect(),stage=e.querySelector('.photo-viewer-stage')!.getBoundingClientRect(),caption=e.querySelector('.photo-viewer-caption-slot')!.getBoundingClientRect();return Math.abs((stage.top-content.top)-(content.bottom-caption.bottom));})).toBeLessThan(1);
   if(alt.length>100){const more=page.getByRole('button',{name:'Read more',exact:true});await expect.poll(()=>more.textContent()).toBe('...more');await expect.poll(()=>more.evaluate(e=>{const p=e.closest('p')!,r=e.getBoundingClientRect(),b=p.getBoundingClientRect();return !!p&&r.bottom<=b.bottom+1&&r.right<=b.right+1&&b.height<=parseFloat(getComputedStyle(p).lineHeight)*2+1;})).toBe(true);await more.click();expect(await page.getByRole('button',{name:'Read less',exact:true}).getAttribute('aria-expanded')).toBe('true');expect(await page.locator('.photo-viewer-stage').boundingBox()).toEqual(box);expect(await page.locator('.photo-viewer-caption').evaluate(e=>getComputedStyle(e).display)).toBe('block');await page.keyboard.press('Escape');await page.getByRole('button',{name:'Read more',exact:true}).waitFor();expect(await page.getByRole('dialog').count()).toBe(1);expect(await page.locator('.photo-viewer-stage').boundingBox()).toEqual(box);
   }else expect(await page.getByRole('button',{name:'Read more',exact:true}).count()).toBe(0);
  }
 }
 expect(errors).toEqual([]);
 }finally{await browser.close();}
},60000);
