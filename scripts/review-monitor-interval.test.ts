import {expect,it} from 'vitest';
import {reviewInterval} from './review-monitor-interval';
import type {Observation} from './external-monitor-probe';
const start='2026-11-28T00:00:00Z',t=Date.parse(start),end=new Date(t+180000).toISOString();
const row=(seconds:number,checks:Observation['checks']):Observation=>({v:1,at:new Date(t+seconds*1000).toISOString(),environment:'production',healthy:checks.every(c=>c.ok),checks,durationMs:1,scope:'login_authorized_reads_logout_and_readiness'});
it('preserves failures and separates skipped dependencies despite a healthy final observation',()=>{
 const report=reviewInterval([row(20,[{name:'login',ok:false,failure:'transport_or_response',connection:{phase:'tls',attempts:[]}},{name:'logout',ok:false,failure:'dependency'}]),row(40,[{name:'login',ok:true}])],start,end);
 expect(report.failedJourneys).toBe(1);expect(report.actualFailedChecks).toBe(1);expect(report.skippedChecks).toBe(1);expect(report.connectionPhases).toEqual({tls:1});expect(report.gaps).toHaveLength(1);expect(report.detections).toEqual([]);
});
it('reports empty coverage rather than successful health',()=>{expect(reviewInterval([],start,end).gaps[0].milliseconds).toBe(180000);});
it('replay retains sustained outages and immediate acknowledged-logout violations',()=>{
 const rows=Array.from({length:8},(_,i)=>row(20+i*20,[{name:'login',ok:false,failure:'deadline'}]));
 expect(reviewInterval(rows,start,end).detections.filter(e=>e.kind==='outage')).toHaveLength(1);
 const report=reviewInterval([row(20,[{name:'logout',ok:true,status:200},{name:'revocation',ok:false,status:200}])],start,end);
 expect(report.securityViolations).toBe(1);expect(report.detections).toHaveLength(1);
});
it('does not classify access after failed logout as access after acknowledged logout',()=>{
 expect(reviewInterval([row(20,[{name:'logout',ok:false,status:503},{name:'revocation',ok:false,status:200}])],start,end).securityViolations).toBe(0);
});
it('rejects duplicate or inconsistent evidence',()=>{
 const r=row(20,[{name:'login',ok:true}]);expect(()=>reviewInterval([r,r],start,end)).toThrow('DUPLICATE');expect(()=>reviewInterval([{...r,healthy:false}],start,end)).toThrow('INCONSISTENT');
});

it('distinguishes failed logout outcomes without rewriting failures or replaying mutations',()=>{
 const report=reviewInterval([
  row(20,[{name:'logout',ok:false,status:503},{name:'revocation',ok:true,status:401}]),
  row(40,[{name:'logout',ok:false,status:503},{name:'revocation',ok:false,status:200}]),
  row(60,[{name:'logout',ok:false,failure:'deadline'},{name:'revocation',ok:false,failure:'deadline'}]),
  row(80,[{name:'login',ok:false,failure:'deadline'},{name:'logout',ok:false,failure:'dependency'},{name:'revocation',ok:false,failure:'dependency'}]),
 ],start,end);
 expect(report.failedLogoutOutcomes).toEqual({rejectedAtSubsequentCheck:1,stillAuthorized:1,unconfirmed:1});
 expect(report.failedJourneys).toBe(4);expect(report.actualFailedChecks).toBe(6);expect(report.skippedChecks).toBe(2);expect(report.securityViolations).toBe(0);
});
