/** Read-only interval diagnostics. Never sends requests, edits monitor state,
 * or equates an unconfirmed detection with a user notification. */
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {advanceActionable,initialState} from './external-monitor-alerts.ts';
import type {Observation} from './external-monitor-probe.ts';
export function reviewInterval(observations:Observation[],start:string,end:string){
 const from=Date.parse(start),to=Date.parse(end);
 if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)throw Error('INVALID_INTERVAL');
 const rows=observations.filter(r=>Date.parse(r.at)>from&&Date.parse(r.at)<=to).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 if(rows.some((r,i)=>i>0&&r.at===rows[i-1].at))throw Error('DUPLICATE_OBSERVATION');
 const categories:Record<string,number>={},phases:Record<string,number>={};
 let actualFailedChecks=0,skippedChecks=0,failedJourneys=0,securityViolations=0;
 const failedLogoutOutcomes={rejectedAtSubsequentCheck:0,stillAuthorized:0,unconfirmed:0};
 let state=initialState();const detections:{at:string;kind:string;notice?:string}[]=[];
 for(const [i,r] of rows.entries()){
  if(r.healthy!==r.checks.every(c=>c.ok))throw Error('INCONSISTENT_OBSERVATION');
  if(!r.healthy)failedJourneys++;
  const logout=r.checks.find(c=>c.name==='logout');
  if(logout&&!logout.ok&&logout.failure!=='dependency'){
   const revocation=r.checks.find(c=>c.name==='revocation');
   if(revocation?.status===401&&revocation.ok)failedLogoutOutcomes.rejectedAtSubsequentCheck++;
   else if(revocation?.status===200)failedLogoutOutcomes.stillAuthorized++;
   else failedLogoutOutcomes.unconfirmed++;
  }
  for(const c of r.checks.filter(c=>!c.ok)){
   if(c.failure==='dependency'){skippedChecks++;continue;}
   actualFailedChecks++;
   const category=c.status!==undefined?'http_response':c.failure??'unknown';
   categories[category]=(categories[category]??0)+1;
   const phase=c.connection?.phase??'unrecorded';phases[phase]=(phases[phase]??0)+1;
  }
  if(r.checks.some(c=>c.name==='logout'&&c.ok)&&r.checks.some(c=>c.name==='revocation'&&!c.ok&&c.status===200))securityViolations++;
  state=advanceActionable(state,r,'replay-'+i);
  detections.push(...state.pending.map(e=>({at:e.at,kind:e.kind,notice:e.notice})));state.pending=[];
 }
 // Include boundary gaps: absence of retained observations cannot look healthy.
 const times=[from,...rows.map(r=>Date.parse(r.at)),to];
 const gaps=times.slice(1).map((t,i)=>({from:new Date(times[i]).toISOString(),to:new Date(t).toISOString(),milliseconds:t-times[i]})).filter(g=>g.milliseconds>45000);
 return {start,end,journeys:rows.length,failedJourneys,actualFailedChecks,skippedChecks,categories,connectionPhases:phases,securityViolations,failedLogoutOutcomes,gaps,detections,
  limitations:['Detection replay starts with empty state; carry-in incidents and aggregate inbox signals require separate audit.','Detections are not delivered notifications. Transport phases do not establish provider or network root cause.','A subsequent 401 confirms rejection at that check, not the storage outcome; failed logout remains a failed check.']};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [file,start,end]=process.argv.slice(2);if(!file||!start||!end)throw Error('USE_JSONL_START_END');
 const rows=readFileSync(file,'utf8').split('\n').filter(Boolean).map(line=>JSON.parse(line));
 console.log(JSON.stringify(reviewInterval(rows,start,end),null,2));
}
