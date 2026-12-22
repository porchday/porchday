import {expect,it} from 'vitest';
import type {Observation} from './external-monitor-probe';
import {transportCadence} from './review-transport-cadence';
const t=Date.parse('2026-12-01T00:00:00Z'),iso=(s:number)=>new Date(t+s*1000).toISOString();
function rows(failures:number[],until=400):Observation[]{return Array.from({length:until/20},(_,i)=>{const s=(i+1)*20;return {v:1,environment:'production',scope:'login_authorized_reads_logout_and_readiness',at:iso(s),durationMs:1,healthy:!failures.includes(s),checks:[{name:'login',ok:!failures.includes(s),connection:{phase:failures.includes(s)?'tls':'ready',attempts:[]}}]};});}
it('clusters bursts and preserves the number of failed journeys',()=>{
 const r=transportCadence(rows([20,40,200,220,380]),iso(0),iso(400));
 expect(r.episodes).toBe(3);expect(r.failedJourneys).toBe(5);expect(r.medianIntervalMinutes).toBe(3);expect(r.intervalsWithinTwoMinutesOfMedian).toBe(2);expect(r.coverageGaps).toBe(0);
});
it('does not interpret gaps as known recurrence or empty data as healthy',()=>{
 const r=transportCadence(rows([20,200]).filter(r=>Date.parse(r.at)<=t+40000||Date.parse(r.at)>=t+200000),iso(0),iso(400));
 expect(r.coverageGaps).toBe(1);expect(r.comparableIntervals).toBe(0);expect(r.medianIntervalMinutes).toBeNull();
 expect(transportCadence([],iso(0),iso(400)).coverageGaps).toBe(1);
});
it('excludes HTTP failures and skipped dependencies from TLS recurrence',()=>{
 const r=rows([]);r[0].checks=[{name:'login',ok:false,status:503,connection:{phase:'ready',attempts:[]}}];r[1].checks=[{name:'logout',ok:false,failure:'dependency',connection:{phase:'tls',attempts:[]}}];
 expect(transportCadence(r,iso(0),iso(400)).episodes).toBe(0);
});
it('retains status-path co-failures and rejects duplicate evidence',()=>{
 const r=rows([20]);r[0].checks.push({name:'monitor_freshness',ok:false,connection:{phase:'tls',attempts:[]}});
 expect(transportCadence(r,iso(0),iso(400)).episodesWithStatusFailure).toBe(1);
 expect(()=>transportCadence([...r,r[0]],iso(0),iso(400))).toThrow('DUPLICATE');
});

it('separates fast TCP/stalled TLS from TCP consuming the shared connection budget',()=>{
 const r=rows([20,200]);
 r[0].checks[0].connection!.attempts=[{family:4,tcpMs:9,error:'UND_ERR_CONNECT_TIMEOUT'},{family:4,tcpMs:14,error:'UND_ERR_CONNECT_TIMEOUT'}];
 r[1].checks=[{name:'monitor_freshness',ok:false,connection:{phase:'tls',attempts:[{family:4,tcpMs:1959,error:'UND_ERR_CONNECT_TIMEOUT'},{family:4,tcpMs:1975,error:'UND_ERR_CONNECT_TIMEOUT'}]}}];
 expect(transportCadence(r,iso(0),iso(400)).connectionTiming).toMatchObject({timeoutAttempts:4,tcpByQuarterBudget:2,tcpAtLeastThreeQuarterBudget:2,checksWithLateTcp:1,journeysWithLateTcp:1,statusChecksWithLateTcp:1});
 // The same measurements mean something different under a different source budget.
 expect(transportCadence(r,iso(0),iso(400),8000).connectionTiming.tcpAtLeastThreeQuarterBudget).toBe(0);
});
it('does not invent TCP timing for aborted, invalid, missing or skipped attempts',()=>{
 const r=rows([20]);r[0].checks[0].connection!.attempts=[{family:4,error:'UND_ERR_CONNECT_TIMEOUT'},{family:4,tcpMs:-1,error:'UND_ERR_CONNECT_TIMEOUT'},{family:4,tcpMs:NaN,error:'UND_ERR_CONNECT_TIMEOUT'},{family:4,tcpMs:1900},{family:4,tcpMs:1000,error:'UND_ERR_CONNECT_TIMEOUT'}];
 r[0].checks.push({name:'logout',ok:false,failure:'dependency',connection:{phase:'tls',attempts:[{family:4,tcpMs:2000,error:'UND_ERR_CONNECT_TIMEOUT'}]}});
 expect(transportCadence(r,iso(0),iso(400)).connectionTiming).toMatchObject({timeoutAttempts:4,tcpTimingMissing:3,otherOrUnfinishedAttempts:1,tcpBetweenQuarterAndThreeQuarterBudget:1,journeysWithLateTcp:0});
 expect(()=>transportCadence(r,iso(0),iso(400),0)).toThrow('INVALID_CONNECT_TIMEOUT');
});
