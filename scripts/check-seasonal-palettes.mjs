/** Local browser palette regression of the real UI with synthetic API/vault boundaries.
 * No accounts, cookies, inboxes or production services are used. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium, webkit } from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {buildDarkCss,buildSeasonalCss} from '../apps/web/scripts/dark-css.ts';
const root = resolve(import.meta.dirname, '..');
const owner = '00000000-0000-4000-8000-000000000001';
const friend = '00000000-0000-4000-8000-000000000002';
const photo = '00000000-0000-4000-8000-000000000003';
const friendPhoto = '00000000-0000-4000-8000-000000000009';
const nextPhoto = '00000000-0000-4000-8000-000000000004';
const postId = '00000000-0000-4000-8000-000000000005';
const groupId = '00000000-0000-4000-8000-000000000006';
const device = '00000000-0000-4000-8000-000000000007';
const now = new Date().toISOString();
const envelope = (id, kind, payload, authorId = owner) => ({ context: { id, kind, authorId, authorDeviceId: device, parentId: kind === 'media' ? authorId : null, groupId: null, audience: 'connections', expiresAt: null, createdAt: now, revision: 1, epoch: 1 }, payload, recipients: [], ciphertext: 'synthetic' });
let signedIn = true;
let activePhoto = photo, denied = false, jpeg = '', reads = 0;
const person = { id: owner, handle: 'sample', status: 'active', connection_count: 1 };
const ownProfile = () => envelope(owner, 'profile', { displayName: 'Sample Person', theme: 'apricot', wallpaper: 'orange-checker', font: 'sans', sectionOrder: 'interests-first', background: {id: 'legacy-background'}, bio: 'Sample bio', interests: 'Gardening', ...(activePhoto ? { avatar: { id: activePhoto } } : {}) });
const post = { id: postId, author_id: owner, created_at: now, expires_at: null, effective_expires_at: null, envelope: envelope(postId, 'post', { text: 'Sample post' }) };
const comment = { id: '00000000-0000-4000-8000-000000000008', post_id: postId, parent_id: null, author_id: owner, created_at: now, expires_at: null, envelope: envelope('00000000-0000-4000-8000-000000000008', 'comment', { text: 'Sample comment' }) };
const bundle = await build({ absWorkingDir: root, entryPoints: ['apps/web/src/main.tsx'], bundle: true, write: false, outdir: 'unused-avatar-test', format: 'esm', platform: 'browser', define: { 'process.env.NODE_ENV': '"production"' }, plugins: [{ name: 'synthetic-vault', setup(b) {
  b.onResolve({ filter: /^\/(?:fonts\.css|[^/]+\.svg)$/ }, args => ({ path: args.path, external: true }));
  b.onResolve({ filter: /^\.\/vault$/ }, () => ({ path: 'vault', namespace: 'avatar-fixture' }));
  b.onResolve({ filter: /^virtual:dark\.css$/ }, () => ({ path: 'dark.css', namespace: 'avatar-fixture' }));
  b.onLoad({ filter: /dark\.css/, namespace: 'avatar-fixture' }, () => ({ contents: buildDarkCss(resolve(root,'apps/web/src'))+'\n'+buildSeasonalCss(resolve(root,'apps/web/src')), loader: 'css' }));
  b.onLoad({ filter: /^vault$/, namespace: 'avatar-fixture' }, () => ({ resolveDir: resolve(root, 'apps/web/src'), loader: 'tsx', contents: `
    import React,{createContext,useContext,useState} from 'react';
    const Context=createContext(null);
    export function VaultProvider({children,member}) {
      const [profileVersion,setVersion]=useState(0);
      const value={member,device:{id:'${device}'},devices:[],profileVersion,
        open:async row=>row.envelope.payload,clear:async()=>{},notifyProfileChanged:()=>setVersion(v=>v+1)};
      window.avatarFixture=value;return <Context.Provider value={value}>{children}</Context.Provider>;
    }
    export const useVault=()=>useContext(Context),useOptionalVault=useVault;
    export function Fingerprint(){return null;}
  ` }));
} }] });
const js = bundle.outputFiles.find(f => f.path.endsWith('.js')).contents;
const css = bundle.outputFiles.find(f => f.path.endsWith('.css')).contents;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const send = (data, status = 200, mime = 'application/json') => { res.writeHead(status, { 'Content-Type': mime, 'Cache-Control': 'no-store' }); res.end(mime === 'application/json' ? JSON.stringify(data) : data); };
  if (path === '/fixture.js') return send(js, 200, 'text/javascript');
  if (path === '/fixture.css') return send(css, 200, 'text/css');
  if (path === '/api/v1/me') return send({ ...person, envelope: ownProfile() });
  if (path.startsWith('/api/v1/profiles/member/')) return denied ? send({}, 403) : send({ envelope: envelope(friend, 'profile', { avatar: { id: friendPhoto } }, friend) });
  if (path.startsWith('/api/v1/media/')) { reads++; const id = path.split('/')[4]; return send(envelope(id, 'media', { mime: 'image/jpeg', bytes: jpeg }, id === friendPhoto ? friend : owner)); }
  if (path.startsWith('/api/v1/posts/')) return send({ post, comments: [comment], reactions: [], comment_reactions: [] });
  if (path.startsWith('/api/v1/walls/') || path === '/api/v1/feed') return send({ items: [post] });
  if (path === '/api/v1/connections') return send({ items: [{ id: 'connection', member_a: owner, member_b: friend, kind: 'friend', own_history: 'full' }], requests: [], handles: [{ id: friend, handle: 'friend' }] });
  if (path === '/api/v1/groups/' + groupId) return send({ group: { id: groupId, owner_id: owner, envelope: envelope(groupId, 'group', { name: 'Sample group' }) }, members: [{ member_id: owner, role: 'owner' }], handles: [{ id: owner, handle: 'sample' }] });
  if (path === '/api/v1/notifications') return send({ items: [{ id: 'notice', actor: owner, kind: 'comment', post_id: postId, created_at: now }] });
  if (path.startsWith('/api/')) return send({ items: [] });
  if (path.endsWith('.svg')) { try { return send(await readFile(resolve(root, 'apps/web/public' + path)), 200, 'image/svg+xml'); } catch { return send({}, 404); } }
  if (path === '/fonts.css') return send('', 200, 'text/css');
  if (path === '/sw.js') return send('', 200, 'text/javascript');
  send('<!doctype html><html><head><meta name="theme-color" content="#365e73"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script type="module" src="/fixture.js"></script></body></html>', 200, 'text/html');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const output=process.env.PORCHDAY_PALETTE_OUTPUT || '/tmp/porchday-palettes';
await mkdir(output,{recursive:true});
const results=[];
// Full-document navigation must not tear down pending synthetic profile/media reads.
// This is a palette test; retain pageerror assertions rather than ignoring aborted requests.
async function visit(page,path){
 await page.waitForLoadState('networkidle');
 await page.goto(origin+path);
 await page.waitForLoadState('networkidle');
}

try {
 for(const [engineName,engine] of Object.entries({chromium,webkit})) {
  const browser=await engine.launch();
  try {
   const context=await browser.newContext();
   const page=await context.newPage();page.setDefaultTimeout(12000);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   // Photo content is synthetic; no production request or member data is used.
   jpeg=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=48;return c.toDataURL('image/jpeg').split(',')[1];});
   for(const width of [1280,390]) for(const mode of ['light','dark']) for(const theme of ['Clean','Christmas','Hanukkah','Winter']) {
    signedIn=true;await page.setViewportSize({width,height:900});await visit(page,'/settings/profile');
    const display=page.getByRole('region',{name:'Display',exact:true});
    await display.waitFor();
    await page.getByRole('button',{name:theme,exact:true}).click();
    await page.getByRole('button',{name:mode==='light'?'Light':'Dark',exact:true}).click();
    await page.waitForLoadState('networkidle');await page.reload();await page.waitForLoadState('networkidle');await page.getByRole('region',{name:'Display',exact:true}).waitFor();
    assert.equal(await display.getByRole('button',{name:theme,exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await display.getByRole('button',{name:mode==='light'?'Light':'Dark',exact:true}).getAttribute('aria-pressed'),'true');
    const spacing=await display.evaluate(el=>{const colors=el.querySelector('.color-scheme-controls').getBoundingClientRect(),theme=el.querySelector('[aria-label="Theme"]').getBoundingClientRect();return {gap:theme.top-colors.bottom,overflow:el.scrollWidth>el.clientWidth};});
    assert.ok(spacing.gap>=24,'appearance groups have vertical separation');assert.equal(spacing.overflow,false);
    await visit(page,'/wall');await page.waitForSelector('.wall-profile');await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('.background-controls').count(),0,'appearance controls are settings-only');
    assert.equal(await page.locator('.profile-background-preview, .wallpaper-orange-checker, .theme-apricot, .interests-first, .profile-font-sans').count(),0);
    assert.equal(await page.getByRole('button',{name:/Use standard theme|View personal theme/}).count(),0);
    if(theme==='Clean')assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).backgroundColor),mode==='dark'?'rgb(17, 24, 32)':'rgb(238, 241, 245)');
    const inspect=()=>{
     const rgb=s=>(s.match(/[\d.]+/g)||[]).map(Number);
     const luminance=s=>rgb(s).slice(0,3).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((v,x,i)=>v+x*[.2126,.7152,.0722][i],0);
     const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
     const warm=s=>{const[r,g,b]=rgb(s);return r>g*1.2&&g>b*1.15&&r-b>40};
     const checks=[];
     for(const selector of ['.logo','.logo-dot','.logo-mark','.panel','.nav-item.active','.app-mobile-header','.mobile-nav','.button.primary','.background-controls','.color-scheme-controls','.feed-heading > span','.feed-heading button','.feed-heading a','.skip-link']) {
      for(const el of document.querySelectorAll(selector)) {
       if(!el.getBoundingClientRect().width||!el.getBoundingClientRect().height)continue;
       const style=getComputedStyle(el);let bg=style.backgroundColor,parent=el;
       while(rgb(bg)[3]===0 && parent.parentElement){parent=parent.parentElement;bg=getComputedStyle(parent).backgroundColor;}
       checks.push({selector,color:style.color,background:style.backgroundColor,contrast:contrast(style.color,bg),orange:warm(style.color)||warm(style.backgroundColor),mask:selector==='.logo-mark'?style.maskImage:undefined});
      }
     }
     return{theme:document.documentElement.dataset.siteBackground,mode:document.documentElement.dataset.colorScheme,overflow:document.documentElement.scrollWidth>innerWidth,chrome:document.querySelector('meta[name="theme-color"]').content,checks};
    };
    const report=await page.evaluate(inspect);
    assert.equal(report.theme,theme.toLowerCase());assert.equal(report.mode,mode);assert.equal(report.overflow,false);
    for(const check of report.checks){assert.equal(check.orange,false,JSON.stringify({theme,mode,width,...check}));if(['.logo','.logo-dot','.nav-item.active','.button.primary','.feed-heading > span','.feed-heading button','.feed-heading a','.skip-link'].includes(check.selector))assert.ok(check.contrast>=4.5,JSON.stringify({theme,mode,width,...check}));if(check.mask)assert.ok(check.mask.includes('/logo.svg'));}
    // Media canvases must stay dark even in light mode, with readable captions.
    const media=await page.evaluate(()=>{
      const viewer=document.createElement('dialog');viewer.className='photo-viewer';
      const caption=document.createElement('p');caption.className='photo-viewer-caption';caption.textContent='Synthetic media caption';viewer.append(caption);document.body.append(viewer);viewer.showModal();
      const result={background:getComputedStyle(viewer).backgroundColor,caption:getComputedStyle(caption).color};viewer.close();viewer.remove();return result;
    });
    const luminance=color=>color.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((v,x,i)=>v+x*[.2126,.7152,.0722][i],0);
    assert(luminance(media.background)<.08,'media canvas stays dark');assert((luminance(media.caption)+.05)/(luminance(media.background)+.05)>=4.5);
    const peer=await context.newPage();await visit(peer,'/wall');await peer.waitForSelector('.wall-profile');await peer.waitForLoadState('networkidle');
    assert.equal(await peer.locator('html').getAttribute('data-site-background'),theme.toLowerCase());
    await visit(page,'/settings/profile');
    await page.getByRole('region',{name:'Display',exact:true}).waitFor();
    const settings=await page.evaluate(inspect);
    assert.equal(settings.overflow,false);
    const appearanceChecks=settings.checks.filter(check=>['.background-controls','.color-scheme-controls'].includes(check.selector));
    assert.ok(appearanceChecks.length>=2,'inspect appearance controls in Settings');
    for(const check of appearanceChecks)assert.equal(check.orange,false,JSON.stringify({screen:'settings',theme,mode,width,...check}));
    await page.getByRole('region',{name:'Display',exact:true}).getByRole('button',{name:theme==='Clean'?'Winter':'Clean',exact:true}).click();
    await peer.waitForFunction(t=>document.documentElement.dataset.siteBackground===t,theme==='Clean'?'winter':'clean');
    assert.notEqual(await peer.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--season-paper').trim()),'');
    await page.getByRole('button',{name:theme,exact:true}).click();
    await peer.waitForFunction(t=>document.documentElement.dataset.siteBackground===t,theme.toLowerCase());await peer.close();
    await visit(page,'/wall');await page.waitForSelector('.wall-profile');await page.waitForLoadState('networkidle');
    await page.evaluate(()=>scrollTo(0,0));
    if(engineName==='chromium')await page.screenshot({path:`${output}/${theme}-${mode}-${width}-wall.png`,fullPage:true});
    signedIn=false;await visit(page,'/login');await page.waitForSelector('.auth-card');
    assert.equal(await page.locator('.background-controls').count(),0,'public pages have no appearance picker');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.locator('.skip-link').focus();
    const login=await page.evaluate(inspect);
    for(const check of login.checks){assert.equal(check.orange,false,JSON.stringify({screen:'login',theme,mode,width,...check}));if(['.logo','.logo-dot','.button.primary','.skip-link'].includes(check.selector))assert.ok(check.contrast>=4.5,JSON.stringify({screen:'login',theme,mode,width,...check}));}
    assert.equal(login.chrome,report.chrome);
    await page.locator('h1').click();
    if(engineName==='chromium')await page.screenshot({path:`${output}/${theme}-${mode}-${width}-login.png`,fullPage:true});
    results.push({engine:engineName,width,...report});
   }
   assert.equal(new Set(results.filter(r=>r.engine===engineName&&r.width===1280).map(r=>r.chrome)).size,8,'all eight theme/scheme palettes have distinct chrome');
   signedIn=true;await visit(page,'/settings/profile');
   await page.getByRole('heading',{name:'Profile photos',exact:true}).waitFor();
   assert.equal(await page.getByText(/Tiled wallpaper|Profile colors|Profile heading style|Profile sections|Wall background/, {exact:true}).count(),0);
   assert.equal(await page.getByRole('group',{name:'Theme',exact:true}).getByRole('button').count(),4);
   assert.deepEqual(errors,[]);console.log(engineName+': 16 palettes, member/login, branding, contrast, persistence and cross-tab checks passed');
  }finally{await browser.close();}
 }
 await writeFile(output+'/acceptance.json',JSON.stringify({passed:true,results},null,2));
}finally{await new Promise(resolve=>server.close(resolve));}
