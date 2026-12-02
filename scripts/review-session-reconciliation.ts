/** Offline audit of synthetic-session reconciliation. Never reads cookies,
 * sends requests, changes sessions, or treats retention expiry as revocation. */
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
type Outcome='rejected'|'still_authorized'|'read_failed'|'unconfirmed'|'retention_expired_unconfirmed';
type Evidence={at:string;id:string;outcome:Outcome;status?:number};
const outcomes:Outcome[]=['rejected','still_authorized','read_failed','unconfirmed','retention_expired_unconfirmed'];
export function reviewReconciliation(records:Evidence[],start:string,end:string){
 const from=Date.parse(start),to=Date.parse(end);
 if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)throw Error('INVALID_INTERVAL');
 const groups=new Map<string,Evidence[]>();
 for(const r of records){
  if(!Number.isFinite(Date.parse(r.at))||typeof r.id!=='string'||!r.id||!outcomes.includes(r.outcome))throw Error('INVALID_RECONCILIATION_EVIDENCE');
  if(r.outcome==='rejected'&&r.status!==401||r.outcome==='still_authorized'&&r.status!==200)throw Error('INCONSISTENT_RECONCILIATION_EVIDENCE');
  if(Date.parse(r.at)>to)continue;
  const group=groups.get(r.id)??[];group.push(r);groups.set(r.id,group);
 }
 const counts=Object.fromEntries(outcomes.map(o=>[o,0])) as Record<Outcome,number>;
 let sessionsObserved=0,unresolvedWithPriorAccess=0,expiredUnconfirmed=0,rejectedAfterPriorAccess=0,longestObservedAccessMs=0;
 for(const group of groups.values()){
  group.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
  const interval=group.filter(r=>Date.parse(r.at)>from);if(!interval.length)continue;sessionsObserved++;
  for(const r of interval)counts[r.outcome]++;
  const access=group.filter(r=>r.outcome==='still_authorized');
  if(access.length)longestObservedAccessMs=Math.max(longestObservedAccessMs,Date.parse(access.at(-1)!.at)-Date.parse(access[0].at));
  // Read failure after access is unknown, not proof of rejection. Explicit
  // retention expiry also remains unconfirmed even when it removes local data.
  const terminal=group.filter(r=>r.outcome==='rejected'||r.outcome==='retention_expired_unconfirmed').at(-1);
  if(terminal?.outcome==='retention_expired_unconfirmed')expiredUnconfirmed++;
  else if(terminal?.outcome==='rejected'){
   if(access.some(r=>Date.parse(r.at)<Date.parse(terminal.at)))rejectedAfterPriorAccess++;
  }else if(access.length)unresolvedWithPriorAccess++;
 }
 // Aggregate-only: no session IDs, cookies, response bodies or private URLs.
 return {start,end,sessionsObserved,outcomes:counts,unresolvedWithPriorAccess,expiredUnconfirmed,rejectedAfterPriorAccess,longestObservedAccessMs,
  limitations:['401 confirms rejection at that observation, not why it was rejected.','Observed access duration is a lower bound; missing history cannot establish creation or denial timing.','Retention expiry is not revocation. Unknown mutations must not be replayed.']};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [file,start,end]=process.argv.slice(2);if(!file||!start||!end)throw Error('USE_HISTORY_JSONL_START_END');
 const rows=readFileSync(file,'utf8').split('\n').filter(Boolean).map(line=>JSON.parse(line));
 console.log(JSON.stringify(reviewReconciliation(rows,start,end),null,2));
}
