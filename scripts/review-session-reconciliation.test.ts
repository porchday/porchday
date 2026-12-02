import {expect,it} from 'vitest';
import {reviewReconciliation} from './review-session-reconciliation';
const start='2026-12-01T00:00:00Z',end='2026-12-02T00:00:00Z';
it('preserves prior continuing access across read failures and retention expiry',()=>{
 const r=reviewReconciliation([
  {id:'private-session',at:'2026-11-29T00:00:00Z',outcome:'still_authorized',status:200},
  {id:'private-session',at:'2026-12-01T01:00:00Z',outcome:'still_authorized',status:200},
  {id:'private-session',at:'2026-12-01T02:00:00Z',outcome:'read_failed'},
  {id:'expired',at:'2026-12-01T01:00:00Z',outcome:'retention_expired_unconfirmed'},
 ],start,end);
 expect(r.unresolvedWithPriorAccess).toBe(1);expect(r.expiredUnconfirmed).toBe(1);expect(r.rejectedAfterPriorAccess).toBe(0);expect(r.longestObservedAccessMs).toBe(49*3600000);expect(JSON.stringify(r)).not.toContain('private-session');
});
it('counts actual rejection separately without claiming storage recovery',()=>{
 const r=reviewReconciliation([{id:'a',at:'2026-11-30T23:00:00Z',outcome:'still_authorized',status:200},{id:'a',at:'2026-12-01T01:00:00Z',outcome:'rejected',status:401}],start,end);
 expect(r.rejectedAfterPriorAccess).toBe(1);expect(r.unresolvedWithPriorAccess).toBe(0);expect(r.outcomes.rejected).toBe(1);
});
it('never uses a future rejection to rewrite interval evidence',()=>{
 const r=reviewReconciliation([{id:'a',at:'2026-12-01T01:00:00Z',outcome:'still_authorized',status:200},{id:'a',at:'2026-12-02T01:00:00Z',outcome:'rejected',status:401}],start,end);expect(r.unresolvedWithPriorAccess).toBe(1);
});
it('rejects malformed timestamps and false successful-revocation labels',()=>{
 expect(()=>reviewReconciliation([{id:'a',at:'invalid',outcome:'read_failed'}],start,end)).toThrow('INVALID');
 expect(()=>reviewReconciliation([{id:'a',at:start,outcome:'rejected',status:200}],start,end)).toThrow('INCONSISTENT');
});
