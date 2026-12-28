/** Offline recurrence diagnostic. No packet capture, network requests, alert
 * changes or inference that periodicity proves a particular root cause. */
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import type {Observation} from './external-monitor-probe.ts';
export function transportCadence(rows:Observation[],start:string,end:string,connectTimeoutMs=2000){
 if(!Number.isFinite(connectTimeoutMs)||connectTimeoutMs<=0)throw Error('INVALID_CONNECT_TIMEOUT');
 const from=Date.parse(start),to=Date.parse(end);if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)throw Error('INVALID_INTERVAL');
 const sorted=rows.filter(r=>Date.parse(r.at)>from&&Date.parse(r.at)<=to).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 if(sorted.some((r,i)=>i>0&&r.at===sorted[i-1].at))throw Error('DUPLICATE_OBSERVATION');
 type Phase='dns'|'tcp'|'tls';
 const phases=()=>({dns:0,tcp:0,tls:0});
 const failedChecksByPhase=phases();
 const episodes:{start:number;last:number;failedJourneys:number;statusAlsoFailed:boolean;segment:number;failedChecksByPhase:Record<Phase,number>}[]=[];
 // This is the combined TCP+TLS budget used by the installed connector,
 // not a separate TLS allowance. Keep unknown/aborted attempts explicit.
 const timing={connectTimeoutMs,timeoutAttempts:0,tcpByQuarterBudget:0,tcpAtLeastThreeQuarterBudget:0,tcpBetweenQuarterAndThreeQuarterBudget:0,tcpTimingMissing:0,otherOrUnfinishedAttempts:0,checksWithLateTcp:0,journeysWithLateTcp:0,statusChecksWithLateTcp:0};
 let previous=from,segment=0,gaps=0;
 for(const r of sorted){
  const at=Date.parse(r.at);if(at-previous>45000){segment++;gaps++;}previous=at;
  const failed=r.checks.filter(c=>!c.ok&&c.failure!=='dependency'&&c.status===undefined&&['dns','tcp','tls'].includes(c.connection?.phase??''));
  if(!failed.length)continue;
  let lateJourney=false;const journeyPhases=phases();
  for(const check of failed){
   const phase=check.connection!.phase as Phase;failedChecksByPhase[phase]++;journeyPhases[phase]++;
   let lateCheck=false;
   for(const a of check.connection!.attempts){
    if(a.error!=='UND_ERR_CONNECT_TIMEOUT'){timing.otherOrUnfinishedAttempts++;continue;}
    timing.timeoutAttempts++;
    if(a.tcpMs===undefined||!Number.isFinite(a.tcpMs)||a.tcpMs<0){timing.tcpTimingMissing++;continue;}
    if(a.tcpMs>=connectTimeoutMs*0.75){timing.tcpAtLeastThreeQuarterBudget++;lateCheck=true;}
    else if(a.tcpMs<=connectTimeoutMs*0.25)timing.tcpByQuarterBudget++;
    else timing.tcpBetweenQuarterAndThreeQuarterBudget++;
   }
   if(lateCheck){timing.checksWithLateTcp++;lateJourney=true;if(check.name==='monitor_freshness')timing.statusChecksWithLateTcp++;}
  }
  if(lateJourney)timing.journeysWithLateTcp++;
  const statusAlsoFailed=failed.some(c=>c.name==='monitor_freshness');
  const last=episodes.at(-1);
  if(last&&last.segment===segment&&at-last.last<=60000){last.last=at;last.failedJourneys++;last.statusAlsoFailed||=statusAlsoFailed;for(const phase of Object.keys(journeyPhases) as Phase[])last.failedChecksByPhase[phase]+=journeyPhases[phase];}
  else episodes.push({start:at,last:at,failedJourneys:1,statusAlsoFailed,segment,failedChecksByPhase:journeyPhases});
 }
 if(to-previous>45000)gaps++;
 const intervals=episodes.slice(1).flatMap((e,i)=>e.segment===episodes[i].segment?[(e.start-episodes[i].start)/60000]:[]).sort((a,b)=>a-b);
 const mid=Math.floor(intervals.length/2),median=intervals.length?(intervals.length%2?intervals[mid]:(intervals[mid-1]+intervals[mid])/2):null;
 return {start,end,failedChecksByPhase,episodeDetails:episodes.map(e=>({firstFailedAt:new Date(e.start).toISOString(),lastFailedAt:new Date(e.last).toISOString(),observedSpanMs:e.last-e.start,failedJourneys:e.failedJourneys,failedChecksByPhase:e.failedChecksByPhase,statusAlsoFailed:e.statusAlsoFailed})),connectionTiming:timing,episodes:episodes.length,failedJourneys:episodes.reduce((sum,e)=>sum+e.failedJourneys,0),episodesWithStatusFailure:episodes.filter(e=>e.statusAlsoFailed).length,coverageGaps:gaps,comparableIntervals:intervals.length,medianIntervalMinutes:median,intervalsWithinTwoMinutesOfMedian:median===null?0:intervals.filter(n=>Math.abs(n-median)<=2).length,
  limitations:['Episodes merge pre-HTTP DNS/TCP/TLS failures no more than 60 seconds apart; healthy intervening samples remain in original history. Observed span is not outage duration.','Intervals across observation gaps greater than 45 seconds are excluded.','Recurrence is an investigative lead, not proof of Mac, network or provider cause.','Connection timing uses the supplied combined TCP+TLS budget (default 2000ms); verify it against the installed source. Quarter-budget bands are diagnostics, not alert thresholds.','Late TCP completion leaves less TLS time; it does not prove packet loss, scheduler delay or TLS failure. Aborted/unfinished attempts are not counted as connector timeouts.']};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [file,start,end,budget]=process.argv.slice(2);if(!file||!start||!end)throw Error('USE_JSONL_START_END');
 console.log(JSON.stringify(transportCadence(readFileSync(file,'utf8').split('\n').filter(Boolean).map(s=>JSON.parse(s)),start,end,budget===undefined?2000:Number(budget)),null,2));
}
