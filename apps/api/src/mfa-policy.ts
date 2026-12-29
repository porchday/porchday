import type {Pool} from 'pg';

/** Read the server-owned policy afresh; clients cannot choose their exemption. */
export async function readMfaPolicy(pool: Pick<Pool, 'query'>, memberId: string) {
  const {rows} = await pool.query(
    'SELECT mfa_required, "twoFactorEnabled" FROM public.auth_user WHERE id=$1',
    [memberId],
  );
  if (!rows[0]) throw Error('MFA_ACCOUNT_UNAVAILABLE');
  return {required: rows[0].mfa_required === true, enabled: rows[0].twoFactorEnabled === true};
}
