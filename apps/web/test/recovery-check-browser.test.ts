import {expect, it} from 'vitest';
import {build} from 'esbuild';
import {chromium, webkit} from 'playwright';
import {readFile} from 'node:fs/promises';

it.each(['chromium', 'webkit'] as const)('%s optionally saves a recovery secret and checks it without writes', async engine => {
  const bundle = await build({stdin: {contents: `
    import React from 'react'; import {createRoot} from 'react-dom/client';
    import {PasswordRecoverySettings} from './apps/web/src/PasswordRecoverySettings';
    import {RecoverySettings} from './apps/web/src/RecoverySettings';
    import {generateDeviceKeys} from './packages/crypto/src/index';
    import {passwordMaterial,protectRecoveryPassword} from './packages/crypto/src/password-backup';
    const member={id:'11111111-1111-4111-8111-111111111111',handle:'synthetic',status:'active'};
    const keys=await generateDeviceKeys(member.id,'22222222-2222-4222-8222-222222222222');
    const recovery=await generateDeviceKeys(member.id,'recovery',keys.recoverySecret);
    const backup={v:1,devices:[{id:'22222222-2222-4222-8222-222222222222',public_key:keys.publicKey,fingerprint:keys.fingerprint,encrypted_private_key:keys.encryptedPrivateKey}],recovery:{public_key:recovery.publicKey,fingerprint:recovery.fingerprint,encrypted_private_key:recovery.encryptedPrivateKey},password_backup:await protectRecoveryPassword(keys.recoverySecret,await passwordMaterial('synthetic-password'),member.id,recovery.fingerprint)};
    window.fixture={backup,secret:keys.recoverySecret};
    createRoot(document.getElementById('root')).render(location.pathname==='/settings/check' ? <RecoverySettings memberId={member.id}/> : <PasswordRecoverySettings member={member}/>);
  `, resolveDir: process.cwd(), loader: 'tsx'}, bundle: true, format: 'esm', write: false, define: {'process.env.NODE_ENV': '"production"'}});
  const browser = await (engine === 'chromium' ? chromium : webkit).launch();
  try {
    const page = await browser.newPage();
    const requests: {path: string; method: string; body: string}[] = [];
    let backup: unknown;
    await page.route('http://127.0.0.1:43197/**', async route => {
      const request = route.request(), path = new URL(request.url()).pathname;
      if (path === '/module.js') return route.fulfill({contentType:'text/javascript', body:bundle.outputFiles[0].text});
      if (path.startsWith('/api/')) {
        requests.push({path, method: request.method(), body: request.postData() || ''});
        if (path === '/api/v1/keys/backup') {
          backup ??= await page.evaluate(() => (window as any).fixture.backup);
          return route.fulfill({json:{envelope:backup}});
        }
        throw Error('Unexpected recovery request: '+path);
      }
      return route.fulfill({contentType:'text/html', body:'<main><div id="root"></div></main><script type="module" src="/module.js"></script>'});
    });
    await page.goto('http://127.0.0.1:43197/settings/account');
    await page.getByLabel('Password',{exact:true}).fill('wrong-password');
    await page.getByRole('button',{name:'Save recovery secret',exact:true}).click();
    await page.getByRole('alert').filter({hasText:'cannot unlock'}).waitFor();
    await page.getByLabel('Password',{exact:true}).fill('synthetic-password');
    const downloadPromise=page.waitForEvent('download');
    await page.getByRole('button',{name:'Save recovery secret',exact:true}).click();
    const download=await downloadPromise;
    const note=await readFile((await download.path())!,'utf8');
    const secret=await page.evaluate(()=>(window as any).fixture.secret);
    expect(note).toContain('Secret: '+secret);
    expect(await page.getByLabel('Password',{exact:true}).inputValue()).toBe('');
    expect(requests.every(r=>r.method==='GET')).toBe(true);
    await page.goto('http://127.0.0.1:43197/settings/check');
    await page.getByLabel('Saved encryption recovery secret').fill('x'.repeat(43));
    await page.getByRole('button', {name:'Check saved secret'}).click();
    await page.getByRole('alert').filter({hasText:'could not unlock'}).waitFor();
    const before = requests.length;
    await page.getByLabel('Saved encryption recovery secret').fill(secret);
    await page.getByRole('button', {name:'Check saved secret'}).click();
    await page.getByRole('status').filter({hasText:'unlocked all backed-up keys'}).waitFor();
    expect(await page.getByLabel('Saved encryption recovery secret').inputValue()).toBe('');
    expect(requests.slice(before)).toEqual([{path:'/api/v1/keys/backup',method:'GET',body:''}]);
    expect(JSON.stringify(requests)).not.toContain(secret);
    expect(JSON.stringify(requests)).not.toContain('synthetic-password');
  } finally { await browser.close(); }
},60000);
