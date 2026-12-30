import {createAuthEndpoint,APIError} from 'better-auth/api';
import {setSessionCookie,expireCookie} from 'better-auth/cookies';
import type {BetterAuthPlugin} from 'better-auth';
import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';
import type {Pool} from 'pg';
import {z} from 'zod';
import type {Env} from './types';
/** Server-only bridge. auth-routes authenticates and reauthorizes under the
 * account lock before supplying member/session identity. Never expose this API
 * directly: the request body from the browser is only the WebAuthn response. */
export function signinPasskeys(env:Env,pool:Pool){
 return {id:'porchday-signin-passkeys',endpoints:{
  signinPasskey:createAuthEndpoint.serverOnly({method:'POST',requireHeaders:true,body:z.object({memberId:z.string().uuid(),sessionId:z.string().optional(),factorChallenge:z.string().optional(),action:z.enum(['register-options','register','options','verify']),response:z.any().optional()})},async ctx=>{
   const {memberId,sessionId,factorChallenge,action,response}=ctx.body,adapter=ctx.context.internalAdapter;
   const user=await adapter.findUserById(memberId) as (Awaited<ReturnType<typeof adapter.findUserById>> & {twoFactorEnabled?:boolean});
   if(!user?.emailVerified)throw new APIError('UNAUTHORIZED');
   const enrollment=action.startsWith('register');
   if(enrollment?(!sessionId||user.twoFactorEnabled):(!factorChallenge||!user.twoFactorEnabled))throw new APIError('FORBIDDEN');
   const identifier='signin-passkey:'+ (enrollment?sessionId:factorChallenge);
   const origin=new URL(env.APP_URL).origin,rpID=new URL(env.APP_URL).hostname;
   const credentials=(await pool.query('SELECT * FROM public.auth_signin_passkeys WHERE "userId"=$1',[memberId])).rows;
   if(action==='register-options'||action==='options'){
    const options=enrollment?await generateRegistrationOptions({rpName:'Porchday',rpID,userName:user.email,userID:new Uint8Array(new TextEncoder().encode(memberId)),attestationType:'none',authenticatorSelection:{residentKey:'required',userVerification:'required'},excludeCredentials:credentials.map(v=>({id:v.id}))}):await generateAuthenticationOptions({rpID,userVerification:'required',allowCredentials:credentials.map(v=>({id:v.id,transports:v.transports}))});
    if(!enrollment&&!credentials.length)throw new APIError('BAD_REQUEST',{message:'Use your authenticator app or a backup code.'});
    await adapter.deleteVerificationByIdentifier(identifier);
    await adapter.createVerificationValue({identifier,value:JSON.stringify({memberId,challenge:options.challenge}),expiresAt:new Date(Date.now()+5*60_000)});
    return ctx.json(options);
   }
   const record=await adapter.consumeVerificationValue(identifier);
   if(!record||new Date(record.expiresAt).getTime()<=Date.now())throw new APIError('BAD_REQUEST',{message:'Passkey request expired. Try again.'});
   const saved=JSON.parse(record.value);if(saved.memberId!==memberId)throw new APIError('FORBIDDEN');
   if(enrollment){
    const verified=await verifyRegistrationResponse({response,expectedChallenge:saved.challenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true}).catch(()=>{throw new APIError('BAD_REQUEST',{message:'Passkey could not be verified. Try again.'});});
    if(!verified.verified||!verified.registrationInfo.userVerified)throw new APIError('BAD_REQUEST',{message:'Passkey verification failed.'});
    const c=verified.registrationInfo.credential;
    await pool.query('INSERT INTO public.auth_signin_passkeys(id,"userId",public_key,counter,transports) VALUES($1,$2,$3,$4,$5)',[c.id,memberId,Buffer.from(c.publicKey).toString('base64'),c.counter,JSON.stringify(c.transports??[])]);
    const updated=await adapter.updateUser(memberId,{twoFactorEnabled:true});
    // Never upgrade other password-only sessions, including the enrolling one.
    await pool.query('DELETE FROM public.auth_session WHERE "userId"=$1',[memberId]);
    const session=await adapter.createSession(memberId,false);if(!session)throw new APIError('INTERNAL_SERVER_ERROR');
    await setSessionCookie(ctx,{session,user:updated});
   }else{
    const c=credentials.find(v=>v.id===response?.id);if(!c)throw new APIError('BAD_REQUEST',{message:'Passkey verification failed.'});
    const verified=await verifyAuthenticationResponse({response,expectedChallenge:saved.challenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true,credential:{id:c.id,publicKey:new Uint8Array(Buffer.from(c.public_key,'base64')),counter:Number(c.counter),transports:c.transports}}).catch(()=>{throw new APIError('BAD_REQUEST',{message:'Passkey could not be verified. Try again.'});});
    if(!verified.verified)throw new APIError('BAD_REQUEST',{message:'Passkey verification failed.'});
    const factor=await adapter.consumeVerificationValue(factorChallenge!);
    if(!factor||factor.value!==memberId||new Date(factor.expiresAt).getTime()<=Date.now())throw new APIError('UNAUTHORIZED');
    await pool.query('UPDATE public.auth_signin_passkeys SET counter=$1 WHERE id=$2',[verified.authenticationInfo.newCounter,c.id]);
    const session=await adapter.createSession(memberId,false);if(!session)throw new APIError('INTERNAL_SERVER_ERROR');
    await setSessionCookie(ctx,{session,user});expireCookie(ctx,ctx.context.createAuthCookie('two_factor'));
   }
   return ctx.json({ok:true});
  }),
 }} satisfies BetterAuthPlugin;
}
