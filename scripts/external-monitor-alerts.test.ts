import {describe,expect,it} from 'vitest';
import {advance,alertBody,initialState} from './external-monitor-alerts';
import type {Observation} from './external-monitor-probe';
const at=Date.parse('2026-10-28T21:00:00Z');
const observation=(offset:number,healthy:boolean):Observation=>({v:1,at:new Date(at+offset).toISOString(),environment:'production',healthy,checks:[{name:'protected_readiness',ok:healthy}],durationMs:1,scope:'login_authorized_reads_logout_and_readiness'});
describe('external monitor alert transitions',()=>{
 it('alerts once for an outage, then only after stability beyond the stale-intent horizon',()=>{
  let state=advance(initialState(),observation(-20000,false),'first-failure');
  state=advance(state,observation(0,false),'outage');
  state=advance(state,observation(20000,false),'repeat');
  state=advance(state,observation(40000,true),'first-good');
  expect(state.pending.map(e=>e.id)).toEqual(['outage']);
  for(let t=60000;t<180000;t+=20000)state=advance(state,observation(t,true),'warming');
  expect(state.pending).toHaveLength(1);
  state=advance(state,observation(180000,true),'recovery');
  expect(state.pending.map(e=>e.id)).toEqual(['outage','recovery']);
  state=advance(state,observation(200000,true),'more-good');
  expect(state.pending).toHaveLength(2);
 });
 it('preserves an undelivered outage and recovery across JSON persistence',()=>{
  let state=advance(initialState(),observation(-20000,false),'first-failure');
  state=advance(state,observation(0,false),'outage');
  state=advance(JSON.parse(JSON.stringify(state)),observation(20000,true),'first');
  for(let t=40000;t<=160000;t+=20000)state=advance(state,observation(t,true),'recovery');
  expect(state.pending.map(e=>e.kind)).toEqual(['outage','recovery']);
 });
 it('does not count monitoring gaps as recovery or accept older observations',()=>{
  let state=advance(initialState(),observation(-20000,false),'first-failure');
  state=advance(state,observation(0,false),'outage');
  state=advance(state,observation(20000,true),'first');
  state=advance(state,observation(100000,true),'after-gap');
  expect(state.incident).toBe(true);expect(state.healthyStreak).toBe(1);
  expect(advance(state,observation(0,true),'old')).toBe(state);
 });
 it('retains the outage when a partial recovery fails again',()=>{
  let state=advance(initialState(),observation(-20000,false),'first-failure');
  state=advance(state,observation(0,false),'outage');
  state=advance(state,observation(20000,true),'first');
  state=advance(state,observation(40000,false),'failed-again');
  expect(state.healthyStreak).toBe(0);expect(state.pending).toHaveLength(1);
 });
 it('rejects arbitrary response data from public notifications',()=>{
  expect(()=>alertBody({id:'one',kind:'outage',at:new Date(at).toISOString(),failedChecks:['sensitive member details']},'operator-mac')).toThrow();
  expect(()=>advance(initialState(),{...observation(0,false),checks:[{name:'sensitive member details',ok:false}]},'one')).toThrow();
 });
 it('marks drills explicitly and mentions both verified owners',()=>{
  const body=alertBody({id:'drill',kind:'outage',at:new Date(at).toISOString(),failedChecks:['login']},'operator-mac',true);
  expect(body).toContain('@andyk @bobbyhwilder');expect(body).toContain('Notification drill');expect(body).toContain('<!-- porchday-external-monitor:operator-mac:drill -->');
 });
});

it('records an isolated failure without notification and confirms contiguous failures across restart',()=>{
 let state=advance(initialState(),observation(0,false),'first');expect(state.pending).toHaveLength(0);
 const recovered=advance(state,observation(20000,true),'good');expect(recovered.pending).toHaveLength(0);expect(recovered.incident).toBe(false);
 const gap=advance(state,observation(60000,false),'gap');expect(gap.pending).toHaveLength(0);
 state=advance(JSON.parse(JSON.stringify(state)),observation(20000,false),'confirmed');expect(state.pending).toHaveLength(1);expect(state.pending[0].at).toBe(observation(0,false).at);
});

it('reports the union of observed failures across confirmation and separates skipped dependencies',()=>{
 const first={...observation(0,false),checks:[{name:'login',ok:false,failure:'deadline' as const},{name:'logout',ok:false,failure:'dependency' as const},{name:'revocation',ok:false,failure:'dependency' as const}]};
 const second={...observation(20000,false),checks:[{name:'login',ok:true},{name:'logout',ok:true},{name:'revocation',ok:true},{name:'protected_readiness',ok:false,failure:'deadline' as const}]};
 let state=advance(initialState(),first,'first');state=advance(JSON.parse(JSON.stringify(state)),second,'confirmed');
 expect(state.pending[0].failedChecks).toEqual(['login','protected_readiness']);expect(state.pending[0].notAttemptedChecks).toEqual(['logout','revocation']);
 expect(alertBody(state.pending[0],'operator-mac')).toContain('Not attempted after an earlier failure: logout, revocation');
 const recovered=advance(state,observation(40000,true),'good');expect(recovered.observedFailures).toBeUndefined();expect(recovered.observedDependencies).toBeUndefined();
});
it('preserves legacy pending event rendering and rejects private skipped-check content',()=>{
 const legacy={id:'old',kind:'outage' as const,at:new Date(at).toISOString(),failedChecks:['login']};
 expect(alertBody(legacy,'operator-mac')).not.toContain('Not attempted');
 expect(()=>alertBody({...legacy,notAttemptedChecks:['private details']},'operator-mac')).toThrow();
});

it('renders an already-recovered reviewed incident without truncating the investigation',()=>{
 const summary='x'.repeat(1200);
 const event={id:'reviewed-recovery',kind:'outage' as const,at:'2026-12-24T02:02:25Z',failedChecks:['protected_readiness'],review:{kind:'reviewed' as const,summary,recoveredBeforeReview:true}};
 const body=alertBody(JSON.parse(JSON.stringify(event)),'operator-mac');
 expect(body).toContain('Reviewed Porchday incident recovered; follow-up is needed.');
 expect(body).toContain('Checks had already recovered before this review.');expect(body).toContain(summary);
 expect(()=>alertBody({...event,review:{...event.review,recoveredBeforeReview:'yes' as unknown as boolean}},'operator-mac')).toThrow('INVALID_MONITOR_EVENT');
});
