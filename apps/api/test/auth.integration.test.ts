import {test,expect,vi,afterEach} from 'vitest';
afterEach(()=>vi.restoreAllMocks());
import {Pool} from 'pg';
import {createAuth} from '../src/auth';
import type {Env} from '../src/types';
const enabled=Boolean(process.env.TEST_DATABASE_URL);
test.skipIf(!enabled)('invite-bound signup verifies email, password reset revokes sessions and does not expose private keys',async()=>{
 vi.spyOn(globalThis,'fetch').mockImplementation(async url=>{if(!String(url).startsWith('https://api.pwnedpasswords.com/range/'))throw Error('Unexpected test network');return new Response('00000000000000000000000000000000000:0',{headers:{'content-type':'text/plain'}});});
 const pool=new Pool({connectionString:process.env.TEST_DATABASE_URL});
 const email=`auth-${crypto.randomUUID()}@example.test`;
 const id=crypto.randomUUID(); const handle='p'+id.replaceAll('-','').slice(0,15);
 const deliveries:{subject:string;text:string}[]=[];
 const env={APP_URL:'http://localhost:8787',ENVIRONMENT:'development',BETTER_AUTH_SECRET:'local-test-only-very-long-secret-not-production',EMAIL_FROM:'Porchday <accounts@porchday.com>',EMAIL:{send:async (m:unknown)=>{deliveries.push(m as {subject:string;text:string});return {messageId:'test'};}}} as unknown as Env;
 try{
  await pool.query("INSERT INTO public.pilot_invitations(token_hash,email,expires_at,consumed_user,handle,adult_attested_at,rules_accepted_at) VALUES($1,$2,now()+interval '1 hour',$3,$4,now(),now())",[crypto.randomUUID(),email,id,handle]);
  const auth=createAuth(env,pool,id);
  const call=(path:string,body:unknown)=>auth.handler(new Request(env.APP_URL+'/api/auth/'+path,{method:'POST',headers:{'Content-Type':'application/json','Origin':env.APP_URL},body:JSON.stringify(body)}));
  const signup=await call('sign-up/email',{email,password:'a-long-synthetic-password-123',name:handle});
  expect(signup.status).toBe(200);
  const member=await pool.query('SELECT app.auth_member_status($1::uuid) AS status',[id]);expect(member.rows[0].status).toBe('active');
  expect(deliveries[0].subject).toBe('Verify your Porchday email');
  expect(deliveries[0].text).toContain('This link expires in 1 hour');
  expect(deliveries[0].text).toContain('sign in with your email and password to finish setting up your account');
  expect(deliveries[0].text).not.toContain('recovery note and a spare key');
  expect(deliveries[0].text).toContain('Never forward this link');
  const blocked=await call('sign-in/email',{email,password:'a-long-synthetic-password-123'});expect(blocked.status).toBe(403);
  const verifyURL=deliveries[0].text.match(/http:\/\/localhost:8787\/api\/auth\/verify-email\?\S+/)![0];
  expect((await auth.handler(new Request(verifyURL))).status).toBeLessThan(400);
  const signed=await call('sign-in/email',{email,password:'a-long-synthetic-password-123'});expect(signed.status).toBe(200);expect(signed.headers.get('set-cookie')).toContain('HttpOnly');
  await call('request-password-reset',{email,redirectTo:env.APP_URL+'/reset-password'});
  const reset=deliveries.find(x=>x.subject==='Reset your Porchday password')!;expect(reset).toBeTruthy();
  const resetURL=new URL(reset.text.match(/http:\/\/localhost:8787\/api\/auth\/reset-password\/\S+/)![0]);
  const token=resetURL.pathname.split('/').at(-1);
  expect((await call('reset-password',{token,newPassword:'new-synthetic-password-456'})).status).toBe(200);
  expect((await pool.query('SELECT 1 FROM public.auth_session WHERE "userId"=$1',[id])).rowCount).toBe(0);
  expect((await call('reset-password',{token,newPassword:'replayed-synthetic-password'})).status).toBeGreaterThanOrEqual(400);
 }finally{
  await pool.query('DELETE FROM public.auth_user WHERE id=$1',[id]);await pool.query('DELETE FROM public.pilot_invitations WHERE consumed_user=$1',[id]);await pool.query('DELETE FROM app.members WHERE id=$1',[id]);await pool.end();
 }
},30000);

test.skipIf(!enabled)('taken handles return a field error and roll back signup so the invitation can be retried',async()=>{
 vi.spyOn(globalThis,'fetch').mockImplementation(async url=>{if(!String(url).startsWith('https://api.pwnedpasswords.com/range/'))throw Error('Unexpected test network');return new Response('00000000000000000000000000000000000:0');});
 const {Hono}=await import('hono');const {authRoutes}=await import('../src/auth-routes');const {hashToken}=await import('../src/auth');
 const pool=new Pool({connectionString:process.env.TEST_DATABASE_URL});
 const id=crypto.randomUUID(),handle='t'+id.replaceAll('-','').slice(0,15),email=id+'@example.test',token=crypto.randomUUID();
 const env={APP_URL:'http://localhost:8787',ENVIRONMENT:'development',SIGNUP_ENABLED:'true',BETTER_AUTH_SECRET:'synthetic-only-handle-test-secret-long',HYPERDRIVE_AUTH:{connectionString:process.env.TEST_DATABASE_URL},HYPERDRIVE_JOBS:{connectionString:process.env.TEST_DATABASE_URL},EMAIL_FROM:'test@example.test',EMAIL:{send:async()=>({messageId:'synthetic'})}} as unknown as Env;
 const app=new Hono();app.route('/api/auth',authRoutes);
 const call=async(name:string)=>{const pending:Promise<unknown>[]=[];const response=await app.fetch(new Request(env.APP_URL+'/api/auth/sign-up/email',{method:'POST',headers:{'Content-Type':'application/json',Origin:env.APP_URL,'CF-Connecting-IP':crypto.randomUUID()},body:JSON.stringify({email,password:'synthetic-only-password-for-handle',handle:name,name,inviteCode:token,adult:true,acceptedRules:true,callbackURL:env.APP_URL+'/login?verified=1'})}),env,{waitUntil(p:Promise<unknown>){pending.push(p);},passThroughOnException(){},props:{}});await Promise.allSettled(pending);return response;};
 try{
  // A profile without an auth identity reproduces the preview reset case.
  await pool.query('SELECT app.auth_provision_member($1::uuid,$2)',[id,handle]);
  await pool.query("INSERT INTO public.pilot_invitations(token_hash,email,expires_at) VALUES($1,$2,now()+interval '1 hour')",[await hashToken(token),email]);
  const availability=async(code:string,candidate:string)=>app.fetch(new Request(env.APP_URL+'/api/auth/handle-availability',{method:'POST',headers:{'Content-Type':'application/json',Origin:env.APP_URL,'CF-Connecting-IP':crypto.randomUUID()},body:JSON.stringify({inviteCode:code,handle:candidate})}),env,{waitUntil(p:Promise<unknown>){void p.catch(()=>{});},passThroughOnException(){},props:{}});
  expect(await (await availability(token,handle)).json()).toEqual({available:false});
  expect(await (await availability(token,handle+'x')).json()).toEqual({available:true});
  expect((await availability('unknown-synthetic-invitation-code',handle)).status).toBe(403);
  expect((await availability(token,'bad handle')).status).toBe(400);
  const rejected=await call(handle);expect(rejected.status).toBe(409);expect(await rejected.json()).toMatchObject({error:{code:'HANDLE_TAKEN'}});
  expect((await pool.query('SELECT 1 FROM public.auth_user WHERE email=$1',[email])).rowCount).toBe(0);
  expect((await pool.query('SELECT consumed_user FROM public.pilot_invitations WHERE token_hash=$1',[await hashToken(token)])).rows[0].consumed_user).toBeNull();
  // Existing invitation claims use a separate unique constraint.
  await pool.query("INSERT INTO public.pilot_invitations(token_hash,email,expires_at,consumed_user,handle) VALUES($1,$2,now()+interval '1 hour',$3,$4)",[token+'reserved','reserved-'+email,id,handle+'r']);
  const reserved=await call(handle+'r');expect(reserved.status).toBe(409);expect(await reserved.json()).toMatchObject({error:{code:'HANDLE_TAKEN'}});
  expect((await call(handle+'x')).status).toBe(200);
 }finally{
  await pool.query('DELETE FROM app.members WHERE id=$1 OR id IN (SELECT id::uuid FROM public.auth_user WHERE email=$2)',[id,email]);
  await pool.query('DELETE FROM public.auth_user WHERE email=$1',[email]);await pool.query('DELETE FROM public.pilot_invitations WHERE token_hash=$1 OR token_hash=$2',[await hashToken(token),token+'reserved']);await pool.end();
 }
},30000);
