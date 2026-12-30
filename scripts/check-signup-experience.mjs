// Synthetic browser journey: serves built assets, never contacts a hosted API.
import {readFileSync,existsSync} from 'node:fs';
import {extname,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const dist=resolve('apps/web/dist'),mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
for(const [engine,driver] of Object.entries({chromium,webkit})){
 const browser=await driver.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'America/Los_Angeles',serviceWorkers:'block'}),page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let result=null,signups=0,resends=0;
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   assert.equal(url.origin,'https://porchday.org');
   if(url.pathname.startsWith('/api/')){
    let body={},status=200;
    if(url.pathname==='/api/auth/invitation-policy'){if(req.postDataJSON().inviteCode==='synthetic-invitation-for-browser-test')body={accepted:true,email:'synthetic@example.test',kind:'family',history:'future',expiresAt:'2026-12-01T19:42:18Z'};else{status=403;body={error:{code:'INVALID_INVITATION'}};}}
    else if(url.pathname==='/api/auth/handle-availability'){body={available:req.postDataJSON().handle!=='taken'};}
    else if(url.pathname==='/api/auth/verification-result')body={state:result};
    else if(url.pathname==='/api/auth/sign-up/email'){signups++;assert.equal(req.postDataJSON().email,'synthetic@example.test');if(req.postDataJSON().handle==='taken'){status=409;body={error:{code:'HANDLE_TAKEN'}};}}
    else if(url.pathname==='/api/auth/send-verification-email')resends++;
    else status=401;
    return route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
   }
   let path=dist+url.pathname;
   if(!extname(path)||!existsSync(path))path=dist+'/app-shell.html';
   await route.fulfill({contentType:mime[extname(path)]||'application/octet-stream',body:readFileSync(path)});
  });
  await page.goto('https://porchday.org/login?verified=1');
  assert.equal(await page.getByText('Enter your email and password.').count(),0);
  assert.equal(await page.getByRole('heading',{name:'Email verified',exact:true}).count(),0);
  await page.goto('https://porchday.org/join');
  await page.getByLabel('Invitation code',{exact:true}).fill('synthetic-invalid-invitation-for-test');
  await page.getByRole('alert').filter({hasText:'confirm this invitation'}).waitFor();
  assert.equal(await page.getByLabel('Invitation code',{exact:true}).count(),1);
  assert.equal(await page.getByLabel('Invitation code',{exact:true}).getAttribute('aria-invalid'),'true');
  assert.equal(await page.getByText(/Let’s get your account set up/).count(),0);
  assert.equal(await page.locator('.auth-card form').evaluate(el=>getComputedStyle(el).marginTop),'0px');
  for(const label of ['Email address','Your handle','Password'])assert.equal(await page.getByLabel(label,{exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Create my account'}).count(),0);
  await page.goto('https://porchday.org/join#invite=synthetic-invitation-for-browser-test');
  try { await page.getByText(/You’re invited to Porchday/).waitFor({timeout:10000}); } catch(error) { console.log(await page.locator('body').innerText(),errors); throw error; }
  assert.match(await page.locator('main').innerText(),/only new posts and photos after you connect/);
  assert.match(await page.locator('.signup-invitation').innerText(),/Dec 1, 2026(?:,| at) 11:30 AM/);
  assert.equal(await page.getByLabel('Invitation code',{exact:true}).count(),0);
  assert.equal(await page.getByText('Use a different invitation code').count(),0);
  assert.equal(await page.getByLabel('Email address',{exact:true}).inputValue(),'synthetic@example.test');
  assert.equal(await page.getByLabel('Email address',{exact:true}).getAttribute('readonly'),'');
  await page.getByLabel('Your handle',{exact:true}).fill('synthetic');
  await page.getByLabel('Password',{exact:true}).fill('synthetic-only-password');
  await page.getByLabel('I am at least 18 years old.').check();
  await page.getByRole('checkbox').nth(1).check();
  await page.getByLabel('Your handle',{exact:true}).fill('taken');
  await page.getByRole('alert').filter({hasText:'That handle is already taken'}).waitFor();
  assert.equal(signups,0);
  assert.equal(await page.getByText('Use 3–24 letters, numbers, or underscores.',{exact:true}).count(),0);
  assert.equal(await page.locator('.field-input-prefixed > span').innerText(),'@');
  await page.getByRole('button',{name:'Create my account'}).click();
  await page.getByRole('alert').filter({hasText:'That handle is already taken'}).waitFor();
  assert.equal(await page.getByLabel('Your handle',{exact:true}).getAttribute('aria-invalid'),'true');
  await page.getByLabel('Your handle',{exact:true}).fill('synthetic');
  await page.getByText('That handle is available.',{exact:false}).waitFor();
  await page.getByRole('button',{name:'Create my account'}).click();
  await page.getByRole('heading',{name:'Check your email.',exact:true}).waitFor();
  assert.match(await page.locator('main').innerText(),/synthetic@example.test/);
  assert.match(await page.locator('main').innerText(),/expires in 1 hour/);
  assert.equal(await page.getByText(/save a recovery note/).count(),0);
  for(const width of [390,1196]){
    await page.setViewportSize({width,height:878});
    const layout=await page.locator('.auth-card').evaluate(card=>{
      const style=getComputedStyle(card), walker=document.createTreeWalker(card,NodeFilter.SHOW_TEXT), sizes=[];
      while(walker.nextNode())if(walker.currentNode.textContent.trim()){
        const el=walker.currentNode.parentElement;
        if(el.getClientRects().length)sizes.push(parseFloat(getComputedStyle(el).fontSize));
      }
      return {padding:[style.paddingTop,style.paddingRight,style.paddingBottom,style.paddingLeft],minimum:Math.min(...sizes),overflow:document.documentElement.scrollWidth>innerWidth};
    });
    assert.deepEqual(layout.padding,Array(4).fill(width===390?'16px':'24px'));
    assert(layout.minimum>=11);assert.equal(layout.overflow,false);
  }
  await page.evaluate(()=>document.documentElement.style.fontSize='28px');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.getByRole('link',{name:'Log in',exact:true}).scrollIntoViewIfNeeded();
  assert(await page.getByRole('link',{name:'Log in',exact:true}).isVisible());
  await page.evaluate(()=>document.documentElement.style.fontSize='');

  assert(await page.getByRole('button',{name:/Resend available/}).isDisabled());
  assert.equal(signups,2);assert.equal(resends,0);
  assert.equal(await page.getByRole('link',{name:'Go to login'}).count(),0);
  await page.getByRole('link',{name:'Resend email verification',exact:true}).click();
  await page.getByRole('button',{name:'Resend verification',exact:true}).click();
  await page.getByRole('heading',{name:'Check your email.',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Correct email address'}).count(),0);
  await page.getByRole('link',{name:'Resend email verification',exact:true}).click();
  await page.getByLabel('Email address',{exact:true}).waitFor();
  await page.getByRole('link',{name:'Log in',exact:true}).click();
  assert.equal(await page.getByLabel('Email address',{exact:true}).inputValue(),'synthetic@example.test');
  result='verified';await page.goto('https://porchday.org/login?verification=1');
  await page.getByRole('heading',{name:'Email verified',exact:true}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Join Porchday'}).count(),1);
  for(const state of ['used','expired','invalid','unavailable',null]){
   result=state;await page.goto('https://porchday.org/login?verification=1');
   await page.getByRole('link',{name:'Send a new verification email'}).waitFor();
   assert.equal(await page.getByRole('heading',{name:'Email verified',exact:true}).count(),0);
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,passed:true,checks:['invitation context','signup next steps','resend cooldown','remembered email','no query-only success','server-result states']}));
 }finally{await browser.close();}
}
