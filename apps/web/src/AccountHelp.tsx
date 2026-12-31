import React from 'react';
import {type Member} from './api';
import {PublicHeader} from './Public';
import {LockedAccount,LockedAccountDeletion} from './LockedAccount';
export function AccountHelp({member,onAccountDeleted}:{member:Member|null;onAccountDeleted:()=>Promise<void>}){
 return <><PublicHeader authPage/><main id="main-content" tabIndex={-1} className="auth-layout auth-simple wrap"><section className="auth-card">
  <h1>Account help</h1><p>Choose what you need help with.</p>
  <nav className="form-stack" aria-label="Account help options">
   <a href="/forgot">Reset your password</a>
   <a href="/verify">Resend email verification</a>
   <a href="/stolen-account">My account was stolen</a>
   <a href="/recovery">Continue an account recovery</a>
   <a href="/appeals">Appeal an account restriction</a>
   <a href="/help">More help</a>
  </nav>
  {member?<><a href="/">Back to your account</a><LockedAccountDeletion onAccountDeleted={onAccountDeleted}/><LockedAccount member={member}/></>:<nav className="auth-bottom auth-navigation" aria-label="Account navigation"><span>Already have an account? <a href="/login">Log in</a></span><span>Have an invitation? <a href="/join">Join Porchday</a></span></nav>}
 </section></main></>;
}
